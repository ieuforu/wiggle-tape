package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	_ "modernc.org/sqlite"
)

type tape struct {
	ID       string  `json:"id"`
	Parent   *string `json:"parent"`
	Root     string  `json:"root"`
	Depth    int     `json:"depth"`
	Voice    int     `json:"voice"`
	Author   string  `json:"author"`
	Song     string  `json:"song"`
	Day      string  `json:"day,omitempty"`
	Mine     bool    `json:"mine,omitempty"`
	Branches int     `json:"branches"`
}
type store struct {
	*sql.DB
	art artwork
}

func openStore(path string) (*store, error) {
	art, err := loadArt()
	if err != nil {
		return nil, err
	}
	db, err := sql.Open("sqlite", path)
	if err != nil {
		return nil, err
	}
	// One connection serializes writes and makes per-connection pragmas reliable.
	db.SetMaxOpenConns(1)
	s := &store{db, art}
	if err = s.init(); err != nil {
		db.Close()
		return nil, err
	}
	return s, nil
}

func (s *store) init() error {
	_, err := s.Exec(`PRAGMA busy_timeout = 5000;
 PRAGMA journal_mode=WAL;
 PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS tapes(
 id TEXT PRIMARY KEY, parent TEXT, root TEXT NOT NULL, depth INTEGER NOT NULL,
 voice INTEGER NOT NULL, author TEXT NOT NULL, song TEXT NOT NULL, day TEXT NOT NULL,
 owner TEXT NOT NULL, hidden INTEGER NOT NULL DEFAULT 0, created INTEGER DEFAULT (unixepoch()));
 CREATE INDEX IF NOT EXISTS by_root ON tapes(root);
 CREATE INDEX IF NOT EXISTS by_owner ON tapes(owner);
 CREATE INDEX IF NOT EXISTS by_day ON tapes(day);
 CREATE TABLE IF NOT EXISTS covers(id TEXT PRIMARY KEY REFERENCES tapes(id) ON DELETE CASCADE, png BLOB NOT NULL);
 CREATE TABLE IF NOT EXISTS reports(tape TEXT REFERENCES tapes(id) ON DELETE CASCADE, visitor TEXT, PRIMARY KEY(tape,visitor));
 CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY);`)
	if err != nil {
		return err
	}
	var seeded bool
	if err = s.QueryRow("SELECT EXISTS(SELECT 1 FROM meta WHERE key='studio')").Scan(&seeded); err != nil || seeded {
		return err
	}
	b, err := assets.ReadFile("build/studio.json")
	if err != nil {
		return err
	}
	var starters []tape
	if err = json.Unmarshal(b, &starters); err != nil {
		return err
	}
	tx, err := s.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for _, t := range starters {
		t.Author = "Wiggle Studio"
		score, ok := decode(t.Song)
		if !ok {
			return errors.New("bad studio score")
		}
		png, err := s.art.cover(score, t.Voice)
		if err != nil {
			return err
		}
		if err = insert(tx, &t, "", png); err != nil {
			return err
		}
	}
	if _, err = tx.Exec("INSERT INTO meta VALUES('studio')"); err != nil {
		return err
	}
	return tx.Commit()
}

var errCapacity = errors.New("wall at capacity")
var errConflict = errors.New("unchanged, duplicate or full branch")

func insert(tx *sql.Tx, t *tape, owner string, png []byte) error {
	t.Root = t.ID
	t.Depth = 1
	if t.Parent != nil {
		var song string
		var depth int
		var parentDay string
		err := tx.QueryRow("SELECT root,depth,song,day FROM tapes WHERE id=? AND hidden=0", *t.Parent).Scan(&t.Root, &depth, &song, &parentDay)
		if err != nil {
			return err
		}
		if depth >= 100 || t.Song == song {
			return errConflict
		}
		t.Depth = depth + 1
		t.Day = parentDay
		var n int
		if err = tx.QueryRow("SELECT count(*) FROM tapes WHERE root=?", t.Root).Scan(&n); err != nil {
			return err
		}
		if n >= 250 {
			return errConflict
		}
	}
	if owner != "" {
		var full bool
		if err := tx.QueryRow("SELECT count(*) >= 10000 FROM tapes").Scan(&full); err != nil {
			return err
		}
		if full {
			return errCapacity
		}
		var dupe bool
		if err := tx.QueryRow("SELECT EXISTS(SELECT 1 FROM tapes WHERE owner=? AND song=? AND voice=? AND parent IS ? AND day=?)", owner, t.Song, t.Voice, t.Parent, t.Day).Scan(&dupe); err != nil {
			return err
		}
		if dupe {
			return errConflict
		}
	}
	_, err := tx.Exec("INSERT INTO tapes (id,parent,root,depth,voice,author,song,day,owner) VALUES(?,?,?,?,?,?,?,?,?)", t.ID, t.Parent, t.Root, t.Depth, t.Voice, t.Author, t.Song, t.Day, owner)
	if err != nil {
		return err
	}
	_, err = tx.Exec("INSERT INTO covers VALUES(?,?)", t.ID, png)
	return err
}

