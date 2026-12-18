package main

import (
	"archive/zip"
	"context"
	"encoding/base64"
	"fmt"
	"image"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"sort"
	"strings"
	"sync"
	"time"

	wr "github.com/wailsapp/wails/v2/pkg/runtime"

	"sergen-app/internal/importer"
	"sergen-app/internal/render"
	"sergen-app/internal/store"
)

type App struct {
	emit    func(p Progress) // diganti di test
	ctx     context.Context
	db      *store.Store
	dataDir string
}

func NewApp() *App {
	a := &App{}
	a.emit = func(p Progress) { wr.EventsEmit(a.ctx, "generate:progress", p) }
	return a
}

func (a *App) startup(ctx context.Context) {
	a.ctx = ctx
	base, err := os.UserConfigDir()
	if err != nil {
		base = "."
	}
	a.dataDir = filepath.Join(base, "SertifikatGenerator")
	for _, d := range []string{"templates", "fonts"} {
		_ = os.MkdirAll(filepath.Join(a.dataDir, d), 0o755)
	}
	db, err := store.Open(filepath.Join(a.dataDir, "data.db"))
	if err != nil {
		wr.MessageDialog(ctx, wr.MessageDialogOptions{Type: wr.ErrorDialog, Title: "Database", Message: err.Error()})
		return
	}
	a.db = db
	a.applyVerifyBase()
	go a.AutoBackup()
}

func (a *App) shutdown(ctx context.Context) {
	if a.db != nil {
		a.db.Close()
	}
}

// ================= Event & kategori =================

func (a *App) ListEvents() ([]store.Event, error)           { return a.db.ListEvents() }
func (a *App) SaveEvent(e store.Event) (store.Event, error) { return a.db.SaveEvent(e) }
func (a *App) DeleteEvent(id int64) error                   { return a.db.DeleteEvent(id) }
func (a *App) ListCategories(eventID int64) ([]store.Category, error) {
	return a.db.ListCategories(eventID)
}
func (a *App) AddCategory(eventID int64, name string) (int64, error) {
	return a.db.EnsureCategory(eventID, name)
}
func (a *App) RenameCategory(id int64, name string) error { return a.db.RenameCategory(id, name) }
func (a *App) DeleteCategory(id int64) error              { return a.db.DeleteCategory(id) }

// PreviewNumber menampilkan contoh nomor sertifikat dari format.
func (a *App) PreviewNumber(e store.Event) string {
	seq := e.NextSeq
	if seq < 1 {
		seq = 1
	}
	return render.FormatNumber(e.NumberFormat, e, seq, time.Now())
}

func (a *App) ResetNumbers(eventID int64) error { return a.db.ResetNumbers(eventID) }

// Renumber menulis ulang semua nomor sertifikat event dengan format saat ini,
// urut dari 1 sesuai urutan peserta. Kode verifikasi tetap sama.
func (a *App) Renumber(eventID int64) (int, error) {
	ev, err := a.db.GetEvent(eventID)
	if err != nil {
		return 0, err
	}
	if err := a.db.ResetNumbers(eventID); err != nil {
		return 0, err
	}
	ps, err := a.db.ListParticipants(eventID, 0)
	if err != nil {
		return 0, err
	}
	ev.NextSeq = 1
	now := time.Now()
	err = a.db.AssignNumbers(eventID, ps, func(seq int) string {
		return render.FormatNumber(ev.NumberFormat, ev, seq, now)
	})
	return len(ps), err
}

type EventStats struct {
	Participants int `json:"participants"`
	Categories   int `json:"categories"`
	Templates    int `json:"templates"`
	Numbered     int `json:"numbered"` // peserta yang sudah punya nomor (sudah pernah di-generate)
	Emailed      int `json:"emailed"`  // email sertifikat terkirim
}

func (a *App) GetEventStats(eventID int64) (EventStats, error) {
	var s EventStats
	cats, err := a.db.ListCategories(eventID)
	if err != nil {
		return s, err
	}
	s.Categories = len(cats)
	ps, err := a.db.ListParticipants(eventID, 0)
	if err != nil {
		return s, err
	}
	s.Participants = len(ps)
	for _, p := range ps {
		if p.Number != "" {
			s.Numbered++
		}
		if p.EmailStatus == "sent" {
			s.Emailed++
		}
	}
	tpls, err := a.db.ListTemplates(eventID)
	s.Templates = len(tpls)
	return s, err
}

