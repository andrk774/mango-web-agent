package main

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/pkg/sftp"
	"golang.org/x/crypto/ssh"
	"golang.org/x/crypto/ssh/agent"
	"golang.org/x/crypto/ssh/knownhosts"
)

type Site struct {
	Label string `json:"label"`
	Host  string `json:"host"`
	Port  int    `json:"port"`
	User  string `json:"user"`
}
type RemoteQuery struct {
	Site Site   `json:"site"`
	ID   string `json:"id"`
	Dir  string `json:"dir"`
	Name string `json:"name"`
	Data []byte `json:"data"`
	Cols int    `json:"cols"`
	Rows int    `json:"rows"`
}

var userRE = regexp.MustCompile(`^[A-Za-z0-9_][A-Za-z0-9._-]{0,62}\$?$`)
var hostRE = regexp.MustCompile(`^[A-Za-z0-9]([A-Za-z0-9.-]{0,251}[A-Za-z0-9])?$`)

func simple(s string) bool {
	return utf8.ValidString(s) && !strings.ContainsFunc(s, func(r rune) bool { return unicode.IsControl(r) || unicode.In(r, unicode.Cf) })
}
func (s Site) valid() bool {
	return (hostRE.MatchString(s.Host) || net.ParseIP(s.Host) != nil) && !strings.Contains(s.Host, "..") && s.Port >= 1 && s.Port <= 65535 && userRE.MatchString(s.User) && len(s.Label) <= 190 && simple(s.Label)
}
func (s Site) addr() string     { return net.JoinHostPort(s.Host, strconv.Itoa(s.Port)) }
func (s Site) identity() string { return s.User + "@" + s.addr() }

type console struct {
	sync.Mutex
	buf   bytes.Buffer
	ended bool
}

func (t *console) Write(p []byte) (int, error) {
	t.Lock()
	defer t.Unlock()
	if t.buf.Len()+len(p) > 1<<20 {
		t.buf.Reset()
		t.buf.WriteString("\r\n[Пропуск вывода]\r\n")
	}
	n := len(p)
	if len(p) > 1<<20 {
		p = p[len(p)-(1<<20):]
	}
	_, err := t.buf.Write(p)
	return n, err
}
func (t *console) take() ([]byte, bool) {
	t.Lock()
	defer t.Unlock()
	return bytes.Clone(t.buf.Next(64 << 10)), t.ended
}

type link struct {
	id     string
	conn   net.Conn
	client *ssh.Client
	sh     *ssh.Session
	input  io.WriteCloser
	output console
	files  *sftp.Client
	ioMu   sync.Mutex
	ttyMu  sync.Mutex
}
type manager struct {
	mu        sync.Mutex
	saveMu    sync.Mutex
	active    *link
	agentPipe func() (io.ReadWriteCloser, error)
	systemSSH func(Site) error
}

