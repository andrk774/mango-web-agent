//go:build windows && amd64

package main

import (
	"context"
	"crypto/rand"
	"embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"time"
	"unsafe"
)

//go:embed remote.js xterm.js xterm.css inventory.ps1 index.html pc16.js pc16.css
var assets embed.FS

func wide(s string) *uint16 {
	p, err := syscall.UTF16PtrFromString(s)
	if err != nil {
		panic("invalid string")
	}
	return p
}
func system() string {
	var path [512]uint16
	n, _, _ := syscall.NewLazyDLL("kernel32.dll").NewProc("GetSystemDirectoryW").Call(uintptr(unsafe.Pointer(&path[0])), uintptr(len(path)))
	if n == 0 || n >= uintptr(len(path)) {
		panic("system directory")
	}
	return syscall.UTF16ToString(path[:])
}

var sys = system()

func dll(n string) *syscall.LazyDLL { return syscall.NewLazyDLL(filepath.Join(sys, n)) }

var shell = dll("shell32.dll")

func message(s string, flags uintptr) uintptr {
	result, _, _ := dll("user32.dll").NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(wide(s))), uintptr(unsafe.Pointer(wide("Mango · Мой ПК"))), flags|0x10000)
	return result
}
func scan() (*Raw, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 80*time.Second)
	defer cancel()
	script, _ := assets.ReadFile("inventory.ps1")
	cmd := exec.CommandContext(ctx, filepath.Join(sys, "WindowsPowerShell", "v1.0", "powershell.exe"), "-NoLogo", "-NoProfile", "-NonInteractive", "-Command", string(script))
	cmd.Dir = sys
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	// Load the Microsoft CIM cmdlets from the system installation only.
	cmd.Env = []string{"SystemRoot=" + filepath.Dir(sys), "WINDIR=" + filepath.Dir(sys), "PATH=" + sys + ";" + filepath.Dir(sys), "PSModulePath=" + filepath.Join(sys, "WindowsPowerShell", "v1.0", "Modules"), "TEMP=" + os.TempDir(), "TMP=" + os.TempDir()}
	for _, v := range []string{"USERPROFILE", "APPDATA", "LOCALAPPDATA", "ProgramFiles", "ProgramData", "SystemDrive"} {
		if val := os.Getenv(v); val != "" {
			cmd.Env = append(cmd.Env, v+"="+val)
		}
	}
	buf, err := cmd.Output()
	if err != nil {
		return nil, errors.New("Не удалось прочитать сведения Windows. Проверьте доступность PowerShell и службы WMI.")
	}
	var data Raw
	if json.Unmarshal(buf, &data) != nil || data.Total == 0 {
		return nil, errors.New("Windows вернула неполные данные.")
	}
	return &data, data.index()
}
func programFiles(folder uintptr) (string, error) {
	var path [512]uint16
	status, _, _ := shell.NewProc("SHGetFolderPathW").Call(0, folder, 0, 0, uintptr(unsafe.Pointer(&path[0])))
	if status != 0 {
		return "", errors.New("Не найден каталог программ.")
	}
	return syscall.UTF16ToString(path[:]), nil
}
func backupRoot() (string, error) {
	base, err := programFiles(0x26)
	if err != nil {
		return "", err
	}
	return filepath.Join(base, "Mango Driver Backups"), nil
}
func openClient(op string) error {
	app, ok := map[string]string{"putty": "PuTTY", "winscp": "WinSCP"}[op]
	if !ok {
		return errors.New("Неизвестное приложение.")
	}
	for _, folder := range []uintptr{0x26, 0x2a} {
		base, err := programFiles(folder)
		if err != nil {
			continue
		}
		path := filepath.Join(base, app, app+".exe")
		if info, err := os.Lstat(path); err == nil && info.Mode().IsRegular() {
			return shellOpen("open", path, "")
		}
	}
	return fmt.Errorf("%s не найден в Program Files. Переносную версию запустите вручную.", app)
}
func shellOpen(verb, target, args string) error {
	rc, _, _ := shell.NewProc("ShellExecuteW").Call(0, uintptr(unsafe.Pointer(wide(verb))), uintptr(unsafe.Pointer(wide(target))), uintptr(unsafe.Pointer(wide(args))), uintptr(unsafe.Pointer(wide(sys))), 1)
	if rc <= 32 {
		return errors.New("Окно Windows не открылось или вы отменили действие.")
	}
	return nil
}
func launch(op, key string) error {
	if (op == "backup" || op == "rollback") && digest.MatchString(key) {
		path, err := os.Executable()
		if err != nil {
			return err
		}
		return shellOpen("runas", path, "--"+op+" "+key)
	}
	if op == "putty" || op == "winscp" {
		return openClient(op)
	}
	if op == "backups" {
		dir, err := backupRoot()
		if err != nil {
			return err
		}
		if _, err = os.Stat(dir); err != nil {
			return errors.New("Сначала сохраните копию.")
		}
		return shellOpen("open", dir, "")
	}
	target := map[string]string{"startup": "ms-settings:startupapps", "storage": "ms-settings:storagesense", "updates": "ms-settings:windowsupdate-optionalupdates", "history": "ms-settings:windowsupdate-history", "devices": filepath.Join(sys, "devmgmt.msc"), "performance": filepath.Join(sys, "taskmgr.exe"), "apps": "ms-settings:appsfeatures"}[op]
	if target == "" {
		return errors.New("Неизвестное окно.")
	}
	return shellOpen("open", target, "")
}
func backup(d Device) (string, error) {
	root, err := backupRoot()
	if err != nil {
		return "", err
	}
	if err = os.Mkdir(root, 0700); err != nil && !os.IsExist(err) {
		return "", errors.New("Недостаточно прав для резервной копии.")
	}
	attr, e := syscall.GetFileAttributes(wide(root))
	if e != nil || attr&syscall.FILE_ATTRIBUTE_REPARSE_POINT != 0 || !allowedInf.MatchString(d.Inf) {
		return "", errors.New("Небезопасное расположение или имя пакета.")
	}
	dir, err := os.MkdirTemp(root, time.Now().Format("20060102-150405")+"-"+d.Inf+"-")
	if err != nil {
		return "", err
	}
	cmd := exec.Command(filepath.Join(sys, "pnputil.exe"), "/export-driver", d.Inf, dir)
	cmd.Dir = sys
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	err = cmd.Run()
	inf := false
	if err == nil {
		err = filepath.WalkDir(dir, func(p string, f os.DirEntry, e error) error {
			if e != nil {
				return e
			}
			if f.Type().IsRegular() && strings.EqualFold(filepath.Ext(p), ".inf") {
				i, e := f.Info()
				if e != nil {
					return e
				}
				inf = inf || i.Size() > 0
			}
			return nil
		})
	}
	if err != nil || !inf {
		return "", errors.New("Не удалось подтвердить экспорт INF через PnPUtil. Откат не запускался. Проверьте свободное место и права. Папка неполной копии\n" + dir)
	}
	d.Key = ""
	meta, _ := json.MarshalIndent(d, "", "  ")
	if err = os.WriteFile(filepath.Join(dir, "Mango-driver.json"), meta, 0600); err != nil {
		return "", err
	}
	return dir, nil
}

