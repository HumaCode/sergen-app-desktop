// Package store menyimpan data event, kategori, peserta, dan template di SQLite.
package store

import (
	"crypto/rand"
	"database/sql"
	"encoding/json"
	"fmt"
	"sort"
	"strings"

	_ "modernc.org/sqlite"
)

type Event struct {
	ID           int64  `json:"id"`
	Name         string `json:"name"`
	Code         string `json:"code"`
	Date         string `json:"date"`
	Location     string `json:"location"`
	NumberFormat string `json:"numberFormat"`
	NextSeq      int    `json:"nextSeq"`
}

type Category struct {
	ID      int64  `json:"id"`
	EventID int64  `json:"eventId"`
	Name    string `json:"name"`
	Count   int    `json:"count"`
}

type Participant struct {
	ID           int64             `json:"id"`
	EventID      int64             `json:"eventId"`
	CategoryID   int64             `json:"categoryId"`
	CategoryName string            `json:"categoryName"`
	Name         string            `json:"name"`
	Email        string            `json:"email"`
	Number       string            `json:"number"`
	VerifyCode   string            `json:"verifyCode"` // kode verifikasi unik, mis. K7QX-M2PA
	EmailStatus  string            `json:"emailStatus"` // "" | "sent" | "failed"
	EmailSentAt  string            `json:"emailSentAt"`
	EmailError   string            `json:"emailError"`
	Extra        map[string]string `json:"extra"`
}

// Field adalah satu teks di atas desain. Koordinat dalam piksel gambar asli.
type Field struct {
	ID       string  `json:"id"`
	Text     string  `json:"text"`     // boleh berisi {{nama}}, {{nomor}}, dll
	X        float64 `json:"x"`        // titik jangkar horizontal (sesuai align)
	Y        float64 `json:"y"`        // tengah vertikal teks
	FontSize float64 `json:"fontSize"` // piksel
	Font     string  `json:"font"`     // path file TTF
	Color    string  `json:"color"`    // #RRGGBB
	Align    string  `json:"align"`    // left | center | right
	MaxWidth float64 `json:"maxWidth"` // 0 = tanpa batas; jika lebih, font mengecil otomatis
	// Type "qr": Text = isi QR, FontSize = sisi QR (px), X/Y = titik tengah, Color = warna kotak.
	Type string `json:"type"`
	Bg   string `json:"bg"` // latar QR: "" = putih, "none" = transparan
}

type Template struct {
	ID         int64   `json:"id"`
	EventID    int64   `json:"eventId"`
	CategoryID int64   `json:"categoryId"` // 0 = berlaku untuk semua kategori
	Name       string  `json:"name"`
	ImagePath  string  `json:"imagePath"`
	Width      int     `json:"width"`
	Height     int     `json:"height"`
	Fields     []Field `json:"fields"`
}

type Store struct{ db *sql.DB }

func Open(path string) (*Store, error) {
	db, err := sql.Open("sqlite", "file:"+path+"?_pragma=foreign_keys(1)&_pragma=busy_timeout(5000)")
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	s := &Store{db: db}
	return s, s.migrate()
}

func (s *Store) Close() error { return s.db.Close() }

