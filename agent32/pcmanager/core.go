// Package main serves only the bundled local diagnostics client. There is no
// input for a command line, a package filename, a target path or a remote URL.
package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"regexp"
	"strings"
	"sync"
	"time"
)

type Device struct {
	Name    string `json:"name"`
	Class   string `json:"class"`
	Vendor  string `json:"vendor"`
	Version string `json:"version"`
	Date    string `json:"date"`
	Code    *int   `json:"code"`
	Signed  *bool  `json:"signed"`
	Inf     string `json:"inf"`
	Key     string `json:"key,omitempty"`
}

type Inventory struct {
	Schema  string `json:"schema"`
	When    string `json:"when"`
	OS      string `json:"os"`
	Maker   string `json:"maker"`
	Model   string `json:"model"`
	CPU     string `json:"cpu"`
	Load    *int   `json:"load"`
	Total   uint64 `json:"total"`
	Free    uint64 `json:"free"`
	Hours   int    `json:"hours"`
	Startup *int   `json:"startup"`
	Drives  []struct {
		Letter string `json:"letter"`
		Size   uint64 `json:"size"`
		Free   uint64 `json:"free"`
	} `json:"drives"`
	Devices []Device `json:"devices"`
}
type Raw struct {
	Inventory
	IDs []string `json:"ids"`
}

func (r *Raw) index() error {
	if len(r.IDs) == 0 || len(r.IDs) != len(r.Devices) || len(r.IDs) > 4096 {
		return fmt.Errorf("Не удалось сопоставить устройства.")
	}
	r.When = time.Now().UTC().Format(time.RFC3339)
	r.Schema = "mango-pc/1"
	for i, d := range r.Devices {
		if r.IDs[i] == "" {
			return fmt.Errorf("Устройство без идентификатора.")
		}
		// Bind the confirmation to the device and the *current* driver state.
		sum := sha256.Sum256([]byte(strings.Join([]string{r.IDs[i], d.Inf, d.Version, d.Date, d.Name, d.Class}, "\x00")))
		r.Devices[i].Key = hex.EncodeToString(sum[:])
	}
	return nil
}

var allowedInf = regexp.MustCompile(`(?i)^oem[0-9]{1,8}\.inf$`)
var digest = regexp.MustCompile(`^[a-f0-9]{64}$`)

func (r *Raw) selectDriver(op, key string) (Device, string, error) {
	if digest.MatchString(key) {
		for i, d := range r.Devices {
			if d.Key != key {
				continue
			}
			if !allowedInf.MatchString(d.Inf) {
				break
			}
			if op == "backup" {
				return d, r.IDs[i], nil
			}
			if op == "rollback" && d.Version != "" {
				switch strings.ToUpper(d.Class) {
				case "DISPLAY", "MEDIA", "NET", "BLUETOOTH", "CAMERA", "IMAGE", "PRINTER":
					return d, r.IDs[i], nil
				}
			}
			break
		}
	}
	return Device{}, "", fmt.Errorf("Пакет изменился или операция недоступна. Обновите диагностику.")
}

type Request struct {
	Remote *RemoteQuery `json:"remote"`
	Action string       `json:"action"`
	Key    string       `json:"key"`
	Model  string       `json:"model"`
	Prompt string       `json:"prompt"`
}
type client struct {
	rem          *manager
	host, prefix string
	files        map[string][]byte
	scan         func() (*Raw, error)
	launch       func(string, string) error
	prefs        func(string) (string, error)
	mu           sync.Mutex
	last         *Raw
}

var modelOK = regexp.MustCompile(`^[a-zA-Z0-9_.:/-]{1,150}$`)

