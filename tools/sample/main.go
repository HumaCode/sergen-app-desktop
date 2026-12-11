// Membuat contoh file Excel daftar peserta: go run ./tools/sample
package main

import (
	"fmt"
	"math/rand"
	"os"
	"strings"

	"github.com/xuri/excelize/v2"
)

func main() {
	r := rand.New(rand.NewSource(2026))
	depan := []string{"Ahmad", "Budi", "Citra", "Dewi", "Eko", "Fitri", "Galih", "Hana", "Indra", "Joko", "Kartika", "Lestari",
		"Muhammad", "Nur", "Oktaviani", "Putri", "Rizky", "Siti", "Taufik", "Utami", "Wahyu", "Yusuf", "Zahra", "Agus",
		"Bayu", "Dimas", "Fajar", "Gita", "Ilham", "Kurniawan", "Laila", "Maya", "Nanda", "Rahmat", "Sari", "Tri", "Aulia", "Annisa"}
	belakang := []string{"Pratama", "Saputra", "Wijaya", "Hidayat", "Nugroho", "Santoso", "Lestari", "Kusuma", "Ramadhan",
		"Setiawan", "Purnomo", "Rahmawati", "Siregar", "Nasution", "Harahap", "Simanjuntak", "Wibowo", "Firmansyah",
		"Maulana", "Permata", "Anggraini", "Hakim", "Syahputra", "Utomo", "Prasetyo", "Handayani", "Sulistyo", "Fauzi"}
	instansi := []string{"Universitas Indonesia", "Universitas Gadjah Mada", "Institut Teknologi Bandung", "Universitas Airlangga",
		"Universitas Diponegoro", "Universitas Brawijaya", "Institut Teknologi Sepuluh Nopember", "Universitas Padjadjaran",
		"Universitas Sebelas Maret", "Universitas Hasanuddin", "Universitas Sumatera Utara", "Politeknik Negeri Jakarta",
		"Universitas Negeri Yogyakarta", "Universitas Andalas", "Universitas Udayana"}

	type row struct{ nama, inst, kat string }
	rows := []row{
		{"Prof. Dr. Ir. Bambang Sutrisno Hadiwijoyo, M.Sc.", "Institut Teknologi Bandung", "Pembicara"},
		{"Dr. Ratna Dewi Kusumawardhani, S.Kom., M.T.", "Universitas Gadjah Mada", "Pembicara"},
		{"Dr. Eng. Hendra Gunawan Setiadi, M.Eng.", "Universitas Indonesia", "Pembicara"},
		{"Ir. Larasati Ayuningtyas, M.M.", "Universitas Airlangga", "Moderator"},
	}
	for i := 0; i < 6; i++ {
		rows = append(rows, row{depan[r.Intn(len(depan))] + " " + belakang[r.Intn(len(belakang))], "Universitas Diponegoro", "Panitia"})
	}
	seen := map[string]bool{}
	for len(rows) < 100 {
		n := depan[r.Intn(len(depan))] + " " + depan[r.Intn(len(depan))] + " " + belakang[r.Intn(len(belakang))]
		if r.Intn(4) == 0 {
			n = depan[r.Intn(len(depan))] + " " + belakang[r.Intn(len(belakang))]
		}
		if seen[n] {
			continue
		}
		seen[n] = true
		rows = append(rows, row{n, instansi[r.Intn(len(instansi))], "Peserta"})
	}

	f := excelize.NewFile()
	sh := "Peserta"
	f.SetSheetName("Sheet1", sh)
	f.SetSheetRow(sh, "A1", &[]any{"No", "Nama Lengkap", "Email", "Asal Instansi", "Kategori", "No HP"})
	for i, p := range rows {
		parts := strings.Fields(strings.NewReplacer("Prof.", "", "Dr.", "", "Ir.", "", "Eng.", "").Replace(strings.Split(p.nama, ",")[0]))
		email := strings.ToLower(parts[0]+"."+parts[len(parts)-1]) + fmt.Sprintf("%d@gmail.com", r.Intn(90)+10)
		hp := fmt.Sprintf("08%d%08d", 11+r.Intn(88), r.Intn(100000000))
		f.SetSheetRow(sh, fmt.Sprintf("A%d", i+2), &[]any{i + 1, p.nama, email, p.inst, p.kat, hp})
	}
	head, _ := f.NewStyle(&excelize.Style{Font: &excelize.Font{Bold: true, Color: "FFFFFF"},
		Fill: excelize.Fill{Type: "pattern", Pattern: 1, Color: []string{"2F5BEA"}}})
	f.SetCellStyle(sh, "A1", "F1", head)
	for c, w := range map[string]float64{"A": 6, "B": 48, "C": 34, "D": 36, "E": 13, "F": 16} {
		f.SetColWidth(sh, c, c, w)
	}
	f.SetPanes(sh, &excelize.Panes{Freeze: true, YSplit: 1, TopLeftCell: "A2", ActivePane: "bottomLeft"})
	os.MkdirAll("sample", 0o755)
	if err := f.SaveAs("sample/peserta-seminar-nasional.xlsx"); err != nil {
		panic(err)
	}
	fmt.Println("OK", len(rows), "peserta")
}
