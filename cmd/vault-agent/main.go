package main

import (
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"vaultdesktop/internal/bridge"
	"vaultdesktop/internal/vault"
)

const usage = `Vault Desktop · local credential access
  vault list [--provider deepseek] [--project NAME] [--env dev]
  vault run --provider deepseek -- python app.py
  vault run --id ID --field ACCESS_KEY_ID --as SERVICE_ACCESS_KEY_ID -- myapp
  vault get --id ID [--field API_KEY]   (explicit approval, plaintext stdout)
  vault propose                        (JSON via stdin only)

Selectors: --id, --provider, --project, --env, --label.
Run injects one field into the child environment, e.g. DEEPSEEK_API_KEY.
Use trusted programs and directories only. Never pass secrets as arguments.`

func parse(args []string) (bridge.Request, error) {
	var r bridge.Request
	if len(args) == 0 {
		return r, errors.New(usage)
	}
	r.Op = args[0]
	args = args[1:]
	if r.Op != "list" && r.Op != "run" && r.Op != "get" {
		return r, errors.New(usage)
	}
	f := flag.NewFlagSet("vault", flag.ContinueOnError)
	f.SetOutput(io.Discard)
	f.StringVar(&r.Provider, "provider", "", "")
	f.StringVar(&r.ID, "id", "", "")
	f.StringVar(&r.Label, "label", "", "")
	f.StringVar(&r.Project, "project", "", "")
	f.StringVar(&r.Env, "env", "", "")
	if r.Op != "list" {
		f.StringVar(&r.Field, "field", "", "")
	}
	if r.Op == "run" {
		f.StringVar(&r.As, "as", "", "")
	}
	if f.Parse(args) != nil {
		return r, errors.New(usage)
	}
	r.Provider = strings.ToLower(r.Provider)
	if r.Op != "list" && r.ID == "" && r.Provider == "" {
		return r, errors.New("select a credential with --id or --provider")
	}
	wd, e := os.Getwd()
	if e != nil {
		return r, errors.New("cannot resolve working directory")
	}
	r.Dir, e = filepath.EvalSymlinks(wd)
	if e != nil {
		return r, errors.New("cannot resolve working directory")
	}
	if r.As != "" {
		if _, err := bridge.Variable("", "", r.As); err != nil {
			return r, err
		}
	}
	if r.Op != "run" {
		if f.NArg() != 0 {
			return r, errors.New(usage)
		}
		return r, nil
	}
	if f.NArg() == 0 || len(args) <= f.NArg() || args[len(args)-f.NArg()-1] != "--" {
		return r, errors.New(usage)
	}
	p, e := exec.LookPath(f.Arg(0))
	if e != nil {
		return r, errors.New("program not found or not executable")
	}
	p, e = filepath.Abs(p)
	if e != nil {
		return r, errors.New("cannot resolve program")
	}
	// Preserve the invocation path for virtual environments and multicall binaries.
	r.Program = p
	r.Args = f.Args()[1:]
	if runtime.GOOS == "windows" {
		switch strings.ToLower(filepath.Ext(p)) {
		case ".exe", ".com":
		default:
			return r, errors.New("use an executable, not a batch script")
		}
	}
	r.Fingerprint, e = bridge.Fingerprint(r, os.Environ())
	if e != nil {
		return r, errors.New("cannot verify program")
	}
	return r, nil
}

func execute(r bridge.Request, reply bridge.Reply) (int, error) {
	if r.Op == "list" {
		if reply.Items == nil {
			reply.Items = []bridge.Entry{}
		}
		return 0, json.NewEncoder(os.Stdout).Encode(reply.Items)
	}
	if reply.Value == "" {
		return 1, errors.New("empty reply")
	}
	if r.Op == "get" {
		_, err := io.WriteString(os.Stdout, reply.Value)
		return 0, err
	}
	key, err := bridge.Variable("", "", reply.As)
	if err != nil || key != reply.As || r.As != "" && r.As != key {
		return 1, errors.New("invalid variable")
	}
	env := os.Environ()
	fp, err := bridge.Fingerprint(r, env)
	if err != nil || fp != r.Fingerprint {
		return 1, errors.New("program or inputs changed during approval, retry")
	}
	cmd := exec.Command(r.Program, r.Args...)
	cmd.Dir = r.Dir
	cmd.Stdin, cmd.Stdout, cmd.Stderr = os.Stdin, os.Stdout, os.Stderr
	cmd.Env = append(env, key+"="+reply.Value)
	if e := cmd.Run(); e != nil {
		var exit *exec.ExitError
		if errors.As(e, &exit) {
			code := exit.ExitCode()
			if code < 0 {
				code = 1
			}
			return code, nil
		}
		return 1, errors.New("cannot start program")
	}
	return 0, nil
}
func run(args []string) (int, error) {
	if len(args) == 0 || args[0] == "--help" || args[0] == "help" {
		fmt.Println(usage)
		return 0, nil
	}
	dir, err := vault.Directory()
	if err != nil {
		return 1, err
	}
	if len(args) == 1 && args[0] == "propose" {
		id, err := vault.Propose(dir, os.Stdin)
		if err != nil {
			return 1, err
		}
		fmt.Printf("{\"status\":\"pending\",\"id\":\"%s\"}\n", id)
		return 0, nil
	}
	r, err := parse(args)
	if err != nil {
		return 2, err
	}
	reply, err := bridge.Call(dir, r)
	if err != nil {
		return 1, err
	}
	return execute(r, reply)
}
func main() {
	code, err := run(os.Args[1:])
	if err != nil {
		fmt.Fprintln(os.Stderr, "vault:", err)
		if code == 0 {
			code = 1
		}
	}
	os.Exit(code)
}
