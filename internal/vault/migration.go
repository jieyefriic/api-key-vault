package vault

import (
	"bytes"
	"crypto/mlkem"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"os"
	"reflect"
	"strings"
	"time"
	"unicode/utf8"
)

// The first-run envelope is device-only. Normal Unlock rejects it. It is
// replaced atomically after macOS owner authentication and passphrase setup.
const setupVersion = 2

var errMigration = errors.New("旧库校验失败，未切换")

type legacyFile struct {
	Keys []struct {
		ID, Provider, Label, Value, Notes, Type, CreatedAt, UpdatedAt string
		Project                                                       string `json:"project_id"`
	}
	Projects []struct{ ID, Name, Notes, Color string }
}

func legacyItems(path string) ([]Item, error) {
	b, err := read(path, 32<<20)
	defer clear(b)
	var source legacyFile
	if err != nil || json.Unmarshal(b, &source) != nil || len(source.Keys) == 0 {
		return nil, errMigration
	}
	projects := map[string]struct{ Name, Notes, Color string }{}
	for _, p := range source.Projects {
		projects[p.ID] = struct{ Name, Notes, Color string }{p.Name, p.Notes, p.Color}
	}
	var db database
	for _, r := range source.Keys {
		p := projects[r.Project]
		if r.Project != "" && p.Name == "" {
			return nil, errMigration
		}
		v := Item{Provider: r.Provider, Label: r.Label, Project: p.Name, Notes: r.Notes, Env: r.Type, Kind: "api", Fields: []Field{{"API_KEY", r.Value}}}
		if _, err := put(&db, v); err != nil {
			return nil, errMigration
		}
		item := &db.Items[len(db.Items)-1]
		if item.Label != r.Label || item.Provider != r.Provider || item.Project != p.Name || item.Fields[0].Value != r.Value {
			return nil, errMigration
		}
		stamp, e := time.Parse(time.RFC3339, r.UpdatedAt)
		if e != nil {
			return nil, errMigration
		}
		item.Updated = stamp.Unix()
		item.Origin = &Origin{r.ID, r.CreatedAt, r.UpdatedAt, r.Project, p.Notes, p.Color}
	}
	return db.Items, nil
}
func (s *Store) Pending() bool {
	if s.Open() {
		return false
	}
	b, e := read(s.path(), maxFile)
	var env struct{ Header header }
	return e == nil && json.Unmarshal(b, &env) == nil && env.Header.Version == setupVersion
}
func (s *Store) staged() (database, header, [32]byte, error) {
	var db database
	var e envelope
	raw, err := read(s.path(), maxFile)
	sum := sha256.Sum256(raw)
	if err != nil || json.Unmarshal(raw, &e) != nil || e.Header.Version != setupVersion {
		return db, header{}, sum, errOpen
	}
	key, err := s.Device.Unprotect(e.Header.Device)
	defer clear(key)
	if err != nil || len(key) != 32 {
		return db, header{}, sum, errOpen
	}
	plain, err := crypt(key, e.Body, packed(e.Header), false)
	defer clear(plain)
	if err != nil || json.Unmarshal(plain, &db) != nil || db.Handled == nil {
		return database{}, header{}, sum, errOpen
	}
	pair, err := mlkem.NewDecapsulationKey768(db.Seed)
	if err != nil || !bytes.Equal(pair.EncapsulationKey().Bytes(), e.Header.Public) {
		return database{}, header{}, sum, errOpen
	}
	return db, e.Header, sum, nil
}
func (s *Store) VerifyMigration(path string) (int, error) {
	items, err := legacyItems(path)
	if err != nil {
		return 0, err
	}
	db, _, _, err := s.staged()
	defer clear(db.Seed)
	if err != nil || len(items) != len(db.Items) {
		return 0, errMigration
	}
	for i := range items {
		items[i].ID = db.Items[i].ID
		if !reflect.DeepEqual(items[i], db.Items[i]) {
			return 0, errMigration
		}
	}
	return len(items), nil
}
func (s *Store) Migrate(path string) (int, error) {
	if s.Exists() || s.Open() {
		return 0, errMigration
	}
	items, err := legacyItems(path)
	if err != nil {
		return 0, err
	}
	if os.MkdirAll(s.Dir, 0700) != nil {
		return 0, errDisk
	}
	pair, err := mlkem.GenerateKey768()
	if err != nil {
		return 0, errDisk
	}
	k := random(32)
	defer clear(k)
	ref, err := s.Device.Protect(k)
	if err != nil {
		return 0, errOpen
	}
	recovered, err := s.Device.Unprotect(ref)
	defer clear(recovered)
	if err != nil || !bytes.Equal(k, recovered) {
		return 0, errOpen
	}
	tmp := Store{Dir: s.Dir, head: header{setupVersion, random(16), ref, pair.EncapsulationKey().Bytes()}, key: k, last: time.Now()}
	defer tmp.Lock()
	if err := tmp.save(database{Seed: pair.Bytes(), Items: items, Handled: map[string]bool{}}, true); err != nil {
		return 0, err
	}
	return s.VerifyMigration(path)
}
func (s *Store) FinishSetup(pass string, authenticate func() bool) error {
	if s.Open() || !s.Pending() {
		return errOpen
	}
	if utf8.RuneCountInString(strings.TrimSpace(pass)) < 12 || len(pass) > 1024 {
		return errors.New("请设置至少 12 个字符的本地口令")
	}
	if !authenticate() {
		return errors.New("需要通过 Mac 身份验证才能设置口令")
	}
	db, h, sum, err := s.staged()
	if err != nil {
		return err
	}
	device, err := s.Device.Unprotect(h.Device)
	defer clear(device)
	if err != nil || len(device) != 32 {
		return errOpen
	}
	h.Version = 1
	h.Salt = random(16)
	s.head = h
	s.hash = sum
	s.key = derive(pass, device, h.Salt)
	s.last = time.Now()
	err = s.save(db, false)
	s.Lock()
	if err != nil {
		return err
	}
	return s.Unlock(pass)
}
