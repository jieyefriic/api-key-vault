package main

import (
	"errors"
	rt "github.com/wailsapp/wails/v2/pkg/runtime"
	"time"
)

func (a *App) Backup(local, pass string) error {
	path, err := rt.SaveFileDialog(a.ctx, rt.SaveDialogOptions{Title: localText("新建加密备份"), DefaultFilename: "Vault-" + time.Now().Format("20060102-150405") + ".vaultbackup"})
	if err != nil || path == "" {
		return errors.New("已取消保存")
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	return a.s.Backup(path, local, pass)
}
func (a *App) Restore(pass string) (int, error) {
	path, err := rt.OpenFileDialog(a.ctx, rt.OpenDialogOptions{Title: localText("选择加密备份"), Filters: []rt.FileFilter{{DisplayName: "Vault Backup", Pattern: "*.vaultbackup"}}})
	if err != nil || path == "" {
		return 0, errors.New("已取消恢复")
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	return a.s.Restore(path, pass)
}
