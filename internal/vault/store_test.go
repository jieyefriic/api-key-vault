package vault

import (
	"bytes"
	"crypto/ed25519"
	"crypto/rand"
	"crypto/x509"
	"encoding/json"
	"encoding/pem"
	"math/big"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

type fake struct{ key []byte }

func (f *fake) Protect(k []byte) ([]byte, error) { f.key = bytes.Clone(k); return []byte("ref"), nil }
func (f *fake) Unprotect([]byte) ([]byte, error) { return bytes.Clone(f.key), nil }

const pass = "synthetic test passphrase"

func fixture(t *testing.T) *Store {
	s := &Store{Dir: t.TempDir(), Device: &fake{}}
	if err := s.Create(pass); err != nil {
		t.Fatal(err)
	}
	return s
}
func sample() Item {
	return Item{Label: "Test label", Provider: "custom", Env: "dev", Kind: "api", Fields: []Field{{"API_KEY", "test-only-dummy"}}}
}
func TestLifecycle(t *testing.T) {
	s := fixture(t)
	x := sample()
	k, e := s.Put(x)
	if e != nil {
		t.Fatal(e)
	}
	a := s.List()[0]
	if a.Fields[0].Value != "" || a.Provider != "custom" {
		t.Fatal("unexpected metadata")
	}
	a.Label = "Edited"
	if _, e = s.Put(a); e != nil {
		t.Fatal(e)
	}
	raw, _ := os.ReadFile(s.path())
	for _, v := range []string{a.Label, x.Fields[0].Value, pass} {
		if bytes.Contains(raw, []byte(v)) {
			t.Fatal("plaintext")
		}
	}
	s.Lock()
	if _, e = s.Value(k, "API_KEY"); e == nil || s.List() != nil {
		t.Fatal("locked value")
	}
	if s.Create(pass) == nil || s.Unlock("wrong") == nil {
		t.Fatal("auth")
	}
	d := s.Device
	s.Device = &fake{random(32)}
	if s.Unlock(pass) == nil {
		t.Fatal("wrong device")
	}
	s.Device = d
	if e = s.Unlock(pass); e != nil {
		t.Fatal(e)
	}
	if val, e := s.Value(k, "API_KEY"); val != x.Fields[0].Value || e != nil || s.List()[0].Provider != "custom" {
		t.Fatal("edit damaged value or provider")
	}
	if s.Action(k, "delete") == nil {
		t.Fatal("unsafe delete")
	}
	for _, op := range []string{"pin", "archive", "restore", "archive", "delete"} {
		if e = s.Action(k, op); e != nil {
			t.Fatal(e)
		}
	}
	if len(s.List()) != 0 {
		t.Fatal("delete")
	}
	s.last = time.Now().Add(-6 * time.Minute)
	if s.Open() {
		t.Fatal("timeout")
	}
}
func TestAgent(t *testing.T) {
	s := fixture(t)
	s.Lock()
	x := sample()
	name, e := Propose(s.Dir, bytes.NewReader(packed(x)))
	if e != nil {
		t.Fatal(e)
	}
	b, _ := os.ReadFile(s.request(name))
	if bytes.Contains(b, []byte(x.Label)) || bytes.Contains(b, []byte(x.Fields[0].Value)) {
		t.Fatal("inbox plaintext")
	}
	if _, e = s.Decide(name, true); e == nil {
		t.Fatal("locked")
	}
	if e = s.Unlock(pass); e != nil {
		t.Fatal(e)
	}
	if len(s.List()) != 0 || len(s.Inbox()) != 1 || s.Inbox()[0].Fields[0].Value != "" {
		t.Fatal("inbox")
	}
	if _, e = s.Decide(name, true); e != nil {
		t.Fatal(e)
	}
	os.WriteFile(s.request(name), b, 0600)
	if _, e = s.Decide(name, true); e == nil {
		t.Fatal("replay")
	}
	name, e = Propose(s.Dir, bytes.NewReader(packed(x)))
	if e != nil {
		t.Fatal(e)
	}
	if _, e = s.Decide(name, true); e == nil {
		t.Fatal("overwrite")
	}
	if _, e = s.Decide(name, false); e != nil || len(s.List()) != 1 {
		t.Fatal("reject")
	}
	x.ID = s.List()[0].ID
	if _, e = Propose(s.Dir, bytes.NewReader(packed(x))); e == nil {
		t.Fatal("agent selects ID")
	}
}
func TestDiskChanged(t *testing.T) {
	s := fixture(t)
	raw, _ := os.ReadFile(s.path())
	var box envelope
	if err := json.Unmarshal(raw, &box); err != nil {
		t.Fatal(err)
	}
	box.Body[1] ^= 1
	os.WriteFile(s.path(), packed(box), 0600)
	if _, e := s.Put(sample()); e == nil || len(s.List()) > 0 {
		t.Fatal("changed file")
	}
	s.Lock()
	if s.Unlock(pass) == nil {
		t.Fatal("tamper")
	}
}
func TestLegacy(t *testing.T) {
	s := fixture(t)
	p := filepath.Join(s.Dir, "old.json")
	old := "{\"keys\":[{\"label\":\"sample\",\"provider\":\"custom\",\"project_id\":\"p\",\"type\":\"prod\",\"value\":\"synthetic\"}],\"projects\":[{\"id\":\"p\",\"name\":\"Example\"}]}"
	os.WriteFile(p, []byte(old), 0600)
	if n, e := s.Import(p); n != 1 || e != nil || s.List()[0].Project != "Example" || s.List()[0].Provider != "custom" {
		t.Fatal("import")
	}
	if n, e := s.Import(p); n != 0 || e != nil {
		t.Fatal("duplicate")
	}
	b, _ := os.ReadFile(p)
	if string(b) != old {
		t.Fatal("source changed")
	}
}
func TestPEM(t *testing.T) {
	pub, priv, _ := ed25519.GenerateKey(rand.Reader)
	tpl := &x509.Certificate{SerialNumber: big.NewInt(1), NotAfter: time.Now().Add(time.Hour)}
	der, _ := x509.CreateCertificate(rand.Reader, tpl, tpl, pub, priv)
	key, _ := x509.MarshalPKCS8PrivateKey(priv)
	x := sample()
	x.Kind = "pem"
	x.Fields = []Field{{"CERTIFICATE", string(pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: der}))}, {"PRIVATE_KEY", string(pem.EncodeToMemory(&pem.Block{Type: "PRIVATE KEY", Bytes: key}))}}
	if validate(&x, nil) != nil || x.Expires == 0 {
		t.Fatal("valid pair")
	}
	_, other, _ := ed25519.GenerateKey(rand.Reader)
	key, _ = x509.MarshalPKCS8PrivateKey(other)
	x.Fields[1].Value = string(pem.EncodeToMemory(&pem.Block{Type: "PRIVATE KEY", Bytes: key}))
	if validate(&x, nil) == nil {
		t.Fatal("wrong pair")
	}
	x.Fields[1].Value = strings.Repeat("x", 300000)
	if validate(&x, nil) == nil {
		t.Fatal("oversized")
	}
}
func TestPortableBackup(t *testing.T) {
	src, dst := fixture(t), fixture(t)
	k, _ := src.Put(sample())
	src.Action(k, "pin")
	path := filepath.Join(t.TempDir(), "backup.vaultbackup")
	pw := "synthetic independent backup"
	if src.Backup(path, "incorrect", pw) == nil {
		t.Fatal("reauth")
	}
	if err := src.Backup(path, pass, pw); err != nil {
		t.Fatal(err)
	}
	if _, e := dst.Restore(path, "bad"); e == nil {
		t.Fatal("backup password")
	}
	if n, e := dst.Restore(path, pw); n != 1 || e != nil {
		t.Fatal("restore")
	}
	if _, e := dst.Restore(path, pw); e == nil {
		t.Fatal("nonempty restore")
	}
	dst.Lock()
	if e := dst.Unlock(pass); e != nil {
		t.Fatal(e)
	}
	x := dst.List()[0]
	v, e := dst.Value(x.ID, "API_KEY")
	if e != nil || !x.Pinned || v != sample().Fields[0].Value {
		t.Fatal("restore mismatch")
	}
}
