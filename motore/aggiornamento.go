// Le versioni nuove: cercarle e scaricarle è di chi ospita l'app (Sistema); qui la copia delle pareti
// e l'uscita che installa. Alla pagina vanno frasi brevi, il dettaglio nel log.

package motore

import (
	"errors"
	"log"
	"os"
	"path/filepath"
)

const (
	ricercaFallita      = Errore("Ricerca non riuscita.")
	scaricamentoFallito = Errore("Scaricamento non riuscito.")
	// VersioneNonValida: ciò che si è scaricato non supera la verifica.
	VersioneNonValida = Errore("Versione scaricata non valida.")
	copiaFallita      = Errore("Copia delle pareti non riuscita.")
	giaInstallando    = Errore("Installazione in corso.")
)

// cercaVersione rende {"versione": "0.2.7"}, o null.
func (a *App) cercaVersione() (any, error) {
	nuova, err := a.sistema.CercaVersione()
	if err != nil {
		log.Print("La versione nuova non si cerca: ", err)
		return nil, ricercaFallita
	}
	if nuova == "" {
		return nil, nil
	}
	return map[string]string{"versione": nuova}, nil
}

// installaVersione scarica, copia le pareti e chiede di uscire; l'uscita installa. Una alla volta.
func (a *App) installaVersione() error {
	if !a.installazione.TryLock() {
		return giaInstallando
	}
	defer a.installazione.Unlock()
	a.uscita.mu.Lock()
	decisa := a.uscita.aggiorna
	a.uscita.mu.Unlock()
	if decisa {
		return giaInstallando
	}
	if err := a.sistema.ScaricaVersione(func(n int) { a.chiama("scaricamentoVersione", n) }); err != nil {
		log.Print("La versione nuova non si scarica: ", err)
		if errors.Is(err, VersioneNonValida) {
			return VersioneNonValida
		}
		return scaricamentoFallito
	}
	// Una parete che sta entrando o uscendo finisce prima della copia.
	a.scambi.Lock()
	defer a.scambi.Unlock()
	if err := a.copiaPareti(); err != nil {
		log.Print("Le pareti non si copiano: ", err)
		return copiaFallita
	}
	a.chiedi(true)
	return nil
}

// copiaPareti: prima di cambiare versione, il file delle pareti com'è va in
// copie/pareti-<versione che si lascia>.sqlite, o -non-aperto.sqlite se non si apriva.
func (a *App) copiaPareti() error {
	cartella := filepath.Join(a.cartelle.Dati, "copie")
	file := filepath.Join(cartella, "pareti-"+a.sistema.Versione()+".sqlite")
	// Accanto e poi rinomina: una copia a metà non prende il posto di una buona.
	parziale := file + ".parziale"
	if err := os.MkdirAll(cartella, 0o755); err != nil {
		return err
	}
	if err := os.Remove(parziale); err != nil && !errors.Is(err, os.ErrNotExist) {
		return err
	}
	var err error
	if a.guasto == nil {
		err = a.db.copia(parziale)
	} else {
		// Con un altro nome: non prende il posto di una copia buona.
		file = filepath.Join(cartella, "pareti-"+a.sistema.Versione()+"-non-aperto.sqlite")
		// Non si apre, forse perché viene da una versione più nuova: aggiornare è il rimedio, e si copia
		// il file com'è.
		err = Copia(filepath.Join(a.cartelle.Dati, "pareti.sqlite"), parziale)
	}
	if err != nil {
		return err
	}
	return os.Rename(parziale, file)
}
