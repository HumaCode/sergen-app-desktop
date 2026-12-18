package render

import (
	"image"
	"image/color"
	"os"
	"path/filepath"
	"testing"
	"time"

	"sergen-app/internal/store"
)

func TestFormatNumber(t *testing.T) {
	ev := store.Event{Code: "SEMNAS"}
	got := FormatNumber("{seq:3}/{code}/{roman_month}/{year}", ev, 7, time.Date(2026, 12, 11, 0, 0, 0, 0, time.Local))
	if got != "007/SEMNAS/XII/2026" {
		t.Fatalf("got %q", got)
	}
	// kode event kosong: pemisah ikut hilang
	now := time.Date(2026, 12, 11, 0, 0, 0, 0, time.Local)
	for f, want := range map[string]string{
		"{code}-{year}-{seq:4}":               "2026-0010",
		"{seq:3}/{code}/{roman_month}/{year}": "010/XII/2026",
		"{seq:3}/{code}":                      "010",
	} {
		if got := FormatNumber(f, store.Event{}, 10, now); got != want {
			t.Errorf("%s: got %q want %q", f, got, want)
		}
	}
}

func TestRenderAndPDF(t *testing.T) {
	dir := t.TempDir()
	bgPath := filepath.Join(dir, "bg.png")
	bg := image.NewRGBA(image.Rect(0, 0, 2000, 1414))
	for i := range bg.Pix {
		bg.Pix[i] = 255
	}
	bg.Set(0, 0, color.Black)
	if err := SavePNG(bg, bgPath); err != nil {
		t.Fatal(err)
	}
	tpl := store.Template{ImagePath: bgPath, Width: 2000, Height: 1414, Fields: []store.Field{
		{Text: "{{nama}}", X: 1000, Y: 700, FontSize: 120, Color: "#112233", Align: "center", MaxWidth: 600},
		{Text: "No: {{nomor}} {{instansi}}", X: 100, Y: 300, FontSize: 40, Align: "left"},
	}}
	p := store.Participant{Name: "Prof. Dr. Ir. Muhammad Abdurrahman Wahid, M.Kom.", Number: "001/X", Extra: map[string]string{"instansi": "UGM"}}
	img, err := Render(tpl, Vars(store.Event{Name: "Seminar"}, p))
	if err != nil {
		t.Fatal(err)
	}
	jpg, err := EncodeJPEG(img)
	if err != nil {
		t.Fatal(err)
	}
	pdf := NewPDF()
	pdf.AddPage(jpg, 2000, 1414)
	pdf.AddPage(jpg, 2000, 1414)
	out := filepath.Join(dir, "a.pdf")
	if err := pdf.Save(out); err != nil {
		t.Fatal(err)
	}
	if st, _ := os.Stat(out); st.Size() < 1000 {
		t.Fatal("pdf terlalu kecil")
	}
}
