package importer

import (
	"path/filepath"
	"testing"
)

func TestTemplateRoundTrip(t *testing.T) {
	path := filepath.Join(t.TempDir(), "tpl.xlsx")
	if err := WriteTemplate(path, "Seminar", []string{"Peserta", "Pembicara"}); err != nil {
		t.Fatal(err)
	}
	sh, err := Read(path)
	if err != nil {
		t.Fatal(err)
	}
	want := []string{"No", "Nama Lengkap", "Email", "Kategori", "Asal Instansi", "No HP"}
	for i, h := range want {
		if sh.Headers[i] != h {
			t.Fatalf("header %d = %q", i, sh.Headers[i])
		}
	}
	if len(sh.Rows) != 3 {
		t.Fatalf("baris contoh = %d", len(sh.Rows))
	}
	for _, r := range sh.Rows {
		if !IsTemplateExample(r[1], r[2]) {
			t.Fatalf("baris contoh tidak dikenali: %v", r)
		}
	}
	if sh.Rows[0][5] != "081234567890" {
		t.Fatalf("no HP kehilangan 0 di depan: %q", sh.Rows[0][5])
	}
}
