// Package mailer mengirim email sertifikat lewat SMTP.
package mailer

import (
	"bytes"
	"context"
	"fmt"
	"html"
	"io"
	"net/mail"
	"regexp"
	"strings"
	"time"

	gomail "github.com/wneessen/go-mail"
)

// Config pengaturan SMTP.
type Config struct {
	Host     string `json:"host"`
	Port     int    `json:"port"`
	Security string `json:"security"` // "starttls" | "ssl" | "none"
	Username string `json:"username"`
	Password string `json:"password"`
	FromName string `json:"fromName"`
	FromAddr string `json:"fromAddr"`
}

func (c Config) Validate() error {
	switch {
	case strings.TrimSpace(c.Host) == "":
		return fmt.Errorf("host SMTP belum diisi")
	case c.Port <= 0:
		return fmt.Errorf("port SMTP tidak valid")
	case strings.TrimSpace(c.from()) == "":
		return fmt.Errorf("alamat pengirim belum diisi")
	}
	if a, err := mail.ParseAddress(c.from()); err != nil || a.Address != c.from() {
		return fmt.Errorf("email pengirim %q bukan alamat email yang valid — isi kolom Email pengirim (mis. panitia@contoh.com)", c.from())
	}
	return nil
}

func (c Config) from() string {
	if c.FromAddr != "" {
		return c.FromAddr
	}
	return c.Username
}

// Attachment lampiran dalam memori.
type Attachment struct {
	Name string
	Data []byte
}

// Message satu email.
type Message struct {
	To          string
	ToName      string
	Subject     string
	Body        string // teks biasa
	Attachments []Attachment
	Brand       Brand // tampilan HTML (opsional)
}

// Brand: info untuk kepala & kaki email HTML.
type Brand struct {
	Title    string // mis. nama event
	Subtitle string // mis. tanggal · lokasi
	Footer   string // mis. nama pengirim
}

// BuildMsg menyusun MIME message (tanpa jaringan).
func BuildMsg(c Config, m Message) (*gomail.Msg, error) {
	msg := gomail.NewMsg()
	if err := msg.FromFormat(c.FromName, c.from()); err != nil {
		return nil, fmt.Errorf("alamat pengirim tidak valid: %w", err)
	}
	var err error
	if m.ToName != "" {
		err = msg.AddToFormat(m.ToName, m.To)
	} else {
		err = msg.To(m.To)
	}
	if err != nil {
		return nil, fmt.Errorf("alamat email tidak valid: %s", m.To)
	}
	msg.Subject(m.Subject)
	msg.SetBodyString(gomail.TypeTextPlain, m.Body)
	msg.AddAlternativeString(gomail.TypeTextHTML, RenderHTML(m))
	for _, a := range m.Attachments {
		if err := msg.AttachReader(a.Name, bytes.NewReader(a.Data)); err != nil {
			return nil, err
		}
	}
	return msg, nil
}

var kvLine = regexp.MustCompile(`^\s*([^:\n]{2,40}?)\s*:\s*(\S.*)$`)