// ================= Peserta =================

func (a *App) ListParticipants(eventID, categoryID int64) ([]store.Participant, error) {
	return a.db.ListParticipants(eventID, categoryID)
}
func (a *App) AddParticipant(p store.Participant) error {
	if strings.TrimSpace(p.Name) == "" {
		return fmt.Errorf("nama wajib diisi")
	}
	if p.Extra == nil {
		p.Extra = map[string]string{}
	}
	return a.db.InsertParticipants([]store.Participant{p})
}
func (a *App) UpdateParticipant(p store.Participant) (store.Participant, error) {
	p.Name = strings.TrimSpace(p.Name)
	p.Email = strings.TrimSpace(p.Email)
	p.Number = strings.TrimSpace(p.Number)
	if p.Name == "" {
		return p, fmt.Errorf("nama tidak boleh kosong")
	}
	if p.CategoryID == 0 {
		return p, fmt.Errorf("pilih kategori")
	}
	// jaga kolom {{nama}}/{{email}} dari Excel tetap sinkron dengan data utama
	for _, k := range []string{"nama", "nama_lengkap", "nama_peserta", "name"} {
		if _, ok := p.Extra[k]; ok {
			p.Extra[k] = p.Name
		}
	}
	if _, ok := p.Extra["email"]; ok {
		p.Extra["email"] = p.Email
	}
	if err := a.db.UpdateParticipant(p); err != nil {
		return p, err
	}
	return a.db.GetParticipant(p.ID)
}
func (a *App) DeleteParticipant(id int64) error          { return a.db.DeleteParticipant(id) }
func (a *App) DeleteAllParticipants(eventID int64) error { return a.db.DeleteAllParticipants(eventID) }

func (a *App) PickExcelFile() (string, error) {
	return wr.OpenFileDialog(a.ctx, wr.OpenDialogOptions{
		Title:   "Pilih file daftar peserta",
		Filters: []wr.FileFilter{{DisplayName: "Excel / CSV (*.xlsx;*.xlsm;*.csv)", Pattern: "*.xlsx;*.xlsm;*.csv"}},
	})
}

func (a *App) ReadExcel(path string) (importer.Sheet, error) { return importer.Read(path) }

// SaveImportTemplate menyimpan file Excel contoh format import peserta.
// Mengembalikan path file, atau "" jika user membatalkan.
func (a *App) SaveImportTemplate(eventID int64) (string, error) {
	ev, err := a.db.GetEvent(eventID)
	if err != nil {
		return "", err
	}
	cats, err := a.db.ListCategories(eventID)
	if err != nil {
		return "", err
	}
	names := make([]string, 0, len(cats))
	for _, c := range cats {
		names = append(names, c.Name)
	}
	if len(names) == 1 { // beri contoh kategori lain agar fungsi kolom terlihat
		names = append(names, "Pembicara", "Panitia")
	}
	path, err := wr.SaveFileDialog(a.ctx, wr.SaveDialogOptions{
		Title:           "Simpan template Excel peserta",
		DefaultFilename: safeName("Template Peserta - "+ev.Name) + ".xlsx",
		Filters:         []wr.FileFilter{{DisplayName: "Excel (*.xlsx)", Pattern: "*.xlsx"}},
	})
	if err != nil || path == "" {
		return "", err
	}
	if !strings.EqualFold(filepath.Ext(path), ".xlsx") {
		path += ".xlsx"
	}
	if err := importer.WriteTemplate(path, ev.Name, names); err != nil {
		return "", fmt.Errorf("gagal membuat template: %w (file sedang dibuka di Excel?)", err)
	}
	return path, nil
}

// OpenFile membuka file dengan aplikasi bawaan Windows (mis. Excel).
func (a *App) OpenFile(path string) error {
	return exec.Command("cmd", "/c", "start", "", path).Start()
}

type ImportMapping struct {
	Path              string `json:"path"`
	EventID           int64  `json:"eventId"`
	NameCol           int    `json:"nameCol"`
	EmailCol          int    `json:"emailCol"`    // -1 = tidak ada
	CategoryCol       int    `json:"categoryCol"` // -1 = pakai DefaultCategoryID
	NumberCol         int    `json:"numberCol"`   // -1 = nomor dibuat otomatis
	DefaultCategoryID int64  `json:"defaultCategoryId"`
	SkipDuplicates    bool   `json:"skipDuplicates"`
}