func (s *store) save(ctx context.Context, t *tape, owner string, score score) error {
	cover, err := s.art.cover(score, t.Voice)
	if err != nil {
		return err
	}
	tx, err := s.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if err = insert(tx, t, owner, cover); err != nil {
		return err
	}
	return tx.Commit()
}

const columns = "t.id,t.parent,t.root,t.depth,t.voice,t.author,t.song,t.day"

func (s *store) one(ctx context.Context, id string) (t tape, err error) {
	err = s.QueryRowContext(ctx, "SELECT "+columns+" FROM tapes t WHERE t.id=? AND t.hidden=0", id).Scan(&t.ID, &t.Parent, &t.Root, &t.Depth, &t.Voice, &t.Author, &t.Song, &t.Day)
	return
}

func (s *store) list(ctx context.Context, owner, root, day string, mine bool) ([]tape, error) {
	q := "SELECT " + columns + `,t.owner=?,(SELECT count(*) FROM tapes f WHERE f.root=t.root AND f.id<>t.id AND f.hidden=0 AND NOT EXISTS (SELECT 1 FROM reports WHERE tape=f.id AND visitor=?))
 FROM tapes t WHERE t.hidden=0 AND NOT EXISTS (SELECT 1 FROM reports WHERE tape=t.id AND visitor=?)`
	args := []any{owner, owner, owner}
	if root != "" {
		q += " AND t.root=? ORDER BY t.rowid LIMIT 250"
		args = append(args, root)
	} else {
		if mine {
			q += " AND t.owner=?"
			args = append(args, owner)
		}
		if day != "" {
			q += " AND t.day=?"
			args = append(args, day)
		}
		q += " ORDER BY t.rowid DESC LIMIT 60"
	}
	rows, err := s.QueryContext(ctx, q, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]tape, 0)
	for rows.Next() {
		var t tape
		if err = rows.Scan(&t.ID, &t.Parent, &t.Root, &t.Depth, &t.Voice, &t.Author, &t.Song, &t.Day, &t.Mine, &t.Branches); err != nil {
			return nil, err
		}
		out = append(out, t)
	}
	return out, rows.Err()
}

func validDay(day string) bool {
	d, err := time.Parse("2006-01-02", day)
	return err == nil && d.Format("2006-01-02") == day
}

// Moderation is available to the host from the command line only.
func (s *store) moderate(action string) error {
	if action == "reports" {
		rows, err := s.Query("SELECT t.id,t.hidden,count(*) FROM tapes t JOIN reports r ON r.tape=t.id GROUP BY t.id ORDER BY count(*) DESC")
		if err != nil {
			return err
		}
		defer rows.Close()
		for rows.Next() {
			var id string
			var hidden bool
			var n int
			if err = rows.Scan(&id, &hidden, &n); err != nil {
				return err
			}
			fmt.Printf("%s reports=%d hidden=%t\n", id, n, hidden)
		}
		return rows.Err()
	}
	cmd, id, ok := strings.Cut(action, ":")
	if !ok || (cmd != "hide" && cmd != "restore") || !validID(id) {
		return errors.New("expected reports, hide:ID or restore:ID")
	}
	res, err := s.Exec("UPDATE tapes SET hidden=? WHERE id=?", cmd == "hide", id)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return sql.ErrNoRows
	}
	return nil
}
