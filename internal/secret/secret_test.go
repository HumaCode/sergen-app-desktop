package secret

import "testing"

func TestRoundTrip(t *testing.T) {
	enc, err := Encrypt("abcd efgh ijkl mnop")
	if err != nil {
		t.Fatal(err)
	}
	if enc == "abcd efgh ijkl mnop" || enc == "" {
		t.Fatalf("tidak terenkripsi: %q", enc)
	}
	dec, err := Decrypt(enc)
	if err != nil || dec != "abcd efgh ijkl mnop" {
		t.Fatalf("dekripsi: %q %v", dec, err)
	}
	if e, _ := Encrypt(""); e != "" {
		t.Fatal("string kosong harus tetap kosong")
	}
}