// RenderHTML membuat email HTML yang rapi (inline style, berbasis tabel agar aman di Gmail/Outlook).
// Paragraf berisi baris "Label: nilai" ditampilkan sebagai kartu detail.
func RenderHTML(m Message) string {
	esc := html.EscapeString
	title := m.Brand.Title
	if title == "" {
		title = m.Subject
	}
	var body strings.Builder
	paras := strings.Split(strings.ReplaceAll(strings.TrimSpace(m.Body), "\r\n", "\n"), "\n\n")
	for i, para := range paras {
		lines := strings.Split(strings.TrimSpace(para), "\n")
		// pisahkan baris pengantar dan baris "Label: nilai" di akhir paragraf
		k := len(lines)
		for k > 0 && kvLine.MatchString(lines[k-1]) {
			k--
		}
		if k < len(lines) && len(lines)-k >= 1 && (len(lines)-k >= 2 || k > 0) {
			if k > 0 {
				body.WriteString(`<p style="margin:0 0 12px">` + strings.Join(escAll(lines[:k]), "<br>") + `</p>`)
			}
			body.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 20px;background:#f5f6ff;border:1px solid #e3e6fb;border-radius:12px">`)
			for j, l := range lines[k:] {
				mm := kvLine.FindStringSubmatch(l)
				border := ""
				if j > 0 {
					border = "border-top:1px solid #e3e6fb;"
				}
				body.WriteString(`<tr><td style="` + border + `padding:12px 18px;color:#6b7190;font-size:13px">` + esc(mm[1]) +
					`</td><td align="right" style="` + border + `padding:12px 18px;font-family:Consolas,Menlo,monospace;font-size:14px;font-weight:700;color:#1d2140;letter-spacing:.5px">` + esc(mm[2]) + `</td></tr>`)
			}
			body.WriteString(`</table>`)
			continue
		}
		style := "margin:0 0 16px"
		if i == 0 {
			style = "margin:0 0 16px;font-size:17px;font-weight:700;color:#1d2140"
		} else if i == len(paras)-1 {
			style = "margin:24px 0 0;color:#4a4f6a"
		}
		body.WriteString(`<p style="` + style + `">` + strings.Join(escAll(lines), "<br>") + `</p>`)
	}

	var att strings.Builder
	for _, a := range m.Attachments {
		att.WriteString(`<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 0"><tr>` +
			`<td style="background:#e8455a;color:#fff;font-weight:700;font-size:11px;padding:8px 9px;border-radius:8px 0 0 8px">PDF</td>` +
			`<td style="background:#fff5f6;border:1px solid #fadde1;border-left:none;border-radius:0 8px 8px 0;padding:7px 14px;font-size:13px;color:#7a2a35;font-weight:600">` +
			esc(a.Name) + `</td></tr></table>`)
	}
	if att.Len() > 0 {
		att2 := `<p style="margin:22px 0 2px;font-size:14px;color:#1d2140;font-weight:700">📎 Sertifikat terlampir di email ini</p>` +
			`<p style="margin:0 0 6px;font-size:12.5px;color:#8a8fa8">Unduh dari bagian lampiran email (biasanya di bawah pesan ini).</p>` + att.String()
		att.Reset()
		att.WriteString(att2)
	}

	sub := ""
	if m.Brand.Subtitle != "" {
		sub = `<div style="margin-top:6px;font-size:13px;color:#dfe3ff">` + esc(m.Brand.Subtitle) + `</div>`
	}
	footer := "Email ini dikirim otomatis. Simpan sertifikat Anda dengan baik."
	if m.Brand.Footer != "" {
		footer = "Dikirim oleh " + esc(m.Brand.Footer) + " · " + footer
	}

	return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>` +
		`<body style="margin:0;padding:0;background:#eef0f7">` +
		`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef0f7;padding:28px 12px"><tr><td align="center">` +
		`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:18px;overflow:hidden;font-family:'Segoe UI',Arial,sans-serif;box-shadow:0 10px 30px rgba(40,45,90,.08)">` +
		// kepala
		`<tr><td style="background:#4f6bff;background-image:linear-gradient(120deg,#4f6bff,#8b5cf6);padding:30px 34px;color:#fff">` +
		`<div style="display:inline-block;background:rgba(255,255,255,.18);border-radius:20px;padding:4px 12px;font-size:11px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase">🏅 E-Sertifikat</div>` +
		`<div style="margin-top:14px;font-size:24px;font-weight:800;line-height:1.3">` + esc(title) + `</div>` + sub +
		`</td></tr>` +
		// isi
		`<tr><td style="padding:30px 34px 26px;font-size:14.5px;line-height:1.7;color:#33374d">` + body.String() + att.String() + `</td></tr>` +
		// kaki
		`<tr><td style="padding:18px 34px;background:#f7f8fc;border-top:1px solid #eceef5;font-size:12px;color:#8a8fa8;line-height:1.6">` + footer + `</td></tr>` +
		`</table></td></tr></table></body></html>`
}

func escAll(ss []string) []string {
	out := make([]string, len(ss))
	for i, s := range ss {
		out[i] = html.EscapeString(s)
	}
	return out
}
// Sender menjaga satu koneksi SMTP untuk banyak email.
type Sender struct {
	c   *gomail.Client
	cfg Config
}

func Dial(ctx context.Context, cfg Config) (*Sender, error) {
	if err := cfg.Validate(); err != nil {
		return nil, err
	}
	opts := []gomail.Option{gomail.WithPort(cfg.Port), gomail.WithTimeout(30 * time.Second)}
	switch cfg.Security {
	case "ssl":
		opts = append(opts, gomail.WithSSL())
	case "none":
		opts = append(opts, gomail.WithTLSPolicy(gomail.NoTLS))
	default:
		opts = append(opts, gomail.WithTLSPolicy(gomail.TLSMandatory))
	}
	if cfg.Username != "" {
		opts = append(opts, gomail.WithSMTPAuth(gomail.SMTPAuthAutoDiscover),
			gomail.WithUsername(cfg.Username), gomail.WithPassword(cfg.Password))
	}
	c, err := gomail.NewClient(cfg.Host, opts...)
	if err != nil {
		return nil, err
	}
	if err := c.DialWithContext(ctx); err != nil {
		return nil, friendly(err)
	}
	return &Sender{c: c, cfg: cfg}, nil
}

func (s *Sender) Send(m Message) error {
	msg, err := BuildMsg(s.cfg, m)
	if err != nil {
		return err
	}
	if err := s.c.Send(msg); err != nil {
		return friendly(err)
	}
	return nil
}

func (s *Sender) Close() error { return s.c.Close() }

// WriteTo menulis email ke writer (dipakai untuk tes).
func WriteTo(w io.Writer, c Config, m Message) error {
	if err := c.Validate(); err != nil {
		return err
	}
	msg, err := BuildMsg(c, m)
	if err != nil {
		return err
	}
	_, err = msg.WriteTo(w)
	return err
}

func friendly(err error) error {
	s := err.Error()
	l := strings.ToLower(s)
	switch {
	case strings.Contains(l, "535") || strings.Contains(l, "authentication") || strings.Contains(l, "username and password"):
		return fmt.Errorf("login SMTP ditolak — periksa username/password (Gmail wajib memakai App Password): %s", s)
	case strings.Contains(l, "no such host"):
		return fmt.Errorf("host SMTP tidak ditemukan, periksa alamat host / koneksi internet")
	case strings.Contains(l, "timeout") || strings.Contains(l, "i/o timeout"):
		return fmt.Errorf("koneksi ke server SMTP timeout, periksa port & keamanan (587 STARTTLS / 465 SSL)")
	}
	return err
}