package main

import (
	"archive/zip"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	wr "github.com/wailsapp/wails/v2/pkg/runtime"

	"sergen-app/internal/secret"
	"sergen-app/internal/store"
)

const backupMagic = "sertifikat-generator-backup"

type BackupInfo struct {
	App          string `json:"app"`
	Version      int    `json:"version"`
	CreatedAt    string `json:"createdAt"`
	DataDir      string `json:"dataDir"`
	Computer     string `json:"computer"`
	Events       int    `json:"events"`
	Participants int    `json:"participants"`
	Templates    int    `json:"templates"`
	Auto         bool   `json:"auto"`
	// diisi saat membaca file
	Path   string   `json:"path"`
	Size   int64    `json:"size"`
	Names  []string `json:"names"` // nama event (maks 6)
}

func (a *App) backupDir() string { return filepath.Join(a.dataDir, "backups") }

func (a *App) currentInfo(auto bool) BackupInfo {
	host, _ := os.Hostname()
	info := BackupInfo{App: backupMagic, Version: 1, CreatedAt: time.Now().Format("2006-01-02 15:04"),
		DataDir: a.dataDir, Computer: host, Auto: auto}
	evs, _ := a.db.ListEvents()
	info.Events = len(evs)
	for i, e := range evs {
		if i < 6 {
			info.Names = append(info.Names, e.Name)
		}
		ps, _ := a.db.ListParticipants(e.ID, 0)
		info.Participants += len(ps)
		ts, _ := a.db.ListTemplates(e.ID)
		info.Templates += len(ts)
	}
	return info
}

// writeBackup membuat file zip: manifest.json, data.db, templates/*, fonts/*.
func (a *App) writeBackup(dst string, auto bool) (BackupInfo, error) {
	info := a.currentInfo(auto)
	tmpDB := filepath.Join(os.TempDir(), fmt.Sprintf("sergen-%d.db", time.Now().UnixNano()))
	defer os.Remove(tmpDB)
	if err := a.db.BackupTo(tmpDB); err != nil {
		return info, fmt.Errorf("gagal menyalin database: %w", err)
	}
	os.MkdirAll(filepath.Dir(dst), 0o755)
	tmpZip := dst + ".part"
	f, err := os.Create(tmpZip)
	if err != nil {
		return info, err
	}
	zw := zip.NewWriter(f)
	addFile := func(name, src string) error {
		in, err := os.Open(src)
		if err != nil {
			return err
		}
		defer in.Close()
		w, err := zw.Create(name)
		if err != nil {
			return err
		}
		_, err = io.Copy(w, in)
		return err
	}
	err = func() error {
		w, err := zw.Create("manifest.json")
		if err != nil {
			return err
		}
		m := info
		m.Names = nil
		if err := json.NewEncoder(w).Encode(m); err != nil {
			return err
		}
		if err := addFile("data.db", tmpDB); err != nil {
			return err
		}
		for _, sub := range []string{"templates", "fonts"} {
			dir := filepath.Join(a.dataDir, sub)
			entries, _ := os.ReadDir(dir)
			for _, e := range entries {
				if !e.IsDir() {
					if err := addFile(sub+"/"+e.Name(), filepath.Join(dir, e.Name())); err != nil {
						return err
					}
				}
			}
		}
		return nil
	}()
	if cerr := zw.Close(); err == nil {
		err = cerr
	}
	if cerr := f.Close(); err == nil {
		err = cerr
	}
	if err != nil {
		os.Remove(tmpZip)
		return info, err
	}
	os.Remove(dst)
	if err := os.Rename(tmpZip, dst); err != nil {
		return info, err
	}
	if st, err := os.Stat(dst); err == nil {
		info.Size = st.Size()
	}
	info.Path = dst
	return info, nil
}