type ImportResult struct {
	Imported   int      `json:"imported"`
	Skipped    int      `json:"skipped"`
	Duplicates []string `json:"duplicates"`
}

func (a *App) ImportExcel(m ImportMapping) (ImportResult, error) {
	res := ImportResult{Duplicates: []string{}}
	sh, err := importer.Read(m.Path)
	if err != nil {
		return res, err
	}
	if m.NameCol < 0 || m.NameCol >= len(sh.Headers) {
		return res, fmt.Errorf("kolom nama belum dipilih")
	}
	existing := map[string]bool{}
	if m.SkipDuplicates {
		old, _ := a.db.ListParticipants(m.EventID, 0)
		for _, p := range old {
			existing[strings.ToLower(p.Name)+"|"+fmt.Sprint(p.CategoryID)] = true
		}
	}
	col := func(row []string, i int) string {
		if i >= 0 && i < len(row) {
			return row[i]
		}
		return ""
	}
	var ps []store.Participant
	for _, row := range sh.Rows {
		name := col(row, m.NameCol)
		if name == "" || importer.IsTemplateExample(name, col(row, m.EmailCol)) {
			res.Skipped++
			continue
		}
		catID := m.DefaultCategoryID
		if c := col(row, m.CategoryCol); c != "" {
			if catID, err = a.db.EnsureCategory(m.EventID, c); err != nil {
				return res, err
			}
		}
		if catID == 0 {
			return res, fmt.Errorf("pilih kategori default")
		}
		key := strings.ToLower(name) + "|" + fmt.Sprint(catID)
		if m.SkipDuplicates && existing[key] {
			res.Duplicates = append(res.Duplicates, name)
			res.Skipped++
			continue
		}
		existing[key] = true
		extra := map[string]string{}
		for i, h := range sh.Headers {
			if k := importer.Key(h); k != "" {
				extra[k] = col(row, i)
			}
		}
		ps = append(ps, store.Participant{
			EventID: m.EventID, CategoryID: catID, Name: name,
			Email: col(row, m.EmailCol), Number: col(row, m.NumberCol), Extra: extra,
		})
	}
	if err := a.db.InsertParticipants(ps); err != nil {
		return res, err
	}
	res.Imported = len(ps)
	return res, nil
}

// ================= Template =================

func (a *App) ListTemplates(eventID int64) ([]store.Template, error) {
	return a.db.ListTemplates(eventID)
}
func (a *App) GetTemplate(id int64) (store.Template, error) { return a.db.GetTemplate(id) }
func (a *App) SaveTemplate(t store.Template) (store.Template, error) {
	return a.db.SaveTemplate(t)
}
func (a *App) DeleteTemplate(id int64) error { return a.db.DeleteTemplate(id) }

// UploadTemplate meminta user memilih gambar desain lalu membuat template baru.
func (a *App) UploadTemplate(eventID, categoryID int64) (*store.Template, error) {
	path, err := wr.OpenFileDialog(a.ctx, wr.OpenDialogOptions{
		Title:   "Pilih desain sertifikat (export PNG/JPG dari Canva)",
		Filters: []wr.FileFilter{{DisplayName: "Gambar (*.png;*.jpg;*.jpeg)", Pattern: "*.png;*.jpg;*.jpeg"}},
	})
	if err != nil || path == "" {
		return nil, err
	}
	return a.UploadTemplateFromPath(eventID, categoryID, path)
}

