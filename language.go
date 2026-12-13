package main

import (
	"errors"
	"os"
	"path/filepath"
	"sync/atomic"
)

var localeCode atomic.Value
var supported = map[string]bool{"zh-CN": true, "zh-TW": true, "en": true, "ja": true, "ko": true, "es": true}

func currentLocale() string {
	if s, ok := localeCode.Load().(string); ok {
		return s
	}
	return "zh-CN"
}

func (a *App) langPath() string { return filepath.Join(a.s.Dir, "language") }
func (a *App) loadLanguage() {
	v, _ := os.ReadFile(a.langPath())
	code := string(v)
	if !supported[code] {
		code = "zh-CN"
	}
	localeCode.Store(code)
}
func (a *App) SetLanguage(en bool) error {
	code := "zh-CN"
	if en {
		code = "en"
	}
	return a.SetLocale(code)
}
func (a *App) SetLocale(code string) error {
	a.mu.Lock()
	defer a.mu.Unlock()
	failure := errors.New("无法保存语言设置")
	if !supported[code] {
		return failure
	}
	if os.MkdirAll(a.s.Dir, 0700) != nil {
		return failure
	}
	tmp, e := os.CreateTemp(a.s.Dir, ".language-")
	if e != nil {
		return failure
	}
	defer os.Remove(tmp.Name())
	_, e = tmp.WriteString(code)
	if tmp.Close() != nil || e != nil || os.Rename(tmp.Name(), a.langPath()) != nil {
		return failure
	}
	localeCode.Store(code)
	updateTray()
	return nil
}

// Native text used outside the WebView, in the same order as nativeIndex.
var nativeIndex = map[string]int{"en": 0, "zh-TW": 1, "ja": 2, "ko": 3, "es": 4}
var nativeLabels = map[string][5]string{
	"打开 Vault Desktop": {"Open Vault Desktop", "開啟 Vault Desktop", "Vault Desktop を開く", "Vault Desktop 열기", "Abrir Vault Desktop"},
	"立即锁定":             {"Lock now", "立即鎖定", "今すぐロック", "지금 잠그기", "Bloquear ahora"},
	"退出":               {"Quit", "結束", "終了", "종료", "Salir"},
	"快速查找":             {"Quick search", "快速搜尋", "クイック検索", "빠른 검색", "Búsqueda rápida"},
	"新建加密备份":           {"Create encrypted backup", "建立加密備份", "暗号化バックアップを作成", "암호화 백업 만들기", "Crear copia cifrada"},
	"选择加密备份":           {"Choose encrypted backup", "選擇加密備份", "暗号化バックアップを選択", "암호화 백업 선택", "Elegir copia cifrada"},
	"选择旧版 vault.json":  {"Choose legacy vault.json", "選擇舊版 vault.json", "旧版の vault.json を選択", "이전 vault.json 선택", "Elegir vault.json anterior"},
	"导出明文 PEM 到新文件":    {"Export unencrypted PEM to a new file", "匯出未加密的 PEM 至新檔案", "暗号化されていない PEM を新規ファイルに書き出す", "평문 PEM을 새 파일로 내보내기", "Exportar PEM sin cifrar a un archivo nuevo"},
	"为已迁移的本机凭据设置 Vault 口令": {"Set a passphrase for the imported credentials", "為匯入的憑證設定通行片語", "移行した認証情報にパスフレーズを設定", "가져온 인증 정보의 암호 구문 설정", "Crear una frase de acceso para las credenciales importadas"},
}

func localText(zh string) string {
	i, ok := nativeIndex[currentLocale()]
	if ok {
		if row, found := nativeLabels[zh]; found {
			return row[i]
		}
	}
	return zh
}
