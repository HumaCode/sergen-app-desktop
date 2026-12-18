package mailer

import (
	"bytes"
	"strings"
	"testing"
)

func TestBuildMessage(t *testing.T) {
	cfg := Config{Host: "smtp.example.com", Port: 587, FromName: "Panitia", FromAddr: "panitia@example.com"}
	var buf bytes.Buffer
	err := WriteTo(&buf, cfg, Message{
		To: "budi@example.com", ToName: "Budi Santoso", Subject: "Sertifikat Seminar",
		Body:        "Yth. Budi,\n\n<b>Terima kasih</b>",
		Attachments: []Attachment{{Name: "Budi Santoso - 001.pdf", Data: []byte("%PDF-1.4 test")}},
	})
	if err != nil {
		t.Fatal(err)
	}
	s := buf.String()
	for _, want := range []string{"budi@example.com", "Sertifikat Seminar", "text/html", "&lt;b&gt;", "Budi Santoso - 001.pdf"} {
		if !strings.Contains(s, want) {
			t.Errorf("email tidak memuat %q", want)
		}
	}
	if err := WriteTo(&buf, cfg, Message{To: "bukan-email", Subject: "x"}); err == nil {
		t.Error("alamat tidak valid harus error")
	}
}