func (s *Store) migrate() error {
	_, err := s.db.Exec(`
CREATE TABLE IF NOT EXISTS events(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL, code TEXT NOT NULL DEFAULT '', date TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  number_format TEXT NOT NULL DEFAULT '{seq:3}/{code}/{roman_month}/{year}',
  next_seq INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS categories(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  name TEXT NOT NULL, UNIQUE(event_id, name));
CREATE TABLE IF NOT EXISTS participants(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  name TEXT NOT NULL, email TEXT NOT NULL DEFAULT '', number TEXT NOT NULL DEFAULT '',
  extra TEXT NOT NULL DEFAULT '{}');
CREATE TABLE IF NOT EXISTS templates(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  category_id INTEGER NOT NULL DEFAULT 0,
  name TEXT NOT NULL DEFAULT '', image_path TEXT NOT NULL,
  width INTEGER NOT NULL, height INTEGER NOT NULL, fields TEXT NOT NULL DEFAULT '[]');
`)
	if err != nil {
		return err
	}
	// kolom tambahan (versi berikutnya); error "duplicate column" diabaikan
	for _, q := range []string{
		`ALTER TABLE events ADD COLUMN last_output TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE participants ADD COLUMN file_base TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE participants ADD COLUMN verify_code TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE participants ADD COLUMN email_status TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE participants ADD COLUMN email_sent_at TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE participants ADD COLUMN email_error TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE events ADD COLUMN email_subject TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE events ADD COLUMN email_body TEXT NOT NULL DEFAULT ''`,
		`CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
	} {
		if _, err := s.db.Exec(q); err != nil && !strings.Contains(err.Error(), "duplicate column") {
			return err
		}
	}
	return nil
}

// LastOutput: folder hasil generate massal terakhir untuk event.
func (s *Store) LastOutput(eventID int64) string {
	var d string
	s.db.QueryRow(`SELECT last_output FROM events WHERE id=?`, eventID).Scan(&d)
	return d
}

func (s *Store) SetLastOutput(eventID int64, dir string) error {
	_, err := s.db.Exec(`UPDATE events SET last_output=? WHERE id=?`, dir, eventID)
	return err
}

// FileBase: nama file (tanpa ekstensi) sertifikat peserta pada generate terakhir.
func (s *Store) FileBase(id int64) string {
	var b string
	s.db.QueryRow(`SELECT file_base FROM participants WHERE id=?`, id).Scan(&b)
	return b
}

func (s *Store) SetFileBases(m map[int64]string) error {
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	for id, b := range m {
		if _, err := tx.Exec(`UPDATE participants SET file_base=? WHERE id=?`, b, id); err != nil {
			tx.Rollback()
			return err
		}
	}
	return tx.Commit()
}

// ---------- Event ----------

func (s *Store) ListEvents() ([]Event, error) {
	rows, err := s.db.Query(`SELECT id,name,code,date,location,number_format,next_seq FROM events ORDER BY id DESC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Event{}
	for rows.Next() {
		var e Event
		if err := rows.Scan(&e.ID, &e.Name, &e.Code, &e.Date, &e.Location, &e.NumberFormat, &e.NextSeq); err != nil {
			return nil, err
		}
		out = append(out, e)
	}
	return out, rows.Err()
}

func (s *Store) GetEvent(id int64) (Event, error) {
	var e Event
	err := s.db.QueryRow(`SELECT id,name,code,date,location,number_format,next_seq FROM events WHERE id=?`, id).
		Scan(&e.ID, &e.Name, &e.Code, &e.Date, &e.Location, &e.NumberFormat, &e.NextSeq)
	return e, err
}

func (s *Store) SaveEvent(e Event) (Event, error) {
	if strings.TrimSpace(e.Name) == "" {
		return e, fmt.Errorf("nama event wajib diisi")
	}
	if e.NumberFormat == "" {
		e.NumberFormat = "{seq:3}/{code}/{roman_month}/{year}"
	}
	if e.NextSeq < 1 {
		e.NextSeq = 1
	}
	if e.ID == 0 {
		res, err := s.db.Exec(`INSERT INTO events(name,code,date,location,number_format,next_seq) VALUES(?,?,?,?,?,?)`,
			e.Name, e.Code, e.Date, e.Location, e.NumberFormat, e.NextSeq)
		if err != nil {
			return e, err
		}
		e.ID, _ = res.LastInsertId()
		_, err = s.db.Exec(`INSERT INTO categories(event_id,name) VALUES(?,?)`, e.ID, "Peserta")
		return e, err
	}
	_, err := s.db.Exec(`UPDATE events SET name=?,code=?,date=?,location=?,number_format=?,next_seq=? WHERE id=?`,
		e.Name, e.Code, e.Date, e.Location, e.NumberFormat, e.NextSeq, e.ID)
	return e, err
}

func (s *Store) DeleteEvent(id int64) error {
	_, err := s.db.Exec(`DELETE FROM events WHERE id=?`, id)
	return err
}

// ---------- Category ----------

func (s *Store) ListCategories(eventID int64) ([]Category, error) {
	rows, err := s.db.Query(`SELECT c.id,c.event_id,c.name,(SELECT COUNT(*) FROM participants p WHERE p.category_id=c.id)
		FROM categories c WHERE c.event_id=? ORDER BY c.id`, eventID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Category{}
	for rows.Next() {
		var c Category
		if err := rows.Scan(&c.ID, &c.EventID, &c.Name, &c.Count); err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

// EnsureCategory mengembalikan id kategori dengan nama tsb, membuatnya jika belum ada.
func (s *Store) EnsureCategory(eventID int64, name string) (int64, error) {
	name = strings.TrimSpace(name)
	if name == "" {
		return 0, fmt.Errorf("nama kategori kosong")
	}
	var id int64
	err := s.db.QueryRow(`SELECT id FROM categories WHERE event_id=? AND lower(name)=lower(?)`, eventID, name).Scan(&id)
	if err == nil {
		return id, nil
	}
	if err != sql.ErrNoRows {
		return 0, err
	}
	res, err := s.db.Exec(`INSERT INTO categories(event_id,name) VALUES(?,?)`, eventID, name)
	if err != nil {
		return 0, err
	}
	return res.LastInsertId()
}

func (s *Store) RenameCategory(id int64, name string) error {
	_, err := s.db.Exec(`UPDATE categories SET name=? WHERE id=?`, strings.TrimSpace(name), id)
	return err
}

func (s *Store) DeleteCategory(id int64) error {
	_, err := s.db.Exec(`DELETE FROM categories WHERE id=?`, id)
	return err
}

// ---------- Participant ----------

// ListParticipants: categoryID 0 = semua kategori.
func (s *Store) ListParticipants(eventID, categoryID int64) ([]Participant, error) {
	q := `SELECT p.id,p.event_id,p.category_id,c.name,p.name,p.email,p.number,p.verify_code,p.email_status,p.email_sent_at,p.email_error,p.extra
		FROM participants p JOIN categories c ON c.id=p.category_id WHERE p.event_id=?`
	args := []any{eventID}
	if categoryID != 0 {
		q += ` AND p.category_id=?`
		args = append(args, categoryID)
	}
	q += ` ORDER BY p.id`
	rows, err := s.db.Query(q, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Participant{}
	for rows.Next() {
		var p Participant
		var extra string
		if err := rows.Scan(&p.ID, &p.EventID, &p.CategoryID, &p.CategoryName, &p.Name, &p.Email, &p.Number, &p.VerifyCode,
			&p.EmailStatus, &p.EmailSentAt, &p.EmailError, &extra); err != nil {
			return nil, err
		}
		_ = json.Unmarshal([]byte(extra), &p.Extra)
		if p.Extra == nil {
			p.Extra = map[string]string{}
		}
		out = append(out, p)
	}
	return out, rows.Err()
}

func (s *Store) GetParticipant(id int64) (Participant, error) {
	var p Participant
	var extra string
	err := s.db.QueryRow(`SELECT p.id,p.event_id,p.category_id,c.name,p.name,p.email,p.number,p.verify_code,p.email_status,p.email_sent_at,p.email_error,p.extra
		FROM participants p JOIN categories c ON c.id=p.category_id WHERE p.id=?`, id).
		Scan(&p.ID, &p.EventID, &p.CategoryID, &p.CategoryName, &p.Name, &p.Email, &p.Number, &p.VerifyCode,
			&p.EmailStatus, &p.EmailSentAt, &p.EmailError, &extra)
	_ = json.Unmarshal([]byte(extra), &p.Extra)
	if p.Extra == nil {
		p.Extra = map[string]string{}
	}
	return p, err
}

func (s *Store) InsertParticipants(ps []Participant) error {
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	stmt, err := tx.Prepare(`INSERT INTO participants(event_id,category_id,name,email,number,extra) VALUES(?,?,?,?,?,?)`)
	if err != nil {
		tx.Rollback()
		return err
	}
	defer stmt.Close()
	for _, p := range ps {
		extra, _ := json.Marshal(p.Extra)
		if _, err := stmt.Exec(p.EventID, p.CategoryID, p.Name, p.Email, p.Number, string(extra)); err != nil {
			tx.Rollback()
			return err
		}
	}
	return tx.Commit()
}

func (s *Store) UpdateParticipant(p Participant) error {
	if p.Extra == nil {
		p.Extra = map[string]string{}
	}
	extra, _ := json.Marshal(p.Extra)
	_, err := s.db.Exec(`UPDATE participants SET name=?,email=?,category_id=?,number=?,extra=? WHERE id=?`,
		p.Name, p.Email, p.CategoryID, p.Number, string(extra), p.ID)
	return err
}

func (s *Store) DeleteParticipant(id int64) error {
	_, err := s.db.Exec(`DELETE FROM participants WHERE id=?`, id)
	return err
}

func (s *Store) DeleteAllParticipants(eventID int64) error {
	_, err := s.db.Exec(`DELETE FROM participants WHERE event_id=?`, eventID)
	return err
}

// AssignNumbers memberi nomor sertifikat ke peserta yang belum punya, lalu menyimpan sequence terakhir.
func (s *Store) AssignNumbers(eventID int64, ps []Participant, format func(seq int) string) error {
	ev, err := s.GetEvent(eventID)
	if err != nil {
		return err
	}
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	seq := ev.NextSeq
	for i := range ps {
		changed := false
		if ps[i].Number == "" {
			ps[i].Number = format(seq)
			seq++
			changed = true
		}
		if ps[i].VerifyCode == "" {
			code, err := s.uniqueCode(tx)
			if err != nil {
				tx.Rollback()
				return err
			}
			ps[i].VerifyCode = code
			changed = true
		}
		if !changed {
			continue
		}
		if _, err := tx.Exec(`UPDATE participants SET number=?, verify_code=? WHERE id=?`, ps[i].Number, ps[i].VerifyCode, ps[i].ID); err != nil {
			tx.Rollback()
			return err
		}
	}
	if _, err := tx.Exec(`UPDATE events SET next_seq=? WHERE id=?`, seq, eventID); err != nil {
		tx.Rollback()
		return err
	}
	return tx.Commit()
}

// ResetNumbers menghapus semua nomor sertifikat event & mengulang sequence dari 1.
func (s *Store) ResetNumbers(eventID int64) error {
	if _, err := s.db.Exec(`UPDATE participants SET number='' WHERE event_id=?`, eventID); err != nil {
		return err
	}
	_, err := s.db.Exec(`UPDATE events SET next_seq=1 WHERE id=?`, eventID)
	return err
}

// ExtraKeys mengembalikan semua kolom tambahan dari Excel yang pernah diimport untuk event.
func (s *Store) ExtraKeys(eventID int64) ([]string, error) {
	ps, err := s.ListParticipants(eventID, 0)
	if err != nil {
		return nil, err
	}
	seen := map[string]bool{}
	out := []string{}
	for _, p := range ps {
		for k := range p.Extra {
			if !seen[k] {
				seen[k] = true
				out = append(out, k)
			}
		}
	}
	return out, nil
}

// ---------- Template ----------

func scanTemplate(sc interface{ Scan(...any) error }) (Template, error) {
	var t Template
	var fields string
	if err := sc.Scan(&t.ID, &t.EventID, &t.CategoryID, &t.Name, &t.ImagePath, &t.Width, &t.Height, &fields); err != nil {
		return t, err
	}
	_ = json.Unmarshal([]byte(fields), &t.Fields)
	if t.Fields == nil {
		t.Fields = []Field{}
	}
	return t, nil
}

const tplCols = `id,event_id,category_id,name,image_path,width,height,fields`

func (s *Store) ListTemplates(eventID int64) ([]Template, error) {
	rows, err := s.db.Query(`SELECT `+tplCols+` FROM templates WHERE event_id=? ORDER BY id`, eventID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Template{}
	for rows.Next() {
		t, err := scanTemplate(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, t)
	}
	return out, rows.Err()
}

func (s *Store) GetTemplate(id int64) (Template, error) {
	return scanTemplate(s.db.QueryRow(`SELECT `+tplCols+` FROM templates WHERE id=?`, id))
}

func (s *Store) SaveTemplate(t Template) (Template, error) {
	fields, _ := json.Marshal(t.Fields)
	if t.ID == 0 {
		res, err := s.db.Exec(`INSERT INTO templates(event_id,category_id,name,image_path,width,height,fields) VALUES(?,?,?,?,?,?,?)`,
			t.EventID, t.CategoryID, t.Name, t.ImagePath, t.Width, t.Height, string(fields))
		if err != nil {
			return t, err
		}
		t.ID, _ = res.LastInsertId()
		return t, nil
	}
	_, err := s.db.Exec(`UPDATE templates SET category_id=?,name=?,fields=? WHERE id=?`,
		t.CategoryID, t.Name, string(fields), t.ID)
	return t, err
}

func (s *Store) DeleteTemplate(id int64) error {
	_, err := s.db.Exec(`DELETE FROM templates WHERE id=?`, id)
	return err
}

// ---------- Kode verifikasi ----------

// Huruf/angka yang tidak mudah tertukar saat diketik (tanpa 0/O, 1/I/L).
const codeAlphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"

// NewVerifyCode membuat kode acak berformat XXXX-XXXX (~40 bit).
func NewVerifyCode() string {
	b := make([]byte, 8)
	if _, err := rand.Read(b); err != nil {
		panic(err)
	}
	out := make([]byte, 0, 9)
	for i, x := range b {
		if i == 4 {
			out = append(out, '-')
		}
		out = append(out, codeAlphabet[int(x)%len(codeAlphabet)])
	}
	return string(out)
}

func (s *Store) uniqueCode(tx *sql.Tx) (string, error) {
	for i := 0; i < 20; i++ {
		c := NewVerifyCode()
		var n int
		if err := tx.QueryRow(`SELECT COUNT(*) FROM participants WHERE verify_code=?`, c).Scan(&n); err != nil {
			return "", err
		}
		if n == 0 {
			return c, nil
		}
	}
	return "", fmt.Errorf("gagal membuat kode verifikasi unik")
}

// NormalizeCode: "k7qx m2pa" / "K7QXM2PA" -> "K7QX-M2PA".
func NormalizeCode(s string) string {
	var b strings.Builder
	for _, r := range strings.ToUpper(s) {
		if (r >= 'A' && r <= 'Z') || (r >= '0' && r <= '9') {
			b.WriteRune(r)
		}
	}
	k := b.String()
	if len(k) == 8 {
		return k[:4] + "-" + k[4:]
	}
	return k
}

// Suggestion: kandidat nomor/kode yang mirip dengan input yang salah ketik.
type Suggestion struct {
	ParticipantID int64  `json:"participantId"`
	Number        string `json:"number"`
	VerifyCode    string `json:"verifyCode"`
	Name          string `json:"name"`
	EventName     string `json:"eventName"`
}

// looseKey menyamakan karakter yang sering tertukar: I/L/1 -> I, O/0 -> O,
// dan membuang spasi serta tanda baca.
func looseKey(s string) string {
	var b strings.Builder
	for _, r := range strings.ToUpper(s) {
		switch {
		case r == '1' || r == 'L':
			b.WriteRune('I')
		case r == '0':
			b.WriteRune('O')
		case (r >= 'A' && r <= 'Z') || (r >= '2' && r <= '9'):
			b.WriteRune(r)
		}
	}
	return b.String()
}

func editDistance(a, b string) int {
	ra, rb := []rune(a), []rune(b)
	prev := make([]int, len(rb)+1)
	cur := make([]int, len(rb)+1)
	for j := range prev {
		prev[j] = j
	}
	for i := 1; i <= len(ra); i++ {
		cur[0] = i
		for j := 1; j <= len(rb); j++ {
			cost := 1
			if ra[i-1] == rb[j-1] {
				cost = 0
			}
			cur[j] = min(prev[j]+1, cur[j-1]+1, prev[j-1]+cost)
		}
		prev, cur = cur, prev
	}
	return prev[len(rb)]
}

// SuggestForVerify mencari nomor sertifikat / kode verifikasi yang mirip (maks 5).
func (s *Store) SuggestForVerify(input string) ([]Suggestion, error) {
	key := looseKey(input)
	if len(key) < 4 {
		return []Suggestion{}, nil
	}
	rows, err := s.db.Query(`SELECT p.id,p.number,p.verify_code,p.name,e.name FROM participants p
		JOIN events e ON e.id=p.event_id WHERE p.number<>'' OR p.verify_code<>''`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	type scored struct {
		s Suggestion
		d int
	}
	var all []scored
	maxD := 1 + len(key)/8 // toleransi naik untuk input panjang
	for rows.Next() {
		var sg Suggestion
		if err := rows.Scan(&sg.ParticipantID, &sg.Number, &sg.VerifyCode, &sg.Name, &sg.EventName); err != nil {
			return nil, err
		}
		d := 1 << 30
		for _, cand := range []string{sg.Number, sg.VerifyCode} {
			if cand != "" {
				d = min(d, editDistance(key, looseKey(cand)))
			}
		}
		if d <= maxD {
			all = append(all, scored{sg, d})
		}
	}
	sort.SliceStable(all, func(i, j int) bool { return all[i].d < all[j].d })
	out := []Suggestion{}
	for i := 0; i < len(all) && i < 5; i++ {
		out = append(out, all[i].s)
	}
	return out, rows.Err()
}

// FindForVerify mencari peserta dari semua event berdasarkan kode verifikasi
// atau nomor sertifikat persis.
func (s *Store) FindForVerify(input string) (*Participant, error) {
	input = strings.TrimSpace(input)
	if input == "" {
		return nil, nil
	}
	var id int64
	err := s.db.QueryRow(`SELECT id FROM participants WHERE verify_code=? AND verify_code<>''`, NormalizeCode(input)).Scan(&id)
	if err == sql.ErrNoRows {
		err = s.db.QueryRow(`SELECT id FROM participants WHERE lower(number)=lower(?) AND number<>''`, input).Scan(&id)
	}
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	p, err := s.GetParticipant(id)
	return &p, err
}

// ---------- Pengaturan & email ----------

func (s *Store) GetSetting(key string) string {
	var v string
	s.db.QueryRow(`SELECT value FROM settings WHERE key=?`, key).Scan(&v)
	return v
}

func (s *Store) SetSetting(key, value string) error {
	_, err := s.db.Exec(`INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value`, key, value)
	return err
}

func (s *Store) EmailTemplate(eventID int64) (subject, body string) {
	s.db.QueryRow(`SELECT email_subject,email_body FROM events WHERE id=?`, eventID).Scan(&subject, &body)
	return
}

func (s *Store) SetEmailTemplate(eventID int64, subject, body string) error {
	_, err := s.db.Exec(`UPDATE events SET email_subject=?, email_body=? WHERE id=?`, subject, body, eventID)
	return err
}

// SetEmailStatus mencatat hasil pengiriman email untuk satu peserta.
func (s *Store) SetEmailStatus(id int64, status, sentAt, errMsg string) error {
	_, err := s.db.Exec(`UPDATE participants SET email_status=?, email_sent_at=?, email_error=? WHERE id=?`, status, sentAt, errMsg, id)
	return err
}
// ---------- Backup ----------

// BackupTo menyalin database secara konsisten ke file baru (VACUUM INTO).
func (s *Store) BackupTo(path string) error {
	_, err := s.db.Exec(`VACUUM INTO ?`, path)
	return err
}

// RebasePaths mengganti awalan folder data lama dengan yang baru pada path gambar & font
// (dipakai setelah restore di komputer / user Windows lain).
func (s *Store) RebasePaths(oldDir, newDir string) error {
	if oldDir == "" || strings.EqualFold(oldDir, newDir) {
		return nil
	}
	rows, err := s.db.Query(`SELECT id,image_path,fields FROM templates`)
	if err != nil {
		return err
	}
	type upd struct {
		id          int64
		img, fields string
	}
	var us []upd
	oldJSON, _ := json.Marshal(oldDir)
	newJSON, _ := json.Marshal(newDir)
	oj, nj := strings.Trim(string(oldJSON), `"`), strings.Trim(string(newJSON), `"`)
	for rows.Next() {
		var u upd
		if err := rows.Scan(&u.id, &u.img, &u.fields); err != nil {
			rows.Close()
			return err
		}
		if hasPrefixFold(u.img, oldDir) {
			u.img = newDir + u.img[len(oldDir):]
		}
		u.fields = replaceFold(u.fields, oj, nj)
		us = append(us, u)
	}
	rows.Close()
	for _, u := range us {
		if _, err := s.db.Exec(`UPDATE templates SET image_path=?, fields=? WHERE id=?`, u.img, u.fields, u.id); err != nil {
			return err
		}
	}
	return nil
}

func hasPrefixFold(s, prefix string) bool {
	return len(s) >= len(prefix) && strings.EqualFold(s[:len(prefix)], prefix)
}

func replaceFold(s, old, nw string) string {
	if old == "" {
		return s
	}
	var b strings.Builder
	lo, lold := strings.ToLower(s), strings.ToLower(old)
	for {
		i := strings.Index(lo, lold)
		if i < 0 {
			b.WriteString(s)
			return b.String()
		}
		b.WriteString(s[:i] + nw)
		s, lo = s[i+len(old):], lo[i+len(old):]
	}
}