// Il ponte vero della pagina contro l'app finta: se manca node la prova si salta, ma non in CI.

package motore

import (
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"
)

func TestIlPonteDellaPaginaParlaConGo(t *testing.T) {
	node, err := exec.LookPath("node")
	if err != nil {
		if os.Getenv("CI") != "" {
			t.Fatal("manca node")
		}
		t.Skip("manca node")
	}
	p := nuovaProva(t)
	p.file("foto/a.jpg", "a")
	p.file("foto/b.jpg", "b")
	p.s.cartella = p.radice + "/Serie"
	ok(t, os.Mkdir(p.s.cartella, 0o755))
	p.s.ritrova = p.radice + "/foto"
	p.s.salva = p.radice + "/mare.parete"
	p.s.parete = p.s.salva
	p.s.nuova = "0.2.7"
	p.app.Rilascia([]string{p.radice + "/foto"}, nil, nil)

	var mu sync.Mutex
	chiamati := map[string]bool{}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if nome, ok := strings.CutPrefix(r.URL.Path, "/comando/"); ok {
			mu.Lock()
			chiamati[nome] = true
			mu.Unlock()
		}
		p.app.ServeHTTP(w, r)
	}))
	defer server.Close()
	ctx, annulla := context.WithTimeout(t.Context(), 20*time.Second)
	defer annulla()
	if detto, err := exec.CommandContext(ctx, node, "../test/ponte-vero.mjs", server.URL).CombinedOutput(); err != nil {
		t.Fatalf("%v\n%s", err, detto)
	}

	// installa_versione: la pagina ha detto di sì all'uscita.
	<-p.s.aggiornato
	// E nel senso opposto: ogni comando di Go ha chi lo chiama.
	for nome := range argomentiDi {
		if !chiamati[nome] {
			t.Errorf("la pagina non chiama mai %s", nome)
		}
	}
	p.s.mu.Lock()
	for _, atteso := range []string{`pareteEsportata {"nome":"mare.parete","senzaMiniatura":0}`,
		`importaScelta {"nome":"Mare"}`, `importata {"id":3,"nome":"Mare 2","senzaMiniatura":0}`,
		`scaricamentoVersione 100`} {
		if !slices.Contains(p.s.visto, atteso) {
			t.Errorf("manca l'evento %s", atteso)
		}
	}
	p.s.mu.Unlock()
	uguali(t, p.s.menu, [2][]string{{"togli"}, {"rosso"}})
	uguali(t, p.s.aspetta(t, "esportata"), `{"cartella":"Serie/mare","quante":2,"errori":[],"mancanti":[]}`)
	uguali(t, p.s.aspetta(t, "esportata"), `{"cartella":"Serie/mare 2","quante":1,"errori":[],"mancanti":[]}`)
}
