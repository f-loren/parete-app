// «Esporta parete…» e «Importa parete…»: i pannelli e gli eventi per la pagina. Percorsi e file
// restano qui. Il formato e i controlli sono in scambio.go.

package motore

import "path/filepath"

// esportaParete apre il pannello «Salva»; la fine arriva con `pareteEsportata`. La pagina salva prima
// di chiamarlo.
func (a *App) esportaParete(id int64) error {
	proposto, err := con(a, func(d *Db) (string, error) { return d.nome(id) })
	if err != nil {
		return err
	}
	return senzaPercorso(a.sistema.SalvaParete(nomeFile(proposto), func(scelto string) {
		file, senza, err := a.scriviParete(id, scelto)
		if err != nil {
			a.chiama("pareteEsportata", map[string]any{"errore": senzaPercorso(err).Error()})
			return
		}
		a.chiama("pareteEsportata", map[string]any{"nome": file, "senzaMiniatura": senza})
	}))
}

// scriviParete rende il nome del file scritto e quante foto sono partite senza miniatura.
func (a *App) scriviParete(id int64, scelto string) (string, int, error) {
	a.scambi.RLock()
	defer a.scambi.RUnlock()
	dove, err := conEstensione(scelto)
	if err != nil {
		return "", 0, err
	}
	r, err := con(a, func(d *Db) (*raccolta, error) { return raccogli(d, id) })
	if err != nil {
		return "", 0, err
	}
	// Le miniature non ancora preparate si fanno ora, finché l'originale c'è.
	for _, f := range r.foto {
		a.prepara(Lavoro{f.ID, GenerePiccole})
	}
	senza, err := scrivi(r, a.miniature(), dove)
	return nome(dove), senza, err
}

func (a *App) miniature() string { return filepath.Join(a.cartelle.Dati, "miniature") }

// importaParete apre il pannello; poi arriva `importata`, oppure prima `importaScelta` se il nome c'è
// già.
func (a *App) importaParete() error {
	return senzaPercorso(a.sistema.ScegliParete(a.ricevi))
}

func (a *App) ricevi(file string) {
	a.scambi.RLock() // dalla lettura: un'uscita per aggiornare la aspetta
	defer a.scambi.RUnlock()
	p, err := leggi(file)
	var omonima *int64
	if err == nil {
		omonima, err = con(a, func(d *Db) (*int64, error) { return d.solaConNome(p.nome) })
	}
	switch {
	case err != nil:
		a.chiama("importata", map[string]any{"errore": senzaPercorso(err).Error()})
	case omonima != nil:
		a.daImportare.Store(p)
		a.chiama("importaScelta", map[string]any{"nome": p.nome})
	default:
		a.entraParete(p, false)
	}
}

// importaConferma è la risposta a `importaScelta`; dopo «sostituisci» e «tieni» arriva `importata`.
func (a *App) importaConferma(scelta string) error {
	p := a.daImportare.Swap(nil)
	if p == nil {
		return Errore("Non c'è niente da importare.")
	}
	if scelta != "annulla" {
		a.scambi.RLock()
		defer a.scambi.RUnlock()
		a.entraParete(p, scelta == "sostituisci")
	}
	return nil
}

// entraParete: il database si tiene solo per la transazione, i dischi si guardano prima e le copie si
// scrivono dopo. Chi chiama tiene a.scambi.
func (a *App) entraParete(p *pacco, sostituisci bool) {
	fatta, err := con(a, func(d *Db) (importata, error) {
		note, err := d.giaNote(p.foto)
		if err != nil {
			return importata{}, err
		}
		dischi := a.sistema.Dischi()
		mancanti := map[int64]bool{}
		for _, f := range note {
			_, _, trovata := verifica(f, a.sistema, dischi, func(i string) bool { return a.diUnAltra(i, f.ID) })
			if !trovata {
				mancanti[f.ID] = true
			}
		}
		var alPostoDi func(interroga, string) (*int64, error)
		if sostituisci {
			alPostoDi = solaConNome
		}
		return p.entra(d, alPostoDi, mancanti)
	})
	if err != nil {
		a.chiama("importata", map[string]any{"errore": senzaPercorso(err).Error()})
		return
	}
	senza := posaCopie(p, fatta, a.miniature())
	a.chiama("importata", map[string]any{"id": fatta.id, "nome": fatta.nome, "senzaMiniatura": senza})
}
