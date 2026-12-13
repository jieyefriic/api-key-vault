package main

import (
	"os"
	"path/filepath"
	"testing"
	"vaultdesktop/internal/vault"
)

func TestLanguagePreference(t *testing.T) {
	previous := currentLocale()
	defer localeCode.Store(previous)
	dir := filepath.Join(t.TempDir(), "Vault Desktop")
	a := &App{s: &vault.Store{Dir: dir}}
	a.loadLanguage()
	if currentLocale() != "zh-CN" {
		t.Fatal("expected default Chinese")
	}
	for _, en := range []bool{true, false} {
		if err := a.SetLanguage(en); err != nil {
			t.Fatal(err)
		}
		localeCode.Store("")
		a.loadLanguage()
		if (currentLocale() == "en") != en {
			t.Fatal("language preference did not persist")
		}
	}
	for code := range supported {
		if e := a.SetLocale(code); e != nil {
			t.Fatal(e)
		}
		localeCode.Store("")
		a.loadLanguage()
		if currentLocale() != code {
			t.Fatal(code)
		}
		for label := range nativeLabels {
			if localText(label) == "" {
				t.Fatal(code, label)
			}
		}
	}
	if a.SetLocale("unsupported") == nil {
		t.Fatal("invalid language")
	}
	if contents, err := os.ReadDir(dir); err != nil || len(contents) != 1 || contents[0].Name() != "language" {
		t.Fatal("changing language should only write the preference")
	}
}
