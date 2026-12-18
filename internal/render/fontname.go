package render

import (
	"encoding/binary"
	"io"
	"os"
	"sync"
	"unicode/utf16"
)

var (
	nameMu    sync.Mutex
	nameCache = map[string]string{}
)

// FontName membaca nama lengkap font (mis. "Arial Bold") dari tabel 'name' file TTF,
// mengutamakan nama berbahasa Inggris. Hanya header & tabel name yang dibaca.
func FontName(path string) string {
	nameMu.Lock()
	n, ok := nameCache[path]
	nameMu.Unlock()
	if ok {
		return n
	}
	f, err := os.Open(path)
	if err == nil {
		n = readFontName(f)
		f.Close()
	}
	nameMu.Lock()
	nameCache[path] = n
	nameMu.Unlock()
	return n
}

func readFontName(r io.ReaderAt) string {
	hdr := make([]byte, 12)
	if _, err := r.ReadAt(hdr, 0); err != nil {
		return ""
	}
	numTables := int(binary.BigEndian.Uint16(hdr[4:]))
	dir := make([]byte, 16*numTables)
	if _, err := r.ReadAt(dir, 12); err != nil {
		return ""
	}
	var off, length uint32
	for i := 0; i < numTables; i++ {
		rec := dir[i*16:]
		if string(rec[:4]) == "name" {
			off = binary.BigEndian.Uint32(rec[8:])
			length = binary.BigEndian.Uint32(rec[12:])
		}
	}
	if length == 0 || length > 4<<20 {
		return ""
	}
	tbl := make([]byte, length)
	if _, err := r.ReadAt(tbl, int64(off)); err != nil {
		return ""
	}
	count := int(binary.BigEndian.Uint16(tbl[2:]))
	strOff := int(binary.BigEndian.Uint16(tbl[4:]))

	best, bestScore := "", -1
	for i := 0; i < count; i++ {
		p := 6 + i*12
		if p+12 > len(tbl) {
			break
		}
		platform := binary.BigEndian.Uint16(tbl[p:])
		lang := binary.BigEndian.Uint16(tbl[p+4:])
		nameID := binary.BigEndian.Uint16(tbl[p+6:])
		l := int(binary.BigEndian.Uint16(tbl[p+8:]))
		o := strOff + int(binary.BigEndian.Uint16(tbl[p+10:]))
		if (nameID != 4 && nameID != 1) || o+l > len(tbl) {
			continue
		}
		score := 0
		switch {
		case platform == 3 && lang == 0x0409: // Windows, English (US)
			score = 3
		case platform == 1 && lang == 0: // Mac, English
			score = 2
		case platform == 3:
			score = 1
		}
		if nameID == 4 { // nama lengkap lebih diutamakan dari nama family
			score += 10
		}
		if score <= bestScore {
			continue
		}
		raw := tbl[o : o+l]
		var s string
		if platform == 3 || platform == 0 {
			u := make([]uint16, len(raw)/2)
			for j := range u {
				u[j] = binary.BigEndian.Uint16(raw[j*2:])
			}
			s = string(utf16.Decode(u))
		} else {
			s = string(raw)
		}
		if s != "" {
			best, bestScore = s, score
		}
	}
	return best
}
