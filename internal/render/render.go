// Package render menggambar teks di atas desain sertifikat dan menyimpannya sebagai PNG/PDF.
package render

import (
	"bytes"
	"fmt"
	"image"
	"image/color"
	"image/jpeg"
	"image/png"
	"os"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"

	_ "image/jpeg"

	"github.com/fogleman/gg"
	"github.com/go-pdf/fpdf"
	"github.com/golang/freetype/truetype"

	"sergen-app/internal/store"
)

// ---------- font cache ----------

var (
	fontMu    sync.Mutex
	fontCache = map[string]*truetype.Font{}
)

const DefaultFont = `C:\Windows\Fonts\arial.ttf`

func loadFont(path string) (*truetype.Font, error) {
	if path == "" {
		path = DefaultFont
	}
	fontMu.Lock()
	defer fontMu.Unlock()
	if f, ok := fontCache[path]; ok {
		return f, nil
	}
	b, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("font %s: %w", path, err)
	}
	f, err := truetype.Parse(b)
	if err != nil {
		return nil, fmt.Errorf("font %s tidak didukung (gunakan .ttf): %w", path, err)
	}
	fontCache[path] = f
	return f, nil
}

// ValidFont memeriksa apakah file font bisa dipakai renderer.
func ValidFont(path string) bool {
	_, err := loadFont(path)
	return err == nil
}

// ---------- background cache ----------

var (
	bgMu    sync.Mutex
	bgCache = map[string]image.Image{}
)

func LoadImage(path string) (image.Image, error) {
	bgMu.Lock()
	defer bgMu.Unlock()
	if img, ok := bgCache[path]; ok {
		return img, nil
	}
	f, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	img, _, err := image.Decode(f)
	if err != nil {
		return nil, fmt.Errorf("gagal membaca gambar desain: %w", err)
	}
	bgCache[path] = img
	return img, nil
}

// ---------- variabel ----------

var varRe = regexp.MustCompile(`\{\{\s*([a-zA-Z0-9_]+)\s*\}\}`)

// Vars menyusun nilai variabel untuk seorang peserta.
// VerifyLink membuat link verifikasi online dari kode (diset oleh aplikasi).
var VerifyLink = func(code string) string { return code }

func Vars(ev store.Event, p store.Participant) map[string]string {
	v := map[string]string{}
	for k, val := range p.Extra {
		v[k] = val
	}
	v["nama"] = p.Name
	v["email"] = p.Email
	v["kategori"] = p.CategoryName
	v["nomor"] = p.Number
	v["event"] = ev.Name
	v["kode_event"] = ev.Code
	v["tanggal"] = ev.Date
	v["lokasi"] = ev.Location
	v["kode_verifikasi"] = p.VerifyCode
	v["link_verifikasi"] = VerifyLink(p.VerifyCode)
	return v
}

func Fill(text string, vars map[string]string) string {
	return varRe.ReplaceAllStringFunc(text, func(m string) string {
		k := strings.ToLower(varRe.FindStringSubmatch(m)[1])
		if val, ok := vars[k]; ok {
			return val
		}
		return m
	})
}

// ---------- nomor sertifikat ----------

var (
	seqRe    = regexp.MustCompile(`\{seq(?::(\d+))?\}`)
	codeLead = regexp.MustCompile(`^\{code\}[-/_. ]?`)
	codeAny  = regexp.MustCompile(`[-/_. ]?\{code\}`)
)

