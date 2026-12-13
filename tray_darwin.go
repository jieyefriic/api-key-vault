package main

/*
#include <stdlib.h>
void setupTray(void);
void updateLabels(const char*,const char*,const char*,const char*);
void anchorTray(void);
*/
import "C"
import "unsafe"

func tray() { C.setupTray(); updateTray() }

//export vaultMenu
func vaultMenu(action C.int) { go menuAction(int(action)) }
func anchor()                { C.anchorTray() }
func updateTray() {
	var args [4]*C.char
	for i, k := range []string{"打开 Vault Desktop", "立即锁定", "退出", "快速查找"} {
		args[i] = C.CString(localText(k))
		defer C.free(unsafe.Pointer(args[i]))
	}
	C.updateLabels(args[0], args[1], args[2], args[3])
}
