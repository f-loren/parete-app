// La goroutine del catalogo, una sola: due rilasci di seguito si mettono in fila. Registra le foto che
// entrano e, quando si apre una parete, l'app torna in primo piano o arriva un disco, rilegge ciò che
// è cambiato e dice quali foto mancano.

package motore

import (
	"log"
	"slices"
	"sync"
)

type catalogo struct {
	mu       sync.Mutex // lavori, ritorno e chiuso
	cambiata *sync.Cond
	// Senza limite: chi chiede non aspetta mai, può essere il thread principale.
	lavori []func()
	// C'è già un ritorno in fila: primo piano e disco montato insieme ne valgono uno.
	ritorno bool
	chiuso  bool
	finito  chan struct{}
	// Le foto della parete aperta, per ricontrollarle al ritorno; solo della goroutine.
	aperte []int64
}

func (a *App) avviaCatalogo() {
	c := &a.catalogo
	c.cambiata = sync.NewCond(&c.mu)
	c.finito = make(chan struct{})
	go func() {
		defer close(c.finito)
		for {
			c.mu.Lock()
			for len(c.lavori) == 0 && !c.chiuso {
				c.cambiata.Wait()
			}
			if c.chiuso {
				c.mu.Unlock()
				return
			}
			lavoro := c.lavori[0]
			c.lavori = slices.Delete(c.lavori, 0, 1)
			c.mu.Unlock()
			lavoro()
		}
	}()
}

func (a *App) fermaCatalogo() {
	a.catalogo.mu.Lock()
	a.catalogo.chiuso = true
	a.catalogo.mu.Unlock()
	a.catalogo.cambiata.Signal()
	<-a.catalogo.finito
}

// inFila mette un lavoro in coda al catalogo.
func (a *App) inFila(lavoro func()) {
	a.catalogo.mu.Lock()
	a.catalogo.lavori = append(a.catalogo.lavori, lavoro)
	a.catalogo.mu.Unlock()
	a.catalogo.cambiata.Signal()
}

// verificaFoto: la parete appena aperta ha queste foto.
func (a *App) verificaFoto(ids []int64) {
	a.inFila(func() {
		a.catalogo.aperte = ids
		a.apertura(ids)
	})
}

// Ritorno: l'app è tornata in primo piano, o è arrivato un disco; si ricontrolla la parete aperta.
func (a *App) Ritorno() {
	c := &a.catalogo
	c.mu.Lock()
	prima := c.ritorno
	c.ritorno = true
	c.mu.Unlock()
	if prima {
		return
	}
	// shortcut: il ricontrollo fa la fila con i rilasci; se con una parete grande su un disco lento le
	// foto trascinate tardano, gli serve una goroutine sua.
	a.inFila(func() {
		// Prima del lavoro: ciò che succede mentre si ricontrolla torna in fila.
		c.mu.Lock()
		c.ritorno = false
		c.mu.Unlock()
		if len(c.aperte) > 0 {
			a.apertura(c.aperte)
		}
	})
}

// I rilasci che la pagina non ha ancora chiesto di catalogare: i percorsi restano qui, alla pagina va
// il numero del giro.
type rilasci struct {
	mu       sync.Mutex
	ultimo   uint64
	percorsi map[uint64][]string
}

// Rilascia: file e cartelle trascinati sulla finestra, con x e y il punto nella pagina; senza, da
// «Aggiungi foto…». Non aspetta: si può chiamare dal thread principale.
func (a *App) Rilascia(percorsi []string, x, y *float64) {
	if len(percorsi) == 0 {
		return
	}
	r := &a.rilasci
	r.mu.Lock()
	r.ultimo++
	giro := r.ultimo
	if r.percorsi == nil {
		r.percorsi = map[uint64][]string{}
	}
	r.percorsi[giro] = slices.Clone(percorsi)
	r.mu.Unlock()
	a.chiama("rilascio", map[string]any{"giro": giro, "x": x, "y": y})
}

// AggiungiFoto apre il pannello di «Aggiungi foto…».
func (a *App) AggiungiFoto() error {
	err := a.sistema.ScegliFoto(func(percorsi []string) { a.Rilascia(percorsi, nil, nil) })
	return senzaPercorso(err)
}

// catalogaGiro: le foto di un rilascio entrano nel catalogo; torneranno con `entrate`, a gruppi.
func (a *App) catalogaGiro(giro uint64) {
	a.rilasci.mu.Lock()
	percorsi := a.rilasci.percorsi[giro]
	delete(a.rilasci.percorsi, giro)
	a.rilasci.mu.Unlock()
	if percorsi == nil {
		return
	}
	a.inFila(func() {
		aperte := append(slices.Clone(a.catalogo.aperte), a.rilascio(giro, percorsi)...)
		slices.Sort(aperte)
		a.catalogo.aperte = slices.Compact(aperte)
	})
}