var romans = []string{"", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"}

// FormatNumber: {seq} / {seq:3} -> 001, {code}, {year}, {month}, {roman_month}.
func FormatNumber(format string, ev store.Event, seq int, now time.Time) string {
	// kode event kosong: buang {code} beserta satu pemisah di sebelahnya
	// supaya tidak jadi "-2026-0010" atau "001//XII/2026"
	if strings.TrimSpace(ev.Code) == "" {
		format = codeLead.ReplaceAllString(format, "")
		format = codeAny.ReplaceAllString(format, "")
	}
	s := seqRe.ReplaceAllStringFunc(format, func(m string) string {
		w := 0
		if sub := seqRe.FindStringSubmatch(m); sub[1] != "" {
			w, _ = strconv.Atoi(sub[1])
		}
		return fmt.Sprintf("%0*d", w, seq)
	})
	r := strings.NewReplacer(
		"{code}", ev.Code,
		"{year}", strconv.Itoa(now.Year()),
		"{month}", fmt.Sprintf("%02d", int(now.Month())),
		"{roman_month}", romans[now.Month()],
	)
	return r.Replace(s)
}

// ---------- render ----------

func parseColor(hex string) color.Color {
	hex = strings.TrimPrefix(hex, "#")
	if len(hex) != 6 {
		return color.Black
	}
	n, err := strconv.ParseUint(hex, 16, 32)
	if err != nil {
		return color.Black
	}
	return color.RGBA{uint8(n >> 16), uint8(n >> 8), uint8(n), 255}
}

// Render menggambar semua field template untuk satu set variabel.
func Render(t store.Template, vars map[string]string) (image.Image, error) {
	bg, err := LoadImage(t.ImagePath)
	if err != nil {
		return nil, err
	}
	dc := gg.NewContextForImage(bg)
	for _, f := range t.Fields {
		if f.Type == "qr" {
			if err := drawQR(dc, f, Fill(f.Text, vars)); err != nil {
				return nil, err
			}
			continue
		}
		text := strings.TrimSpace(Fill(f.Text, vars))
		if text == "" {
			continue
		}
		ft, err := loadFont(f.Font)
		if err != nil {
			return nil, err
		}
		size := f.FontSize
		if size <= 0 {
			size = 48
		}
		face := truetype.NewFace(ft, &truetype.Options{Size: size, DPI: 72})
		dc.SetFontFace(face)
		// auto-shrink jika teks melebihi lebar maksimum
		if f.MaxWidth > 0 {
			for i := 0; i < 30; i++ {
				w, _ := dc.MeasureString(text)
				if w <= f.MaxWidth || size <= 8 {
					break
				}
				size = size * f.MaxWidth / w * 0.99
				face = truetype.NewFace(ft, &truetype.Options{Size: size, DPI: 72})
				dc.SetFontFace(face)
			}
		}
		ax := 0.5
		switch f.Align {
		case "left":
			ax = 0
		case "right":
			ax = 1
		}
		dc.SetColor(parseColor(f.Color))
		// ay 0.35 ~ tengah visual huruf (gg memakai baseline)
		dc.DrawStringAnchored(text, f.X, f.Y, ax, 0.35)
	}
	return dc.Image(), nil
}

// ---------- output ----------

func SavePNG(img image.Image, path string) error {
	f, err := os.Create(path)
	if err != nil {
		return err
	}
	defer f.Close()
	enc := png.Encoder{CompressionLevel: png.BestSpeed}
	return enc.Encode(f, img)
}

func EncodePNG(img image.Image) ([]byte, error) {
	var buf bytes.Buffer
	err := (&png.Encoder{CompressionLevel: png.BestSpeed}).Encode(&buf, img)
	return buf.Bytes(), err
}

// EncodeJPEG dipakai untuk isi PDF supaya ukuran file tetap kecil.
func EncodeJPEG(img image.Image) ([]byte, error) {
	var buf bytes.Buffer
	err := jpeg.Encode(&buf, img, &jpeg.Options{Quality: 92})
	return buf.Bytes(), err
}

// pageSize: sisi terpanjang = A4 297mm, sisi lain mengikuti rasio desain.
func pageSize(w, h int) (float64, float64) {
	if w >= h {
		return 297, 297 * float64(h) / float64(w)
	}
	return 297 * float64(w) / float64(h), 297
}

// PDF membuat dokumen PDF berisi satu atau lebih halaman JPEG.
type PDF struct {
	doc *fpdf.Fpdf
	n   int
}

func NewPDF() *PDF {
	doc := fpdf.NewCustom(&fpdf.InitType{UnitStr: "mm", Size: fpdf.SizeType{Wd: 297, Ht: 210}})
	doc.SetMargins(0, 0, 0)
	doc.SetAutoPageBreak(false, 0)
	return &PDF{doc: doc}
}

func (p *PDF) AddPage(jpg []byte, w, h int) {
	pw, ph := pageSize(w, h)
	// fpdf menukar Wd/Ht saat orientasi "L"
	if pw > ph {
		p.doc.AddPageFormat("L", fpdf.SizeType{Wd: ph, Ht: pw})
	} else {
		p.doc.AddPageFormat("P", fpdf.SizeType{Wd: pw, Ht: ph})
	}
	name := fmt.Sprintf("img%d", p.n)
	p.n++
	p.doc.RegisterImageOptionsReader(name, fpdf.ImageOptions{ImageType: "JPG"}, bytes.NewReader(jpg))
	p.doc.ImageOptions(name, 0, 0, pw, ph, false, fpdf.ImageOptions{ImageType: "JPG"}, 0, "")
}

func (p *PDF) Save(path string) error { return p.doc.OutputFileAndClose(path) }

// Bytes menulis PDF ke memori (mis. untuk lampiran email).
func (p *PDF) Bytes() ([]byte, error) {
	var buf bytes.Buffer
	err := p.doc.Output(&buf)
	return buf.Bytes(), err
}
