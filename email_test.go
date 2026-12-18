package main

import (
	"context"
	"errors"
	"image"
	"path/filepath"
	"strings"
	"testing"

	"sergen-app/internal/mailer"
	"sergen-app/internal/render"
	"sergen-app/internal/store"
)

type fakeSender struct{ sent *[]mailer.Message }

func (f fakeSender) Send(m mailer.Message) error {
	if strings.HasPrefix(m.To, "tolak") {
		return errors.New("550 mailbox unavailable")
	}
	*f.sent = append(*f.sent, m)
	return nil
}
func (f fakeSender) Close() error { return nil }

func TestSendEmails(t *testing.T) {
	dir := t.TempDir()
	db, err := store.Open(filepath.Join(dir, "t.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	a := &App{db: db, dataDir: dir, emit: func(Progress) {}}
	var progress []EmailProgress
	emitEmail = func(_ *App, p EmailProgress) { progress = append(progress, p) }
	var sent []mailer.Message
	dialMail = func(context.Context, mailer.Config) (mailSender, error) { return fakeSender{&sent}, nil }

	ev, _ := a.SaveEvent(store.Event{Name: "Literasi Digital", Code: "LD", Date: "1 Januari 2027"})
	cats, _ := a.ListCategories(ev.ID)
	for _, p := range []store.Participant{
		{Name: "Budi", Email: "budi@mail.com"}, {Name: "Sari", Email: "tolak@mail.com"},
		{Name: "Tanpa Email"}, {Name: "Salah", Email: "salah@"},
	} {
		p.EventID, p.CategoryID = ev.ID, cats[0].ID
		if err := a.AddParticipant(p); err != nil {
			t.Fatal(err)
		}
	}
	bg := filepath.Join(dir, "bg.png")
	render.SavePNG(image.NewRGBA(image.Rect(0, 0, 400, 300)), bg)
	a.SaveTemplate(store.Template{EventID: ev.ID, Name: "x", ImagePath: bg, Width: 400, Height: 300,
		Fields: []store.Field{{Text: "{{nama}}", X: 200, Y: 150, FontSize: 30, Align: "center"}}})

	// belum ada SMTP -> error jelas
	if _, err := a.SendEmails(SendEmailOptions{EventID: ev.ID}); err == nil {
		t.Fatal("tanpa SMTP harus error")
	}
	if err := a.SaveSMTP(SMTPSettings{Host: "smtp.gmail.com", Port: 587, Username: "panitia@gmail.com", Password: "rahasia", FromName: "Panitia"}); err != nil {
		t.Fatal(err)
	}
	if s := a.GetSMTP(); !s.HasPassword || s.Password != "" {
		t.Fatalf("password tidak boleh dikirim balik: %+v", s)
	}
	if raw := db.GetSetting("smtp_pass"); raw == "rahasia" {
		t.Fatal("password tersimpan tanpa enkripsi")
	}

	res, err := a.SendEmails(SendEmailOptions{EventID: ev.ID, SkipSent: true})
	if err != nil {
		t.Fatal(err)
	}
	if res.Sent != 1 || res.Failed != 2 || res.Skipped != 1 || len(progress) != 3 {
		t.Fatalf("hasil: %+v progress=%d", res, len(progress))
	}
	m := sent[0]
	if m.Subject != "Sertifikat Literasi Digital - Budi" || !strings.Contains(m.Body, "Yth. Budi") ||
		len(m.Attachments) != 1 || !strings.HasPrefix(string(m.Attachments[0].Data), "%PDF") ||
		!strings.HasPrefix(m.Attachments[0].Name, "Budi - ") {
		t.Fatalf("email salah: %q %q", m.Subject, m.Attachments[0].Name)
	}

	// kirim lagi: yang sudah terkirim dilewati, hanya yang gagal dicoba
	sent = nil
	res, _ = a.SendEmails(SendEmailOptions{EventID: ev.ID, OnlyFailed: true})
	if res.Sent != 0 || res.Failed != 2 || len(sent) != 0 {
		t.Fatalf("ulang gagal: %+v", res)
	}
	ps, _ := a.ListParticipants(ev.ID, 0)
	for _, p := range ps {
		if p.Name == "Budi" && (p.EmailStatus != "sent" || p.EmailSentAt == "") {
			t.Fatalf("status Budi: %+v", p)
		}
		if p.Name == "Sari" && (p.EmailStatus != "failed" || p.EmailError == "") {
			t.Fatalf("status Sari: %+v", p)
		}
	}

	pv, err := a.PreviewEmail(ev.ID, 0, a.GetEmailTemplate(ev.ID))
	if err != nil || !strings.Contains(pv.Subject, "Literasi Digital") {
		t.Fatalf("preview: %+v %v", pv, err)
	}
}