// CreateBackup menyimpan backup ke lokasi pilihan user.
func (a *App) CreateBackup() (*BackupInfo, error) {
	path, err := wr.SaveFileDialog(a.ctx, wr.SaveDialogOptions{
		Title:           "Simpan backup",
		DefaultFilename: "Backup Sertifikat " + time.Now().Format("2006-01-02 1504") + ".zip",
		Filters:         []wr.FileFilter{{DisplayName: "Backup (*.zip)", Pattern: "*.zip"}},
	})
	if err != nil || path == "" {
		return nil, err
	}
	if !strings.EqualFold(filepath.Ext(path), ".zip") {
		path += ".zip"
	}
	info, err := a.writeBackup(path, false)
	if err != nil {
		return nil, err
	}
	return &info, nil
}

// AutoBackup: maksimal sekali sehari, simpan 7 terakhir.
func (a *App) AutoBackup() {
	if a.db == nil {
		return
	}
	dir := a.backupDir()
	name := "otomatis-" + time.Now().Format("2006-01-02") + ".zip"
	if _, err := os.Stat(filepath.Join(dir, name)); err == nil {
		return
	}
	if evs, _ := a.db.ListEvents(); len(evs) == 0 {
		return
	}
	if _, err := a.writeBackup(filepath.Join(dir, name), true); err != nil {
		return
	}
	a.pruneBackups("otomatis-", 7)
}

func (a *App) pruneBackups(prefix string, keep int) {
	entries, _ := os.ReadDir(a.backupDir())
	var names []string
	for _, e := range entries {
		if strings.HasPrefix(e.Name(), prefix) && strings.HasSuffix(e.Name(), ".zip") {
			names = append(names, e.Name())
		}
	}
	sort.Sort(sort.Reverse(sort.StringSlice(names)))
	for i := keep; i < len(names); i++ {
		os.Remove(filepath.Join(a.backupDir(), names[i]))
	}
}

func readManifest(path string) (BackupInfo, error) {
	var info BackupInfo
	zr, err := zip.OpenReader(path)
	if err != nil {
		return info, fmt.Errorf("file bukan backup yang valid (zip rusak)")
	}
	defer zr.Close()
	hasDB := false
	for _, f := range zr.File {
		switch f.Name {
		case "manifest.json":
			r, err := f.Open()
			if err != nil {
				return info, err
			}
			err = json.NewDecoder(r).Decode(&info)
			r.Close()
			if err != nil {
				return info, fmt.Errorf("manifest backup rusak")
			}
		case "data.db":
			hasDB = true
		}
	}
	if info.App != backupMagic || !hasDB {
		return info, fmt.Errorf("file ini bukan backup Sertifikat Generator")
	}
	if st, err := os.Stat(path); err == nil {
		info.Size = st.Size()
	}
	info.Path = path
	return info, nil
}

// ListBackups: backup otomatis & cadangan sebelum restore yang ada di folder data.
func (a *App) ListBackups() []BackupInfo {
	out := []BackupInfo{}
	entries, _ := os.ReadDir(a.backupDir())
	for _, e := range entries {
		if strings.HasSuffix(e.Name(), ".zip") {
			if info, err := readManifest(filepath.Join(a.backupDir(), e.Name())); err == nil {
				out = append(out, info)
			}
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i].CreatedAt > out[j].CreatedAt })
	return out
}

func (a *App) OpenBackupFolder() error {
	os.MkdirAll(a.backupDir(), 0o755)
	return a.OpenFolder(a.backupDir())
}

// PickBackup memilih file backup dan membaca ringkasannya (belum me-restore).
func (a *App) PickBackup() (*BackupInfo, error) {
	path, err := wr.OpenFileDialog(a.ctx, wr.OpenDialogOptions{
		Title:   "Pilih file backup",
		Filters: []wr.FileFilter{{DisplayName: "Backup (*.zip)", Pattern: "*.zip"}},
	})
	if err != nil || path == "" {
		return nil, err
	}
	info, err := readManifest(path)
	if err != nil {
		return nil, err
	}
	return &info, nil
}

