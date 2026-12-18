// Membuat ikon aplikasi build/appicon.png (1024x1024): go run ./tools/icon
package main

import (
	"image"
	"image/color"

	"github.com/fogleman/gg"
)

const S = 1024.0

func lerp(a, b uint8, t float64) uint8 { return uint8(float64(a) + (float64(b)-float64(a))*t) }

func main() {
	dc := gg.NewContext(int(S), int(S))

	// latar: kotak membulat bergradasi biru -> ungu
	bg := image.NewRGBA(image.Rect(0, 0, int(S), int(S)))
	c1, c2 := color.RGBA{79, 107, 255, 255}, color.RGBA{140, 80, 255, 255}
	for y := 0; y < int(S); y++ {
		for x := 0; x < int(S); x++ {
			t := (float64(x) + float64(y)) / (2 * S)
			bg.Set(x, y, color.RGBA{lerp(c1.R, c2.R, t), lerp(c1.G, c2.G, t), lerp(c1.B, c2.B, t), 255})
		}
	}
	dc.DrawRoundedRectangle(40, 40, S-80, S-80, 210)
	dc.Clip()
	dc.DrawImage(bg, 0, 0)
	// kilau lembut di kiri atas
	g := gg.NewRadialGradient(260, 220, 0, 260, 220, 620)
	g.AddColorStop(0, color.NRGBA{255, 255, 255, 70})
	g.AddColorStop(1, color.NRGBA{255, 255, 255, 0})
	dc.SetFillStyle(g)
	dc.DrawRectangle(0, 0, S, S)
	dc.Fill()
	dc.ResetClip()

	// kartu sertifikat
	dc.SetColor(color.NRGBA{255, 255, 255, 40})
	dc.DrawRoundedRectangle(190, 230, 644, 450, 56)
	dc.Fill()
	dc.SetColor(color.White)
	dc.SetLineWidth(40)
	dc.DrawRoundedRectangle(190, 230, 644, 450, 56)
	dc.Stroke()

	// garis teks
	dc.SetLineCap(gg.LineCapRound)
	for i, l := range []struct{ x1, x2, w float64 }{{300, 724, 36}, {350, 674, 28}, {400, 624, 28}} {
		dc.SetColor(color.NRGBA{255, 255, 255, uint8(255 - i*60)})
		dc.SetLineWidth(l.w)
		y := 350 + float64(i)*80
		dc.DrawLine(l.x1, y, l.x2, y)
		dc.Stroke()
	}

	// pita medali
	dc.SetColor(color.RGBA{34, 227, 245, 255})
	for _, sx := range []float64{-1, 1} {
		dc.MoveTo(512+sx*20, 690)
		dc.LineTo(512+sx*95, 690)
		dc.LineTo(512+sx*120, 880)
		dc.LineTo(512+sx*55, 840)
		dc.LineTo(512+sx*10, 900)
		dc.ClosePath()
		dc.Fill()
	}
	// medali
	cx, cy, r := 512.0, 680.0, 120.0
	dc.SetColor(color.White)
	dc.DrawCircle(cx, cy, r+26)
	dc.Fill()
	mg := gg.NewLinearGradient(cx-r, cy-r, cx+r, cy+r)
	mg.AddColorStop(0, color.RGBA{255, 205, 70, 255})
	mg.AddColorStop(1, color.RGBA{245, 150, 40, 255})
	dc.SetFillStyle(mg)
	dc.DrawCircle(cx, cy, r)
	dc.Fill()
	// centang
	dc.SetColor(color.White)
	dc.SetLineWidth(30)
	dc.SetLineJoin(gg.LineJoinRound)
	dc.MoveTo(cx-55, cy+2)
	dc.LineTo(cx-15, cy+42)
	dc.LineTo(cx+60, cy-40)
	dc.Stroke()

	if err := dc.SavePNG("build/appicon.png"); err != nil {
		panic(err)
	}
}
