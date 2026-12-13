package main

import (
	"bytes"
	"crypto/rand"
	"testing"
)

func TestDPAPI(t *testing.T) {
	plain := make([]byte, 32)
	rand.Read(plain)
	d := systemDevice{}
	sealed, err := d.Protect(plain)
	if err != nil || bytes.Equal(sealed, plain) {
		t.Fatal("DPAPI protect failed")
	}
	decoded, err := d.Unprotect(sealed)
	if err != nil || !bytes.Equal(decoded, plain) {
		t.Fatal("DPAPI round trip failed")
	}
	sealed[len(sealed)-1] ^= 1
	if _, err = d.Unprotect(sealed); err == nil {
		t.Fatal("tampered DPAPI data accepted")
	}
}
