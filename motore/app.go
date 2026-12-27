// L'app senza finestra: database, copie, catalogo, esportazione e uscita, e il gestore HTTP della
// pagina (/comando/<nome> e /foto/<id>/<taglia>). La pagina stessa non la serve il motore.

package motore

import (
	"encoding/json"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
)

// Cartelle dell'app: Dati (Application Support), Cache (Caches) e Immagini.
type Cartelle struct{ Dati, Cache, Immagini string }

// App è Parete in esecuzione. Si crea con Nuova.
type App struct {
	cartelle Cartelle
	sistema  Sistema
	// Se il file delle pareti non si apre, db è nil e guasto dice perché.
	db           *Db
	guasto       error
	copie        copie
	catalogo     catalogo
	rilasci      rilasci
	esportazione esportazione
	uscita       chiusura
	// Preso mentre si installa una versione nuova.
	installazione sync.Mutex
	// Chi scrive un `.parete` o le sue miniature lo legge; chi installa lo aspetta.
	scambi sync.RWMutex
	// Il file `.parete` letto che aspetta «Sostituisci» o «Tieni tutte e due».
	daImportare atomic.Pointer[pacco]
}

// Nuova apre il file delle pareti e avvia le goroutine delle copie e del catalogo. L'app parte anche
// se il file non si apre: lo dicono i comandi.
func Nuova(c Cartelle, s Sistema) *App {
	a := &App{cartelle: c, sistema: s}
	if err := os.MkdirAll(c.Dati, 0o755); err != nil {
		a.guasto = Errore("La cartella delle pareti non si può creare: " + senzaPercorso(err).Error())
	} else {
		a.db, a.guasto = caricaDb(filepath.Join(c.Dati, "pareti.sqlite"))
	}
	a.avviaCopie()
	a.avviaCatalogo()
	return a
}

// ServeHTTP risponde a /comando/<nome> e /foto/<id>/<taglia>; il resto è 404.
func (a *App) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if nome, ok := strings.CutPrefix(r.URL.Path, "/comando/"); ok {
		a.serviComando(w, r, nome)
		return
	}
	a.serviFoto(w, r)
}

// chiama una funzione di window.parete con un argomento.
func (a *App) chiama(funzione string, dato any) {
	testo, err := json.Marshal(dato)
	if err != nil {
		log.Printf("%s: %v", funzione, err)
		return
	}
	a.sistema.Chiama(funzione, testo)
}

// con fa un lavoro sul database, o rende il motivo per cui non si apre.
func con[T any](a *App, lavoro func(*Db) (T, error)) (T, error) {
	if a.guasto != nil {
		var niente T
		return niente, a.guasto
	}
	return lavoro(a.db)
}

// nota è la riga di una foto; nil se non c'è o il database non risponde.
func (a *App) nota(id int64) *Foto {
	f, _ := con(a, func(d *Db) (*Foto, error) { return d.foto(id) })
	return f
}

// diUnAltra: il file di quella foto è già di un'altra riga. Nel dubbio sì.
func (a *App) diUnAltra(identita string, id int64) bool {
	altra, err := con(a, func(d *Db) (bool, error) { return d.identitaDiUnAltra(identita, id) })
	return err != nil || altra
}

// schede sono ciò che la pagina sa di quelle foto; mai nil.
func schede(foto []Foto) []Scheda {
	s := make([]Scheda, len(foto))
	for i, f := range foto {
		s[i] = f.scheda()
	}
	return s
}

// chiudi ferma l'esportazione e le goroutine, poi chiude il database. Serve alle prove: l'app, quando
// esce, chiama Ferma e basta.
func (a *App) chiudi() {
	a.Ferma()
	a.fermaCatalogo()
	a.fermaCopie()
	if a.db != nil {
		a.db.chiudi()
	}
}
