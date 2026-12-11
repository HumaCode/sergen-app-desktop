// Package importer membaca daftar peserta dari Excel / CSV.
package importer

import (
	"encoding/csv"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strings"

	"github.com/xuri/excelize/v2"
)

type Sheet struct {
	Headers []string   `json:"headers"`
	Rows    [][]string `json:"rows"`
}

// Read membaca sheet pertama (atau file CSV). Baris pertama dianggap header.
func Read(path string) (Sheet, error) {
	var rows [][]string
	switch strings.ToLower(filepath.Ext(path)) {
	case ".csv":
		f, err := os.Open(path)
		if err != nil {
			return Sheet{}, err
		}
		defer f.Close()
		r := csv.NewReader(f)
		r.FieldsPerRecord = -1
		r.LazyQuotes = true
		rows, err = r.ReadAll()
		if err != nil {
			return Sheet{}, err
		}
		// CSV Excel versi Indonesia sering memakai ';'
		if len(rows) > 0 && len(rows[0]) == 1 && strings.Contains(rows[0][0], ";") {
			f.Seek(0, 0)
			r = csv.NewReader(f)
			r.Comma = ';'
			r.FieldsPerRecord = -1
			r.LazyQuotes = true
			rows, err = r.ReadAll()
			if err != nil {
				return Sheet{}, err
			}
		}
	default:
		f, err := excelize.OpenFile(path)
		if err != nil {
			return Sheet{}, err
		}
		defer f.Close()
		sheets := f.GetSheetList()
		if len(sheets) == 0 {
			return Sheet{}, fmt.Errorf("file tidak memiliki sheet")
		}
		rows, err = f.GetRows(sheets[0])
		if err != nil {
			return Sheet{}, err
		}
	}

	// buang baris kosong di awal
	for len(rows) > 0 && isEmpty(rows[0]) {
		rows = rows[1:]
	}
	if len(rows) == 0 {
		return Sheet{}, fmt.Errorf("file kosong")
	}
	headers := make([]string, len(rows[0]))
	for i, h := range rows[0] {
		headers[i] = strings.TrimSpace(h)
		if headers[i] == "" {
			headers[i] = fmt.Sprintf("Kolom %d", i+1)
		}
	}
	data := [][]string{}
	for _, r := range rows[1:] {
		if isEmpty(r) {
			continue
		}
		row := make([]string, len(headers))
		for i := range headers {
			if i < len(r) {
				row[i] = strings.TrimSpace(r[i])
			}
		}
		data = append(data, row)
	}
	return Sheet{Headers: headers, Rows: data}, nil
}

func isEmpty(r []string) bool {
	for _, c := range r {
		if strings.TrimSpace(c) != "" {
			return false
		}
	}
	return true
}

var nonKey = regexp.MustCompile(`[^a-z0-9]+`)

// Key mengubah judul kolom menjadi nama variabel, mis. "Asal Instansi" -> "asal_instansi".
func Key(header string) string {
	k := nonKey.ReplaceAllString(strings.ToLower(strings.TrimSpace(header)), "_")
	return strings.Trim(k, "_")
}
