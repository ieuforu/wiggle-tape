package main

import (
	"bytes"
	"embed"
	"encoding/base64"
	"fmt"
	"image"
	"image/png"
	"strings"
	"unicode"
	"unicode/utf16"
	"unicode/utf8"

	"github.com/fogleman/gg"
)

//go:embed dist/index.html build/*.png build/studio.json
var assets embed.FS

type score struct {
	Title  string
	Muted  byte
	Tracks [4][]byte
}

func validText(s string) bool {
	return utf8.ValidString(s) && len(utf16.Encode([]rune(s))) <= 32 &&
		!strings.ContainsRune(s, utf8.RuneError) && !strings.ContainsFunc(s, func(r rune) bool {
		return unicode.IsControl(r) || unicode.In(r, unicode.Bidi_Control)
	})
}

// Decode the same compact, URL-safe format as src/score.ts. Each nonempty
// track has exactly 48 (x,y) pairs. Never accept images or executable markup.
func decode(song string) (s score, ok bool) {
	if len(song) > 820 {
		return
	}
	b, err := base64.RawURLEncoding.Strict().DecodeString(song)
	if err != nil || len(b) < 8 || base64.RawURLEncoding.EncodeToString(b) != song || b[0] < 1 || b[0] > 3 || b[1] < 60 || b[1] > 180 || b[2] > 15 {
		return
	}
	pos := 4 + int(b[3])
	if pos > len(b) {
		return
	}
	s.Title = string(b[4:pos])
	s.Muted = b[2]
	if !validText(s.Title) || strings.TrimSpace(s.Title) == "" {
		return
	}
	if b[0] == 3 {
		if pos >= len(b) {
			return
		}
		fx := b[pos]
		pos++
		if fx > 127 || fx&63 == 0 || fx&3 == 3 || (fx>>2)&3 == 3 {
			return
		}
	}
	audible := false
	for i := range s.Tracks {
		if pos >= len(b) {
			return
		}
		n := int(b[pos])
		pos++
		if n == 0 {
			continue
		}
		if n != 48 || pos+96 > len(b) {
			return
		}
		s.Tracks[i] = b[pos : pos+96]
		pos += 96
		if s.Muted&(1<<i) == 0 {
			audible = true
		}
	}
	return s, audible && pos == len(b)
}

type artwork struct{ cards, faces, hints [4]image.Image }

func loadArt() (a artwork, err error) {
	for prefix, images := range map[string]*[4]image.Image{"card": &a.cards, "hint": &a.hints, "face": &a.faces} {
		for i := range images {
			data, e := assets.ReadFile(fmt.Sprintf("build/%s%d.png", prefix, i))
			if e != nil {
				return a, e
			}
			images[i], err = png.Decode(bytes.NewReader(data))
			if err != nil {
				return
			}
		}
	}
	return
}

func (a artwork) cover(s score, voice int) ([]byte, error) {
	g := gg.NewContext(1200, 630)
	g.DrawImage(a.cards[voice], 0, 0)
	if len(s.Tracks[voice]) == 0 {
		g.DrawImage(a.hints[voice], 0, 0)
	}
	colors := []string{"#ff634e", "#51c9a1", "#ab92f5", "#ffc63e"}
	point := func(t []byte, k int) (float64, float64) {
		return 64 + float64(t[k])*1072/255, 159 + float64(t[k+1])*326/255
	}
	for i, t := range s.Tracks {
		if len(t) == 0 {
			continue
		}
		for j, width := range []float64{46, 40, 4} {
			g.SetLineWidth(width)
			g.SetLineCapRound()
			g.SetLineJoinRound()
			shade := colors[i]
			if s.Muted&(1<<i) != 0 {
				shade = "#c9c6bf"
			}
			g.SetHexColor([]string{"#211f1b", shade, "#fffdf5"}[j])
			if j == 2 {
				g.SetDash(10, 16)
			} else {
				g.SetDash()
			}
			for k := 0; k < len(t); k += 2 {
				x, y := point(t, k)
				if k == 0 {
					g.MoveTo(x, y)
				} else {
					g.LineTo(x, y)
				}
			}
			g.Stroke()
		}
	}
	for i, t := range s.Tracks {
		if len(t) > 0 {
			x, y := point(t, 24)
			g.DrawImageAnchored(a.faces[i], int(x), int(y), .5, .55)
		}
	}
	var buf bytes.Buffer
	err := (&png.Encoder{CompressionLevel: png.BestSpeed}).Encode(&buf, g.Image())
	return buf.Bytes(), err
}
