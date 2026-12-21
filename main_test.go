package main

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"image/png"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

const origin = "https://tapes.example"

func fixture(t *testing.T) (*store, http.Handler) {
	t.Helper()
	db, err := openStore(filepath.Join(t.TempDir(), "test.sqlite"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	return db, handler(db, origin)
}
func request(t *testing.T, h http.Handler, path, user, body string, code int) *httptest.ResponseRecorder {
	t.Helper()
	method := "GET"
	if body != "" {
		method = "POST"
	}
	r := httptest.NewRequest(method, origin+path, strings.NewReader(body))
	r.Header.Set("Origin", origin)
	r.Header.Set("Content-Type", "application/json")
	if user != "" {
		r.AddCookie(&http.Cookie{Name: "__Host-wiggle-owner", Value: strings.Repeat(user, 64)})
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if w.Code != code {
		t.Fatalf("%s %s: got %d, want %d", method, path, w.Code, code)
	}
	return w
}
func payload(t *testing.T, v any) string {
	t.Helper()
	b, err := json.Marshal(v)
	if err != nil {
		t.Fatal(err)
	}
	return string(b)
}
func read[T any](t *testing.T, w *httptest.ResponseRecorder) T {
	t.Helper()
	var v T
	if err := json.Unmarshal(w.Body.Bytes(), &v); err != nil {
		t.Fatal(err)
	}
	return v
}
func TestPublicRemix(t *testing.T) {
	db, h := fixture(t)
	home := request(t, h, "/", "", "", 200)
	ck := home.Result().Cookies()[0]
	if !ck.Secure || !ck.HttpOnly || ck.SameSite != http.SameSiteLaxMode || ck.Path != "/" {
		t.Fatal("cookie")
	}
	if !strings.Contains(home.Body.String(), origin+"/cover/home.png") {
		t.Fatal("home card")
	}
	api := "/api/tapes"
	rows := read[[]tape](t, request(t, h, api, "a", "", 200))
	if len(rows) != 6 {
		t.Fatal("missing starters")
	}
	date := time.Now().UTC().Format("2006-01-02")
	p := payload(t, map[string]any{"song": rows[0].Song, "author": "<name>", "day": date, "voice": 1})
	parent := read[tape](t, request(t, h, api, "a", p, 201))
	if !parent.Mine || parent.Depth != 1 || parent.Root != parent.ID {
		t.Fatal("missing owner or root")
	}
	request(t, h, api, "a", p, 409)
	page := request(t, h, "/t/"+parent.ID, "b", "", 200).Body.String()
	if strings.Contains(page, "<name>") || !strings.Contains(page, "&lt;name&gt;") || !strings.Contains(page, "R1_1_"+parent.Song) {
		t.Fatal("unsafe or broken social card")
	}
	cover := request(t, h, "/cover/"+parent.ID+".png", "b", "", 200)
	cfg, err := png.DecodeConfig(bytes.NewReader(cover.Body.Bytes()))
	if err != nil || cfg.Width != 1200 || cfg.Height != 630 {
		t.Fatal("cover", err)
	}
	p = payload(t, map[string]any{"song": parent.Song, "parent": parent.ID, "voice": 0})
	request(t, h, api, "b", p, 409)
	p = payload(t, map[string]any{"song": rows[1].Song, "parent": parent.ID, "voice": 0})
	child := read[tape](t, request(t, h, api, "b", p, 201))
	if child.Depth != 2 || child.Root != parent.ID || child.Day != date {
		t.Fatal("wrong lineage")
	}
	for path, count := range map[string]int{"?root=" + parent.ID: 2, "?day=" + date: 2, "?mine=1": 1} {
		rows = read[[]tape](t, request(t, h, api+path, "a", "", 200))
		if len(rows) != count || rows[0].Branches != 1 {
			t.Fatal("filter", path)
		}
	}
	request(t, h, api+"/"+parent.ID+"/remove", "b", "{}", 403)
	request(t, h, api+"/"+parent.ID+"/flag", "b", "{}", 200)
	if len(read[[]tape](t, request(t, h, api+"?root="+parent.ID, "b", "", 200))) != 1 {
		t.Fatal("flag not hidden")
	}
	request(t, h, api+"/"+parent.ID+"/restore", "b", "{}", 200)
	if err = db.moderate("hide:" + parent.ID); err != nil {
		t.Fatal(err)
	}
	request(t, h, "/t/"+parent.ID, "a", "", 404)
	request(t, h, "/cover/"+parent.ID+".png", "a", "", 404)
	if err = db.moderate("restore:" + parent.ID); err != nil {
		t.Fatal(err)
	}
	request(t, h, api+"/"+parent.ID+"/remove", "a", "{}", 200)
	request(t, h, "/t/"+parent.ID, "a", "", 404)
	request(t, h, "/t/"+child.ID, "b", "", 200)
	request(t, h, "/cover/"+parent.ID+".png", "a", "", 404)
}
func TestInputLimits(t *testing.T) {
	_, h := fixture(t)
	api := "/api/tapes"
	r := httptest.NewRequest("POST", origin+api, strings.NewReader("{}"))
	r.Header.Set("Content-Type", "application/json")
	r.Header.Set("Origin", "https://elsewhere.example")
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if w.Code != 403 {
		t.Fatal("wrong origin")
	}
	request(t, h, api, "a", strings.Repeat("a", 2049), 413)
	request(t, h, api, "a", `{"voice":1,"song":"bad"}`, 400)
	request(t, h, api, "a", `{"voice":4}`, 400)
	request(t, h, api+"?root=bogus", "a", "", 400)
	var l limits
	for i := 0; i < 12; i++ {
		if !l.allow("peer", "creator") {
			t.Fatal("limit early")
		}
	}
	if l.allow("peer", "creator") {
		t.Fatal("creator limit")
	}
	for i := 0; i < 18; i++ {
		if !l.allow("peer", random(2)) {
			t.Fatal("peer limit early")
		}
	}
	if l.allow("peer", "another") {
		t.Fatal("peer limit")
	}
}
func TestScoreBounds(t *testing.T) {
	var fixtures []tape
	b, _ := assets.ReadFile("build/studio.json")
	if err := json.Unmarshal(b, &fixtures); err != nil {
		t.Fatal(err)
	}
	for _, row := range fixtures {
		b, _ := base64.RawURLEncoding.DecodeString(row.Song)
		for i := 0; i < len(b); i++ {
			if _, ok := decode(base64.RawURLEncoding.EncodeToString(b[:i])); ok {
				t.Fatal("truncation")
			}
		}
		b[2] = 15
		if _, ok := decode(base64.RawURLEncoding.EncodeToString(b)); ok {
			t.Fatal("silence")
		}
	}
}
