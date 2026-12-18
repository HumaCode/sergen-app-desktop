package main

import (
	"path/filepath"
	"testing"

	"sergen-app/internal/store"
)

func TestDuplicateEvent(t *testing.T) {
	dir := t.TempDir()
	db, err := store.Open(filepath.Join(dir, "t.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	a := &App{db: db, dataDir: dir, emit: func(Progress) {}}

	src, _ := a.SaveEvent(store.Event{Name: "Ngobar Januari", Code: "NGOBAR", NumberFormat: "{seq:3}/{code}/{year}"})
	cats, _ := a.ListCategories(src.ID)
	a.RenameCategory(cats[0].ID, "Peserta Umum")
	pemb, _ := a.AddCategory(src.ID, "Pembicara")
	a.SaveTemplate(store.Template{EventID: src.ID, CategoryID: pemb, Name: "pemb", ImagePath: "x.png", Width: 10, Height: 10,
		Fields: []store.Field{{Text: "{{nama}}"}}})
	a.SaveTemplate(store.Template{EventID: src.ID, Name: "umum", ImagePath: "y.png", Width: 10, Height: 10})
	a.SaveEmailTemplate(src.ID, EmailTemplate{Subject: "Halo {{nama}}", Body: "Isi"})
	a.AddParticipant(store.Participant{EventID: src.ID, CategoryID: pemb, Name: "Budi", Email: "b@x.com"})
	ps, _ := a.ListParticipants(src.ID, 0)
	a.db.AssignNumbers(src.ID, ps, func(int) string { return "001" })

	r, err := a.DuplicateEvent(DuplicateOptions{SourceID: src.ID, Name: "Ngobar Februari", Code: "NGOBAR",
		Templates: true, Email: true, Participants: true})
	if err != nil {
		t.Fatal(err)
	}
	ev := r.Event
	if ev.NumberFormat != src.NumberFormat || ev.NextSeq != 1 {
		t.Fatalf("event: %+v", ev)
	}
	nc, _ := a.ListCategories(ev.ID)
	if len(nc) != 2 || nc[0].Name == "Peserta" && nc[1].Name == "Peserta" {
		t.Fatalf("kategori: %+v", nc)
	}
	tpls, _ := a.ListTemplates(ev.ID)
	if len(tpls) != 2 || r.Templates != 2 {
		t.Fatalf("template: %d", len(tpls))
	}
	newPemb := int64(0)
	for _, c := range nc {
		if c.Name == "Pembicara" {
			newPemb = c.ID
		}
	}
	found := false
	for _, tp := range tpls {
		found = found || (tp.Name == "pemb" && tp.CategoryID == newPemb && len(tp.Fields) == 1)
	}
	if !found {
		t.Fatal("kategori template tidak dipetakan")
	}
	if et := a.GetEmailTemplate(ev.ID); et.Subject != "Halo {{nama}}" {
		t.Fatalf("email: %+v", et)
	}
	np, _ := a.ListParticipants(ev.ID, 0)
	if len(np) != 1 || np[0].Number != "" || np[0].VerifyCode != "" || np[0].CategoryID != newPemb {
		t.Fatalf("peserta: %+v", np)
	}
	// tanpa opsi: hanya kategori
	r2, _ := a.DuplicateEvent(DuplicateOptions{SourceID: src.ID, Name: "Kosong"})
	if t2, _ := a.ListTemplates(r2.Event.ID); len(t2) != 0 {
		t.Fatal("template tidak boleh ikut")
	}
	if p2, _ := a.ListParticipants(r2.Event.ID, 0); len(p2) != 0 {
		t.Fatal("peserta tidak boleh ikut")
	}
}
