package verifysite

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestExport(t *testing.T) {
	dir := t.TempDir()
	os.MkdirAll(filepath.Join(dir, "c"), 0o755)
	os.WriteFile(filepath.Join(dir, "c", "lama.json"), []byte("{}"), 0o644)

	n, err := Export(dir, Meta{Title: "Verifikasi"}, []Record{
		{Code: "K7QX-M2PA", Name: "Budi", Number: "001/X/2026", Event: "Ngobar"},
		{Code: "", Name: "Tanpa kode"},
	})
	if err != nil || n != 1 {
		t.Fatalf("n=%d err=%v", n, err)
	}
	if _, err := os.Stat(filepath.Join(dir, "c", "lama.json")); err == nil {
		t.Fatal("data lama harus dihapus")
	}
	// hash sama walau ditulis tanpa strip / huruf kecil
	if Hash("k7qx m2pa") != Hash("K7QX-M2PA") {
		t.Fatal("normalisasi tidak konsisten")
	}
	b, err := os.ReadFile(filepath.Join(dir, "c", Hash("K7QXM2PA")+".json"))
	if err != nil {
		t.Fatal(err)
	}
	var r Record
	json.Unmarshal(b, &r)
	if r.Name != "Budi" || strings.Contains(string(b), "K7QX") {
		t.Fatalf("isi: %s", b)
	}
	if Link("https://x.netlify.app", "AB12-CD34") != "https://x.netlify.app/?c=AB12-CD34" {
		t.Fatal(Link("https://x.netlify.app", "AB12-CD34"))
	}
}
