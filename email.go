package main

import (
	"context"
	"fmt"
	"net/mail"
	"strconv"
	"strings"
	"sync"
	"time"

	wr "github.com/wailsapp/wails/v2/pkg/runtime"

	"sergen-app/internal/mailer"
	"sergen-app/internal/render"
	"sergen-app/internal/secret"
	"sergen-app/internal/store"
)

const (
	DefaultEmailSubject = "Sertifikat {{event}} - {{nama}}"
	DefaultEmailBody    = "Yth. {{nama}},\n\nTerima kasih telah berpartisipasi sebagai {{kategori}} dalam {{event}} pada {{tanggal}}.\n\nBersama email ini kami lampirkan sertifikat Anda.\nNomor sertifikat: {{nomor}}\nKode verifikasi: {{kode_verifikasi}}\n\nSalam hangat,\nPanitia {{event}}"
)

// mailSender agar pengiriman bisa diganti saat tes.
type mailSender interface {
	Send(m mailer.Message) error
	Close() error
}

var dialMail = func(ctx context.Context, c mailer.Config) (mailSender, error) { return mailer.Dial(ctx, c) }

var (
	emailMu     sync.Mutex
	emailCancel context.CancelFunc
)

// ---------- Pengaturan SMTP ----------

type SMTPSettings struct {
	Host        string `json:"host"`
	Port        int    `json:"port"`
	Security    string `json:"security"`
	Username    string `json:"username"`
	Password    string `json:"password"` // hanya untuk menyimpan; tidak pernah dikirim balik
	HasPassword bool   `json:"hasPassword"`
	FromName    string `json:"fromName"`
	FromAddr    string `json:"fromAddr"`
	DelayMs     int    `json:"delayMs"`
}

func (a *App) GetSMTP() SMTPSettings {
	port, _ := strconv.Atoi(a.db.GetSetting("smtp_port"))
	delay, err := strconv.Atoi(a.db.GetSetting("smtp_delay"))
	if err != nil {
		delay = 1000
	}
	s := SMTPSettings{
		Host: a.db.GetSetting("smtp_host"), Port: port, Security: a.db.GetSetting("smtp_security"),
		Username: a.db.GetSetting("smtp_user"), FromName: a.db.GetSetting("smtp_from_name"),
		FromAddr: a.db.GetSetting("smtp_from_addr"), DelayMs: delay,
		HasPassword: a.db.GetSetting("smtp_pass") != "",
	}
	if s.Security == "" {
		s.Security = "starttls"
	}
	return s
}

// SaveSMTP menyimpan pengaturan. Password kosong = pakai password lama.
func (a *App) SaveSMTP(s SMTPSettings) error {
	if s.DelayMs < 0 {
		s.DelayMs = 0
	}
	kv := map[string]string{
		"smtp_host": strings.TrimSpace(s.Host), "smtp_port": strconv.Itoa(s.Port), "smtp_security": s.Security,
		"smtp_user": strings.TrimSpace(s.Username), "smtp_from_name": strings.TrimSpace(s.FromName),
		"smtp_from_addr": strings.TrimSpace(s.FromAddr), "smtp_delay": strconv.Itoa(s.DelayMs),
	}
	if s.Password != "" {
		enc, err := secret.Encrypt(s.Password)
		if err != nil {
			return fmt.Errorf("gagal mengenkripsi password: %w", err)
		}
		kv["smtp_pass"] = enc
	}
	for k, v := range kv {
		if err := a.db.SetSetting(k, v); err != nil {
			return err
		}
	}
	return nil
}

func (a *App) smtpConfig(override *SMTPSettings) (mailer.Config, error) {
	s := a.GetSMTP()
	pass, err := secret.Decrypt(a.db.GetSetting("smtp_pass"))
	if err != nil {
		return mailer.Config{}, fmt.Errorf("password tersimpan tidak bisa dibuka, simpan ulang pengaturan email")
	}
	if override != nil {
		s = *override
		if override.Password != "" {
			pass = override.Password
		}
	}
	c := mailer.Config{Host: s.Host, Port: s.Port, Security: s.Security, Username: s.Username,
		Password: pass, FromName: s.FromName, FromAddr: s.FromAddr}
	return c, c.Validate()
}

// TestSMTP mengirim email uji ke alamat `to` memakai pengaturan di form (belum tentu tersimpan).
func (a *App) TestSMTP(s SMTPSettings, to string) error {
	cfg, err := a.smtpConfig(&s)
	if err != nil {
		return err
	}
	if to = strings.TrimSpace(to); to == "" {
		to = cfg.FromAddr
		if to == "" {
			to = cfg.Username
		}
	}
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()
	snd, err := dialMail(ctx, cfg)
	if err != nil {
		return err
	}
	defer snd.Close()
	return snd.Send(mailer.Message{To: to, Subject: "Tes email — Sertifikat Generator",
		Body: "Halo,\n\nJika email ini sampai, pengaturan SMTP sudah benar dan sertifikat siap dikirim.\n\nSertifikat Generator"})
}

