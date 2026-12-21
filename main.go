package main

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"html"
	"io"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/go-chi/chi/v5"
)

type app struct {
	db      *store
	base    *url.URL
	shell   string
	home    []byte
	drawing chan struct{}
	limiter limits
}
type limits struct {
	sync.Mutex
	minute   int64
	counters map[string]int
}

func (l *limits) allow(ip, owner string) bool {
	l.Lock()
	defer l.Unlock()
	now := time.Now().Unix() / 60
	if l.minute != now {
		l.minute = now
		l.counters = map[string]int{}
	}
	counts := l.counters
	if counts["all"] >= 240 || counts["ip"+ip] >= 30 || counts["user"+owner] >= 12 {
		return false
	}
	counts["all"]++
	counts["ip"+ip]++
	counts["user"+owner]++
	return true
}

func random(n int) string {
	b := make([]byte, n)
	if _, e := rand.Read(b); e != nil {
		panic(e)
	}
	return hex.EncodeToString(b)
}
func validID(id string) bool {
	if len(id) != 16 {
		return false
	}
	_, err := hex.DecodeString(id)
	return err == nil && id == strings.ToLower(id)
}
func (a *app) visitor(w http.ResponseWriter, r *http.Request) string {
	secure := a.base.Scheme == "https"
	name := "wiggle-owner"
	if secure {
		name = "__Host-" + name
	}
	cookie, err := r.Cookie(name)
	if err != nil || len(cookie.Value) != 64 {
		cookie = &http.Cookie{Name: name, Value: random(32), Path: "/", MaxAge: 365 * 86400, HttpOnly: true, Secure: secure, SameSite: http.SameSiteLaxMode}
		http.SetCookie(w, cookie)
	}
	return fmt.Sprintf("%x", sha256.Sum256([]byte(cookie.Value)))
}

func respond(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}
func fail(w http.ResponseWriter, status int) {
	respond(w, status, map[string]string{"error": http.StatusText(status)})
}
func problem(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, sql.ErrNoRows):
		fail(w, 404)
	case errors.Is(err, errCapacity):
		fail(w, 507)
	case errors.Is(err, errConflict):
		fail(w, 409)
	default:
		log.Printf("store: %v", err)
		fail(w, 500)
	}
}
func (a *app) page(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	title := "Wiggle Tape · Draw a song"
	desc := "Draw a line. Make it sing. Pass it on. Four voices, one part for you."
	head := "<meta name=\"wall\" content=\"public\">"
	path := "/"
	cover := "/cover/home.png"
	if id != "" {
		if !validID(id) {
			http.NotFound(w, r)
			return
		}
		t, err := a.db.one(r.Context(), id)
		if errors.Is(err, sql.ErrNoRows) {
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.WriteHeader(404)
			io.WriteString(w, `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Wiggle Tape</title><body style="font:20px system-ui;background:#fffdf5;color:#211f1b;text-align:center;padding:16vh 20px"><h1>This tape is unavailable.</h1><a href="/">Start a new song ↗</a></body>`)
			return
		}
		if err != nil {
			problem(w, err)
			return
		}
		s, ok := decode(t.Song)
		if !ok {
			fail(w, 500)
			return
		}
		title = s.Title + " · Wiggle Tape"
		desc = fmt.Sprintf("Round %d by %s. Draw the %s part and pass it on.", t.Depth, t.Author, []string{"cat", "frog", "bunny", "chick"}[t.Voice])
		path = "/t/" + id
		cover = "/cover/" + id + ".png"
		head += fmt.Sprintf(`<meta name="score" content="R%d_%d_%s"><meta name="creator" content="%s">`, t.Depth, t.Voice, t.Song, html.EscapeString(t.Author))
	}
	if r.Method == "GET" {
		a.visitor(w, r)
	}
	title = html.EscapeString(title)
	head += fmt.Sprintf(`<meta property="og:type" content="website"><meta property="og:site_name" content="Wiggle Tape"><meta property="og:title" content="%s"><meta property="og:description" content="%s"><meta property="og:url" content="%s"><meta property="og:image" content="%s"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">`, title, html.EscapeString(desc), a.base.String()+path, a.base.String()+cover)
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	page := strings.Replace(a.shell, "<title>Wiggle Tape · Draw a song</title>", "<title>"+title+"</title>", 1)
	io.WriteString(w, strings.Replace(page, "<head>", "<head>"+head, 1))
}

