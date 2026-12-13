package vault

import (
	"crypto/tls"
	"crypto/x509"
	"errors"
	"slices"
	"strings"
	"time"
	"unicode"
)

type Field struct{ Name, Value string }
type Origin struct{ ID, CreatedAt, UpdatedAt, ProjectID, ProjectNotes, ProjectColor string }
type Item struct {
	Origin                                         *Origin
	ID, Provider, Label, Kind, Project, Env, Notes string
	Fields                                         []Field
	Pinned, Archived                               bool
	Updated, Expires                               int64
	Subject                                        string
}

var namesByKind = map[string][]string{"api": {"API_KEY"}, "token": {"TOKEN"}, "pair": {"ACCESS_KEY_ID", "SECRET_ACCESS_KEY"}, "login": {"USERNAME", "PASSWORD"}, "pem": {"CERTIFICATE", "PRIVATE_KEY"}, "oauth": {"CLIENT_ID", "CLIENT_SECRET"}}
var errMissing = errors.New("找不到这条凭据，请刷新")
var errInvalid = errors.New("请检查名称、供应商、环境和字段")

func check(t string) bool {
	return len(t) <= 192 && strings.IndexFunc(t, func(r rune) bool { return unicode.IsControl(r) || unicode.Is(unicode.Cf, r) }) < 0
}
func validate(x *Item, prev *Item) error {
	x.Provider = strings.ToLower(strings.TrimSpace(x.Provider))
	x.Label = strings.TrimSpace(x.Label)
	x.Project = strings.TrimSpace(x.Project)
	if x.Provider == "" || x.Label == "" || !check(x.Provider) || !check(x.Label) || !check(x.Project) || len(x.Notes) > 4096 || !slices.Contains([]string{"dev", "test", "staging", "prod"}, x.Env) {
		return errInvalid
	}
	names, ok := namesByKind[x.Kind]
	if !ok || len(x.Fields) != len(names) {
		return errInvalid
	}
	if prev != nil && prev.Kind != x.Kind {
		return errors.New("不能更改既有凭据的类型")
	}
	for j, f := range x.Fields {
		if f.Name != names[j] || len(f.Value) > 256<<10 {
			return errInvalid
		}
		if f.Value == "" && prev != nil {
			x.Fields[j].Value = prev.Fields[j].Value
		}
		if strings.ContainsRune(x.Fields[j].Value, 0) || strings.TrimSpace(x.Fields[j].Value) == "" {
			return errors.New("请填写所有凭据字段")
		}
	}
	x.Subject = ""
	x.Expires = 0
	if x.Kind == "pem" {
		p, e := tls.X509KeyPair([]byte(x.Fields[0].Value), []byte(x.Fields[1].Value))
		if e != nil {
			return errors.New("请提供匹配的 PEM 证书和未加口令的私钥")
		}
		c, e := x509.ParseCertificate(p.Certificate[0])
		if e != nil {
			return errors.New("证书格式无效")
		}
		x.Expires = c.NotAfter.Unix()
		x.Subject = c.Subject.CommonName
	}
	return nil
}
func redact(x Item) Item {
	fields := make([]Field, len(x.Fields))
	for j, f := range x.Fields {
		fields[j].Name = f.Name
	}
	x.Fields = fields
	return x
}
func (s *Store) List() []Item {
	if !s.Open() {
		return nil
	}
	out := make([]Item, 0, len(s.db.Items))
	for _, x := range s.db.Items {
		out = append(out, redact(x))
	}
	return out
}
func index(db database, k string) int {
	return slices.IndexFunc(db.Items, func(x Item) bool { return x.ID == k })
}
func put(db *database, x Item) (string, error) {
	x.Fields = slices.Clone(x.Fields)
	var prev *Item
	if x.ID != "" {
		i := index(*db, x.ID)
		if i < 0 {
			return "", errMissing
		}
		prev = &db.Items[i]
		x.Origin = prev.Origin
		if prev.Project != x.Project {
			x.Origin = nil
		}
		x.Pinned = prev.Pinned
		x.Archived = prev.Archived
	} else {
		x.ID = id()
		x.Pinned = false
		x.Archived = false
	}
	if err := validate(&x, prev); err != nil {
		return "", err
	}
	for _, v := range db.Items {
		if x.ID != v.ID && !v.Archived && x.Provider == v.Provider && x.Project == v.Project && x.Env == v.Env && strings.EqualFold(x.Label, v.Label) {
			return "", errors.New("同一项目和环境已存在同名凭据，请调整名称")
		}
	}
	x.Updated = time.Now().Unix()
	if prev != nil {
		*prev = x
	} else {
		db.Items = append(db.Items, x)
	}
	return x.ID, nil
}
func (s *Store) clone() database { d := s.db; d.Items = slices.Clone(d.Items); return d }
func (s *Store) Put(x Item) (string, error) {
	if !s.Touch() {
		return "", ErrLocked
	}
	x.Origin = nil
	db := s.clone()
	key, err := put(&db, x)
	if err != nil {
		return "", err
	}
	db.dropGrants(key)
	return key, s.save(db, false)
}
func (s *Store) Action(key, op string) error {
	if !s.Touch() {
		return ErrLocked
	}
	db := s.clone()
	i := index(db, key)
	if i < 0 {
		return errMissing
	}
	v := &db.Items[i]
	switch op {
	case "pin":
		v.Pinned = !v.Pinned
	case "archive":
		db.dropGrants(key)
		v.Archived = true
	case "restore":
		v.Archived = false
		if _, e := put(&db, *v); e != nil {
			return e
		}
	case "delete":
		db.dropGrants(key)
		if !v.Archived {
			return errors.New("请先归档")
		}
		db.Items = slices.Delete(db.Items, i, i+1)
	default:
		return errInvalid
	}
	return s.save(db, false)
}
func (s *Store) Value(key, name string) (string, error) {
	s.Touch()
	return s.AgentValue(key, name)
}

// Background CLI activity must not extend the desktop idle timeout.
func (s *Store) AgentValue(key, name string) (string, error) {
	if !s.Open() {
		return "", ErrLocked
	}
	i := index(s.db, key)
	if i < 0 || s.db.Items[i].Archived {
		return "", errMissing
	}
	for _, f := range s.db.Items[i].Fields {
		if f.Name == name {
			return f.Value, nil
		}
	}
	return "", errMissing
}