// rilascio registra le foto di un giro e rende i loro id.
func (a *App) rilascio(giro uint64, percorsi []string) []int64 {
	var entrate []int64
	cataloga(percorsi, a.sistema, func(lette []Letta, totale int, fine *Fine) bool {
		nuove := []Foto{}
		a.riprendi(lette)
		registrate, err := con(a, func(d *Db) ([]registrata, error) { return d.registra(lette) })
		if err != nil {
			if fine == nil {
				fine = &Fine{}
			}
			testo := err.Error()
			fine.Errore = &testo
		}
		for _, r := range registrate {
			if r.prima != "" {
				a.togliCopie(r.prima)
			}
			if r.foto.Percorso != nil {
				a.parole(&r.foto, *r.foto.Percorso)
			}
			entrate = append(entrate, r.foto.ID)
			nuove = append(nuove, r.foto)
		}
		a.chiama("entrate", map[string]any{"giro": giro, "totale": totale, "foto": schede(nuove), "fine": fine})
		a.preparaDopo(nuove)
		return fine == nil || fine.Errore == nil
	})
	return entrate
}

// parole del sidecar di una foto che sta in percorso: se sono cambiate si salvano, in `foto` e nel
// database.
func (a *App) parole(foto *Foto, percorso string) bool {
	// Il database resta libero mentre si legge il disco.
	data, nuove, cambia := rileggi(percorso, foto.Xmp)
	if !cambia {
		return false
	}
	nuova, err := con(a, func(d *Db) (Foto, error) { return d.segnaParole(foto.ID, data, nuove) })
	if err != nil {
		log.Printf("parole della foto %d non salvate: %v", foto.ID, err)
		return false
	}
	*foto = nuova
	return true
}

// riprendi: un file riesportato e trascinato di nuovo prima che la sua parete sia ricontrollata. La
// riga di prima si aggiorna adesso, o `registra` ne farebbe una seconda e quella resterebbe mancante.
func (a *App) riprendi(lette []Letta) {
	// Se il database non risponde lo dice `registra`, subito dopo.
	note, _ := con(a, func(d *Db) ([]Foto, error) { return d.alPostoDi(lette) })
	if len(note) == 0 {
		return
	}
	var cambiate []Scheda
	for _, r := range riprese(note, a.sistema, a.sistema.Dischi(), a.diUnAltra) {
		if a.aggiorna(&r.nota, r.letta) {
			cambiate = append(cambiate, r.nota.scheda())
		}
	}
	if len(cambiate) > 0 {
		a.chiama("fotoCambiate", cambiate)
	}
}

// aggiorna scrive ciò che si è riletto; se l'originale è cambiato via le copie di prima.
func (a *App) aggiorna(nota *Foto, letta Letta) bool {
	nuova, err := con(a, func(d *Db) (Foto, error) { return d.aggiornaFoto(nota.ID, letta) })
	if err != nil {
		log.Printf("foto %d non aggiornata: %v", nota.ID, err)
		return false
	}
	if nuova.chiave() != nota.chiave() {
		a.togliCopie(nota.chiave())
	}
	*nota = nuova
	return true
}

func (a *App) apertura(ids []int64) {
	dischi := a.sistema.Dischi()
	var foto []Foto
	var cambiate []Scheda
	mancanti := []int64{}
	for _, id := range ids {
		nota := a.nota(id)
		if nota == nil {
			continue
		}
		// Il database resta libero mentre si legge il disco.
		percorso, riletta, trovata := verifica(*nota, a.sistema, dischi, func(i string) bool { return a.diUnAltra(i, id) })
		if !trovata {
			mancanti = append(mancanti, id)
			continue
		}
		cambiata := riletta != nil && a.aggiorna(nota, *riletta)
		// Sempre, anche a foto già cambiata: il sidecar cambia per conto suo.
		if a.parole(nota, percorso) || cambiata {
			cambiate = append(cambiate, nota.scheda())
		}
		foto = append(foto, *nota)
	}
	if len(cambiate) > 0 {
		a.chiama("fotoCambiate", cambiate)
	}
	// Anche vuota: così un segno di prima se ne va.
	a.chiama("mancanti", map[string]any{"foto": append([]int64{}, ids...), "mancanti": mancanti})
	a.preparaDopo(foto)
}
