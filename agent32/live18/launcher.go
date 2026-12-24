// Small read-only server for Mango Live on the user's own computer.
package main

import (
	"context"
	_ "embed"
	"fmt"
	"net"
	"net/http"
	"os"
	"os/exec"
	"os/signal"
	"path/filepath"
	"runtime"
	"time"
)

//go:embed Mango-Live.html
var page []byte

func main() {
	listener, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		fmt.Println(err)
		os.Exit(1)
	}
	host := listener.Addr().String()
	url := "http://" + host + "/#portable"
	srv := &http.Server{ReadHeaderTimeout: 5 * time.Second, WriteTimeout: 20 * time.Second, IdleTimeout: 30 * time.Second, Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "GET" || r.URL.Path != "/" || r.Host != host {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Referrer-Policy", "no-referrer")
		w.Write(page)
	})}
	fmt.Println(url)
	fmt.Println("Mango Live - Keep this window open. Press Ctrl+C to stop the local page.")
	if runtime.GOOS == "windows" && os.Getenv("SystemRoot") != "" {
		opener := filepath.Join(os.Getenv("SystemRoot"), "System32", "rundll32.exe")
		if err := exec.Command(opener, "url.dll,FileProtocolHandler", url).Start(); err != nil {
			fmt.Println("Open the address above in Chrome or Edge.")
		}
	}
	stop := make(chan os.Signal, 1)
	signal.Notify(stop, os.Interrupt)
	go func() { <-stop; srv.Shutdown(context.Background()) }()
	if err := srv.Serve(listener); err != nil && err != http.ErrServerClosed {
		fmt.Println(err)
		os.Exit(1)
	}
}