// ---------- Template email per event ----------

type EmailTemplate struct {
	Subject string `json:"subject"`
	Body    string `json:"body"`
}

func (a *App) GetEmailTemplate(eventID int64) EmailTemplate {
	s, b := a.db.EmailTemplate(eventID)
	if strings.TrimSpace(s) == "" {
		s = DefaultEmailSubject
	}
	if strings.TrimSpace(b) == "" {
		b = DefaultEmailBody
	}
	return EmailTemplate{s, b}
}

func (a *App) SaveEmailTemplate(eventID int64, t EmailTemplate) error {
	return a.db.SetEmailTemplate(eventID, t.Subject, t.Body)
}

type EmailPreview struct {
	To         string `json:"to"`
	Subject    string `json:"subject"`
	Body       string `json:"body"`
	Attachment string `json:"attachment"`
	HTML       string `json:"html"`
}

func brandFor(ev store.Event, s SMTPSettings) mailer.Brand {
	sub := ev.Date
	if ev.Location != "" {
		if sub != "" {
			sub += " · "
		}
		sub += ev.Location
	}
	return mailer.Brand{Title: ev.Name, Subtitle: sub, Footer: firstNonEmpty(s.FromName, s.FromAddr)}
}

// PreviewEmail mengisi template dengan data peserta (atau contoh bila id = 0).
func (a *App) PreviewEmail(eventID, participantID int64, t EmailTemplate) (EmailPreview, error) {
	p, err := a.participantForPreview(eventID, 0, participantID)
	if err != nil {
		return EmailPreview{}, err
	}
	ev, err := a.db.GetEvent(eventID)
	if err != nil {
		return EmailPreview{}, err
	}
	if p.Number == "" {
		p.Number = render.FormatNumber(ev.NumberFormat, ev, 1, time.Now())
	}
	if p.VerifyCode == "" {
		p.VerifyCode = "CONT-OH23"
	}
	v := render.Vars(ev, p)
	pv := EmailPreview{To: p.Email, Subject: render.Fill(t.Subject, v), Body: render.Fill(t.Body, v),
		Attachment: fileBaseFor(p) + ".pdf"}
	pv.HTML = mailer.RenderHTML(mailer.Message{Subject: pv.Subject, Body: pv.Body, Brand: brandFor(ev, a.GetSMTP()),
		Attachments: []mailer.Attachment{{Name: pv.Attachment}}})
	return pv, nil
}

// ---------- Pengiriman massal ----------

type SendEmailOptions struct {
	EventID        int64   `json:"eventId"`
	CategoryIDs    []int64 `json:"categoryIds"`
	ParticipantIDs []int64 `json:"participantIds"` // jika diisi, hanya peserta ini
	SkipSent       bool    `json:"skipSent"`
	OnlyFailed     bool    `json:"onlyFailed"`
}

type EmailProgress struct {
	Done   int    `json:"done"`
	Total  int    `json:"total"`
	ID     int64  `json:"id"`
	Name   string `json:"name"`
	OK     bool   `json:"ok"`
	Error  string `json:"error"`
	SentAt string `json:"sentAt"`
}

type SendEmailResult struct {
	Sent      int  `json:"sent"`
	Failed    int  `json:"failed"`
	Skipped   int  `json:"skipped"` // tanpa email / sudah terkirim
	Cancelled bool `json:"cancelled"`
}

var emitEmail = func(a *App, p EmailProgress) { wr.EventsEmit(a.ctx, "email:progress", p) }

func validEmail(s string) bool {
	addr, err := mail.ParseAddress(s)
	return err == nil && addr.Address == s && strings.Contains(s, ".")
}

func (a *App) CancelSendEmails() {
	emailMu.Lock()
	defer emailMu.Unlock()
	if emailCancel != nil {
		emailCancel()
	}
}

