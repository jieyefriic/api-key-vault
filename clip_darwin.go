package main

/*
#include <stdlib.h>
int writeLocal(const char*);
int clearLocal(void);
*/
import "C"
import (
	"errors"
	"unsafe"
)

func clipWrite(s string) error {
	c := C.CString(s)
	defer C.free(unsafe.Pointer(c))
	if C.writeLocal(c) == 0 {
		return errors.New("clipboard")
	}
	return nil
}
func clipClear() { C.clearLocal() }