// UploadTemplateFromPath dipakai untuk file yang di-drag & drop ke jendela.
func (a *App) UploadTemplateFromPath(eventID, categoryID int64, path string) (*store.Template, error) {
	switch strings.ToLower(filepath.Ext(path)) {
	case ".png", ".jpg", ".jpeg":
	default:
		return nil, fmt.Errorf("desain harus berupa PNG atau JPG")
	}
	f, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	cfg, _, err := image.DecodeConfig(f)
	f.Close()
	if err != nil {
		return nil, fmt.Errorf("format gambar tidak dikenali: %w", err)
	}
	dst := filepath.Join(a.dataDir, "templates", fmt.Sprintf("%d_%d%s", eventID, time.Now().UnixNano(), strings.ToLower(filepath.Ext(path))))
	if err := copyFile(path, dst); err != nil {
		return nil, err
	}
	w, h := float64(cfg.Width), float64(cfg.Height)
	t := store.Template{
		EventID: eventID, CategoryID: categoryID,
		Name:      strings.TrimSuffix(filepath.Base(path), filepath.Ext(path)),
		ImagePath: dst, Width: cfg.Width, Height: cfg.Height,
		Fields: []store.Field{
			{ID: "nama", Text: "{{nama}}", X: w / 2, Y: h * 0.5, FontSize: h * 0.07, Font: render.DefaultFont, Color: "#1a1a1a", Align: "center", MaxWidth: w * 0.75},
			{ID: "nomor", Text: "No: {{nomor}}", X: w / 2, Y: h * 0.25, FontSize: h * 0.025, Font: render.DefaultFont, Color: "#333333", Align: "center"},
		},
	}
	saved, err := a.db.SaveTemplate(t)
	return &saved, err
}

func (a *App) ImageDataURL(path string) (string, error) {
	b, err := os.ReadFile(path)
	if err != nil {
		return "", err
	}
	mime := "image/png"
	if e := strings.ToLower(filepath.Ext(path)); e == ".jpg" || e == ".jpeg" {
		mime = "image/jpeg"
	}
	return "data:" + mime + ";base64," + base64.StdEncoding.EncodeToString(b), nil
}

// Variables: daftar variabel yang bisa dipakai di template untuk event ini.
func (a *App) Variables(eventID int64) []string {
	vars := []string{"nama", "nomor", "kode_verifikasi", "link_verifikasi", "kategori", "email", "event", "kode_event", "tanggal", "lokasi"}
	extra, _ := a.db.ExtraKeys(eventID)
	sort.Strings(extra)
	seen := map[string]bool{}
	for _, v := range vars {
		seen[v] = true
	}
	for _, k := range extra {
		if !seen[k] {
			vars = append(vars, k)
		}
	}
	return vars
}

// ================= Font =================

type FontInfo struct {
	Name string `json:"name"`
	Path string `json:"path"`
	File string `json:"file"`
}

func (a *App) ListFonts() []FontInfo {
	var out []FontInfo
	seen := map[string]bool{}
	add := func(dir string) {
		entries, _ := os.ReadDir(dir)
		for _, e := range entries {
			n := e.Name()
			if !strings.EqualFold(filepath.Ext(n), ".ttf") || seen[strings.ToLower(n)] {
				continue
			}
			seen[strings.ToLower(n)] = true
			p := filepath.Join(dir, n)
			name := render.FontName(p)
			if name == "" {
				name = strings.TrimSuffix(n, filepath.Ext(n))
			}
			out = append(out, FontInfo{Name: name, Path: p, File: n})
		}
	}
	add(filepath.Join(a.dataDir, "fonts"))
	add(filepath.Join(os.Getenv("WINDIR"), "Fonts"))
	if la := os.Getenv("LOCALAPPDATA"); la != "" {
		add(filepath.Join(la, "Microsoft", "Windows", "Fonts"))
	}
	sort.Slice(out, func(i, j int) bool { return strings.ToLower(out[i].Name) < strings.ToLower(out[j].Name) })
	return out
}

// AddFont menyalin file .ttf (mis. font yang dipakai di Canva) ke folder aplikasi.
func (a *App) AddFont() (*FontInfo, error) {
	path, err := wr.OpenFileDialog(a.ctx, wr.OpenDialogOptions{
		Title:   "Pilih file font",
		Filters: []wr.FileFilter{{DisplayName: "TrueType Font (*.ttf)", Pattern: "*.ttf"}},
	})
	if err != nil || path == "" {
		return nil, err
	}
	if !render.ValidFont(path) {
		return nil, fmt.Errorf("font tidak bisa dipakai, gunakan file .ttf")
	}
	dst := filepath.Join(a.dataDir, "fonts", filepath.Base(path))
	if err := copyFile(path, dst); err != nil {
		return nil, err
	}
	return &FontInfo{Name: strings.TrimSuffix(filepath.Base(path), filepath.Ext(path)), Path: dst}, nil
}

// FontDataURL dipakai editor agar tampilan font di layar sama dengan hasil akhir.
func (a *App) FontDataURL(path string) (string, error) {
	b, err := os.ReadFile(path)
	if err != nil {
		return "", err
	}
	return "data:font/ttf;base64," + base64.StdEncoding.EncodeToString(b), nil
}