type RestoreResult struct {
	SafetyBackup string `json:"safetyBackup"` // backup data lama sebelum ditimpa
	SMTPReset    bool   `json:"smtpReset"`    // password email perlu diisi ulang
}

// RestoreBackup mengganti SELURUH data dengan isi backup. Data lama dibackup dulu otomatis.
func (a *App) RestoreBackup(path string) (RestoreResult, error) {
	var res RestoreResult
	info, err := readManifest(path)
	if err != nil {
		return res, err
	}
	// 1. cadangkan data sekarang
	safety := filepath.Join(a.backupDir(), "sebelum-restore-"+time.Now().Format("2006-01-02-150405")+".zip")
	if _, err := a.writeBackup(safety, true); err != nil {
		return res, fmt.Errorf("gagal mencadangkan data lama, restore dibatalkan: %w", err)
	}
	res.SafetyBackup = safety
	a.pruneBackups("sebelum-restore-", 5)

	// 2. ekstrak ke folder sementara dulu (agar data lama aman jika zip rusak)
	stage, err := os.MkdirTemp(a.dataDir, "restore-")
	if err != nil {
		return res, err
	}
	defer os.RemoveAll(stage)
	if err := unzipTo(path, stage); err != nil {
		return res, fmt.Errorf("gagal membaca backup: %w", err)
	}
	chk, err := store.Open(filepath.Join(stage, "data.db"))
	if err != nil {
		return res, fmt.Errorf("database di backup rusak: %w", err)
	}
	chk.Close()

	// 3. ganti data
	a.db.Close()
	reopen := func() error {
		db, err := store.Open(filepath.Join(a.dataDir, "data.db"))
		if err == nil {
			a.db = db
		}
		return err
	}
	dbPath := filepath.Join(a.dataDir, "data.db")
	os.Remove(dbPath + "-wal")
	os.Remove(dbPath + "-shm")
	if err := copyFile(filepath.Join(stage, "data.db"), dbPath); err != nil {
		reopen()
		return res, err
	}
	for _, sub := range []string{"templates", "fonts"} {
		src := filepath.Join(stage, sub)
		entries, _ := os.ReadDir(src)
		os.MkdirAll(filepath.Join(a.dataDir, sub), 0o755)
		for _, e := range entries {
			if !e.IsDir() {
				copyFile(filepath.Join(src, e.Name()), filepath.Join(a.dataDir, sub, e.Name()))
			}
		}
	}
	if err := reopen(); err != nil {
		return res, err
	}

	// 4. sesuaikan path jika dari komputer / user lain
	if err := a.db.RebasePaths(info.DataDir, a.dataDir); err != nil {
		return res, err
	}
	// password SMTP terenkripsi DPAPI hanya bisa dibuka di komputer asal
	if enc := a.db.GetSetting("smtp_pass"); enc != "" {
		if _, err := secret.Decrypt(enc); err != nil {
			a.db.SetSetting("smtp_pass", "")
			res.SMTPReset = true
		}
	}
	return res, nil
}

func unzipTo(zipPath, dir string) error {
	zr, err := zip.OpenReader(zipPath)
	if err != nil {
		return err
	}
	defer zr.Close()
	for _, f := range zr.File {
		name := filepath.FromSlash(f.Name)
		// hanya file yang dikenal, cegah path traversal
		if f.Name != "manifest.json" && f.Name != "data.db" &&
			!(strings.HasPrefix(f.Name, "templates/") || strings.HasPrefix(f.Name, "fonts/")) ||
			strings.Contains(f.Name, "..") || f.FileInfo().IsDir() {
			continue
		}
		dst := filepath.Join(dir, name)
		os.MkdirAll(filepath.Dir(dst), 0o755)
		r, err := f.Open()
		if err != nil {
			return err
		}
		w, err := os.Create(dst)
		if err != nil {
			r.Close()
			return err
		}
		_, err = io.Copy(w, r)
		r.Close()
		w.Close()
		if err != nil {
			return err
		}
	}
	return nil
}