func (a *App) SendEmails(o SendEmailOptions) (SendEmailResult, error) {
	var res SendEmailResult
	emailMu.Lock()
	if emailCancel != nil {
		emailMu.Unlock()
		return res, fmt.Errorf("pengiriman lain sedang berjalan")
	}
	ctx, cancel := context.WithCancel(context.Background())
	emailCancel = cancel
	emailMu.Unlock()
	defer func() {
		emailMu.Lock()
		emailCancel = nil
		emailMu.Unlock()
		cancel()
	}()

	cfg, err := a.smtpConfig(nil)
	if err != nil {
		return res, err
	}
	ev, err := a.db.GetEvent(o.EventID)
	if err != nil {
		return res, err
	}
	tpl := a.GetEmailTemplate(o.EventID)
	tplFor, err := a.templatePicker(o.EventID)
	if err != nil {
		return res, err
	}

	all, err := a.db.ListParticipants(o.EventID, 0)
	if err != nil {
		return res, err
	}
	pick := map[int64]bool{}
	for _, id := range o.ParticipantIDs {
		pick[id] = true
	}
	cats := map[int64]bool{}
	for _, id := range o.CategoryIDs {
		cats[id] = true
	}
	var ps []store.Participant
	for _, p := range all {
		switch {
		case len(pick) > 0 && !pick[p.ID]:
			continue
		case len(pick) == 0 && len(cats) > 0 && !cats[p.CategoryID]:
			continue
		case o.OnlyFailed && p.EmailStatus != "failed":
			continue
		case len(pick) == 0 && o.SkipSent && p.EmailStatus == "sent":
			res.Skipped++
			continue
		case strings.TrimSpace(p.Email) == "":
			res.Skipped++
			continue
		}
		ps = append(ps, p)
	}
	if len(ps) == 0 {
		return res, nil
	}
	// pastikan semua sudah bernomor sebelum dikirim
	now := time.Now()
	if err := a.db.AssignNumbers(o.EventID, ps, func(seq int) string {
		return render.FormatNumber(ev.NumberFormat, ev, seq, now)
	}); err != nil {
		return res, err
	}

	snd, err := dialMail(ctx, cfg)
	if err != nil {
		return res, err
	}
	defer func() { snd.Close() }()
	delay := time.Duration(a.GetSMTP().DelayMs) * time.Millisecond

	for i, p := range ps {
		if ctx.Err() != nil {
			res.Cancelled = true
			break
		}
		prog := EmailProgress{Done: i + 1, Total: len(ps), ID: p.ID, Name: p.Name}
		err := a.sendOne(snd, cfg, ev, tpl, tplFor, p)
		// koneksi putus di tengah jalan: sambung ulang sekali lalu coba lagi
		if err != nil && isConnErr(err) {
			snd.Close()
			if s2, derr := dialMail(ctx, cfg); derr == nil {
				snd = s2
				err = a.sendOne(snd, cfg, ev, tpl, tplFor, p)
			}
		}
		stamp := time.Now().Format("2006-01-02 15:04")
		if err != nil {
			res.Failed++
			prog.Error = err.Error()
			a.db.SetEmailStatus(p.ID, "failed", "", err.Error())
		} else {
			res.Sent++
			prog.OK, prog.SentAt = true, stamp
			a.db.SetEmailStatus(p.ID, "sent", stamp, "")
		}
		emitEmail(a, prog)
		if delay > 0 && i < len(ps)-1 {
			select {
			case <-ctx.Done():
			case <-time.After(delay):
			}
		}
	}
	return res, nil
}

func isConnErr(err error) bool {
	s := strings.ToLower(err.Error())
	for _, k := range []string{"broken pipe", "connection reset", "eof", "not connected", "closed network", "421"} {
		if strings.Contains(s, k) {
			return true
		}
	}
	return false
}

func (a *App) sendOne(snd mailSender, cfg mailer.Config, ev store.Event, tpl EmailTemplate,
	tplFor func(int64) (store.Template, bool), p store.Participant) error {
	if !validEmail(strings.TrimSpace(p.Email)) {
		return fmt.Errorf("alamat email tidak valid: %s", p.Email)
	}
	t, ok := tplFor(p.CategoryID)
	if !ok {
		return fmt.Errorf("kategori %q belum punya desain", p.CategoryName)
	}
	v := render.Vars(ev, p)
	img, err := render.Render(t, v)
	if err != nil {
		return err
	}
	jpg, err := render.EncodeJPEG(img)
	if err != nil {
		return err
	}
	pdf := render.NewPDF()
	b := img.Bounds()
	pdf.AddPage(jpg, b.Dx(), b.Dy())
	data, err := pdf.Bytes()
	if err != nil {
		return err
	}
	return snd.Send(mailer.Message{
		To: strings.TrimSpace(p.Email), ToName: p.Name,
		Subject: render.Fill(tpl.Subject, v), Body: render.Fill(tpl.Body, v),
		Attachments: []mailer.Attachment{{Name: fileBaseFor(p) + ".pdf", Data: data}},
		Brand:       brandFor(ev, a.GetSMTP()),
	})
}
