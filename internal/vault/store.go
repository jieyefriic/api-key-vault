package vault

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"crypto/hmac"
	"crypto/mlkem"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"time"
	"unicode/utf8"

	"golang.org/x/crypto/argon2"
)

const fileName = "vault.v1"
const maxFile = 64 << 20

var ErrLocked = errors.New("请先解锁凭据库")
var errDisk = errors.New("无法保存，请检查空间、目录权限及文件是否已被其他窗口修改")
var errOpen = errors.New("无法解锁，请检查口令、系统凭据和库文件")

type Device interface {
	Protect([]byte) ([]byte, error)
	Unprotect([]byte) ([]byte, error)
}
type header struct {
	Version              int
	Salt, Device, Public []byte
}
type envelope struct {
	Header header
	Body   []byte
}
type database struct {
	Seed    []byte
	Items   []Item
	Handled map[string]bool
	Grants  []Grant `json:",omitempty"`
}
type Store struct {
	Dir    string
	Device Device
	head   header
	key    []byte
	db     database
	hash   [32]byte
	last   time.Time
}

func Directory() (string, error) {
	base, err := os.UserConfigDir()
	if runtime.GOOS == "windows" {
		base = os.Getenv("LOCALAPPDATA")
	}
	if err != nil || !filepath.IsAbs(base) {
		return "", errDisk
	}
	return filepath.Join(base, "Vault Desktop"), nil
}
func random(n int) []byte { b := make([]byte, n); rand.Read(b); return b }
func id() string          { return hex.EncodeToString(random(16)) }
func packed(x any) []byte {
	b, err := json.Marshal(x)
	if err != nil {
		panic(err)
	}
	return b
}
func derive(pass string, device, salt []byte) []byte {
	p := argon2.IDKey([]byte(pass), salt, 3, 64*1024, 2, 32)
	defer clear(p)
	h := hmac.New(sha256.New, device)
	h.Write(p)
	return h.Sum(nil)
}
func crypt(key, data, aad []byte, encode bool) ([]byte, error) {
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	a, err := cipher.NewGCMWithRandomNonce(block)
	if err != nil {
		return nil, err
	}
	if encode {
		return a.Seal(nil, nil, data, aad), nil
	}
	return a.Open(nil, nil, data, aad)
}
func read(name string, limit int64) ([]byte, error) {
	f, err := os.Open(name)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	b, err := io.ReadAll(io.LimitReader(f, limit+1))
	if int64(len(b)) > limit {
		return nil, errDisk
	}
	return b, err
}
func atomic(name string, b []byte, newFile bool) error {
	f, err := os.CreateTemp(filepath.Dir(name), ".write-*")
	if err != nil {
		return errDisk
	}
	defer os.Remove(f.Name())
	_, err = f.Write(b)
	if err == nil {
		err = f.Sync()
	}
	if f.Close() != nil || err != nil {
		return errDisk
	}
	if newFile {
		err = os.Link(f.Name(), name)
	} else {
		err = os.Rename(f.Name(), name)
	}
	if err != nil {
		return errDisk
	}
	return nil
}
func (s *Store) path() string { return filepath.Join(s.Dir, fileName) }
func (s *Store) Exists() bool { _, e := os.Lstat(s.path()); return !errors.Is(e, os.ErrNotExist) }
func (s *Store) Lock()        { clear(s.key); clear(s.db.Seed); s.key = nil; s.db = database{} }
func (s *Store) Open() bool {
	if s.key != nil && time.Since(s.last) >= 5*time.Minute {
		s.Lock()
	}
	return s.key != nil
}
func (s *Store) Touch() bool {
	if !s.Open() {
		return false
	}
	s.last = time.Now()
	return true
}
func (s *Store) Create(pass string) error {
	if s.Exists() || s.Open() {
		return errors.New("本机已有凭据库")
	}
	if utf8.RuneCountInString(strings.TrimSpace(pass)) < 12 || len(pass) > 1024 {
		return errors.New("请设置至少 12 个字符的本地口令")
	}
	if os.MkdirAll(s.Dir, 0700) != nil {
		return errDisk
	}
	pair, err := mlkem.GenerateKey768()
	if err != nil {
		return errDisk
	}
	device := random(32)
	defer clear(device)
	ref, err := s.Device.Protect(device)
	if err != nil {
		return errors.New("系统凭据保护不可用，未创建凭据库")
	}
	s.head = header{1, random(16), ref, pair.EncapsulationKey().Bytes()}
	s.key = derive(pass, device, s.head.Salt)
	s.last = time.Now()
	if err = s.save(database{Seed: pair.Bytes(), Items: []Item{}, Handled: map[string]bool{}}, true); err != nil {
		s.Lock()
	}
	return err
}
func (s *Store) Unlock(pass string) error {
	if s.Open() {
		return errors.New("凭据库已解锁")
	}
	buf, err := read(s.path(), maxFile)
	var e envelope
	if err != nil || json.Unmarshal(buf, &e) != nil || e.Header.Version != 1 || len(e.Header.Salt) != 16 || len(pass) > 1024 {
		return errOpen
	}
	device, err := s.Device.Unprotect(e.Header.Device)
	defer clear(device)
	if err != nil || len(device) != 32 {
		return errOpen
	}
	k := derive(pass, device, e.Header.Salt)
	plain, err := crypt(k, e.Body, packed(e.Header), false)
	defer clear(plain)
	var db database
	if err != nil || json.Unmarshal(plain, &db) != nil || db.Handled == nil {
		clear(k)
		return errOpen
	}
	pair, err := mlkem.NewDecapsulationKey768(db.Seed)
	if err != nil || !bytes.Equal(pair.EncapsulationKey().Bytes(), e.Header.Public) {
		clear(k)
		return errOpen
	}
	s.head = e.Header
	s.db = db
	s.key = k
	s.hash = sha256.Sum256(buf)
	s.last = time.Now()
	return nil
}
func (s *Store) save(db database, first bool) error {
	if !s.Touch() {
		return ErrLocked
	}
	if !first {
		b, err := read(s.path(), maxFile)
		if err != nil || sha256.Sum256(b) != s.hash {
			return errDisk
		}
	}
	data := packed(db)
	defer clear(data)
	box, err := crypt(s.key, data, packed(s.head), true)
	if err != nil {
		return errDisk
	}
	b := packed(envelope{s.head, box})
	if len(b) > maxFile || atomic(s.path(), b, first) != nil {
		return errDisk
	}
	s.hash = sha256.Sum256(b)
	s.db = db
	return nil
}