func (a *app) cover(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	data := a.home
	if id != "home" {
		if !validID(id) {
			fail(w, 404)
			return
		}
		err := a.db.QueryRowContext(r.Context(), "SELECT png FROM covers JOIN tapes USING(id) WHERE id=? AND hidden=0", id).Scan(&data)
		if err != nil {
			problem(w, err)
			return
		}
	}
	w.Header().Set("Content-Type", "image/png")
	w.Header().Set("Cache-Control", "public, max-age=300")
	w.Write(data)
}

func (a *app) list(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	root, day := q.Get("root"), q.Get("day")
	if (root != "" && !validID(root)) || (day != "" && !validDay(day)) {
		fail(w, 400)
		return
	}
	rows, err := a.db.list(r.Context(), a.visitor(w, r), root, day, q.Get("mine") == "1")
	if err != nil {
		problem(w, err)
		return
	}
	respond(w, 200, rows)
}
func (a *app) one(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	if !validID(id) {
		fail(w, 404)
		return
	}
	t, err := a.db.one(r.Context(), id)
	if err != nil {
		problem(w, err)
		return
	}
	respond(w, 200, t)
}

type submission struct {
	Song   string  `json:"song"`
	Author string  `json:"author"`
	Voice  *int    `json:"voice"`
	Parent *string `json:"parent"`
	Day    string  `json:"day"`
}

func (a *app) write(w http.ResponseWriter, r *http.Request) {
	if r.Header.Get("Origin") != a.base.String() || r.Header.Get("Content-Type") != "application/json" {
		fail(w, 403)
		return
	}
	owner := a.visitor(w, r)
	ip, _, _ := net.SplitHostPort(r.RemoteAddr)
	// HTTPS mode is bound to loopback behind Caddy, which supplies the peer IP.
	if a.base.Scheme == "https" {
		if addr := net.ParseIP(strings.TrimSpace(r.Header.Get("X-Forwarded-For"))); addr != nil {
			ip = addr.String()
		}
	}
	if !a.limiter.allow(ip, owner) {
		w.Header().Set("Retry-After", "60")
		fail(w, 429)
		return
	}
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 2048))
	if err != nil {
		fail(w, 413)
		return
	}
	if id := chi.URLParam(r, "id"); id != "" {
		if !validID(id) {
			fail(w, 404)
			return
		}
		a.manage(w, r, id, owner)
		return
	}
	var in submission
	if json.Unmarshal(body, &in) != nil || in.Voice == nil || *in.Voice < 0 || *in.Voice > 3 || !validText(in.Author) || (in.Parent != nil && !validID(*in.Parent)) {
		fail(w, 400)
		return
	}
	if in.Day != "" {
		day, err := time.Parse("2006-01-02", in.Day)
		if err != nil || time.Since(day) > 48*time.Hour || time.Until(day) > 15*time.Hour {
			fail(w, 400)
			return
		}
	}
	s, ok := decode(in.Song)
	if !ok {
		fail(w, 400)
		return
	}
	t := tape{ID: random(8), Song: in.Song, Voice: *in.Voice, Parent: in.Parent, Author: strings.TrimSpace(in.Author), Day: in.Day}
	if t.Author == "" {
		t.Author = "Anonymous"
	}
	if strings.EqualFold(t.Author, "Wiggle Studio") {
		fail(w, 400)
		return
	}
	select {
	case a.drawing <- struct{}{}:
		defer func() { <-a.drawing }()
	default:
		fail(w, 429)
		return
	}
	if err = a.db.save(r.Context(), &t, owner, s); err != nil {
		problem(w, err)
		return
	}
	t.Mine = true
	respond(w, 201, t)
}