// ================= Preview & generate =================

func (a *App) participantForPreview(eventID int64, categoryID int64, participantID int64) (store.Participant, error) {
	if participantID != 0 {
		return a.db.GetParticipant(participantID)
	}
	ps, err := a.db.ListParticipants(eventID, categoryID)
	if err != nil {
		return store.Participant{}, err
	}
	if len(ps) == 0 {
		return store.Participant{Name: "Nama Peserta Contoh", CategoryName: "Peserta", Extra: map[string]string{}}, nil
	}
	// pakai nama terpanjang supaya kelihatan apakah muat
	best := ps[0]
	for _, p := range ps {
		if len([]rune(p.Name)) > len([]rune(best.Name)) {
			best = p
		}
	}
	return best, nil
}

// Preview merender sertifikat untuk satu peserta (participantID 0 = nama terpanjang).
// Template dikirim langsung dari editor sehingga perubahan yang belum disimpan ikut terlihat.
func (a *App) Preview(t store.Template, participantID int64) (string, error) {
	ev, err := a.db.GetEvent(t.EventID)
	if err != nil {
		return "", err
	}
	p, err := a.participantForPreview(t.EventID, t.CategoryID, participantID)
	if err != nil {
		return "", err
	}
	if p.Number == "" {
		p.Number = render.FormatNumber(ev.NumberFormat, ev, ev.NextSeq, time.Now())
	}
	if p.VerifyCode == "" {
		p.VerifyCode = "CONT-OH23" // contoh; kode asli dibuat saat generate
	}
	img, err := render.Render(t, render.Vars(ev, p))
	if err != nil {
		return "", err
	}
	b, err := render.EncodeJPEG(img)
	if err != nil {
		return "", err
	}
	return "data:image/jpeg;base64," + base64.StdEncoding.EncodeToString(b), nil
}

func (a *App) PickOutputDir() (string, error) {
	return wr.OpenDirectoryDialog(a.ctx, wr.OpenDialogOptions{Title: "Pilih folder hasil sertifikat"})
}

type GenerateOptions struct {
	EventID     int64   `json:"eventId"`
	CategoryIDs []int64 `json:"categoryIds"` // kosong = semua
	PNG         bool    `json:"png"`
	PDF         bool    `json:"pdf"`
	MergedPDF   bool    `json:"mergedPdf"`
	Zip         bool    `json:"zip"`
	OutputDir   string  `json:"outputDir"`
}

type GenerateResult struct {
	OutputDir string   `json:"outputDir"`
	Count     int      `json:"count"`
	Errors    []string `json:"errors"`
	Seconds   float64  `json:"seconds"`
}

type Progress struct {
	Done  int    `json:"done"`
	Total int    `json:"total"`
	Name  string `json:"name"`
}

var badFileChars = regexp.MustCompile(`[\\/:*?"<>|]+`)

func safeName(s string) string {
	s = strings.TrimSpace(badFileChars.ReplaceAllString(s, "-"))
	if r := []rune(s); len(r) > 150 {
		s = string(r[:150])
	}
	// Windows tidak mengizinkan nama file diakhiri titik/spasi
	return strings.TrimRight(s, ". ")
}

