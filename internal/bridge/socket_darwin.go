package bridge

/*
#include <libproc.h>
*/
import "C"

import (
	"errors"
	"golang.org/x/sys/unix"
	"net"
	"os"
	"path/filepath"
	"time"
	"unsafe"
)

func endpoint(dir string) string    { return filepath.Join(dir, "agent.sock") }
func dial(dir string) (Conn, error) { return net.DialTimeout("unix", endpoint(dir), 2*time.Second) }

func Serve(dir, digest string, handler Handler) error {
	if err := os.MkdirAll(dir, 0700); err != nil {
		return err
	}
	path := endpoint(dir)
	if info, err := os.Lstat(path); err == nil && info.Mode()&os.ModeSocket != 0 {
		test, e := dial(dir)
		if e == nil {
			test.Close()
			return unix.EADDRINUSE
		}
		if !errors.Is(e, unix.ECONNREFUSED) {
			return e
		}
		if e := os.Remove(path); e != nil {
			return e
		}
	}
	l, err := net.ListenUnix("unix", &net.UnixAddr{Name: path, Net: "unix"})
	if err != nil {
		return err
	}
	defer l.Close()
	if err = os.Chmod(path, 0600); err != nil {
		return err
	}
	for {
		c, err := l.AcceptUnix()
		if err != nil {
			return err
		}
		var pid int
		raw, err := c.SyscallConn()
		if err == nil {
			err = raw.Control(func(fd uintptr) {
				cred, e := unix.GetsockoptXucred(int(fd), unix.SOL_LOCAL, unix.LOCAL_PEERCRED)
				if e == nil && cred.Uid == uint32(os.Getuid()) {
					pid, _ = unix.GetsockoptInt(int(fd), unix.SOL_LOCAL, unix.LOCAL_PEERPID)
				}
			})
		}
		var buf [4096]byte
		if err != nil || pid <= 0 || C.proc_pidpath(C.int(pid), unsafe.Pointer(&buf[0]), C.uint(len(buf))) <= 0 {
			c.Close()
			continue
		}
		go serveConn(c, pid, unix.ByteSliceToString(buf[:]), digest, handler)
	}
}
