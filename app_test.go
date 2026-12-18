package main

import (
	"fmt"
	"image"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/xuri/excelize/v2"

	"sergen-app/internal/render"
	"sergen-app/internal/store"
)

// End-to-end: import Excel 100 peserta -> template -> generate PDF/PNG/gabungan/ZIP.
func TestImportAndGenerate(t *testing.T) {
	dir := t.TempDir()
	db, err := store.Open(filepath.Join(dir, "t.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	a := &App{db: db, dataDir: dir, emit: func(Progress) {}}

	ev, err := a.SaveEvent(store.Event{Name: "Seminar Nasional", Code: "SEMNAS", Date: "11 Desember 2026"})
	if err != nil {
		t.Fatal(err)
	}
	cats, _ := a.ListCategories(ev.ID)

	// Excel dengan 100 peserta, 5 di antaranya pembicara, 1 baris kosong, 1 duplikat
	x := excelize.NewFile()
	x.SetSheetRow("Sheet1", "A1", &[]any{"No", "Nama Lengkap", "Email", "Asal Instansi", "Kategori"})
	r := 2
	for i := 1; i <= 100; i++ {
		kat := "Peserta"
		if i <= 5 {
			kat = "Pembicara"
		}
		x.SetSheetRow("Sheet1", fmt.Sprintf("A%d", r), &[]any{i, fmt.Sprintf("Peserta Ke-%d", i), fmt.Sprintf("p%d@mail.com", i), "Universitas X", kat})
		r++
	}
	r++ // baris kosong
	x.SetSheetRow("Sheet1", fmt.Sprintf("A%d", r), &[]any{101, "Peserta Ke-7", "", "", "Peserta"})
	xlsx := filepath.Join(dir, "peserta.xlsx")
	if err := x.SaveAs(xlsx); err != nil {
		t.Fatal(err)
	}

	res, err := a.ImportExcel(ImportMapping{Path: xlsx, EventID: ev.ID, NameCol: 1, EmailCol: 2, CategoryCol: 4, NumberCol: -1,
		DefaultCategoryID: cats[0].ID, SkipDuplicates: true})
	if err != nil {
		t.Fatal(err)
	}
	if res.Imported != 100 || len(res.Duplicates) != 1 {
		t.Fatalf("import: %+v", res)
	}
	if vars := a.Variables(ev.ID); !contains(vars, "asal_instansi") {
		t.Fatalf("variabel instansi tidak ada: %v", vars)
	}

	// desain kosong 2000x1414
	bgPath := filepath.Join(dir, "bg.png")
	bg := image.NewRGBA(image.Rect(0, 0, 2000, 1414))
	for i := range bg.Pix {
		bg.Pix[i] = 240
	}
	render.SavePNG(bg, bgPath)
	_, err = a.SaveTemplate(store.Template{EventID: ev.ID, Name: "umum", ImagePath: bgPath, Width: 2000, Height: 1414,
		Fields: []store.Field{{Text: "{{nama}}", X: 1000, Y: 700, FontSize: 100, Align: "center", MaxWidth: 1400},
			{Text: "{{nomor}} - {{asal_instansi}}", X: 1000, Y: 400, FontSize: 40, Align: "center"},
			{Type: "qr", Text: "SERTIFIKAT SAH\n{{nama}}\nKode verifikasi: {{kode_verifikasi}}", X: 1750, Y: 1150, FontSize: 300, Color: "#111111"}}})
	if err != nil {
		t.Fatal(err)
	}

	out := filepath.Join(dir, "out")
	os.MkdirAll(out, 0o755)
	g, err := a.Generate(GenerateOptions{EventID: ev.ID, PNG: true, PDF: true, MergedPDF: true, Zip: true, OutputDir: out})
	if err != nil {
		t.Fatal(err)
	}
	if g.Count != 100 || len(g.Errors) != 0 {
		t.Fatalf("generate: %+v", g)
	}
	pdfs, _ := filepath.Glob(filepath.Join(g.OutputDir, "pdf", "*.pdf"))
	pngs, _ := filepath.Glob(filepath.Join(g.OutputDir, "png", "*.png"))
	if len(pdfs) != 100 || len(pngs) != 100 {
		t.Fatalf("pdf=%d png=%d", len(pdfs), len(pngs))
	}
	for _, f := range []string{filepath.Join(g.OutputDir, "Semua Sertifikat.pdf"), g.OutputDir + ".zip"} {
		if _, err := os.Stat(f); err != nil {
			t.Fatal(err)
		}
	}
	ps, _ := a.ListParticipants(ev.ID, 0)
	if ps[0].Number == "" || ps[99].Number == "" || ps[0].Number == ps[99].Number {
		t.Fatalf("penomoran: %q %q", ps[0].Number, ps[99].Number)
	}
	if _, err := os.Stat(filepath.Join(g.OutputDir, "pdf", "Peserta Ke-1 - 001-SEMNAS-XII-2026.pdf")); err != nil {
		t.Fatalf("format nama file salah: %v (contoh: %s)", err, filepath.Base(pdfs[0]))
	}
	// kode verifikasi: unik untuk semua peserta & bisa diverifikasi
	codes := map[string]bool{}
	for _, p := range ps {
		if len(p.VerifyCode) != 9 || codes[p.VerifyCode] {
			t.Fatalf("kode verifikasi tidak valid/duplikat: %q", p.VerifyCode)
		}
		codes[p.VerifyCode] = true
	}
	code := ps[5].VerifyCode
	qrText := "SERTIFIKAT SAH\nNama: x\nKode verifikasi: " + code
	for _, in := range []string{code, strings.ToLower(strings.ReplaceAll(code, "-", "")), qrText, ps[5].Number} {
		v, err := a.Verify(in)
		if err != nil || !v.Found || v.Participant.ID != ps[5].ID || v.Event.ID != ev.ID {
			t.Fatalf("verifikasi %q gagal: %+v %v", in, v.Participant.Name, err)
		}
	}
	if v, _ := a.Verify("ZZZZ-ZZZZ"); v.Found || len(v.Suggestions) != 0 {
		t.Fatal("kode palsu dianggap sah / diberi saran")
	}
	// salah ketik seperti di lapangan: huruf ekstra & XII -> XI1
	v, err := a.Verify("001/ISEMNAS/XI1/2026")
	if err != nil || v.Found || len(v.Suggestions) == 0 || v.Suggestions[0].Number != "001/SEMNAS/XII/2026" {
		t.Fatalf("saran salah ketik: found=%v %+v %v", v.Found, v.Suggestions, err)
	}

	// edit nama lalu generate ulang 1 orang di folder generate terakhir
	if a.LastOutput(ev.ID) != g.OutputDir {
		t.Fatalf("last output %q", a.LastOutput(ev.ID))
	}
	fix := ps[0]
	fix.Name = "Peserta Pertama Diperbaiki"
	if _, err := a.UpdateParticipant(fix); err != nil {
		t.Fatal(err)
	}
	one, err := a.GenerateOne(GenerateOneOptions{ParticipantID: fix.ID, PDF: true, PNG: true, ReplaceLast: true})
	if err != nil {
		t.Fatal(err)
	}
	if len(one.Removed) != 2 || len(one.Files) != 2 || one.Number != ps[0].Number {
		t.Fatalf("generate ulang: %+v", one)
	}
	if _, err := os.Stat(filepath.Join(g.OutputDir, "pdf", "Peserta Ke-1 - 001-SEMNAS-XII-2026.pdf")); !os.IsNotExist(err) {
		t.Fatal("file lama masih ada")
	}
	if _, err := os.Stat(filepath.Join(g.OutputDir, "pdf", "Peserta Pertama Diperbaiki - 001-SEMNAS-XII-2026.pdf")); err != nil {
		t.Fatal(err)
	}
	if pdfs, _ = filepath.Glob(filepath.Join(g.OutputDir, "pdf", "*.pdf")); len(pdfs) != 100 {
		t.Fatalf("jumlah pdf berubah: %d", len(pdfs))
	}
	t.Logf("100 sertifikat dalam %.2fs, contoh nomor %s, contoh file %s", g.Seconds, ps[0].Number, filepath.Base(pdfs[0]))
}

func TestUpdateParticipant(t *testing.T) {
	db, err := store.Open(filepath.Join(t.TempDir(), "t.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	a := &App{db: db}
	ev, _ := a.SaveEvent(store.Event{Name: "E"})
	cats, _ := a.ListCategories(ev.ID)
	pemb, _ := a.AddCategory(ev.ID, "Pembicara")
	a.AddParticipant(store.Participant{EventID: ev.ID, CategoryID: cats[0].ID, Name: "Budi Santos",
		Extra: map[string]string{"nama_lengkap": "Budi Santos", "asal_instansi": "UGM"}})
	ps, _ := a.ListParticipants(ev.ID, 0)

	p := ps[0]
	p.Name = "  Budi Santoso, M.Kom. "
	p.CategoryID = pemb
	p.Number = "007/X"
	p.Extra["asal_instansi"] = "UI"
	got, err := a.UpdateParticipant(p)
	if err != nil {
		t.Fatal(err)
	}
	if got.Name != "Budi Santoso, M.Kom." || got.CategoryName != "Pembicara" || got.Number != "007/X" ||
		got.Extra["asal_instansi"] != "UI" || got.Extra["nama_lengkap"] != got.Name {
		t.Fatalf("hasil update salah: %+v", got)
	}
	p.Name = " "
	if _, err := a.UpdateParticipant(p); err == nil {
		t.Fatal("nama kosong seharusnya ditolak")
	}
}

func contains(s []string, v string) bool {
	for _, x := range s {
		if x == v {
			return true
		}
	}
	return false
}
