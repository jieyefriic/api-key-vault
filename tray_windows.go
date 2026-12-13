package main

import (
	_ "embed"
	"github.com/getlantern/systray"
	rt "github.com/wailsapp/wails/v2/pkg/runtime"
	"runtime"
	"sync"
)

//go:embed tray.ico
var icon []byte

var labels []*systray.MenuItem
var labelsMu sync.Mutex

func updateTray() {
	labelsMu.Lock()
	defer labelsMu.Unlock()
	titles := []string{localText("快速查找"), localText("打开 Vault Desktop"), localText("立即锁定"), localText("退出")}
	for i, item := range labels {
		item.SetTitle(titles[i])
	}
}
func tray() {
	go runTray()
}
func anchor() { rt.WindowCenter(app.ctx) }
func runTray() {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	systray.Run(func() {
		systray.SetIcon(icon)
		systray.SetTooltip("Vault Desktop")
		quick := systray.AddMenuItem("快速查找", "")
		open := systray.AddMenuItem("打开 Vault Desktop", "")
		lock := systray.AddMenuItem("立即锁定", "")
		quit := systray.AddMenuItem("退出", "")
		labelsMu.Lock()
		labels = []*systray.MenuItem{quick, open, lock, quit}
		labelsMu.Unlock()
		updateTray()
		go func() {
			for {
				select {
				case <-quick.ClickedCh:
					menuAction(3)
				case <-open.ClickedCh:
					menuAction(0)
				case <-lock.ClickedCh:
					menuAction(1)
				case <-quit.ClickedCh:
					systray.Quit()
					menuAction(2)
					return
				}
			}
		}()
	}, func() {})
}
