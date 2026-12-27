// Le copie delle foto: le goroutine che le preparano e /foto/<id>/<taglia>.
// La pagina non riceve mai percorsi: chiede una foto per numero e una taglia che esiste. L'ordine dei
// lavori è in coda.go.

package motore

import (
	"errors"
	"fmt"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

// Ogni quanto, al massimo, la pagina sa a che punto è la preparazione.
const ogni = 100 * time.Millisecond

type rispostaFoto struct {
	stato int
	dati  []byte
}

// inAttesa è una richiesta che aspetta la sua copia; il canale ha posto per la risposta, così chi
// risponde non aspetta anche se la richiesta se n'è andata.
type inAttesa struct {
	taglia Taglia
	chi    chan rispostaFoto
}

type copie struct {
	mu       sync.Mutex // coda e chiusa
	cambiata *sync.Cond
	coda     Coda[inAttesa]
	chiusa   bool
	lavorano sync.WaitGroup
	parziali atomic.Uint64
	// Il blocco resta fino all'invio: i numeri arrivano alla pagina nell'ordine in cui nascono.
	avviso   sync.Mutex
	avvisata time.Time
}

func (a *App) avviaCopie() {
	a.copie.cambiata = sync.NewCond(&a.copie.mu)
	for range threadCopie {
		a.copie.lavorano.Go(a.lavora)
	}
}

func (a *App) fermaCopie() {
	a.copie.mu.Lock()
	a.copie.chiusa = true
	a.copie.mu.Unlock()
	a.copie.cambiata.Broadcast()
	a.copie.lavorano.Wait()
}

// fileCopia: le miniature stanno nei dati (ci sono anche col disco delle foto staccato); le grandi e
// le intere in cache, si rifanno quando servono.
func (a *App) fileCopia(chiave string, t Taglia) string {
	cartella := filepath.Join(a.cartelle.Dati, "miniature")
	switch t {
	case TagliaGrande:
		cartella = filepath.Join(a.cartelle.Cache, "grandi")
	case TagliaIntera:
		cartella = filepath.Join(a.cartelle.Cache, "intere")
	}
	return filepath.Join(cartella, nomeCopia(chiave, t))
}

func (a *App) mancaCopia(chiave string, di []Taglia) bool {
	for _, t := range di {
		if _, err := os.Stat(a.fileCopia(chiave, t)); err != nil {
			return true
		}
	}
	return false
}

// togliCopie: via le copie di una foto cambiata. Se non c'erano, va bene lo stesso.
func (a *App) togliCopie(chiave string) {
	for _, t := range taglie {
		os.Remove(a.fileCopia(chiave, t))
	}
}

// sfoltisci toglie le copie intere più vecchie: pesano quanto gli originali. Se non si riesce, la
// copia appena fatta vale lo stesso.
func (a *App) sfoltisci() {
	cartella := filepath.Join(a.cartelle.Cache, "intere")
	voci, err := os.ReadDir(cartella)
	if err != nil {
		return
	}
	var file []copiaDatata
	for _, v := range voci {
		info, err := v.Info()
		if err == nil && filepath.Ext(v.Name()) == ".jpg" {
			file = append(file, copiaDatata{info.ModTime(), filepath.Join(cartella, v.Name())})
		}
	}
	for _, vecchia := range daTogliere(file, intereTenute) {
		os.Remove(vecchia)
	}
}

func byteDi(f Foto) uint64 {
	percorso := ""
	if f.Percorso != nil {
		percorso = *f.Percorso
	}
	return byteStimati(f.Larghezza, f.Altezza, percorso)
}

// preparaDopo: le copie piccole che mancano si preparano quando non c'è niente di più urgente.
func (a *App) preparaDopo(foto []Foto) {
	for _, f := range foto {
		if f.Percorso == nil || !a.mancaCopia(f.chiave(), GenerePiccole.taglie()) {
			continue
		}
		a.copie.mu.Lock()
		a.copie.coda.sottofondo(Lavoro{f.ID, GenerePiccole}, byteDi(f))
		a.copie.mu.Unlock()
	}
	a.copie.cambiata.Broadcast()
	a.avanzamento()
}

func rispondiVuote(a []inAttesa) {
	for _, x := range a {
		x.chi <- rispostaFoto{stato: http.StatusNoContent}
	}
}

// inVista: le stampe che la pagina mostra adesso; chi aspettava le altre riceve una risposta vuota.
func (a *App) inVista(ids []int64) {
	foto := make(map[int64]bool, len(ids))
	for _, id := range ids {
		foto[id] = true
	}
	a.copie.mu.Lock()
	saltate := a.copie.coda.inVista(foto)
	a.copie.mu.Unlock()
	rispondiVuote(saltate)
}

// scrivi: prima in un file a parte, poi il nome vero: una copia a metà non si legge mai. Il nome a
// parte è tutto suo, perché due goroutine possono preparare la stessa copia.
func (a *App) scrivi(file string, dati []byte) error {
	if err := os.MkdirAll(filepath.Dir(file), 0o777); err != nil {
		return err
	}
	parziale := fmt.Sprintf("%s.%d.parziale", strings.TrimSuffix(file, ".jpg"), a.copie.parziali.Add(1))
	err := os.WriteFile(parziale, dati, 0o666)
	if err == nil {
		err = os.Rename(parziale, file)
	}
	if err != nil {
		os.Remove(parziale)
	}
	return err
}

// prepara fa subito le copie di un lavoro, se mancano; rende la chiave se ci sono.
func (a *App) prepara(l Lavoro) (string, bool) {
	f := a.nota(l.Foto)
	if f == nil {
		return "", false
	}
	chiave := f.chiave()
	di := l.Genere.taglie()
	if !a.mancaCopia(chiave, di) {
		return chiave, true
	}
	if f.Percorso == nil {
		return "", false
	}
	lati := make([]int, len(di))
	for i, t := range di {
		lati[i] = t.latoPer(f.Larghezza, f.Altezza)
	}
	fatte, err := a.sistema.Copie(*f.Percorso, lati)
	if err == nil {
		// Fra la coda e la lettura il file può essere stato sostituito o rinominato: la copia di
		// un'altra foto non si scrive, perché sotto questa chiave resterebbe per sempre.
		var ora Segni
		if ora, err = a.sistema.Segni(*f.Percorso); err == nil && !ora.sonoDi(*f) {
			err = errors.New("il file è cambiato mentre si leggeva")
		}
	}
	for i := 0; err == nil && i < min(len(di), len(fatte)); i++ {
		err = a.scrivi(a.fileCopia(chiave, di[i]), fatte[i])
	}
	if err != nil {
		log.Printf("copia della foto %d: %v", l.Foto, senzaPercorso(err))
		return "", false
	}
	if l.Genere == GenereIntera {
		a.sfoltisci()
	}
	return chiave, true
}

func (a *App) avanzamento() {
	c := &a.copie
	c.avviso.Lock()
	defer c.avviso.Unlock()
	c.mu.Lock()
	if !c.coda.completa() && time.Since(c.avvisata) < ogni {
		c.mu.Unlock()
		return
	}
	fatte, totale := c.coda.conto()
	c.mu.Unlock()
	if totale > 0 {
		c.avvisata = time.Now()
		a.chiama("avanzamento", map[string]int{"fatte": fatte, "totale": totale})
	}
}

// lavora è una delle goroutine delle copie.
func (a *App) lavora() {
	c := &a.copie
	for {
		c.mu.Lock()
		var lavoro Lavoro
		for preso := false; !preso; {
			if c.chiusa {
				c.mu.Unlock()
				return
			}
			if lavoro, preso = c.coda.prendi(); !preso {
				c.cambiata.Wait()
			}
		}
		c.mu.Unlock()
		chiave, fatta := a.prepara(lavoro)
		c.mu.Lock()
		attesa := c.coda.finito(lavoro)
		c.mu.Unlock()
		c.cambiata.Broadcast()
		for _, x := range attesa {
			risposta := rispostaFoto{stato: http.StatusInternalServerError}
			if fatta {
				if dati, err := os.ReadFile(a.fileCopia(chiave, x.taglia)); err == nil {
					risposta = rispostaFoto{http.StatusOK, dati}
				}
			}
			x.chi <- risposta
		}
		a.avanzamento()
	}
}

func scriviFoto(w http.ResponseWriter, r rispostaFoto) {
	if r.stato == http.StatusOK {
		w.Header().Set("Content-Type", "image/jpeg")
		// La chiave sta nell'indirizzo: se l'originale cambia, cambia anche quello.
		w.Header().Set("Cache-Control", "max-age=31536000, immutable")
	} else {
		w.Header().Set("Cache-Control", "no-store")
	}
	w.WriteHeader(r.stato)
	w.Write(r.dati)
}

// serviFoto: la copia se c'è già, altrimenti in coda, e si aspetta.
func (a *App) serviFoto(w http.ResponseWriter, r *http.Request) {
	var f *Foto
	id, taglia, buona := richiesta(r.URL.Path)
	if buona {
		f = a.nota(id)
	}
	if f == nil {
		scriviFoto(w, rispostaFoto{stato: http.StatusNotFound})
		return
	}
	if dati, err := os.ReadFile(a.fileCopia(f.chiave(), taglia)); err == nil {
		scriviFoto(w, rispostaFoto{http.StatusOK, dati})
		return
	}
	chi := make(chan rispostaFoto, 1)
	a.copie.mu.Lock()
	scartate := a.copie.coda.richiedi(Lavoro{f.ID, taglia.genere()}, byteDi(*f), inAttesa{taglia, chi})
	a.copie.mu.Unlock()
	a.copie.cambiata.Broadcast()
	rispondiVuote(scartate)
	select {
	case risposta := <-chi:
		scriviFoto(w, risposta)
	case <-r.Context().Done():
	}
}
