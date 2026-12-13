package vault

import (
	"bytes"
	"os"
	"path/filepath"
	"testing"
)

func TestMigration(t *testing.T) {
	dir := t.TempDir()
	s := &Store{Dir: dir, Device: &fake{}}
	old := filepath.Join(dir, "old.json")
	data := []byte(`{"projects":[{"id":"a","name":"Example","notes":"A note"}],"keys":[{"id":"b","provider":"custom","label":"Example","type":"prod","project_id":"a","value":"synthetic-value","updatedAt":"2026-12-01T00:00:00Z"}]}`)
	if os.WriteFile(old, data, 0600) != nil {
		t.Fatal("fixture")
	}
	if n, e := s.Migrate(old); e != nil || n != 1 || s.Open() || !s.Pending() {
		t.Fatal("migration", e)
	}
	if _, e := s.Migrate(old); e == nil {
		t.Fatal("replaced")
	}
	raw, _ := os.ReadFile(s.path())
	if bytes.Contains(raw, []byte("synthetic-value")) || s.Unlock(pass) == nil || s.List() != nil {
		t.Fatal("exposure")
	}
	if s.FinishSetup(pass, func() bool { return false }) == nil || s.Open() {
		t.Fatal("auth")
	}
	if _, e := s.VerifyMigration(old); e != nil {
		t.Fatal(e)
	}
	if e := s.FinishSetup(pass, func() bool { return true }); e != nil || s.Pending() {
		t.Fatal(e)
	}
	s.Lock()
	if s.Unlock("not the password") == nil || s.Unlock(pass) != nil {
		t.Fatal("passphrase")
	}
	a := s.List()[0]
	if a.Origin.ProjectNotes != "A note" || a.Provider != "custom" || a.Project != "Example" || a.Env != "prod" {
		t.Fatal("metadata")
	}
	if v, _ := s.Value(a.ID, "API_KEY"); v != "synthetic-value" {
		t.Fatal("value")
	}
	if _, e := s.VerifyMigration(old); e == nil {
		t.Fatal("staging still accessible")
	}
	if b, _ := os.ReadFile(old); !bytes.Equal(b, data) {
		t.Fatal("modified source")
	}
}
