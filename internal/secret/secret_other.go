//go:build !windows

package secret

import "encoding/base64"

// Di luar Windows tidak ada DPAPI; data hanya di-encode (bukan enkripsi kuat).
func Encrypt(plain string) (string, error) {
	return base64.StdEncoding.EncodeToString([]byte(plain)), nil
}

func Decrypt(enc string) (string, error) {
	b, err := base64.StdEncoding.DecodeString(enc)
	return string(b), err
}
