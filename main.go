package main

import (
	"context"
	"embed"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"runtime"
	"sync"
	"sync/atomic"
	"time"
	"vaultdesktop/internal/vault"

	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
	"github.com/wailsapp/wails/v2/pkg/options/mac"
	"github.com/wailsapp/wails/v2/pkg/options/windows"
	rt "github.com/wailsapp/wails/v2/pkg/runtime"
)

//go:embed ui
var files embed.FS

type App struct {
	mu    sync.Mutex
	s     *vault.Store
	ctx   context.Context
	timer *time.Timer

	available atomic.Bool
	access    accessState
	quit      atomic.Bool
	unlocked  bool
}
type Snapshot struct {
	Exists, Open, Pending, English bool
	Locale                         string
	Items, Inbox                   []vault.Item
	Previews                       map[string]string
}

func (a *App) Status() Snapshot {
	a.mu.Lock()
	defer a.mu.Unlock()
	return Snapshot{
		Exists: a.s.Exists(), Open: a.s.Open(), Pending: a.s.Pending(),
		English: currentLocale() == "en", Locale: currentLocale(),
		Items: a.s.List(), Inbox: a.s.Inbox(), Previews: a.s.DesktopPreviews(),
	}
}
func (a *App) Unlock(pass string, create bool) error {
	a.mu.Lock()
	defer a.mu.Unlock()
	var err error
	if create && a.s.Pending() {
		err = a.s.FinishSetup(pass, verifyOwner)
	} else if create {
		err = a.s.Create(pass)
	} else {
		err = a.s.Unlock(pass)
	}
	if err == nil {
		a.endAccess()
		a.unlocked = true
	}
	return err
}
func (a *App) Touch() bool { a.mu.Lock(); defer a.mu.Unlock(); return a.s.Touch() }
func (a *App) Lock() {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.s.Lock()
	a.endAccess()
	a.unlocked = false
	a.clean()
	if a.ctx != nil {
		rt.EventsEmit(a.ctx, "locked")
	}
}
func (a *App) Put(x vault.Item) (string, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	id, err := a.s.Put(x)
	if err == nil {
		a.invalidateAccess(id)
	}
	return id, err
}
func (a *App) Action(key, op string) error {
	a.mu.Lock()
	defer a.mu.Unlock()
	err := a.s.Action(key, op)
	if err == nil && op != "pin" {
		a.invalidateAccess(key)
	}
	return err
}
func (a *App) Decide(name string, accept bool) (string, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	return a.s.Decide(name, accept)
}
func (a *App) clean() {
	if a.timer == nil {
		return
	}
	a.timer.Stop()
	a.timer = nil
	clipClear()

}
func (a *App) Copy(key, name string) error {
	a.mu.Lock()
	defer a.mu.Unlock()
	text, e := a.s.Value(key, name)
	if e != nil {
		return e
	}
	if clipWrite(text) != nil {
		return errors.New("无法写入剪贴板")
	}
	if a.timer != nil {
		a.timer.Stop()
	}

	var timer *time.Timer
	timer = time.AfterFunc(30*time.Second, func() {
		a.mu.Lock()
		defer a.mu.Unlock()
		if a.timer == timer {
			a.clean()
		}
	})
	a.timer = timer
	return nil
}
func (a *App) SavePEM(key, name string) error {
	if name != "CERTIFICATE" && name != "PRIVATE_KEY" {
		return errors.New("只允许导出 PEM")
	}
	path, err := rt.SaveFileDialog(a.ctx, rt.SaveDialogOptions{Title: localText("导出明文 PEM 到新文件"), DefaultFilename: name + ".pem"})
	if err != nil || path == "" {
		return errors.New("已取消导出")
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	value, err := a.s.Value(key, name)
	if err != nil {
		return err
	}
	f, err := os.OpenFile(path, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
	if err != nil {
		return errors.New("请选择未使用的新文件名")
	}
	_, err = f.WriteString(value)
	if f.Close() != nil || err != nil {
		os.Remove(path)
		return errors.New("导出失败")
	}
	return nil
}
func (a *App) ImportLegacy() (int, error) {
	path, err := rt.OpenFileDialog(a.ctx, rt.OpenDialogOptions{Title: localText("选择旧版 vault.json"), Filters: []rt.FileFilter{{DisplayName: "Vault JSON", Pattern: "*.json"}}})
	if err != nil || path == "" {
		return 0, nil
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	return a.s.Import(path)
}
func (a *App) start(ctx context.Context) {
	a.ctx = ctx
	go func() {
		t := time.NewTicker(time.Second)
		defer t.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-t.C:
				a.mu.Lock()
				if a.unlocked && !a.s.Open() {
					a.unlocked = false
					a.endAccess()
					a.clean()
					rt.EventsEmit(ctx, "locked")
				}
				a.mu.Unlock()
			}
		}
	}()
}

var app App

func menuAction(action int) {
	switch action {
	case 0, 3:
		rt.Show(app.ctx)
		rt.WindowUnminimise(app.ctx)
		rt.WindowShow(app.ctx)
		app.Compact(action == 3)
	case 1:
		app.Lock()
	case 2:
		app.quit.Store(true)
		rt.Quit(app.ctx)
	}
}
func main() {
	dir, e := vault.Directory()
	if e != nil {
		panic("user directory unavailable")
	}
	app.s = &vault.Store{Dir: dir, Device: systemDevice{}}
	if runtime.GOOS == "darwin" && len(os.Args) == 2 && (os.Args[1] == "--migrate-legacy" || os.Args[1] == "--verify-legacy") {
		path := filepath.Join(filepath.Dir(dir), "API Key Vault", "data", "vault.json")
		var n int
		if os.Args[1] == "--migrate-legacy" {
			n, e = app.s.Migrate(path)
		} else {
			n, e = app.s.VerifyMigration(path)
		}
		if e != nil {
			fmt.Fprintln(os.Stderr, "Migration unavailable or failed verification")
			os.Exit(1)
		}
		fmt.Printf("Verified %d encrypted entries. Locked.\n", n)
		return
	}
	app.loadLanguage()
	login := len(os.Args) == 2 && os.Args[1] == "--login"
	assets, _ := fs.Sub(files, "ui")
	e = wails.Run(&options.App{
		StartHidden: login, Title: "Vault Desktop", Width: 1140, Height: 738, MinWidth: 930, MinHeight: 610,
		BackgroundColour: options.NewRGB(22, 23, 25),
		AssetServer:      &assetserver.Options{Assets: assets},
		Mac:              &mac.Options{Appearance: mac.NSAppearanceNameDarkAqua},
		Windows:          &windows.Options{WebviewUserDataPath: filepath.Join(dir, "WebView"), OnSuspend: func() { go app.Lock() }},
		SingleInstanceLock: &options.SingleInstanceLock{UniqueId: "e5bfced2-89a7-4d64-9ca7-7242d31e8a9f", OnSecondInstanceLaunch: func(_ options.SecondInstanceData) {
			if app.ctx != nil {
				menuAction(0)
			}
		}},
		HideWindowOnClose: runtime.GOOS == "darwin",
		OnStartup:         app.start, OnDomReady: func(ctx context.Context) { tray(); go app.listen() },
		OnBeforeClose: func(ctx context.Context) bool {
			app.Lock()
			if app.quit.Load() || runtime.GOOS == "darwin" {
				return false
			}
			rt.WindowHide(ctx)
			return true
		},
		OnShutdown: func(ctx context.Context) {
			app.mu.Lock()
			defer app.mu.Unlock()
			app.s.Lock()
			app.endAccess()
			app.clean()
		},
		Bind: []interface{}{&app},
	})
	if e != nil {
		panic("Vault Desktop could not start")
	}
}
