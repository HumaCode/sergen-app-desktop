package main

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	wr "github.com/wailsapp/wails/v2/pkg/runtime"

	"sergen-app/internal/render"
	"sergen-app/internal/verifysite"
)

type VerifySettings struct {
	BaseURL   string `json:"baseUrl"`   // mis. https://sertifikat-kampus.netlify.app
	Title     string `json:"title"`     // judul halaman
	Org       string `json:"org"`       // nama penyelenggara
	ExportDir string `json:"exportDir"` // folder hasil export terakhir
	Exported  string `json:"exported"`  // waktu export terakhir
	Count     int    `json:"count"`     // jumlah sertifikat di export terakhir
	Pending   int    `json:"pending"`   // sertifikat bernomor yang belum ter-export
}

func (a *App) applyVerifyBase() {
	base := a.db.GetSetting("verify_base_url")
	render.VerifyLink = func(code string) string { return verifysite.Link(base, code) }
}

func (a *App) GetVerifySettings() VerifySettings {
	s := VerifySettings{
		BaseURL: a.db.GetSetting("verify_base_url"), Title: a.db.GetSetting("verify_title"),
		Org: a.db.GetSetting("verify_org"), ExportDir: a.db.GetSetting("verify_export_dir"),
		Exported: a.db.GetSetting("verify_exported"),
	}
	fmt.Sscan(a.db.GetSetting("verify_count"), &s.Count)
	if s.Title == "" {
		s.Title = "Verifikasi Sertifikat"
	}
	if n := len(a.verifyRecords()); n > s.Count {
		s.Pending = n - s.Count
	}
	return s
}

func (a *App) SaveVerifySettings(s VerifySettings) error {
	base := strings.TrimSpace(s.BaseURL)
	if base != "" && !strings.HasPrefix(base, "https://") && !strings.HasPrefix(base, "http://") {
		base = "https://" + base
	}
	for k, v := range map[string]string{"verify_base_url": base, "verify_title": strings.TrimSpace(s.Title),
		"verify_org": strings.TrimSpace(s.Org)} {
		if err := a.db.SetSetting(k, v); err != nil {
			return err
		}
	}
	a.applyVerifyBase()
	return nil
}

// verifyRecords: semua peserta (seluruh event) yang sudah punya kode verifikasi.
func (a *App) verifyRecords() []verifysite.Record {
	var out []verifysite.Record
	evs, _ := a.db.ListEvents()
	for _, ev := range evs {
		ps, _ := a.db.ListParticipants(ev.ID, 0)
		for _, p := range ps {
			if p.VerifyCode == "" || p.Number == "" {
				continue
			}
			out = append(out, verifysite.Record{Code: p.VerifyCode, Name: p.Name, Number: p.Number, Event: ev.Name,
				Category: p.CategoryName, Date: ev.Date, Location: ev.Location})
		}
	}
	return out
}

// ExportVerifySite menulis website verifikasi. pick=true: pilih folder baru.
func (a *App) ExportVerifySite(pick bool) (VerifySettings, error) {
	s := a.GetVerifySettings()
	dir := s.ExportDir
	if pick || dir == "" {
		d, err := wr.OpenDirectoryDialog(a.ctx, wr.OpenDialogOptions{Title: "Pilih folder untuk website verifikasi"})
		if err != nil || d == "" {
			return s, err
		}
		// jangan tulis langsung ke folder berisi file lain: buat subfolder
		if entries, _ := os.ReadDir(d); len(entries) > 0 {
			if _, err := os.Stat(filepath.Join(d, "meta.json")); err != nil {
				d = filepath.Join(d, "verifikasi-sertifikat")
			}
		}
		dir = d
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return s, err
	}
	n, err := verifysite.Export(dir, verifysite.Meta{Title: s.Title, Org: s.Org}, a.verifyRecords())
	if err != nil {
		return s, err
	}
	a.db.SetSetting("verify_export_dir", dir)
	a.db.SetSetting("verify_exported", time.Now().Format("2006-01-02 15:04"))
	a.db.SetSetting("verify_count", fmt.Sprint(n))
	return a.GetVerifySettings(), nil
}
