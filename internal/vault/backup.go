package vault

import (
	"crypto/hmac"
	"encoding/json"
	"errors"
	"golang.org/x/crypto/argon2"
	"strings"
	"unicode/utf8"
)

type backup struct{ Salt, Box []byte }

var errBackup = errors.New("备份口令错误或备份已损坏")

func backupKey(pass string, salt []byte) []byte {
	return argon2.IDKey([]byte(pass), salt, 3, 64*1024, 2, 32)
}

const purpose = "vault-desktop/portable/v1"

func (s *Store) Backup(path, local, pass string) error {
	if !s.Touch() {
		return ErrLocked
	}
	if utf8.RuneCountInString(strings.TrimSpace(pass)) < 16 || len(pass) > 1024 || pass == local {
		return errors.New("请使用与本地口令不同、至少 16 个字符的备份口令")
	}
	device, err := s.Device.Unprotect(s.head.Device)
	defer clear(device)
	if err != nil || len(device) != 32 {
		return errOpen
	}
	check := derive(local, device, s.head.Salt)
	defer clear(check)
	if !hmac.Equal(check, s.key) {
		return errOpen
	}
	salt := random(16)
	k := backupKey(pass, salt)
	defer clear(k)
	data := packed(s.db.Items)
	defer clear(data)
	box, err := crypt(k, data, []byte(purpose), true)
	if err != nil {
		return errDisk
	}
	return atomic(path, packed(backup{salt, box}), true)
}
func (s *Store) Restore(path, pass string) (int, error) {
	if !s.Touch() {
		return 0, ErrLocked
	}
	if len(s.db.Items) != 0 {
		return 0, errors.New("为避免覆盖，只能恢复到空库")
	}
	b, err := read(path, maxFile)
	var file backup
	if err != nil || json.Unmarshal(b, &file) != nil || len(file.Salt) != 16 || len(pass) > 1024 {
		return 0, errBackup
	}
	k := backupKey(pass, file.Salt)
	defer clear(k)
	data, err := crypt(k, file.Box, []byte(purpose), false)
	defer clear(data)
	var items []Item
	if err != nil || json.Unmarshal(data, &items) != nil {
		return 0, errBackup
	}
	for i := range items {
		if validate(&items[i], nil) != nil {
			return 0, errBackup
		}
		items[i].ID = id()
	}
	db := s.clone()
	db.Items = items
	if err := s.save(db, false); err != nil {
		return 0, err
	}
	return len(items), nil
}
