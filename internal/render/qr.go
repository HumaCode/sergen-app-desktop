package render

import (
	"fmt"
	"math"
	"strings"

	"github.com/fogleman/gg"
	qrcode "github.com/skip2/go-qrcode"

	"sergen-app/internal/store"
)

// drawQR menggambar QR code persegi berukuran f.FontSize px dengan titik tengah (f.X, f.Y).
func drawQR(dc *gg.Context, f store.Field, content string) error {
	content = strings.TrimSpace(content)
	if content == "" {
		return nil
	}
	q, err := qrcode.New(content, qrcode.Medium)
	if err != nil {
		return fmt.Errorf("QR code: %w (isi terlalu panjang?)", err)
	}
	q.DisableBorder = true
	bits := q.Bitmap()
	n := len(bits)
	size := f.FontSize
	if size <= 0 {
		size = 300
	}
	quiet := size * 0.06 // margin putih kecil agar mudah dipindai
	cell := (size - 2*quiet) / float64(n)
	x0, y0 := f.X-size/2, f.Y-size/2

	if f.Bg != "none" {
		dc.SetRGB(1, 1, 1)
		dc.DrawRoundedRectangle(x0, y0, size, size, size*0.04)
		dc.Fill()
	}
	dc.SetColor(parseColor(f.Color))
	for r := 0; r < n; r++ {
		for c := 0; c < n; c++ {
			if bits[r][c] {
				// dibulatkan ke piksel supaya tidak ada garis tipis di antara kotak
				x := math.Floor(x0 + quiet + float64(c)*cell)
				y := math.Floor(y0 + quiet + float64(r)*cell)
				w := math.Ceil(x0+quiet+float64(c+1)*cell) - x
				h := math.Ceil(y0+quiet+float64(r+1)*cell) - y
				dc.DrawRectangle(x, y, w, h)
			}
		}
	}
	dc.Fill()
	return nil
}
