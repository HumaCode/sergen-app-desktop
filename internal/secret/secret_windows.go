//go:build windows

// Package secret mengenkripsi data sensitif (mis. password email) dengan
// Windows DPAPI, sehingga hanya bisa dibuka oleh user Windows yang sama
// di komputer yang sama.
package secret

import (
	"encoding/base64"
	"unsafe"

	"golang.org/x/sys/windows"
)

func blob(b []byte) *windows.DataBlob {
	if len(b) == 0 {
		return &windows.DataBlob{}
	}
	return &windows.DataBlob{Size: uint32(len(b)), Data: &b[0]}
}

func takeBlob(b *windows.DataBlob) []byte {
	defer windows.LocalFree(windows.Handle(unsafe.Pointer(b.Data)))
	return append([]byte(nil), unsafe.Slice(b.Data, b.Size)...)
}

// Encrypt mengembalikan teks terenkripsi (base64). String kosong tetap kosong.
func Encrypt(plain string) (string, error) {
	if plain == "" {
		return "", nil
	}
	var out windows.DataBlob
	if err := windows.CryptProtectData(blob([]byte(plain)), nil, nil, 0, nil, windows.CRYPTPROTECT_UI_FORBIDDEN, &out); err != nil {
		return "", err
	}
	return base64.StdEncoding.EncodeToString(takeBlob(&out)), nil
}

func Decrypt(enc string) (string, error) {
	if enc == "" {
		return "", nil
	}
	raw, err := base64.StdEncoding.DecodeString(enc)
	if err != nil {
		return "", err
	}
	var out windows.DataBlob
	if err := windows.CryptUnprotectData(blob(raw), nil, nil, 0, nil, windows.CRYPTPROTECT_UI_FORBIDDEN, &out); err != nil {
		return "", err
	}
	return string(takeBlob(&out)), nil
}