func profiles(op string, s Site) (any, error) {
	dir, err := os.UserConfigDir()
	if err != nil {
		return nil, err
	}
	dir = filepath.Join(dir, "Mango-PC")
	file := filepath.Join(dir, "servers.json")
	sites := []Site{}
	if data, err := os.ReadFile(file); err == nil {
		if json.Unmarshal(data, &sites) != nil {
			return nil, errors.New("Не удалось прочитать профили.")
		}
		for _, v := range sites {
			if !v.valid() {
				return nil, errors.New("Неверный формат профиля.")
			}
		}
	} else if !os.IsNotExist(err) {
		return nil, err
	}
	if op != "sites" {
		if !s.valid() {
			return nil, errors.New("Проверьте адрес, порт и имя пользователя.")
		}
		next := []Site{}
		if op == "saveSite" {
			next = append(next, s)
		}
		for _, v := range sites {
			if v.identity() != s.identity() {
				next = append(next, v)
			}
		}
		if len(next) > 80 {
			return nil, errors.New("Сохранено уже 80 подключений.")
		}
		if err = os.MkdirAll(dir, 0700); err != nil {
			return nil, err
		}
		data, _ := json.Marshal(next)
		tmp, err := os.CreateTemp(dir, "servers-*.tmp")
		if err != nil {
			return nil, err
		}
		defer os.Remove(tmp.Name())
		_, err = tmp.Write(data)
		closed := tmp.Close()
		if err != nil {
			return nil, err
		}
		if closed != nil {
			return nil, closed
		}
		if err = os.Rename(tmp.Name(), file); err != nil {
			return nil, err
		}
		sites = next
	}
	return map[string]any{"sites": sites}, nil
}
func (m *manager) dial(ctx context.Context, s Site) (*link, error) {
	home, err := os.UserHomeDir()
	if err != nil {
		return nil, err
	}
	check, err := knownhosts.New(filepath.Join(home, ".ssh", "known_hosts"))
	if err != nil {
		return nil, errors.New("Сначала откройте системный SSH и сверьте ключ сервера. Встроенный режим требует known_hosts.")
	}
	pipe, err := m.agentPipe()
	if err != nil {
		return nil, errors.New("Недоступен SSH-агент. Для входа вручную откройте системный SSH.")
	}
	defer pipe.Close()
	signers, err := agent.NewClient(pipe).Signers()
	if err != nil || len(signers) == 0 {
		return nil, errors.New("В агенте OpenSSH нет доступного ключа. Для входа с паролем откройте системный SSH.")
	}
	d := net.Dialer{Timeout: 10 * time.Second}
	sock, err := d.DialContext(ctx, "tcp", s.addr())
	if err != nil {
		return nil, errors.New("Нет соединения. Проверьте адрес сервера, порт и сеть.")
	}
	sock.SetDeadline(time.Now().Add(18 * time.Second))
	cc, chans, reqs, err := ssh.NewClientConn(sock, s.addr(), &ssh.ClientConfig{User: s.User, HostKeyCallback: check, Auth: []ssh.AuthMethod{ssh.PublicKeys(signers...)}})
	if err != nil {
		sock.Close()
		var e *knownhosts.KeyError
		if errors.As(err, &e) {
			if len(e.Want) == 0 {
				return nil, errors.New("Нет доверенного ключа. Откройте системный SSH и сравните отпечаток с данными администратора.")
			}
			return nil, errors.New("Ключ сервера изменился. Подключение остановлено. Свяжитесь с администратором.")
		}
		return nil, errors.New("Сбой согласования SSH или авторизации ключом. Проверьте пользователя и сервер.")
	}
	var id [16]byte
	if _, err = rand.Read(id[:]); err != nil {
		sock.Close()
		return nil, err
	}
	sock.SetDeadline(time.Now().Add(75 * time.Second))
	return &link{id: hex.EncodeToString(id[:]), conn: sock, client: ssh.NewClient(cc, chans, reqs)}, nil
}
func (m *manager) close() {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.active != nil {
		m.active.conn.Close()
		m.active = nil
	}
}
func (m *manager) invoke(ctx context.Context, op string, q RemoteQuery) (any, error) {
	switch op {
	case "sites", "saveSite", "forgetSite":
		m.saveMu.Lock()
		defer m.saveMu.Unlock()
		return profiles(op, q.Site)
	case "systemSSH", "connect":
		if !q.Site.valid() {
			return nil, errors.New("Проверьте адрес сервера, порт и логин.")
		}
		if op == "systemSSH" {
			return true, m.systemSSH(q.Site)
		}
		c, err := m.dial(ctx, q.Site)
		if err != nil {
			return nil, err
		}
		m.mu.Lock()
		defer m.mu.Unlock()
		if ctx.Err() != nil || m.active != nil {
			c.conn.Close()
			return nil, errors.New("Закройте прежнее подключение.")
		}
		m.active = c
		go func() {
			c.client.Wait()
			m.mu.Lock()
			if m.active == c {
				m.active = nil
			}
			m.mu.Unlock()
		}()
		return map[string]string{"id": c.id}, nil
	}
	m.mu.Lock()
	c := m.active
	if c == nil || q.ID != c.id {
		m.mu.Unlock()
		return nil, errors.New("Подключение закрыто. Откройте его заново.")
	}
	if op == "disconnect" {
		m.active = nil
		m.mu.Unlock()
		c.conn.Close()
		return true, nil
	}
	m.mu.Unlock()
	c.conn.SetDeadline(time.Now().Add(75 * time.Second))
	switch op {
	case "poll":
		data, end := c.output.take()
		return map[string]any{"data": data, "ended": end}, nil
	case "shell", "input", "resize":
		c.ttyMu.Lock()
		defer c.ttyMu.Unlock()
		if op == "input" {
			if c.input == nil || len(q.Data) > 65536 {
				return nil, errors.New("Ввод недоступен.")
			}
			_, err := c.input.Write(q.Data)
			return true, err
		}
		if q.Cols < 12 || q.Cols > 320 || q.Rows < 4 || q.Rows > 100 {
			return nil, errors.New("Неверный размер окна.")
		}
		if op == "resize" && c.sh != nil {
			return true, c.sh.WindowChange(q.Rows, q.Cols)
		}
		if op != "shell" || c.sh != nil {
			return nil, errors.New("Терминал уже открыт.")
		}
		sh, err := c.client.NewSession()
		if err != nil {
			return nil, err
		}
		sh.Stdout = &c.output
		sh.Stderr = &c.output
		writer, err := sh.StdinPipe()
		if err != nil || sh.RequestPty("xterm-256color", q.Rows, q.Cols, ssh.TerminalModes{}) != nil || sh.Shell() != nil {
			sh.Close()
			return nil, errors.New("Сервер не разрешил интерактивный терминал. Файлы доступны при поддержке SFTP.")
		}
		c.input = writer
		c.sh = sh
		go func() { sh.Wait(); c.output.Lock(); c.output.ended = true; c.output.Unlock() }()
		return true, nil
	case "ls", "upload", "download", "mkdir":
		if !c.ioMu.TryLock() {
			return nil, errors.New("Дождитесь завершения передачи.")
		}
		defer c.ioMu.Unlock()
		if c.files == nil {
			client, err := sftp.NewClient(c.client)
			if err != nil {
				return nil, errors.New("Не удалось открыть SFTP на этом сервере.")
			}
			c.files = client
		}
		return c.transfer(op, q)
	}
	return nil, errors.New("Операция не поддерживается.")
}

