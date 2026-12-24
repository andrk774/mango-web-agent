package main

import (
	"bytes"
	"context"
	"crypto/ed25519"
	"crypto/rand"
	"encoding/json"
	"fmt"
	"github.com/pkg/sftp"
	"golang.org/x/crypto/ssh"
	"golang.org/x/crypto/ssh/agent"
	"golang.org/x/crypto/ssh/knownhosts"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func example() (*Raw, error) {
	var r Raw
	err := json.Unmarshal([]byte(`{"os":"Windows test","maker":"Lenovo","total":8589934592,"free":1073741824,"drives":[{"letter":"C:","size":512000000,"free":51200000}],"devices":[{"name":"Sample Wi-Fi","class":"Net","inf":"oem14.inf","version":"3.2","code":0}],"ids":["PRIVATE_DEVICE_ID"]}`), &r)
	if err != nil {
		return nil, err
	}
	return &r, r.index()
}
func TestDriver(t *testing.T) {
	r, _ := example()
	key := r.Devices[0].Key
	if _, _, err := r.selectDriver("rollback", key); err != nil {
		t.Fatal(err)
	}
	r.Devices[0].Class = "System"
	r.index()
	if _, _, err := r.selectDriver("backup", key); err == nil {
		t.Fatal("state changed")
	}
	if _, _, err := r.selectDriver("rollback", r.Devices[0].Key); err == nil {
		t.Fatal("critical device")
	}
	r.Devices[0].Inf = "basic.inf"
	r.index()
	if _, _, err := r.selectDriver("backup", r.Devices[0].Key); err == nil {
		t.Fatal("inbox")
	}
}
func TestHttp(t *testing.T) {
	n := 0
	c := client{scan: example, launch: func(op, key string) error { n++; return nil }, host: "127.0.0.1:3000", prefix: "/app/"}
	post := func(action, origin string) *httptest.ResponseRecorder {
		req := httptest.NewRequest("POST", "http://"+c.host+c.prefix+"cmd", strings.NewReader(action))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Origin", origin)
		req.Header.Set("X-Mango-PC", "1")
		w := httptest.NewRecorder()
		c.ServeHTTP(w, req)
		return w
	}
	own := "http://" + c.host
	if post(`{"action":"scan"}`, "https://example.com").Code != 403 {
		t.Fatal("wrong origin")
	}
	if post(`{"action":"rollback"}`, own).Code != 422 {
		t.Fatal("no scan")
	}
	res := post(`{"action":"scan"}`, own)
	if res.Code != 200 || strings.Contains(res.Body.String(), "PRIVATE_DEVICE_ID") {
		t.Fatal(res)
	}
	r, _ := example()
	if post(fmt.Sprintf(`{"action":"backup","key":"%s"}`, r.Devices[0].Key), own).Code != 200 || n != 1 {
		t.Fatal("no backup")
	}
	if post(`{"action":"winscp","args":"test"}`, own).Code != 400 {
		t.Fatal("extra arguments")
	}
	if post(`{"action":"putty"}`, own).Code != 200 || n != 2 {
		t.Fatal("open client")
	}
}

// Test-only loopback SSH service. Uses transient keys and in-memory files.
// The terminal echoes input back, with no command interpreter.
func setup(t *testing.T) (*manager, Site) {
	t.Helper()
	home := t.TempDir()
	for _, k := range []string{"HOME", "USERPROFILE", "XDG_CONFIG_HOME", "AppData"} {
		t.Setenv(k, home)
	}
	pub, key, _ := ed25519.GenerateKey(rand.Reader)
	pubkey, _ := ssh.NewPublicKey(pub)
	keys := agent.NewKeyring()
	keys.Add(agent.AddedKey{PrivateKey: key})
	config := &ssh.ServerConfig{PublicKeyCallback: func(conn ssh.ConnMetadata, k ssh.PublicKey) (*ssh.Permissions, error) {
		if conn.User() == "test" && bytes.Equal(pubkey.Marshal(), k.Marshal()) {
			return nil, nil
		}
		return nil, fmt.Errorf("unknown")
	}}
	_, hostKey, _ := ed25519.GenerateKey(rand.Reader)
	signer, _ := ssh.NewSignerFromKey(hostKey)
	config.AddHostKey(signer)
	ln, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { ln.Close() })
	site := Site{"Loopback", "127.0.0.1", ln.Addr().(*net.TCPAddr).Port, "test"}
	os.Mkdir(filepath.Join(home, ".ssh"), 0700)
	if err = os.WriteFile(filepath.Join(home, ".ssh", "known_hosts"), []byte(knownhosts.Line([]string{site.addr()}, signer.PublicKey())+"\n"), 0600); err != nil {
		t.Fatal(err)
	}
	go func() {
		for {
			sock, err := ln.Accept()
			if err != nil {
				return
			}
			go func() {
				conn, chans, requests, err := ssh.NewServerConn(sock, config)
				if err != nil {
					return
				}
				defer conn.Close()
				go ssh.DiscardRequests(requests)
				for c := range chans {
					ch, reqs, err := c.Accept()
					if err != nil {
						continue
					}
					go func() {
						defer ch.Close()
						for req := range reqs {
							switch req.Type {
							case "pty-req", "window-change":
								req.Reply(true, nil)
							case "shell":
								req.Reply(true, nil)
								io.WriteString(ch, "Mango loopback\r\n")
								io.Copy(ch, ch)
								return
							case "subsystem":
								req.Reply(true, nil)
								server := sftp.NewRequestServer(ch, sftp.InMemHandler())
								server.Serve()
								server.Close()
								return
							default:
								req.Reply(false, nil)
							}
						}
					}()
				}
			}()
		}
	}()
	m := &manager{agentPipe: func() (io.ReadWriteCloser, error) {
		one, two := net.Pipe()
		go func() { agent.ServeAgent(keys, two); two.Close() }()
		return one, nil
	}}
	t.Cleanup(m.close)
	return m, site
}
func TestSSHAndFiles(t *testing.T) {
	m, s := setup(t)
	for _, host := range []string{"-options", "server\n", "host name", "a&b", "/dir", "user@server"} {
		bad := s
		bad.Host = host
		if bad.valid() {
			t.Fatal(host)
		}
	}
	q := RemoteQuery{Site: s, Rows: 25, Cols: 80}
	run := func(op string) any {
		v, e := m.invoke(context.Background(), op, q)
		if e != nil {
			t.Fatal(op, e)
		}
		return v
	}
	run("saveSite")
	run("sites")
	run("forgetSite")
	q.ID = run("connect").(map[string]string)["id"]
	run("shell")
	q.Data = []byte("hello")
	run("input")
	text := ""
	for i := 0; i < 50 && !strings.Contains(text, "hello"); i++ {
		time.Sleep(10 * time.Millisecond)
		text += string(run("poll").(map[string]any)["data"].([]byte))
	}
	if !strings.Contains(text, "hello") {
		t.Fatal("tty")
	}
	run("ls")
	q.Name = "folder"
	run("mkdir")
	q.Dir = "/folder"
	q.Name = "фото.bin"
	q.Data = []byte{0, 7, 255, 0, 5}
	run("upload")
	if _, e := m.invoke(context.Background(), "upload", q); e == nil {
		t.Fatal("duplicate")
	}
	if !bytes.Equal(q.Data, run("download").(map[string]any)["data"].([]byte)) {
		t.Fatal("file mismatch")
	}
	q.Name = "../file"
	if _, e := m.invoke(context.Background(), "upload", q); e == nil {
		t.Fatal("invalid name")
	}
	run("disconnect")
	if _, e := m.invoke(context.Background(), "ls", q); e == nil {
		t.Fatal("closed")
	}
}

// Optional local bridge for the Playwright integration test.
func TestBrowserFixture(t *testing.T) {
	if os.Getenv("MANGO_PC_UI_TEST") != "1" {
		t.Skip("interactive fixture")
	}
	m, s := setup(t)
	profiles("saveSite", s)
	c := client{rem: m, files: map[string][]byte{}, host: "127.0.0.1:3072", prefix: "/local/", scan: example, launch: func(string, string) error { return nil }, prefs: func(string) (string, error) { return "artex", nil }}
	for name, file := range map[string]string{"": "index.html", "pc16.js": "../public/pc16.js", "pc16.css": "../public/pc16.css", "xterm.js": "xterm.js", "xterm.css": "xterm.css", "remote.js": "remote.js"} {
		data, e := os.ReadFile(file)
		if e != nil {
			t.Fatal(e)
		}
		c.files[name] = data
	}
	mux := http.NewServeMux()
	mux.Handle("/local/", &c)
	srv := http.Server{Addr: c.host, Handler: mux, ReadHeaderTimeout: 5 * time.Second}
	time.AfterFunc(90*time.Second, func() { srv.Close() })
	if err := srv.ListenAndServe(); err != http.ErrServerClosed {
		t.Fatal(err)
	}
}
