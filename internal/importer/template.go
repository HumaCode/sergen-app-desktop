package importer

import (
	"fmt"
	"strings"

	"github.com/xuri/excelize/v2"
)

// exampleRows: baris contoh di template (nama|email). Dilewati otomatis saat import
// jika user lupa menghapusnya.
var exampleRows = map[string]bool{
	"dr. budi santoso, m.kom.|budi.santoso@gmail.com": true,
	"siti nurhaliza|siti.nur@gmail.com":               true,
	"ahmad fauzi|":                                    true,
}

// IsTemplateExample: true jika baris adalah contoh bawaan template.
func IsTemplateExample(name, email string) bool {
	return exampleRows[strings.ToLower(strings.TrimSpace(name))+"|"+strings.ToLower(strings.TrimSpace(email))]
}

// WriteTemplate membuat file Excel contoh untuk import peserta.
// categories dipakai sebagai pilihan dropdown di kolom Kategori.
func WriteTemplate(path, eventName string, categories []string) error {
	f := excelize.NewFile()
	defer f.Close()
	if len(categories) == 0 {
		categories = []string{"Peserta"}
	}

	const sh = "Peserta"
	f.SetSheetName("Sheet1", sh)
	headers := []any{"No", "Nama Lengkap", "Email", "Kategori", "Asal Instansi", "No HP"}
	f.SetSheetRow(sh, "A1", &headers)

	cat := func(i int) string { return categories[i%len(categories)] }
	examples := [][]any{
		{1, "Dr. Budi Santoso, M.Kom.", "budi.santoso@gmail.com", cat(1), "Universitas Indonesia", "081234567890"},
		{2, "Siti Nurhaliza", "siti.nur@gmail.com", cat(0), "Universitas Gadjah Mada", "085612345678"},
		{3, "Ahmad Fauzi", "", cat(0), "Politeknik Negeri Jakarta", ""},
	}
	for i, r := range examples {
		f.SetSheetRow(sh, fmt.Sprintf("A%d", i+2), &r)
	}

	// gaya: header biru tebal, contoh miring abu-abu supaya jelas boleh ditimpa
	head, _ := f.NewStyle(&excelize.Style{
		Font:      &excelize.Font{Bold: true, Color: "FFFFFF", Size: 11},
		Fill:      excelize.Fill{Type: "pattern", Pattern: 1, Color: []string{"4F6BFF"}},
		Alignment: &excelize.Alignment{Vertical: "center"},
	})
	req, _ := f.NewStyle(&excelize.Style{
		Font:      &excelize.Font{Bold: true, Color: "FFFFFF", Size: 11},
		Fill:      excelize.Fill{Type: "pattern", Pattern: 1, Color: []string{"2F3FB5"}},
		Alignment: &excelize.Alignment{Vertical: "center"},
	})
	sample, _ := f.NewStyle(&excelize.Style{Font: &excelize.Font{Italic: true, Color: "8A90A6"}})
	f.SetCellStyle(sh, "A1", "F1", head)
	f.SetCellStyle(sh, "B1", "B1", req) // kolom wajib
	f.SetCellStyle(sh, "A2", "F4", sample)
	f.SetRowHeight(sh, 1, 24)
	for col, w := range map[string]float64{"A": 6, "B": 38, "C": 32, "D": 16, "E": 32, "F": 18} {
		f.SetColWidth(sh, col, col, w)
	}
	// No HP sebagai teks supaya angka 0 di depan tidak hilang
	txt, _ := f.NewStyle(&excelize.Style{NumFmt: 49})
	f.SetColStyle(sh, "F", txt)
	f.SetCellStyle(sh, "F1", "F1", head)
	f.SetCellStyle(sh, "F2", "F4", sample)

	f.SetPanes(sh, &excelize.Panes{Freeze: true, YSplit: 1, TopLeftCell: "A2", ActivePane: "bottomLeft"})

	// komentar penjelasan di header
	notes := map[string]string{
		"B1": "WAJIB. Nama persis seperti yang dicetak di sertifikat, termasuk gelar.",
		"C1": "Opsional. Dipakai untuk kirim sertifikat lewat email.",
		"D1": "Opsional. Pilih dari daftar. Kategori baru otomatis dibuat saat import.",
		"E1": "Opsional. Kolom tambahan bisa dipakai di desain, mis. {{asal_instansi}}.",
	}
	for cell, text := range notes {
		f.AddComment(sh, excelize.Comment{Cell: cell, Author: "Sertifikat Generator", Paragraph: []excelize.RichTextRun{{Text: text}}})
	}

	// dropdown kategori untuk 2000 baris
	dv := excelize.NewDataValidation(true)
	dv.Sqref = "D2:D2000"
	if err := dv.SetDropList(categories); err == nil {
		dv.SetError(excelize.DataValidationErrorStyleWarning, "Kategori belum ada",
			"Kategori ini belum ada di event. Tetap dipakai? (akan dibuat otomatis saat import)")
		f.AddDataValidation(sh, dv)
	}

	// sheet petunjuk
	const help = "Petunjuk"
	f.NewSheet(help)
	lines := [][]any{
		{"Template Import Peserta", ""},
		{"Event", eventName},
		{"", ""},
		{"Kolom", "Keterangan"},
		{"Nama Lengkap", "WAJIB. Ditulis persis seperti di sertifikat (termasuk gelar)."},
		{"Email", "Opsional. Untuk mengirim sertifikat lewat email."},
		{"Kategori", "Opsional. Pilihan: " + strings.Join(categories, ", ") + ". Kosong = kategori default saat import."},
		{"Asal Instansi, No HP, dll", "Opsional. Boleh tambah kolom apa saja; bisa dipakai di desain sebagai {{nama_kolom}}."},
		{"No", "Opsional. Hanya penomoran baris, tidak dipakai sebagai nomor sertifikat."},
		{"", ""},
		{"Tips", ""},
		{"1.", "Hapus 3 baris contoh (huruf miring abu-abu) lalu isi data peserta mulai baris 2."},
		{"2.", "Baris pertama (judul kolom) jangan diubah posisinya."},
		{"3.", "Baris kosong otomatis dilewati. Nama yang sama di kategori sama bisa dilewati saat import."},
		{"4.", "Simpan sebagai .xlsx, lalu seret file ke halaman Peserta atau klik Import Excel."},
	}
	for i, r := range lines {
		f.SetSheetRow(help, fmt.Sprintf("A%d", i+1), &r)
	}
	title, _ := f.NewStyle(&excelize.Style{Font: &excelize.Font{Bold: true, Size: 16, Color: "4F6BFF"}})
	bold, _ := f.NewStyle(&excelize.Style{Font: &excelize.Font{Bold: true}})
	f.SetCellStyle(help, "A1", "A1", title)
	f.SetCellStyle(help, "A4", "B4", head)
	f.SetCellStyle(help, "A5", "A9", bold)
	f.SetCellStyle(help, "A11", "A11", bold)
	f.SetColWidth(help, "A", "A", 26)
	f.SetColWidth(help, "B", "B", 90)

	f.SetActiveSheet(0)
	return f.SaveAs(path)
}
