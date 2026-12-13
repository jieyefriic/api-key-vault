package main

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"path/filepath"
	"slices"
	"strings"
	"time"

	rt "github.com/wailsapp/wails/v2/pkg/runtime"
	"vaultdesktop/internal/bridge"
	"vaultdesktop/internal/vault"
)

// Set at build time. Only the matching CLI may request access.
var agentDigest string

type Approval struct {
	Token, Op, ID, Provider, Label, Project, Env, Field, As, Dir, Program string
	Args                                                                  []string
	Count                                                                 int
}
type pendingAccess struct {
	view   Approval
	result chan string
}
type accessState struct {
	pending *pendingAccess
	session []vault.Grant
	listing string
}
type AccessView struct {
	Prompt              *Approval
	Session, Persistent []vault.Grant
	Listing             string
	Available           bool
}

func (a *App) AccessStatus() AccessView {
	a.mu.Lock()
	defer a.mu.Unlock()
	v := AccessView{Available: a.available.Load()}
	if !a.s.Open() {
		return v
	}
	v.Session = slices.Clone(a.access.session)
	v.Listing = a.access.listing
	v.Persistent = a.s.Grants()
	if p := a.access.pending; p != nil {
		view := p.view
		v.Prompt = &view
	}
	return v
}
func (a *App) signalAccess(show bool) {
	if a.ctx == nil {
		return
	}
	if show {
		rt.Show(a.ctx)
		rt.WindowUnminimise(a.ctx)
		rt.WindowShow(a.ctx)
	}
	rt.EventsEmit(a.ctx, "access-changed")
}
func (a *App) listen() {
	if len(agentDigest) != 64 {
		return
	}
	a.available.Store(true)
	err := bridge.Serve(a.s.Dir, agentDigest, a.request)
	if err != nil {
		a.available.Store(false)
	}
}
func (a *App) cancelPending() {
	if p := a.access.pending; p != nil {
		a.access.pending = nil
		select {
		case p.result <- "deny":
		default:
		}
	}
}
func (a *App) endAccess() {
	a.cancelPending()
	a.access = accessState{}
}
func (a *App) invalidateAccess(id string) {
	a.access.session = slices.DeleteFunc(a.access.session, func(g vault.Grant) bool { return g.ID == id })
	if p := a.access.pending; p != nil && (p.view.ID == id || p.view.Op == "list") {
		a.cancelPending()
	}
}

func (a *App) RevokeAccess(id string) error {
	a.mu.Lock()
	defer a.mu.Unlock()
	if err := a.s.Revoke(id); err != nil {
		return err
	}
	if id == "" {
		a.endAccess()
	} else {
		a.invalidateAccess(id)
	}
	return nil
}
func (a *App) AnswerAccess(token, choice string) error {
	a.mu.Lock()
	defer a.mu.Unlock()
	p := a.access.pending
	if p == nil || token != p.view.Token || !a.s.Open() {
		return errors.New("授权申请已失效")
	}
	if choice != "deny" && choice != "once" && !(choice == "session" && p.view.Op != "get") && !(choice == "always" && p.view.Op == "run") {
		return errors.New("无效的授权范围")
	}
	select {
	case p.result <- choice:
		return nil
	default:
		return errors.New("授权申请已失效")
	}
}