const maxFile = 24 << 20

func validName(s string) bool {
	return simple(s) && s != "" && s != "." && s != ".." && !strings.ContainsAny(s, "/\\:") && len(s) <= 255
}
func (c *link) transfer(op string, q RemoteQuery) (any, error) {
	fs := c.files
	dir := q.Dir
	if dir == "" {
		var err error
		dir, err = fs.Getwd()
		if err != nil {
			return nil, err
		}
	}
	if !simple(dir) || !path.IsAbs(dir) || len(dir) > 2048 {
		return nil, errors.New("Укажите полный путь к папке на сервере.")
	}
	dir = path.Clean(dir)
	if op == "ls" {
		entries, err := fs.ReadDir(dir)
		if err != nil {
			return nil, err
		}
		rows := []map[string]any{}
		for _, e := range entries {
			if !validName(e.Name()) || (!e.IsDir() && !e.Mode().IsRegular()) {
				continue
			}
			rows = append(rows, map[string]any{"name": e.Name(), "folder": e.IsDir(), "size": e.Size(), "time": e.ModTime().Unix()})
			if len(rows) >= 3000 {
				break
			}
		}
		return map[string]any{"dir": dir, "rows": rows, "hidden": len(entries) - len(rows)}, nil
	}
	if !validName(q.Name) {
		return nil, errors.New("Недопустимое имя файла или папки.")
	}
	target := path.Join(dir, q.Name)
	switch op {
	case "mkdir":
		return true, fs.Mkdir(target)
	case "upload":
		if len(q.Data) > maxFile || q.Data == nil {
			return nil, errors.New("Выберите файл до 24 МиБ.")
		}
		file, err := fs.OpenFile(target, os.O_WRONLY|os.O_CREATE|os.O_EXCL)
		if err != nil {
			return nil, errors.New("Не удалось создать файл. Проверьте имя и права. Существующие файлы не перезаписываются.")
		}
		n, err := file.Write(q.Data)
		closed := file.Close()
		if err != nil || closed != nil || n != len(q.Data) {
			return nil, fmt.Errorf("Передача прервана. Проверьте неполный файл %s.", q.Name)
		}
		return true, nil
	case "download":
		entry, err := fs.Lstat(target)
		if err != nil || !entry.Mode().IsRegular() || entry.Size() > maxFile {
			return nil, errors.New("Нужен обычный файл до 24 МиБ.")
		}
		f, err := fs.Open(target)
		if err != nil {
			return nil, err
		}
		defer f.Close()
		buf, err := io.ReadAll(io.LimitReader(f, maxFile+1))
		if err != nil || len(buf) > maxFile || int64(len(buf)) != entry.Size() {
			return nil, errors.New("Файл изменился или передача прервана.")
		}
		return map[string]any{"data": buf}, nil
	}
	return nil, errors.New("Неизвестная операция.")
}
