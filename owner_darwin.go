package main

/*
#cgo LDFLAGS: -framework LocalAuthentication
#include <stdlib.h>
int verifyOwner(const char*);
*/
import "C"
import "unsafe"

func verifyOwner() bool {
	text := C.CString(localText("为已迁移的本机凭据设置 Vault 口令"))
	defer C.free(unsafe.Pointer(text))
	return C.verifyOwner(text) != 0
}
