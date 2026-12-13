// Package bridge is the private, one-request-per-connection desktop protocol.
package bridge

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"time"
)

type Request struct {
	Op, ID, Provider, Label, Project, Env, Field, As string
	Dir, Program, Fingerprint                        string
	Args                                             []string
}
type Entry struct {
	ID, Provider, Label, Project, Env, Kind string
	Fields                                  []string
}
type Reply struct {
	Error     string  `json:",omitempty"`
	Items     []Entry `json:",omitempty"`
	Value, As string  `json:",omitempty"`
}
type Conn interface {
	io.ReadWriteCloser
	SetDeadline(time.Time) error
}

const Timeout = 2 * time.Minute
const MaxRequest = 32768

var namePattern = regexp.MustCompile("^[A-Z][A-Z0-9_]{0,95}$")

func Variable(provider, field, alias string) (string, error) {
	if alias == "" {
		prefix := strings.ToUpper(strings.ReplaceAll(provider, "-", "_"))
		alias = prefix + "_" + field
		if provider == "amazonwebservices" {
			alias = "AWS_" + field
		}
	}
	if alias == "PATH" || alias == "HOME" || alias == "SHELL" || alias == "COMSPEC" || strings.HasPrefix(alias, "DYLD_") || strings.HasPrefix(alias, "LD_") || !namePattern.MatchString(alias) {
		return "", errors.New("invalid variable name, specify --as NAME")
	}
	return alias, nil
}

func Hash(path string) (string, error) {
	f, e := os.Open(path)
	if e != nil {
		return "", e
	}
	defer f.Close()
	st, e := f.Stat()
	if e != nil || !st.Mode().IsRegular() {
		return "", errors.New("not a program")
	}
	h := sha256.New()
	if _, e = io.Copy(h, f); e != nil {
		return "", e
	}
	return hex.EncodeToString(h.Sum(nil)), nil
}

// Bind repeat approvals to the exact program, its input files and inherited
// environment. Argument text is shown for review. Inherited variables stay local.
func Fingerprint(r Request, env []string) (string, error) {
	prog, e := Hash(r.Program)
	if e != nil {
		return "", e
	}
	h := sha256.New()
	enc := json.NewEncoder(h)
	enc.Encode([]string{r.Dir, r.Program, prog})
	enc.Encode(r.Args)
	for _, arg := range r.Args {
		if arg == "" || strings.HasPrefix(arg, "-") {
			continue
		}
		file := arg
		if !filepath.IsAbs(file) {
			file = filepath.Join(r.Dir, file)
		}
		info, e := os.Stat(file)
		if e == nil && info.Mode().IsRegular() && info.Size() <= 32<<20 {
			d, err := Hash(file)
			if err != nil {
				return "", err
			}
			enc.Encode([]string{arg, d})
		}
	}
	enc.Encode("environment")
	for _, pair := range env {
		key, _, _ := strings.Cut(pair, "=")
		if key != "_" && key != "SHLVL" {
			enc.Encode(pair)
		}
	}
	return hex.EncodeToString(h.Sum(nil)), nil
}

func Call(dir string, r Request) (Reply, error) {
	var reply Reply
	data, e := json.Marshal(r)
	if e != nil || len(data) >= MaxRequest {
		return reply, errors.New("request too large")
	}
	c, e := dial(dir)
	if e != nil {
		return reply, errors.New("Vault Desktop unavailable. Start the matching desktop app under this user")
	}
	defer c.Close()
	if c.SetDeadline(time.Now().Add(Timeout+10*time.Second)) != nil {
		return reply, errors.New("IPC deadline unavailable")
	}
	if _, e = c.Write(append(data, '\n')); e != nil {
		return reply, errors.New("cannot contact Vault Desktop")
	}
	if json.NewDecoder(io.LimitReader(c, 8<<20)).Decode(&reply) != nil {
		return Reply{}, errors.New("Vault Desktop closed the request. Check that app and CLI versions match")
	}
	if reply.Error != "" {
		return Reply{}, errors.New(reply.Error)
	}
	return reply, nil
}

type Handler func(Request, <-chan struct{}) Reply

func serveConn(c Conn, pid int, image, digest string, handler Handler) {
	defer c.Close()
	if digest == "" || pid <= 0 {
		return
	}
	if c.SetDeadline(time.Now().Add(5*time.Second)) != nil {
		return
	}
	if runtime.GOOS == "windows" && strings.HasPrefix(image, `\\`) {
		return
	}
	got, err := Hash(image)
	if err != nil || got != digest {
		return
	}
	var req Request
	decoder := json.NewDecoder(io.LimitReader(c, MaxRequest))
	decoder.DisallowUnknownFields()
	if decoder.Decode(&req) != nil {
		return
	}
	if c.SetDeadline(time.Now().Add(Timeout+5*time.Second)) != nil {
		return
	}
	gone := make(chan struct{})
	go func() { var b [1]byte; c.Read(b[:]); close(gone) }()
	reply := handler(req, gone)
	json.NewEncoder(c).Encode(reply)
}