func (a *App) Generate(o GenerateOptions) (GenerateResult, error) {
	start := time.Now()
	res := GenerateResult{Errors: []string{}}
	if !o.PNG && !o.PDF && !o.MergedPDF {
		return res, fmt.Errorf("pilih minimal satu format output")
	}
	if o.OutputDir == "" {
		return res, fmt.Errorf("pilih folder output")
	}
	ev, err := a.db.GetEvent(o.EventID)
	if err != nil {
		return res, err
	}
	all, err := a.db.ListParticipants(o.EventID, 0)
	if err != nil {
		return res, err
	}
	want := map[int64]bool{}
	for _, c := range o.CategoryIDs {
		want[c] = true
	}
	var ps []store.Participant
	for _, p := range all {
		if len(want) == 0 || want[p.CategoryID] {
			ps = append(ps, p)
		}
	}
	if len(ps) == 0 {
		return res, fmt.Errorf("tidak ada peserta pada kategori yang dipilih")
	}

	tplFor, err := a.templatePicker(o.EventID)
	if err != nil {
		return res, err
	}
	for _, p := range ps {
		if _, ok := tplFor(p.CategoryID); !ok {
			return res, fmt.Errorf("kategori %q belum punya template", p.CategoryName)
		}
	}

	now := time.Now()
	if err := a.db.AssignNumbers(o.EventID, ps, func(seq int) string {
		return render.FormatNumber(ev.NumberFormat, ev, seq, now)
	}); err != nil {
		return res, err
	}

	outDir := filepath.Join(o.OutputDir, safeName(fmt.Sprintf("%s_%s", firstNonEmpty(ev.Code, ev.Name), now.Format("20060102_150405"))))
	pngDir, pdfDir := filepath.Join(outDir, "png"), filepath.Join(outDir, "pdf")
	if o.PNG {
		os.MkdirAll(pngDir, 0o755)
	}
	if o.PDF {
		os.MkdirAll(pdfDir, 0o755)
	}
	os.MkdirAll(outDir, 0o755)
	res.OutputDir = outDir

	type job struct {
		i int
		p store.Participant
	}
	jpgs := make([][]byte, len(ps)) // untuk PDF gabungan
	sizes := make([][2]int, len(ps))
	jobs := make(chan job)
	var mu sync.Mutex
	done := 0
	var wg sync.WaitGroup
	usedNames := map[string]int{}
	bases := map[int64]string{}
	fileBase := func(p store.Participant) string {
		mu.Lock()
		defer mu.Unlock()
		base := fileBaseFor(p)
		usedNames[base]++
		if n := usedNames[base]; n > 1 {
			base = fmt.Sprintf("%s (%d)", base, n)
		}
		bases[p.ID] = base
		return base
	}

	workers := runtime.NumCPU()
	for w := 0; w < workers; w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for j := range jobs {
				err := func() error {
					t, _ := tplFor(j.p.CategoryID)
					img, err := render.Render(t, render.Vars(ev, j.p))
					if err != nil {
						return err
					}
					base := fileBase(j.p)
					if o.PNG {
						if err := render.SavePNG(img, filepath.Join(pngDir, base+".png")); err != nil {
							return err
						}
					}
					if o.PDF || o.MergedPDF {
						jpg, err := render.EncodeJPEG(img)
						if err != nil {
							return err
						}
						b := img.Bounds()
						if o.PDF {
							pdf := render.NewPDF()
							pdf.AddPage(jpg, b.Dx(), b.Dy())
							if err := pdf.Save(filepath.Join(pdfDir, base+".pdf")); err != nil {
								return err
							}
						}
						if o.MergedPDF {
							jpgs[j.i] = jpg
							sizes[j.i] = [2]int{b.Dx(), b.Dy()}
						}
					}
					return nil
				}()
				mu.Lock()
				done++
				if err != nil {
					res.Errors = append(res.Errors, fmt.Sprintf("%s: %v", j.p.Name, err))
				}
				a.emit(Progress{Done: done, Total: len(ps), Name: j.p.Name})
				mu.Unlock()
			}
		}()
	}
	for i, p := range ps {
		jobs <- job{i, p}
	}
	close(jobs)
	wg.Wait()

	if o.MergedPDF {
		pdf := render.NewPDF()
		for i := range jpgs {
			if jpgs[i] != nil {
				pdf.AddPage(jpgs[i], sizes[i][0], sizes[i][1])
			}
		}
		if err := pdf.Save(filepath.Join(outDir, "Semua Sertifikat.pdf")); err != nil {
			res.Errors = append(res.Errors, "PDF gabungan: "+err.Error())
		}
	}
	if o.Zip {
		if err := zipDir(outDir, outDir+".zip"); err != nil {
			res.Errors = append(res.Errors, "ZIP: "+err.Error())
		}
	}
	// ingat folder & nama file supaya bisa di-generate ulang per orang
	a.db.SetFileBases(bases)
	a.db.SetLastOutput(o.EventID, outDir)

	res.Count = len(ps) - len(res.Errors)
	res.Seconds = time.Since(start).Seconds()
	return res, nil
}

