// Uscire senza perdere l'ultima modifica: la pagina salva, poi l'app si chiude.
// L'ordine delle richieste è in uscita.go.

package motore

import (
	"sync"
	"time"
)

// Quanto si aspetta la pagina prima di uscire comunque.
const attesaUscita = time.Second

// Subito è ciò che si risponde subito a terminate: («Esci» dal Dock, spegnimento).
type Subito int

const (
	// TerminaOra: si può uscire (NSTerminateNow).
	TerminaOra Subito = iota
	// TerminaDopo: la risposta arriva con Sistema.Rispondi (NSTerminateLater).
	TerminaDopo
	// TerminaAnnulla: una seconda richiesta mentre la prima aspetta (NSTerminateCancel).
	TerminaAnnulla
)

type chiusura struct {
	mu    sync.Mutex
	stato uscita
	// Presente mentre si aspetta la pagina.
	risposta chan bool
	// All'uscita si installa la versione scaricata (aggiornamento.go).
	aggiorna bool
}

// attendi si chiama con mu preso.
func (c *chiusura) attendi() chan bool {
	c.risposta = make(chan bool, 1)
	return c.risposta
}

// ChiediUscita: ⌘Q o la finestra chiusa. La pagina salva, poi Sistema.Esci. Non aspetta.
func (a *App) ChiediUscita() { a.chiedi(false) }

// chiedi è ChiediUscita; con aggiorna si esce con Sistema.EsciPerAggiornare, salvo che la pagina dica
// di restare. Un'uscita chiesta da macOS esce e basta.
func (a *App) chiedi(aggiorna bool) {
	c := &a.uscita
	c.mu.Lock()
	// Sotto lo stesso lucchetto della domanda: una che si sta concludendo non lo perde.
	c.aggiorna = c.aggiorna || aggiorna
	var risposta chan bool
	if c.stato.chiedi() {
		risposta = c.attendi()
	}
	c.mu.Unlock()
	if risposta != nil {
		a.interroga(risposta)
	}
}

// DaMacos è terminate:, sul thread principale: non aspetta mai. Dopo TerminaDopo la risposta arriva
// di sicuro, entro attesaUscita (più il file che l'esportazione ha in mano).
func (a *App) DaMacos() Subito {
	c := &a.uscita
	c.mu.Lock()
	subito := c.stato.daMacos()
	var risposta chan bool
	if subito == subitoDopoEChiedi {
		risposta = c.attendi()
	}
	c.mu.Unlock()
	if risposta != nil {
		a.interroga(risposta)
	}
	switch subito {
	case subitoEsci:
		return TerminaOra
	case subitoAnnulla:
		return TerminaAnnulla
	}
	return TerminaDopo
}

func (a *App) interroga(risposta chan bool) {
	// La pagina salva e risponde con uscita_pronta. A parte: chi chiede può essere il thread
	// principale, e l'attesa deve passare anche se la pagina non si lascia chiamare.
	go a.sistema.Chiama("salvaPerUscire", nil)
	go func() {
		// Si resta solo se la pagina dice che il salvataggio è fallito, o che si sta esportando; la
		// seconda volta risponde di sì comunque. Nessuna risposta: si esce.
		resta := false
		select {
		case ok := <-risposta:
			resta = !ok
		case <-time.After(attesaUscita):
		}
		if !resta {
			// Un'esportazione a metà si ferma e toglie la sua cartella temporanea prima di uscire.
			a.Ferma()
		}
		c := &a.uscita
		c.mu.Lock()
		c.risposta = nil
		fine := c.stato.concludi(resta)
		aggiorna := c.aggiorna
		c.aggiorna = aggiorna && !resta
		c.mu.Unlock()
		switch fine {
		case fineEsci:
			if aggiorna {
				a.sistema.EsciPerAggiornare()
			} else {
				a.sistema.Esci()
			}
		// Solo la risposta, mai anche Esci: a chiudere ci pensa AppKit.
		case fineRispondiSi:
			a.sistema.Rispondi(true)
		case fineRispondiNo:
			a.sistema.Rispondi(false)
		}
	}()
}

func (a *App) uscitaPronta(ok bool) {
	a.uscita.mu.Lock()
	defer a.uscita.mu.Unlock()
	// Canale nil (nessuno aspetta) o già risposto: si passa oltre.
	select {
	case a.uscita.risposta <- ok:
	default:
	}
}
