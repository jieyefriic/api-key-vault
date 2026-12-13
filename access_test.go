package main

import (
	"bytes"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"vaultdesktop/internal/bridge"
	"vaultdesktop/internal/vault"
)

type temporaryDevice struct{}

func (temporaryDevice) Protect(b []byte) ([]byte, error)   { return bytes.Clone(b), nil }
func (temporaryDevice) Unprotect(b []byte) ([]byte, error) { return bytes.Clone(b), nil }

const testPass = "only for synthetic tests"

func testApp(t *testing.T) (*App, bridge.Request) {
	t.Helper()
	dir := t.TempDir()
	a := &App{s: &vault.Store{Dir: dir, Device: temporaryDevice{}}}
	if e := a.Unlock(testPass, true); e != nil {
		t.Fatal(e)
	}
	id, e := a.Put(vault.Item{Provider: "deepseek", Kind: "api", Env: "dev", Label: "sample", Notes: "private-note", Fields: []vault.Field{{Name: "API_KEY", Value: "fixture-value"}}})
	if e != nil {
		t.Fatal(e)
	}
	return a, bridge.Request{Op: "run", Dir: dir, Program: filepath.Join(dir, "example"), Fingerprint: strings.Repeat("a", 64), ID: id}
}
func pending(t *testing.T, a *App, r bridge.Request, gone <-chan struct{}) (*Approval, <-chan bridge.Reply) {
	t.Helper()
	ch := make(chan bridge.Reply, 1)
	go func() { ch <- a.request(r, gone) }()
	for range 500 {
		if p := a.AccessStatus().Prompt; p != nil {
			return p, ch
		}
		select {
		case <-ch:
			t.Fatal("unexpected reply without confirmation")
		default:
		}
		time.Sleep(2 * time.Millisecond)
	}
	t.Fatal("missing prompt")
	return nil, nil
}
func answer(t *testing.T, a *App, r bridge.Request, choice string) bridge.Reply {
	t.Helper()
	p, ch := pending(t, a, r, nil)
	if e := a.AnswerAccess(p.Token, choice); e != nil {
		t.Fatal(e)
	}
	return <-ch
}
func TestAccessScope(t *testing.T) {
	a, r := testApp(t)
	locked := func() {
		a.Lock()
		if v := a.request(r, nil); v.Error == "" || v.Value != "" {
			t.Fatal("allowed while locked")
		}
		if e := a.Unlock(testPass, false); e != nil {
			t.Fatal(e)
		}
	}
	check := func(v bridge.Reply) {
		if v.Value != "fixture-value" || v.As != "DEEPSEEK_API_KEY" {
			t.Fatal("run failed")
		}
	}
	check(answer(t, a, r, "once"))
	check(answer(t, a, r, "session"))
	check(a.request(r, nil))
	locked()
	check(answer(t, a, r, "always"))
	locked()
	check(a.request(r, nil))
	for _, k := range []string{"dir", "command", "variable", "program"} {
		other := r
		switch k {
		case "dir":
			other.Dir = t.TempDir()
		case "command":
			other.Fingerprint = strings.Repeat("b", 64)
		case "variable":
			other.As = "ANOTHER_KEY"
		case "program":
			other.Program += "2"
		}
		if v := answer(t, a, other, "deny"); v.Value != "" || v.Error == "" {
			t.Fatal("unexpected permission", k)
		}
	}
	get := bridge.Request{Op: "get", Dir: r.Dir, ID: r.ID}
	p, ch := pending(t, a, get, nil)
	if a.AnswerAccess(p.Token, "always") == nil || a.AnswerAccess("bad", "once") == nil || a.AnswerAccess(p.Token, "session") == nil {
		t.Fatal("invalid get scope")
	}
	a.AnswerAccess(p.Token, "once")
	if v := <-ch; v.Value != "fixture-value" {
		t.Fatal("get failed")
	}
	if e := a.RevokeAccess(r.ID); e != nil {
		t.Fatal(e)
	}
	check(answer(t, a, r, "always"))
	x := a.Status().Items[0]
	x.Label = "edited"
	if _, e := a.Put(x); e != nil {
		t.Fatal(e)
	}
	check(answer(t, a, r, "session"))
	if e := a.Action(r.ID, "archive"); e != nil {
		t.Fatal(e)
	}
	if a.request(r, nil).Value != "" || len(a.AccessStatus().Session) > 0 {
		t.Fatal("archive did not revoke")
	}
}
func TestListAndCancel(t *testing.T) {
	a, r := testApp(t)
	l := bridge.Request{Op: "list", Dir: r.Dir}
	v := answer(t, a, l, "session")
	b, _ := json.Marshal(v)
	if len(v.Items) != 1 || bytes.Contains(b, []byte("fixture-value")) || bytes.Contains(b, []byte("private-note")) {
		t.Fatal("list scope")
	}
	if len(a.request(l, nil).Items) != 1 {
		t.Fatal("session not applied")
	}
	l.Dir = t.TempDir()
	if answer(t, a, l, "deny").Error == "" {
		t.Fatal("directory mismatch")
	}
	gone := make(chan struct{})
	_, ch := pending(t, a, r, gone)
	close(gone)
	if (<-ch).Error == "" || a.AccessStatus().Prompt != nil {
		t.Fatal("disconnected request retained")
	}
	p, ch := pending(t, a, r, nil)
	a.Lock()
	if (<-ch).Error == "" || a.AnswerAccess(p.Token, "once") == nil {
		t.Fatal("stale request")
	}
}
func TestAmbiguousAndMultiField(t *testing.T) {
	a, r := testApp(t)
	id, e := a.Put(vault.Item{Label: "pair", Provider: "deepseek", Kind: "pair", Env: "prod", Fields: []vault.Field{{Name: "ACCESS_KEY_ID", Value: "fixture-id"}, {Name: "SECRET_ACCESS_KEY", Value: "fixture-secret"}}})
	if e != nil {
		t.Fatal(e)
	}
	r.ID = ""
	r.Provider = "deepseek"
	if !strings.Contains(a.request(r, nil).Error, "multiple") {
		t.Fatal("ambiguous")
	}
	r.ID = id
	if !strings.Contains(a.request(r, nil).Error, "--field") {
		t.Fatal("field required")
	}
	r.Field = "ACCESS_KEY_ID"
	r.As = "MY_ACCESS_ID"
	v := answer(t, a, r, "always")
	if v.Value != "fixture-id" || v.As != r.As {
		t.Fatal("wrong field")
	}
	r.Field = "SECRET_ACCESS_KEY"
	answer(t, a, r, "deny")
	if e := a.RevokeAccess(""); e != nil || len(a.AccessStatus().Persistent) > 0 {
		t.Fatal("revoke all")
	}
	raw, _ := os.ReadFile(filepath.Join(a.s.Dir, "vault.v1"))
	if bytes.Contains(raw, []byte("fixture-id")) || bytes.Contains(raw, []byte(r.Program)) {
		t.Fatal("plaintext")
	}
}

func TestPreviewIsDesktopOnly(t *testing.T) {
	a, r := testApp(t)
	x := a.Status().Items[0]
	x.Fields[0].Value = "demo-hidden-center-7Z9J"
	if _, err := a.Put(x); err != nil {
		t.Fatal(err)
	}
	status := a.Status()
	if status.Previews[x.ID] != "demo••••7Z9J" || status.Items[0].Fields[0].Value != "" {
		t.Fatal("invalid desktop redaction")
	}
	v := answer(t, a, bridge.Request{Op: "list", Dir: r.Dir}, "once")
	b, err := json.Marshal(v)
	if err != nil || len(v.Items) != 1 || bytes.Contains(b, []byte("7Z9J")) || bytes.Contains(b, []byte("demo")) {
		t.Fatal("unexpected agent metadata")
	}
	x.Fields[0].Value = "next-new-secret-2wJg"
	if _, err := a.Put(x); err != nil {
		t.Fatal(err)
	}
	if a.Status().Previews[x.ID] != "next••••2wJg" {
		t.Fatal("stale preview")
	}
	a.Lock()
	if len(a.Status().Previews) != 0 {
		t.Fatal("locked preview")
	}
}