type devinfo struct {
	Size     uint32
	Class    syscall.GUID
	Instance uint32
	Reserved uintptr
}

func rollback(instance string) (string, error) {
	api := dll("setupapi.dll")
	h, _, _ := api.NewProc("SetupDiCreateDeviceInfoList").Call(0, 0)
	if h == ^uintptr(0) {
		return "", errors.New("Не удалось открыть список устройств.")
	}
	defer api.NewProc("SetupDiDestroyDeviceInfoList").Call(h)
	var d devinfo
	d.Size = uint32(unsafe.Sizeof(d))
	ok, _, _ := api.NewProc("SetupDiOpenDeviceInfoW").Call(h, uintptr(unsafe.Pointer(wide(instance))), 0, 0, uintptr(unsafe.Pointer(&d)))
	if ok == 0 {
		return "", errors.New("Устройство недоступно. Проверьте его подключение.")
	}
	var reboot int32
	proc := dll("newdev.dll").NewProc("DiRollbackDriver")
	if proc.Find() != nil {
		return "", errors.New("Воспользуйтесь откатом в диспетчере устройств.")
	}
	// Flags = 0 leaves the Windows confirmation visible. Never auto-reboot.
	ok, _, e := proc.Call(h, uintptr(unsafe.Pointer(&d)), 0, 0, uintptr(unsafe.Pointer(&reboot)))
	if ok == 0 {
		return "", fmt.Errorf("Откат не выполнен. Возможно, у Windows нет предыдущего пакета или действие отменено. %v", e)
	}
	if reboot != 0 {
		return "Windows выполнила откат. Сохраните работу и перезагрузите ПК вручную.", nil
	}
	return "Windows выполнила откат. Обновите диагностику и проверьте устройство.", nil
}
func operation(op, key string) error {
	if !digest.MatchString(key) {
		return errors.New("Не выбрано устройство.")
	}
	data, err := scan()
	if err != nil {
		return err
	}
	d, id, err := data.selectDriver(op, key)
	if err != nil {
		return err
	}
	question := "Экспортировать текущий пакет в Mango Driver Backups?"
	if op == "rollback" {
		question = "Сохранить текущий пакет и запросить откат Windows? Возможны отключение сети или экрана и необходимость перезапуска. Сохраните работу. Не продолжайте через удалённый доступ."
	}
	label := strings.Map(func(r rune) rune {
		if r < 32 {
			return ' '
		}
		return r
	}, d.Name+" · "+d.Vendor+" · "+d.Version+" · "+d.Inf)
	if message(label+"\n\n"+question, 0x134) != 6 {
		return nil
	}
	dir, err := backup(d)
	if err != nil {
		return err
	}
	msg := "Копия сохранена\n" + dir
	if op == "rollback" {
		fresh, err := scan()
		if err != nil {
			return fmt.Errorf("%s\nОткат отменён. %v", msg, err)
		}
		_, current, err := fresh.selectDriver(op, key)
		if err != nil || current != id {
			return fmt.Errorf("%s\nСостояние изменилось. Откат отменён.", msg)
		}
		result, err := rollback(id)
		if err != nil {
			return fmt.Errorf("%s\n%v", msg, err)
		}
		msg += "\n\n" + result
	}
	message(msg, 0x40)
	return nil
}
func preference(model string) (string, error) {
	cache, e := os.UserConfigDir()
	if e != nil {
		return "", e
	}
	dir := filepath.Join(cache, "Mango-PC")
	file := filepath.Join(dir, "assistant.txt")
	if model == "" {
		stored, e := os.ReadFile(file)
		if e != nil || !modelOK.Match(stored) {
			return "artex", nil
		}
		return string(stored), nil
	}
	if e = os.MkdirAll(dir, 0700); e != nil {
		return "", e
	}
	return model, os.WriteFile(file, []byte(model), 0600)
}
func run() error {
	if len(os.Args) == 3 && (os.Args[1] == "--backup" || os.Args[1] == "--rollback") {
		return operation(os.Args[1][2:], os.Args[2])
	}
	if len(os.Args) != 1 {
		return errors.New("Запустите приложение без параметров.")
	}
	admin, _, _ := shell.NewProc("IsUserAnAdmin").Call()
	if admin != 0 {
		return errors.New("Запустите Mango-PC без прав администратора. Права запрашиваются отдельно для одной операции.")
	}
	listener, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		return err
	}
	defer listener.Close()
	var random [24]byte
	if _, err = rand.Read(random[:]); err != nil {
		return err
	}
	remote := &manager{
		agentPipe: func() (io.ReadWriteCloser, error) { return os.OpenFile("\\\\.\\pipe\\openssh-ssh-agent", os.O_RDWR, 0) },
		systemSSH: func(s Site) error {
			return shellOpen("open", filepath.Join(sys, "OpenSSH", "ssh.exe"), fmt.Sprintf("-F none -o StrictHostKeyChecking=ask -p %d -l %s %s", s.Port, s.User, s.Host))
		},
	}
	defer remote.close()
	c := client{rem: remote, host: listener.Addr().String(), prefix: "/" + hex.EncodeToString(random[:]) + "/", files: map[string][]byte{}, scan: scan, launch: launch, prefs: preference}
	for name, file := range map[string]string{"": "index.html", "pc16.css": "pc16.css", "pc16.js": "pc16.js", "xterm.js": "xterm.js", "xterm.css": "xterm.css", "remote.js": "remote.js"} {
		b, err := assets.ReadFile(file)
		if err != nil {
			return err
		}
		c.files[name] = b
	}
	srv := http.Server{Handler: &c, ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 15 * time.Second, WriteTimeout: 200 * time.Second, IdleTimeout: 60 * time.Second, MaxHeaderBytes: 16384}
	fmt.Println("Mango PC | 127.0.0.1 | Close this window to stop. Automatic stop in 2 hours.")
	if err = shellOpen("open", "http://"+c.host+c.prefix, ""); err != nil {
		return err
	}
	time.AfterFunc(2*time.Hour, func() { srv.Close() })
	err = srv.Serve(listener)
	if err == http.ErrServerClosed {
		return nil
	}
	return err
}
func main() {
	if err := run(); err != nil {
		message(err.Error(), 0x10)
		os.Exit(1)
	}
}