// templatePicker mengembalikan fungsi pemilih template per kategori:
// template khusus kategori lebih dulu, lalu template "semua kategori".
func (a *App) templatePicker(eventID int64) (func(catID int64) (store.Template, bool), error) {
	tpls, err := a.db.ListTemplates(eventID)
	if err != nil {
		return nil, err
	}
	var general *store.Template
	byCat := map[int64]store.Template{}
	for i, t := range tpls {
		if t.CategoryID == 0 {
			if general == nil {
				general = &tpls[i]
			}
		} else if _, ok := byCat[t.CategoryID]; !ok {
			byCat[t.CategoryID] = t
		}
	}
	return func(catID int64) (store.Template, bool) {
		if t, ok := byCat[catID]; ok {
			return t, true
		}
		if general != nil {
			return *general, true
		}
		return store.Template{}, false
	}, nil
}

// fileBaseFor: "Nama - 001-KODE-XII-2026" (tanpa ekstensi).
func fileBaseFor(p store.Participant) string {
	if p.Number == "" {
		return safeName(p.Name)
	}
	num := strings.Trim(safeName(p.Number), "- ")
	return safeName(fmt.Sprintf("%s - %s", p.Name, num))
}

// ================= Generate per orang =================

// LastOutput: folder generate massal terakhir event ini ("" jika belum ada / sudah dihapus).
func (a *App) LastOutput(eventID int64) string {
	d := a.db.LastOutput(eventID)
	if d == "" {
		return ""
	}
	if st, err := os.Stat(d); err != nil || !st.IsDir() {
		return ""
	}
	return d
}

// PreviewParticipant merender sertifikat satu peserta dengan template kategorinya.
func (a *App) PreviewParticipant(participantID int64) (string, error) {
	p, err := a.db.GetParticipant(participantID)
	if err != nil {
		return "", err
	}
	tplFor, err := a.templatePicker(p.EventID)
	if err != nil {
		return "", err
	}
	t, ok := tplFor(p.CategoryID)
	if !ok {
		return "", fmt.Errorf("kategori %q belum punya desain", p.CategoryName)
	}
	return a.Preview(t, participantID)
}

type GenerateOneOptions struct {
	ParticipantID int64  `json:"participantId"`
	PNG           bool   `json:"png"`
	PDF           bool   `json:"pdf"`
	ReplaceLast   bool   `json:"replaceLast"` // timpa file di folder generate terakhir
	OutputDir     string `json:"outputDir"`   // dipakai jika ReplaceLast = false
}

type GenerateOneResult struct {
	Dir     string   `json:"dir"`
	Files   []string `json:"files"`
	Removed []string `json:"removed"` // file lama yang diganti
	Number  string   `json:"number"`
}

// GenerateOne membuat ulang sertifikat satu peserta, mis. setelah namanya diperbaiki.
func (a *App) GenerateOne(o GenerateOneOptions) (GenerateOneResult, error) {
	res := GenerateOneResult{Files: []string{}, Removed: []string{}}
	if !o.PNG && !o.PDF {
		return res, fmt.Errorf("pilih format PDF atau PNG")
	}
	p, err := a.db.GetParticipant(o.ParticipantID)
	if err != nil {
		return res, err
	}
	ev, err := a.db.GetEvent(p.EventID)
	if err != nil {
		return res, err
	}
	tplFor, err := a.templatePicker(p.EventID)
	if err != nil {
		return res, err
	}
	t, ok := tplFor(p.CategoryID)
	if !ok {
		return res, fmt.Errorf("kategori %q belum punya desain", p.CategoryName)
	}

	var pngDir, pdfDir string
	if o.ReplaceLast {
		dir := a.LastOutput(p.EventID)
		if dir == "" {
			return res, fmt.Errorf("folder generate terakhir tidak ditemukan, pilih folder lain")
		}
		res.Dir = dir
		pngDir, pdfDir = filepath.Join(dir, "png"), filepath.Join(dir, "pdf")
	} else {
		if o.OutputDir == "" {
			return res, fmt.Errorf("pilih folder tujuan")
		}
		res.Dir = o.OutputDir
		pngDir, pdfDir = o.OutputDir, o.OutputDir
	}

	// beri nomor jika belum punya (nomor lama dipertahankan)
	ps := []store.Participant{p}
	now := time.Now()
	if err := a.db.AssignNumbers(p.EventID, ps, func(seq int) string {
		return render.FormatNumber(ev.NumberFormat, ev, seq, now)
	}); err != nil {
		return res, err
	}
	p = ps[0]
	res.Number = p.Number

	img, err := render.Render(t, render.Vars(ev, p))
	if err != nil {
		return res, err
	}

	// hapus file lama di folder generate terakhir (namanya bisa berbeda jika nama/nomor diedit)
	base := fileBaseFor(p)
	if o.ReplaceLast {
		if old := a.db.FileBase(p.ID); old != "" && old != base {
			for _, f := range []string{filepath.Join(pngDir, old+".png"), filepath.Join(pdfDir, old+".pdf")} {
				if err := os.Remove(f); err == nil {
					res.Removed = append(res.Removed, filepath.Base(f))
				}
			}
		}
	}

	if o.PNG {
		os.MkdirAll(pngDir, 0o755)
		f := filepath.Join(pngDir, base+".png")
		if err := render.SavePNG(img, f); err != nil {
			return res, err
		}
		res.Files = append(res.Files, f)
	}
	if o.PDF {
		os.MkdirAll(pdfDir, 0o755)
		jpg, err := render.EncodeJPEG(img)
		if err != nil {
			return res, err
		}
		pdf := render.NewPDF()
		b := img.Bounds()
		pdf.AddPage(jpg, b.Dx(), b.Dy())
		f := filepath.Join(pdfDir, base+".pdf")
		if err := pdf.Save(f); err != nil {
			return res, err
		}
		res.Files = append(res.Files, f)
	}
	if o.ReplaceLast {
		a.db.SetFileBases(map[int64]string{p.ID: base})
	}
	return res, nil
}

