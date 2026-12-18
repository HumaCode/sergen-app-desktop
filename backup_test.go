package main

import (
	"os"
	"path/filepath"
	"testing"

	"sergen-app/internal/store"
)

func TestBackupRestore(t *testing.T) {
	dir := t.TempDir()
	os.MkdirAll(filepath.Join(dir, "templates"), 0o755)
	db, err := store.Open(filepath.Join(dir, "data.db"))
	if err != nil {
		t.Fatal(err)
	}
	a := &App{db: db, dataDir: dir, emit: func(Progress) {}}
	defer func() { a.db.Close() }()

	img := filepath.Join(dir, "templates", "1.png")
	os.WriteFile(img, []byte("PNG"), 0o644)
	ev, _ := a.SaveEvent(store.Event{Name: "Asli"})
	a.SaveTemplate(store.Template{EventID: ev.ID, Name: "t", ImagePath: img, Width: 1, Height: 1,
		Fields: []store.Field{{Text: "x", Font: filepath.Join(dir, "fonts", "a.ttf")}}})

	zipPath := filepath.Join(t.TempDir(), "b.zip")
	info, err := a.writeBackup(zipPath, false)
	if err != nil || info.Events != 1 || info.Templates != 1 {
		t.Fatalf("backup: %+v %v", info, err)
	}

	// data berubah setelah backup
	a.SaveEvent(store.Event{Name: "Baru"})
	os.Remove(img)

	// restore di "komputer lain": folder data berbeda
	dir2 := t.TempDir()
	db2, _ := store.Open(filepath.Join(dir2, "data.db"))
	b := &App{db: db2, dataDir: dir2, emit: func(Progress) {}}
	defer func() { b.db.Close() }()
	b.SaveEvent(store.Event{Name: "Akan hilang"})
	res, err := b.RestoreBackup(zipPath)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(res.SafetyBackup); err != nil {
		t.Fatal("backup pengaman tidak dibuat")
	}
	evs, _ := b.ListEvents()
	if len(evs) != 1 || evs[0].Name != "Asli" {
		t.Fatalf("event: %+v", evs)
	}
	tp, _ := b.ListTemplates(evs[0].ID)
	want := filepath.Join(dir2, "templates", "1.png")
	if tp[0].ImagePath != want || tp[0].Fields[0].Font != filepath.Join(dir2, "fonts", "a.ttf") {
		t.Fatalf("path tidak disesuaikan: %s | %s", tp[0].ImagePath, tp[0].Fields[0].Font)
	}
	if _, err := os.Stat(want); err != nil {
		t.Fatal("gambar desain tidak ikut dipulihkan")
	}
	if len(b.ListBackups()) == 0 {
		t.Fatal("daftar backup kosong")
	}
	if _, err := readManifest(img + "x"); err == nil {
		t.Fatal("file bukan backup harus ditolak")
	}
}