func matches(items []vault.Item, r bridge.Request) []bridge.Entry {
	var entries []bridge.Entry
	for _, x := range items {
		if x.Archived || r.ID != "" && r.ID != x.ID || r.Provider != "" && r.Provider != x.Provider || r.Env != "" && r.Env != x.Env || r.Project != "" && r.Project != x.Project || r.Label != "" && r.Label != x.Label {
			continue
		}
		v := bridge.Entry{ID: x.ID, Provider: x.Provider, Label: x.Label, Project: x.Project, Env: x.Env, Kind: x.Kind}
		for _, f := range x.Fields {
			v.Fields = append(v.Fields, f.Name)
		}
		entries = append(entries, v)
	}
	return entries
}
func (a *App) request(r bridge.Request, gone <-chan struct{}) bridge.Reply {
	fail := func(s string) bridge.Reply { return bridge.Reply{Error: s} }
	if r.Op != "list" && r.Op != "run" && r.Op != "get" || !filepath.IsAbs(r.Dir) {
		return fail("invalid request")
	}
	if r.Op == "run" && (!filepath.IsAbs(r.Program) || len(r.Fingerprint) != 64) {
		return fail("invalid program")
	}
	if r.Op != "list" && r.ID == "" && r.Provider == "" {
		return fail("missing selector")
	}
	timer := time.NewTimer(bridge.Timeout)
	defer timer.Stop()
	a.mu.Lock()
	defer a.mu.Unlock()
	if !a.s.Open() {
		if a.ctx != nil {
			go a.signalAccess(true)
		}
		return fail("Vault is locked. Unlock in Vault Desktop and retry")
	}
	entries := matches(a.s.List(), r)
	view := Approval{Op: r.Op, Dir: r.Dir, Args: r.Args, Program: r.Program, Provider: r.Provider, Project: r.Project, Env: r.Env, Count: len(entries)}
	var grant vault.Grant
	allowed := r.Op == "list" && a.access.listing == r.Dir
	if r.Op != "list" {
		if len(entries) == 0 {
			return fail("no matching active credential")
		}
		if len(entries) != 1 {
			return fail("multiple matches. Use vault list and select --id")
		}
		x := entries[0]
		view.ID = x.ID
		view.Provider = x.Provider
		view.Label = x.Label
		view.Project = x.Project
		view.Env = x.Env
		if r.Field == "" && len(x.Fields) == 1 {
			r.Field = x.Fields[0]
		}
		if !slices.Contains(x.Fields, r.Field) {
			return fail("select one field with --field: " + strings.Join(x.Fields, ", "))
		}
		view.Field = r.Field
		if r.Op == "run" {
			name, err := bridge.Variable(x.Provider, r.Field, r.As)
			if err != nil {
				return fail(err.Error())
			}
			view.As = name
			grant = vault.Grant{ID: x.ID, Field: view.Field, As: name, Dir: r.Dir, Program: r.Program, Fingerprint: r.Fingerprint}
			allowed = slices.Contains(a.access.session, grant) || slices.Contains(a.s.Grants(), grant)
		}
	}
	if !allowed {
		if a.access.pending != nil {
			return fail("another approval is pending. Retry after it finishes")
		}
		var nonce [16]byte
		rand.Read(nonce[:])
		view.Token = hex.EncodeToString(nonce[:])
		p := &pendingAccess{view: view, result: make(chan string, 1)}
		a.access.pending = p
		a.mu.Unlock()
		a.signalAccess(true)
		choice := "deny"
		select {
		case choice = <-p.result:
		case <-gone:
		case <-timer.C:
		}
		a.mu.Lock()
		defer a.signalAccess(false)
		if a.access.pending != p {
			return fail("request cancelled")
		}
		a.access.pending = nil
		select {
		case <-gone:
			return fail("client disconnected")
		default:
		}
		if !a.s.Open() || choice == "deny" {
			return fail("approval denied, expired or locked")
		}
		if choice == "session" {
			if r.Op == "list" {
				a.access.listing = r.Dir
			} else {
				a.access.session = append(a.access.session, grant)
			}
		}
		if choice == "always" {
			if a.s.Allow(grant) != nil {
				return fail("could not persist approval")
			}
		}
	}
	if r.Op == "list" {
		return bridge.Reply{Items: entries}
	}
	value, e := a.s.AgentValue(view.ID, view.Field)
	if e != nil {
		return fail("credential unavailable")
	}
	return bridge.Reply{Value: value, As: view.As}
}
