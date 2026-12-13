package main

import (
	"os"
	"path/filepath"
	"testing"
	"vaultdesktop/internal/bridge"
)

func TestSelection(t *testing.T) {
	for _, args := range [][]string{{"get"}, {"run", "--provider", "deepseek", "echo"}, {"list", "--as", "KEY"}, {"get", "--provider", "openai", "--", "cmd"}} {
		if _, err := parse(args); err == nil {
			t.Fatal("unexpected acceptance")
		}
	}
	prog, _ := os.Executable()
	script := filepath.Join(t.TempDir(), "example.py")
	os.WriteFile(script, []byte("v1"), 0600)
	r, err := parse([]string{"run", "--provider", "deepseek", "--", prog, script})
	if err != nil {
		t.Fatal(err)
	}
	os.WriteFile(script, []byte("v2"), 0600)
	if _, err := execute(r, bridge.Reply{As: "DEEPSEEK_API_KEY", Value: "fixture"}); err == nil {
		t.Fatal("file changed")
	}
}