func localLLM(ctx context.Context, model, prompt string) (any, error) {
	// Only an already installed model at the fixed local Ollama endpoint.
	client := http.Client{Timeout: 3 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }, Transport: &http.Transport{DisableKeepAlives: true}}
	call := func(method, path string, body io.Reader, result any) error {
		req, err := http.NewRequestWithContext(ctx, method, "http://127.0.0.1:11434/api/"+path, body)
		if err != nil {
			return err
		}
		req.Header.Set("Content-Type", "application/json")
		res, err := client.Do(req)
		if err != nil {
			return fmt.Errorf("Ollama не отвечает на этом ПК.")
		}
		defer res.Body.Close()
		if res.StatusCode != 200 || json.NewDecoder(io.LimitReader(res.Body, 2<<20)).Decode(result) != nil {
			return fmt.Errorf("Ошибка локальной модели Ollama.")
		}
		return nil
	}
	var catalog struct {
		Models []struct {
			Name        string
			RemoteModel string `json:"remote_model"`
			RemoteHost  string `json:"remote_host"`
		}
	}
	if err := call("GET", "tags", nil, &catalog); err != nil {
		return nil, err
	}
	names := []string{}
	found := false
	for _, item := range catalog.Models {
		if !modelOK.MatchString(item.Name) || strings.Contains(strings.ToLower(item.Name), "cloud") || item.RemoteHost != "" || item.RemoteModel != "" {
			continue
		}
		names = append(names, item.Name)
		found = found || item.Name == model
	}
	if model == "" {
		return map[string]any{"models": names}, nil
	}
	if !found || len(prompt) == 0 || len(prompt) > 14000 {
		return nil, fmt.Errorf("Выберите установленную модель и введите вопрос.")
	}
	data, _ := json.Marshal(map[string]any{"model": model, "stream": false, "prompt": prompt, "options": map[string]int{"num_predict": 420}})
	client.Timeout = 150 * time.Second
	var answer struct{ Response string }
	err := call("POST", "generate", bytes.NewReader(data), &answer)
	if err != nil {
		return nil, err
	}
	if strings.TrimSpace(answer.Response) == "" {
		return nil, fmt.Errorf("Модель не вернула ответ.")
	}
	return map[string]string{"text": answer.Response}, nil
}
func (a *client) invoke(ctx context.Context, q Request) (any, error) {
	if q.Remote != nil && a.rem != nil {
		return a.rem.invoke(ctx, q.Action, *q.Remote)
	}
	if q.Action == "models" {
		return localLLM(ctx, "", "")
	}
	if q.Action == "ask" && q.Model != "" {
		return localLLM(ctx, q.Model, q.Prompt)
	}
	if q.Action == "preference" && (q.Model == "" || modelOK.MatchString(q.Model)) {
		v, err := a.prefs(q.Model)
		return map[string]string{"model": v}, err
	}
	if !a.mu.TryLock() {
		return nil, fmt.Errorf("Дождитесь текущей операции.")
	}
	defer a.mu.Unlock()
	switch q.Action {
	case "scan":
		a.last = nil
		raw, err := a.scan()
		if err != nil {
			return nil, err
		}
		a.last = raw
		return raw.Inventory, nil
	case "backup", "rollback":
		if a.last == nil {
			return nil, fmt.Errorf("Сначала просканируйте этот компьютер.")
		}
		if _, _, err := a.last.selectDriver(q.Action, q.Key); err != nil {
			return nil, err
		}
	case "storage", "startup", "updates", "devices", "history", "performance", "backups", "apps", "putty", "winscp":
		if q.Key != "" {
			return nil, fmt.Errorf("Неожиданный параметр.")
		}
	default:
		return nil, fmt.Errorf("Действие не поддерживается.")
	}
	if err := a.launch(q.Action, q.Key); err != nil {
		return nil, err
	}
	return map[string]bool{"opened": true}, nil
}
func (a *client) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	h := w.Header()
	h.Set("Cache-Control", "no-store")
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("Referrer-Policy", "no-referrer")
	h.Set("Content-Security-Policy", "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'")
	if r.Host != a.host || !strings.HasPrefix(r.URL.Path, a.prefix) {
		http.NotFound(w, r)
		return
	}
	name := strings.TrimPrefix(r.URL.Path, a.prefix)
	if data, ok := a.files[name]; ok && r.Method == "GET" {
		kind := map[string]string{"": "text/html", "pc16.js": "text/javascript", "pc16.css": "text/css", "remote.js": "text/javascript", "xterm.css": "text/css", "xterm.js": "text/javascript"}[name]
		h.Set("Content-Type", kind+"; charset=utf-8")
		w.Write(data)
		return
	}
	if name != "cmd" || r.Method != "POST" || r.Header.Get("Origin") != "http://"+a.host || r.Header.Get("X-Mango-PC") != "1" || r.Header.Get("Content-Type") != "application/json" {
		http.Error(w, "Запрос отклонён", 403)
		return
	}
	var q Request
	limit := int64(100000)
	if r.Header.Get("X-Mango-Transfer") == "1" {
		limit = (maxFile * 4 / 3) + 24000
	}
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, limit))
	dec.DisallowUnknownFields()
	if dec.Decode(&q) != nil || dec.Decode(new(any)) != io.EOF {
		http.Error(w, "Ошибка формата", 400)
		return
	}
	h.Set("Content-Type", "application/json")
	v, err := a.invoke(r.Context(), q)
	if err != nil {
		w.WriteHeader(422)
		v = map[string]string{"error": err.Error()}
	}
	json.NewEncoder(w).Encode(v)
}
