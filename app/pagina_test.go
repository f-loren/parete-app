package main

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/f-loren/parete/motore"
	"github.com/f-loren/parete/ui"
)

func TestPagina(t *testing.T) {
	c := t.TempDir()
	// Senza Sistema: «elenco» non lo usa.
	p := pagina(motore.Nuova(motore.Cartelle{Dati: c, Cache: c, Immagini: c}, nil), ui.File)
	for _, caso := range []struct {
		metodo, dove string
		stato        int
		tipo, dentro string
	}{
		{"GET", "/", http.StatusOK, "text/html", "<!doctype html>"},
		{"GET", "/js/ponte.js", http.StatusOK, "javascript", "export function"},
		{"POST", "/comando/elenco", http.StatusOK, "application/json", "["},
		{"GET", "/altro", http.StatusNotFound, "", ""},
	} {
		r := httptest.NewRecorder()
		p.ServeHTTP(r, httptest.NewRequest(caso.metodo, caso.dove, nil))
		if r.Code != caso.stato || !strings.Contains(r.Header().Get("Content-Type"), caso.tipo) ||
			!strings.Contains(strings.ToLower(r.Body.String()), strings.ToLower(caso.dentro)) {
			t.Error(caso.dove, r.Code, r.Header().Get("Content-Type"))
		}
		if politica := r.Header().Get("Content-Security-Policy"); !strings.Contains(politica, "connect-src 'self'") || strings.Contains(politica, "\n") {
			t.Error(caso.dove, "CSP", politica)
		}
	}

	// Un 404 del motore e uno dei file si somigliano: qui si guarda chi risponde.
	alMotore := ""
	q := pagina(http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) { alMotore += r.URL.Path + " " }), ui.File)
	for _, dove := range []string{"/foto/1/miniatura", "/comando/elenco", "/js/ponte.js"} {
		q.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest("GET", dove, nil))
	}
	if alMotore != "/foto/1/miniatura /comando/elenco " {
		t.Error(alMotore)
	}
}