// ShowFile membuka Explorer dengan file tersebut terpilih.
func (a *App) ShowFile(path string) error {
	return exec.Command("explorer", "/select,", path).Start()
}

func (a *App) OpenFolder(path string) error {
	return exec.Command("explorer", path).Start()
}

// ================= helper =================

func firstNonEmpty(s ...string) string {
	for _, v := range s {
		if strings.TrimSpace(v) != "" {
			return v
		}
	}
	return "sertifikat"
}

func copyFile(src, dst string) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()
	out, err := os.Create(dst)
	if err != nil {
		return err
	}
	if _, err := io.Copy(out, in); err != nil {
		out.Close()
		return err
	}
	return out.Close()
}

func zipDir(dir, dst string) error {
	f, err := os.Create(dst)
	if err != nil {
		return err
	}
	zw := zip.NewWriter(f)
	err = filepath.Walk(dir, func(p string, info os.FileInfo, err error) error {
		if err != nil || info.IsDir() {
			return err
		}
		rel, _ := filepath.Rel(dir, p)
		w, err := zw.Create(filepath.ToSlash(rel))
		if err != nil {
			return err
		}
		in, err := os.Open(p)
		if err != nil {
			return err
		}
		defer in.Close()
		_, err = io.Copy(w, in)
		return err
	})
	if cerr := zw.Close(); err == nil {
		err = cerr
	}
	if cerr := f.Close(); err == nil {
		err = cerr
	}
	return err
}

// ================= Verifikasi =================

type VerifyResult struct {
	Found       bool               `json:"found"`
	Participant store.Participant  `json:"participant"`
	Event       store.Event        `json:"event"`
	Image       string             `json:"image"`       // render sertifikat (data URL), kosong jika desain tidak ada
	Suggestions []store.Suggestion `json:"suggestions"` // jika tidak ditemukan: nomor/kode yang mirip
}

// Verify memeriksa kode verifikasi (atau nomor sertifikat) dari QR / ketikan.
// Juga menerima seluruh isi QR mode teks: kode diambil dari baris "Kode verifikasi".
func (a *App) Verify(input string) (VerifyResult, error) {
	var res VerifyResult
	input = extractCode(input)
	res.Suggestions = []store.Suggestion{}
	p, err := a.db.FindForVerify(input)
	if err != nil {
		return res, err
	}
	if p == nil {
		res.Suggestions, err = a.db.SuggestForVerify(input)
		return res, err
	}
	ev, err := a.db.GetEvent(p.EventID)
	if err != nil {
		return res, err
	}
	res.Found, res.Participant, res.Event = true, *p, ev
	res.Image, _ = a.PreviewParticipant(p.ID)
	return res, nil
}

var codeInText = regexp.MustCompile(`(?i)(?:kode(?:\s+verifikasi)?|kode=|code=)\s*[:=]?\s*([A-Z0-9]{4}-?[A-Z0-9]{4})`)

func extractCode(s string) string {
	if m := codeInText.FindStringSubmatch(s); m != nil {
		return m[1]
	}
	return strings.TrimSpace(s)
}
