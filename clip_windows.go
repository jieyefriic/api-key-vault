package main

import (
	"errors"
	"golang.org/x/sys/windows"
	"runtime"
	"time"
	"unsafe"
)

var user = windows.NewLazySystemDLL("user32.dll")
var kernel = windows.NewLazySystemDLL("kernel32.dll")
var generation uintptr
var clipErr = errors.New("clipboard unavailable")

func withClip(hwnd windows.HWND, fn func() error) error {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	for i := 0; i < 10; i++ {
		if ok, _, _ := user.NewProc("OpenClipboard").Call(uintptr(hwnd)); ok != 0 {
			defer user.NewProc("CloseClipboard").Call()
			return fn()
		}
		time.Sleep(10 * time.Millisecond)
	}
	return clipErr
}
func setFormat(format uintptr, buf []uint16) error {
	mem, _, _ := kernel.NewProc("GlobalAlloc").Call(2, uintptr(2*len(buf)))
	if mem == 0 {
		return clipErr
	}
	defer func() {
		if mem != 0 {
			kernel.NewProc("GlobalFree").Call(mem)
		}
	}()
	dst, _, _ := kernel.NewProc("GlobalLock").Call(mem)
	if dst == 0 {
		return clipErr
	}
	kernel.NewProc("RtlMoveMemory").Call(dst, uintptr(unsafe.Pointer(&buf[0])), uintptr(len(buf)*2))
	kernel.NewProc("GlobalUnlock").Call(mem)
	if ok, _, _ := user.NewProc("SetClipboardData").Call(format, mem); ok == 0 {
		return clipErr
	}
	mem = 0
	return nil
}
func clipWrite(s string) error {
	buf, err := windows.UTF16FromString(s)
	if err != nil {
		return clipErr
	}
	defer clear(buf)
	hwnd := windows.GetForegroundWindow()
	var pid uint32
	if _, err := windows.GetWindowThreadProcessId(hwnd, &pid); err != nil || pid != windows.GetCurrentProcessId() {
		return clipErr
	}
	return withClip(hwnd, func() error {
		if ok, _, _ := user.NewProc("EmptyClipboard").Call(); ok == 0 {
			return clipErr
		}
		for _, name := range []string{"CanIncludeInClipboardHistory", "CanUploadToCloudClipboard"} {
			p, _ := windows.UTF16PtrFromString(name)
			format, _, _ := user.NewProc("RegisterClipboardFormatW").Call(uintptr(unsafe.Pointer(p)))
			if format == 0 || setFormat(format, []uint16{0, 0}) != nil {
				return clipErr
			}
		}
		if err := setFormat(13, buf); err != nil {
			return err
		}
		generation, _, _ = user.NewProc("GetClipboardSequenceNumber").Call()
		return nil
	})
}
func clipClear() {
	withClip(0, func() error {
		seq, _, _ := user.NewProc("GetClipboardSequenceNumber").Call()
		if seq != 0 && seq == generation {
			user.NewProc("EmptyClipboard").Call()
		}
		generation = 0
		return nil
	})
}
