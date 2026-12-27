package motore

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"testing"
	"time"
)

// conParete: un'app con una parete da salvare nella copia.
func conParete(t *testing.T) *prova {
	p := nuovaProva(t)
	p.va("nuova", "")
	p.va("rinomina", `{"id":1,"nome":"mare"}`)
	return p
}

func (p *prova) pareteNellaCopia(t *testing.T) []string {
	t.Helper()
	d, err := caricaDb(filepath.Join(p.app.cartelle.Dati, "copie", "pareti-0.2.6.sqlite"))
	ok(t, err)
	defer d.chiudi()
	pareti, err := d.elenco()
	ok(t, err)
	nomi := []string{}
	for _, parete := range pareti {
		nomi = append(nomi, parete.Nome)
	}
	return nomi
}

// attendiDomandaChiusa: la domanda alla pagina si conclude in un'altra goroutine.
func (p *prova) attendiDomandaChiusa() {
	for aperta := true; aperta; time.Sleep(time.Millisecond) {
		p.app.uscita.mu.Lock()
		aperta = p.app.uscita.stato.domanda
		p.app.uscita.mu.Unlock()
	}
}

func (p *prova) escePerAggiornare(t *testing.T) {
	t.Helper()
	p.s.aspetta(t, "salvaPerUscire")
	p.va("uscita_pronta", `{"ok":true}`)
	<-p.s.aggiornato
	uguali(t, len(p.s.esci), 0)
}

func TestLaVersioneELaRicerca(t *testing.T) {
	p := nuovaProva(t)
	uguali(t, p.va("versione", ""), `"0.2.6"`)
	uguali(t, p.va("cerca_versione", ""), "null")
	p.s.nuova = "0.2.7"
	uguali(t, p.va("cerca_versione", ""), `{"versione":"0.2.7"}`)
	p.s.nonCerca = errors.New(`Get "https://esempio": dial tcp: no such host`)
	uguali(t, p.errore("cerca_versione", ""), "Ricerca non riuscita.")
}

func TestInstallaCopiaLeParetiPoiEsce(t *testing.T) {
	p := conParete(t)
	// Ciò che una prova precedente ha lasciato a metà non ferma la copia.
	ok(t, os.MkdirAll(filepath.Join(p.app.cartelle.Dati, "copie"), 0o755))
	ok(t, os.WriteFile(filepath.Join(p.app.cartelle.Dati, "copie", "pareti-0.2.6.sqlite.parziale"), []byte("a metà"), 0o644))
	uguali(t, p.va("installa_versione", ""), "null")
	uguali(t, p.s.aspetta(t, "scaricamentoVersione"), "45")
	uguali(t, p.s.aspetta(t, "scaricamentoVersione"), "100")
	uguali(t, p.pareteNellaCopia(t), []string{"mare"})
	// Già decisa: non si riscarica sotto i piedi dell'uscita.
	uguali(t, p.errore("installa_versione", ""), "Installazione in corso.")
	p.escePerAggiornare(t)
}

func TestInstallaUnaAllaVolta(t *testing.T) {
	p := conParete(t)
	dentro, avanti := make(chan struct{}), make(chan struct{})
	p.s.alloScarico = func() { close(dentro); <-avanti }
	finita := make(chan string)
	go func() { finita <- p.va("installa_versione", "") }()
	<-dentro
	uguali(t, p.errore("installa_versione", ""), "Installazione in corso.")
	close(avanti)
	uguali(t, <-finita, "null")
	p.escePerAggiornare(t)
}

func TestSeLaPaginaRestaSiPuoRiprovare(t *testing.T) {
	p := conParete(t)
	p.va("installa_versione", "")
	p.s.aspetta(t, "salvaPerUscire")
	p.va("uscita_pronta", `{"ok":false}`)
	// L'uscita di dopo è di nuovo quella di sempre.
	p.attendiDomandaChiusa()
	p.app.ChiediUscita()
	p.s.aspetta(t, "salvaPerUscire")
	p.va("uscita_pronta", `{"ok":true}`)
	<-p.s.esci
	uguali(t, len(p.s.aggiornato), 0)

	p.va("installa_versione", "")
	p.escePerAggiornare(t)
}

func TestLUscitaChiestaDaMacosNonInstalla(t *testing.T) {
	p := conParete(t)
	uguali(t, p.app.DaMacos(), TerminaDopo)
	p.va("installa_versione", "")
	p.va("uscita_pronta", `{"ok":true}`)
	uguali(t, <-p.s.risposte, true)
	uguali(t, len(p.s.aggiornato), 0)
	uguali(t, len(p.s.esci), 0)
}

func TestSeLoScaricamentoOLaCopiaFallisconoNonSiEsce(t *testing.T) {
	p := conParete(t)
	p.s.nonScarica = errors.New("updater: endpoint: download: HTTP 500")
	uguali(t, p.errore("installa_versione", ""), "Scaricamento non riuscito.")
	p.s.nonScarica = fmt.Errorf("%w updater: ed25519 signature did not verify", VersioneNonValida)
	uguali(t, p.errore("installa_versione", ""), "Versione scaricata non valida.")

	p.s.nonScarica = nil
	// Al posto della cartella delle copie un file: la copia non si può scrivere.
	ok(t, os.WriteFile(filepath.Join(p.app.cartelle.Dati, "copie"), nil, 0o644))
	uguali(t, p.errore("installa_versione", ""), "Copia delle pareti non riuscita.")
	p.app.uscita.mu.Lock()
	defer p.app.uscita.mu.Unlock()
	uguali(t, p.app.uscita.aggiorna, false)
	uguali(t, p.app.uscita.risposta == nil, true)
}

func TestConUnFileDiUnaVersionePiuNuovaSiInstallaLoStesso(t *testing.T) {
	p := nuovaProva(t)
	ok(t, os.WriteFile(filepath.Join(p.app.cartelle.Dati, "pareti.sqlite"), []byte("di domani"), 0o600))
	p.app.guasto = piuNuova
	buona := filepath.Join(p.app.cartelle.Dati, "copie", "pareti-0.2.6.sqlite")
	ok(t, os.MkdirAll(filepath.Dir(buona), 0o755))
	ok(t, os.WriteFile(buona, []byte("buona"), 0o600))
	uguali(t, p.va("installa_versione", ""), "null")
	copiato, err := os.ReadFile(filepath.Join(p.app.cartelle.Dati, "copie", "pareti-0.2.6-non-aperto.sqlite"))
	ok(t, err)
	uguali(t, string(copiato), "di domani")
	copiato, err = os.ReadFile(buona)
	ok(t, err)
	uguali(t, string(copiato), "buona")
	p.escePerAggiornare(t)
}

func TestInstallaAspettaLaPareteCheEntra(t *testing.T) {
	p := conParete(t)
	p.app.scambi.RLock()
	finita := make(chan string, 1)
	go func() { finita <- p.va("installa_versione", "") }()
	uguali(t, p.s.aspetta(t, "scaricamentoVersione"), "45")
	select {
	case <-finita:
		t.Fatal("non ha aspettato")
	case <-time.After(50 * time.Millisecond):
	}
	p.app.scambi.RUnlock()
	<-finita
	p.escePerAggiornare(t)
}
