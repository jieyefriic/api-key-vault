package vault

import (
	"bytes"
	"crypto/mlkem"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"maps"
	"os"
	"path/filepath"
	"regexp"
)

const maxRequest = 1024 * 1024

type proposal struct{ KEM, Body []byte }

var requestName = regexp.MustCompile("^[a-f0-9]{64}$")
var bad = errors.New("无效的写入申请")

func (s *Store) request(name string) string { return filepath.Join(s.Dir, "inbox", name+".box") }

// Propose only needs the public half. It never asks the OS for a device key.
func Propose(dir string, r io.Reader) (string, error) {
	var x Item
	b, err := io.ReadAll(io.LimitReader(r, maxRequest+1))
	defer clear(b)
	dec := json.NewDecoder(bytes.NewReader(b))
	dec.DisallowUnknownFields()
	if err != nil || len(b) > maxRequest || dec.Decode(&x) != nil || dec.Decode(new(any)) != io.EOF || x.Origin != nil || x.ID != "" || x.Notes != "" || x.Pinned || x.Archived {
		return "", bad
	}
	if err = validate(&x, nil); err != nil {
		return "", err
	}
	s := Store{Dir: dir}
	raw, err := read(s.path(), maxFile)
	var e envelope
	if err != nil || json.Unmarshal(raw, &e) != nil || e.Header.Version != 1 {
		return "", errors.New("请先打开 Vault Desktop 创建本地库")
	}
	pub, err := mlkem.NewEncapsulationKey768(e.Header.Public)
	if err != nil {
		return "", bad
	}
	k, c := pub.Encapsulate()
	defer clear(k)
	data := packed(x)
	defer clear(data)
	body, err := crypt(k, data, c, true)
	if err != nil {
		return "", bad
	}
	box := packed(proposal{c, body})
	sum := sha256.Sum256(box)
	name := hex.EncodeToString(sum[:])
	folder := filepath.Join(dir, "inbox")
	if os.MkdirAll(folder, 0700) != nil {
		return "", errDisk
	}
	return name, atomic(s.request(name), box, true)
}
func (s *Store) decode(name string) (Item, error) {
	var x Item
	var p proposal
	if !requestName.MatchString(name) || s.db.Handled[name] {
		return x, bad
	}
	b, err := read(s.request(name), 2*maxRequest)
	sum := sha256.Sum256(b)
	if err != nil || hex.EncodeToString(sum[:]) != name || json.Unmarshal(b, &p) != nil {
		return x, bad
	}
	priv, err := mlkem.NewDecapsulationKey768(s.db.Seed)
	if err != nil {
		return x, bad
	}
	k, err := priv.Decapsulate(p.KEM)
	if err != nil {
		return x, bad
	}
	defer clear(k)
	plain, err := crypt(k, p.Body, p.KEM, false)
	defer clear(plain)
	if err != nil || json.Unmarshal(plain, &x) != nil || x.Origin != nil || x.ID != "" || x.Notes != "" || validate(&x, nil) != nil {
		return Item{}, bad
	}
	return x, nil
}
func (s *Store) Inbox() []Item {
	out := []Item{}
	if !s.Open() {
		return out
	}
	entries, _ := os.ReadDir(filepath.Join(s.Dir, "inbox"))
	for _, e := range entries {
		if !e.Type().IsRegular() || filepath.Ext(e.Name()) != ".box" {
			continue
		}
		name := e.Name()[:len(e.Name())-4]
		if v, err := s.decode(name); err == nil {
			v.ID = name
			out = append(out, redact(v))
		}
		if len(out) >= 100 {
			break
		}
	}
	return out
}
func (s *Store) Decide(name string, accept bool) (string, error) {
	if !s.Touch() {
		return "", ErrLocked
	}
	x, err := s.decode(name)
	if err != nil {
		return "", err
	}
	db := s.clone()
	key := ""
	if accept {
		key, err = put(&db, x)
		if err != nil {
			return "", err
		}
	}
	db.Handled = maps.Clone(db.Handled)
	db.Handled[name] = true
	if err = s.save(db, false); err != nil {
		return "", err
	}
	os.Remove(s.request(name))
	return key, nil
}
