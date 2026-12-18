// Package verifysite membuat website verifikasi statis (tanpa server/database).
// Setiap sertifikat disimpan sebagai c/<sha256(kode)>.json, sehingga data hanya bisa dibuka
// oleh orang yang memegang kode verifikasinya (tidak bisa didaftar/di-scrape).
package verifysite

import (
	"crypto/sha256"
	_ "embed"
	"encoding/hex"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"time"
)

//go:embed site/index.html
var indexHTML []byte

type Record struct {
	Code     string `json:"-"`
	Name     string `json:"name"`
	Number   string `json:"number"`
	Event    string `json:"event"`
	Category string `json:"category"`
	Date     string `json:"date"`
	Location string `json:"location"`
}

type Meta struct {
	Title   string `json:"title"`
	Org     string `json:"org"`
	Updated string `json:"updated"`
	Count   int    `json:"count"`
}

// Normalize: huruf besar, hanya A-Z0-9 (sama dengan di index.html).
func Normalize(code string) string {
	var b strings.Builder
	for _, r := range strings.ToUpper(code) {
		if (r >= 'A' && r <= 'Z') || (r >= '0' && r <= '9') {
			b.WriteRune(r)
		}
	}
	return b.String()
}

func Hash(code string) string {
	h := sha256.Sum256([]byte(Normalize(code)))
	return hex.EncodeToString(h[:])
}

// Link membuat URL verifikasi untuk satu kode.
func Link(base, code string) string {
	base = strings.TrimSpace(base)
	if base == "" || code == "" {
		return code
	}
	if !strings.HasSuffix(base, "/") && !strings.HasSuffix(base, ".html") {
		base += "/"
	}
	return base + "?c=" + code
}

// Export menulis website ke dir. Folder c/ dibersihkan agar data lama/terhapus ikut hilang.
func Export(dir string, meta Meta, recs []Record) (int, error) {
	cdir := filepath.Join(dir, "c")
	if err := os.RemoveAll(cdir); err != nil {
		return 0, err
	}
	if err := os.MkdirAll(cdir, 0o755); err != nil {
		return 0, err
	}
	n := 0
	for _, r := range recs {
		if Normalize(r.Code) == "" {
			continue
		}
		b, _ := json.Marshal(r)
		if err := os.WriteFile(filepath.Join(cdir, Hash(r.Code)+".json"), b, 0o644); err != nil {
			return n, err
		}
		n++
	}
	meta.Count = n
	if meta.Updated == "" {
		meta.Updated = time.Now().Format("02-01-2006 15:04")
	}
	mb, _ := json.MarshalIndent(meta, "", "  ")
	files := map[string][]byte{
		"index.html": indexHTML,
		"meta.json":  mb,
		".nojekyll":  {},
		"README.txt": []byte("Website verifikasi sertifikat.\r\nUnggah SELURUH isi folder ini ke hosting (Netlify Drop, GitHub Pages, atau public_html di cPanel).\r\nSetiap ada sertifikat baru, export ulang lalu unggah ulang folder ini.\r\n"),
	}
	for name, data := range files {
		if err := os.WriteFile(filepath.Join(dir, name), data, 0o644); err != nil {
			return n, err
		}
	}
	return n, nil
}