func (a *app) manage(w http.ResponseWriter, r *http.Request, id, owner string) {
	ctx := r.Context()
	var err error
	switch chi.URLParam(r, "action") {
	case "remove":
		var res sql.Result
		res, err = a.db.ExecContext(ctx, "DELETE FROM tapes WHERE id=? AND owner=?", id, owner)
		if err == nil {
			if n, _ := res.RowsAffected(); n == 0 {
				fail(w, 403)
				return
			}
		}
	case "flag":
		_, err = a.db.ExecContext(ctx, "INSERT OR IGNORE INTO reports SELECT id,? FROM tapes WHERE id=? AND owner<>? AND hidden=0", owner, id, owner)
	case "restore":
		_, err = a.db.ExecContext(ctx, "DELETE FROM reports WHERE tape=? AND visitor=?", id, owner)
	default:
		fail(w, 404)
		return
	}
	if err != nil {
		problem(w, err)
		return
	}
	respond(w, 200, map[string]bool{"ok": true})
}

func handler(db *store, origin string) http.Handler {
	base, err := url.Parse(origin)
	if err != nil || base.Host == "" || base.User != nil || base.Path != "" || base.RawQuery != "" || base.Fragment != "" || (base.Scheme != "http" && base.Scheme != "https") {
		panic("invalid ORIGIN")
	}
	shell, err := assets.ReadFile("dist/index.html")
	if err != nil {
		panic(err)
	}
	home, err := assets.ReadFile("build/home.png")
	if err != nil {
		panic(err)
	}
	a := app{db: db, base: base, shell: string(shell), home: home, drawing: make(chan struct{}, 2)}
	router := chi.NewRouter()
	router.Use(func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Cache-Control", "private, no-store")
			w.Header().Set("X-Content-Type-Options", "nosniff")
			w.Header().Set("X-Frame-Options", "DENY")
			w.Header().Set("Referrer-Policy", "no-referrer")
			w.Header().Set("Content-Security-Policy", "default-src 'self'; script-src 'self' 'unsafe-inline' blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; media-src 'self' blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")
			if r.Host != base.Host {
				fail(w, 403)
				return
			}
			next.ServeHTTP(w, r)
		})
	})
	for _, method := range []string{"GET", "HEAD"} {
		router.MethodFunc(method, "/", a.page)
		router.MethodFunc(method, "/t/{id}", a.page)
		router.MethodFunc(method, "/cover/{id}.png", a.cover)
		router.MethodFunc(method, "/api/tapes", a.list)
		router.MethodFunc(method, "/api/tapes/{id}", a.one)
	}
	router.Post("/api/tapes", a.write)
	router.Post("/api/tapes/{id}/{action}", a.write)
	return router
}
func env(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}
func main() {
	mod := flag.String("moderate", "", "reports | hide:ID | restore:ID")
	flag.Parse()
	dir := env("TAPE_DIR", ".tapes")
	if err := os.MkdirAll(dir, 0700); err != nil {
		log.Fatal(err)
	}
	db, err := openStore(filepath.Join(dir, "social.sqlite"))
	if err != nil {
		log.Fatal(err)
	}
	defer db.Close()
	if *mod != "" {
		if err := db.moderate(*mod); err != nil {
			log.Fatal(err)
		}
		return
	}
	addr := "127.0.0.1:" + env("PORT", "5174")
	origin := env("ORIGIN", "http://"+addr)
	server := &http.Server{Addr: addr, Handler: handler(db, origin), ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 10 * time.Second, WriteTimeout: 20 * time.Second, IdleTimeout: 45 * time.Second, MaxHeaderBytes: 16384}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	done := make(chan struct{})
	go func() {
		defer close(done)
		<-ctx.Done()
		deadline, cancel := context.WithTimeout(context.Background(), 8*time.Second)
		defer cancel()
		if err := server.Shutdown(deadline); err != nil {
			log.Print(err)
		}
	}()
	log.Print("Wiggle Tape at ", origin)
	if err = server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
		log.Fatal(err)
	}
	<-done
}
