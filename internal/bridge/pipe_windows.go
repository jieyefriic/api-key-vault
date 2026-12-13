package bridge

import (
	"crypto/sha256"
	"fmt"
	"golang.org/x/sys/windows"
	"os"
	"unsafe"
)

func endpoint(dir string) *uint16 {
	name := fmt.Sprintf(`\\.\pipe\VaultDesktop-%x`, sha256.Sum256([]byte(dir)))
	return windows.StringToUTF16Ptr(name)
}
func dial(dir string) (Conn, error) {
	h, err := windows.CreateFile(endpoint(dir), windows.GENERIC_READ|windows.GENERIC_WRITE, 0, nil, windows.OPEN_EXISTING, windows.FILE_FLAG_OVERLAPPED|windows.SECURITY_SQOS_PRESENT|windows.SECURITY_IDENTIFICATION, 0)
	if err != nil {
		return nil, err
	}
	return os.NewFile(uintptr(h), "vault"), nil
}
func connect(h windows.Handle) error {
	event, err := windows.CreateEvent(nil, 1, 0, nil)
	if err != nil {
		return err
	}
	defer windows.CloseHandle(event)
	ov := windows.Overlapped{HEvent: event}
	err = windows.ConnectNamedPipe(h, &ov)
	if err == windows.ERROR_PIPE_CONNECTED {
		return nil
	}
	if err == windows.ERROR_IO_PENDING {
		var n uint32
		return windows.GetOverlappedResult(h, &ov, &n, true)
	}
	return err
}
func image(h windows.Handle) (int, string) {
	var pid uint32
	if windows.GetNamedPipeClientProcessId(h, &pid) != nil {
		return 0, ""
	}
	proc, e := windows.OpenProcess(windows.PROCESS_QUERY_LIMITED_INFORMATION, false, pid)
	if e != nil {
		return 0, ""
	}
	defer windows.CloseHandle(proc)
	var path [32768]uint16
	n := uint32(len(path))
	if windows.QueryFullProcessImageName(proc, 0, &path[0], &n) != nil {
		return 0, ""
	}
	return int(pid), windows.UTF16ToString(path[:n])
}
func Serve(dir, digest string, handler Handler) error {
	user, e := windows.GetCurrentProcessToken().GetTokenUser()
	if e != nil {
		return e
	}
	sd, e := windows.SecurityDescriptorFromString("D:P(A;;GA;;;" + user.User.Sid.String() + ")")
	if e != nil {
		return e
	}
	sa := windows.SecurityAttributes{SecurityDescriptor: sd}
	sa.Length = uint32(unsafe.Sizeof(sa))
	flags := uint32(windows.PIPE_ACCESS_DUPLEX | windows.FILE_FLAG_OVERLAPPED | windows.FILE_FLAG_FIRST_PIPE_INSTANCE)
	for {
		h, err := windows.CreateNamedPipe(endpoint(dir), flags, windows.PIPE_REJECT_REMOTE_CLIENTS, windows.PIPE_UNLIMITED_INSTANCES, 65536, 65536, 0, &sa)
		if err != nil {
			return err
		}
		flags &^= windows.FILE_FLAG_FIRST_PIPE_INSTANCE
		if err = connect(h); err != nil {
			windows.CloseHandle(h)
			if err == windows.ERROR_NO_DATA {
				continue
			}
			return err
		}
		pid, path := image(h)
		go serveConn(os.NewFile(uintptr(h), "vault"), pid, path, digest, handler)
	}
}
