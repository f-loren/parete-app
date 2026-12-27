// La pagina e il motore dietro un gestore solo, con le regole di sicurezza (CSP) su tutto.

package main

import (
	_ "embed"
	"io/fs"
	"net/http"
	"strings"
)

// Sta in un file a parte perché la legga anche test/servitore-finto.mjs.
//
//go:embed csp.txt
var csp string

// pagina manda /comando/ e /foto/ al motore, il resto ai file della pagina.
func pagina(motore http.Handler, file fs.FS) http.Handler {
	mux := http.NewServeMux()
	mux.Handle("/comando/", motore)
	mux.Handle("/foto/", motore)
	mux.Handle("/", http.FileServerFS(file))
	politica := strings.TrimSpace(csp)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Security-Policy", politica)
		mux.ServeHTTP(w, r)
	})
}
