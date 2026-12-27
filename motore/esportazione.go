// «Esporta…»: il lavoro in una goroutine sua, una foto alla volta. Cartelle e percorsi restano qui: la
// pagina manda numeri di foto e riceve nomi da mostrare. Il grosso è in esporta.go.

package motore

import (
	"fmt"
	"log"
	"os"
	"path/filepath"
	"sync"
	"sync/atomic"
)

const (
	// La miniatura del foglio provini, in punti.
	latoProvini = 400
	diPartenza  = "Immagini/Parete"
	occupata    = Errore("C'è già un'esportazione in corso.")
)

type esportazione struct {
	// Una alla volta. Ferma lo tiene mentre aspetta: intanto non ne parte un'altra.
	lavoro sync.Mutex
	// Chiuso quando l'esportazione avviata è finita; sotto lavoro.
	finito chan struct{}
	ferma  atomic.Bool
	mu     sync.Mutex // scelta e ultima
	// La cartella scelta in questo avvio; resta anche nel database, dove si cerca se qui non c'è. Qui
	// vale anche se la scrittura non è riuscita.
	scelta string
	// L'ultima cartella esportata, per «Mostra nel Finder».
	ultima string
}

// Ferma, prima di uscire: l'esportazione finisce il file che ha in mano e toglie la sua cartella
// temporanea.
func (a *App) Ferma() {
	e := &a.esportazione
	e.lavoro.Lock()
	defer e.lavoro.Unlock()
	e.ferma.Store(true)
	if e.finito != nil {
		<-e.finito
		e.finito = nil
	}
}

// riquadro da esportare: il nome e le foto nell'ordine della serie.
type riquadro struct {
	Nome string  `json:"nome"`
	Foto []int64 `json:"foto"`
}

type daEsportare struct {
	// Con «Esporta tutti», il nome della parete: la cartella che contiene quelle dei riquadri.
	parete   *string
	riquadri []riquadro
	identica bool
	lato     int
	togliGps bool
	provini  bool
}

// esito è ciò che la pagina riceve con `esportata`.
type esito struct {
	// «Immagini/Parete/mare», solo se la cartella è nata.
	Cartella *string   `json:"cartella"`
	Quante   int       `json:"quante"`
	Errori   []Fallito `json:"errori"`
	Mancanti []string  `json:"mancanti"`
}

func latoValido(lato int64) int { return int(min(max(lato, 320), 8000)) }

// esporta un riquadro (`nome` e `foto`) o tutti (`nome` della parete e `riquadri`). Parte e ritorna
// subito: l'avanzamento arriva con `esportaAvanzamento`, la fine con `esportata`.
func (a *App) esporta(x argomenti) error {
	r := daEsportare{identica: x.Modo == "identica", lato: latoValido(x.Lato), togliGps: x.TogliGps, provini: x.Provini}
	switch {
	case x.Foto != nil && x.Riquadri == nil:
		r.riquadri = []riquadro{{x.Nome, x.Foto}}
	case x.Foto == nil && x.Riquadri != nil:
		r.parete, r.riquadri = &x.Nome, x.Riquadri
	default:
		return Errore("Non si capisce che cosa esportare.")
	}
	e := &a.esportazione
	if !e.lavoro.TryLock() {
		return occupata
	}
	defer e.lavoro.Unlock()
	if e.finito != nil {
		select {
		case <-e.finito:
		default:
			return occupata
		}
	}
	e.ferma.Store(false)
	finito := make(chan struct{})
	e.finito = finito
	go func() {
		defer close(finito)
		a.chiama("esportata", a.scriviEsportazione(r))
	}()
	return nil
}

// originale è nome e posto di una foto della serie; senza posto, manca.
func (a *App) originale(id int64, dischi []Disco) daCopiare {
	f := a.nota(id)
	if f == nil {
		return daCopiare{nome: fmt.Sprintf("foto %d", id)}
	}
	// Come alla riapertura: disco, segnalibro, percorso.
	percorso, _, _ := verifica(*f, a.sistema, dischi, func(i string) bool { return a.diUnAltra(i, id) })
	return daCopiare{f.scheda().Nome, percorso}
}

// base è dove nasce la cartella che esce, e come si chiama per la pagina.
func (a *App) base() (cartella, mostrata string, fallito *Fallito) {
	e := &a.esportazione
	e.mu.Lock()
	cartella = e.scelta
	e.mu.Unlock()
	if cartella == "" {
		// Se il database non risponde lo si dice: non si ripiega su un'altra cartella.
		s, err := con(a, (*Db).scelte)
		if err != nil {
			return "", "", &Fallito{"Cartella", err.Error()}
		}
		cartella = s.cartella
	}
	if cartella != "" {
		return cartella, nome(cartella), nil
	}
	// Solo quella di partenza si crea: una scelta che non c'è più (disco staccato) è un errore.
	cartella = filepath.Join(a.cartelle.Immagini, "Parete")
	if err := os.MkdirAll(cartella, 0o777); err != nil {
		f := nuovoFallito(diPartenza, err)
		return "", "", &f
	}
	return cartella, diPartenza, nil
}

func (a *App) scriviEsportazione(r daEsportare) esito {
	e := &a.esportazione
	fine := esito{Errori: []Fallito{}, Mancanti: []string{}}
	dischi := a.sistema.Dischi()
	// Le foto di tutti i riquadri in fila: le mancanti si cercano insieme, prima di scrivere.
	var foto []int64
	for _, q := range r.riquadri {
		foto = append(foto, q.Foto...)
	}
	originali := make([]daCopiare, 0, len(foto))
	for _, id := range foto {
		if e.ferma.Load() {
			return fine // si sta uscendo: un disco lento non trattiene l'app
		}
		originali = append(originali, a.originale(id, dischi))
	}
	if m := mancanti(foto, originali); len(m) > 0 {
		fine.Mancanti = m
		return fine
	}
	base, mostrata, fallito := a.base()
	if fallito != nil {
		fine.Errori = []Fallito{*fallito}
		return fine
	}
	// Di nuovo divise per riquadro. Una foto sparita dopo il controllo (la stessa, due volte) resta
	// col percorso vuoto e fa fallire tutto, invece di lasciare un buco.
	data := oggi()
	tutte := make([]serie, len(r.riquadri))
	resto := originali
	for i, q := range r.riquadri {
		s := serie{nome: q.Nome, jpeg: !r.identica}
		for _, o := range resto[:len(q.Foto)] {
			s.originali = append(s.originali, o.percorso)
		}
		resto = resto[len(q.Foto):]
		if r.provini {
			s.provini = &data
		}
		tutte[i] = s
	}
	produci := a.sistema.Identica
	if !r.identica {
		produci = func(da, dove string) error { return a.sistema.Ridotto(da, dove, r.lato, r.togliGps) }
	}
	miniatura := func(da string) ([]byte, error) {
		fatte, err := a.sistema.Copie(da, []int{latoProvini})
		if err != nil || len(fatte) == 0 {
			return nil, err
		}
		return fatte[0], nil
	}
	avanti := func(fatte int) bool {
		a.chiama("esportaAvanzamento", map[string]int{"fatte": fatte, "totale": len(foto)})
		return !e.ferma.Load()
	}
	var cartella string
	var falliti []Fallito
	if r.parete != nil {
		cartella, falliti = esportaTutti(base, *r.parete, tutte, produci, miniatura, avanti)
	} else {
		// Senza parete il riquadro è uno (vedi esporta).
		cartella, falliti = esporta(base, tutte[0], produci, miniatura, avanti)
	}
	if falliti != nil {
		fine.Errori = falliti
		return fine
	}
	e.mu.Lock()
	e.ultima = cartella
	e.mu.Unlock()
	mostrata += "/" + nome(cartella)
	fine.Cartella, fine.Quante = &mostrata, len(foto)
	return fine
}

// sceltePagina sono le scelte di «Esporta» ricordate; della cartella solo il nome, mai il percorso.
type sceltePagina struct {
	Modo     string  `json:"modo"`
	Lato     int     `json:"lato"`
	Provini  bool    `json:"provini"`
	Cartella *string `json:"cartella"`
}

func (a *App) scelte() (sceltePagina, error) {
	s, err := con(a, (*Db).scelte)
	if err != nil {
		return sceltePagina{}, err
	}
	p := sceltePagina{Modo: "jpeg", Lato: s.lato, Provini: s.provini}
	if s.identica {
		p.Modo = "identica"
	}
	if s.cartella != "" {
		n := nome(s.cartella)
		p.Cartella = &n
	}
	return p, nil
}

// cartellaScelta: la risposta del pannello; la pagina riceve il solo nome.
func (a *App) cartellaScelta(cartella string) {
	// Se non si salva vale comunque fino alla chiusura.
	if _, err := a.fai(func(d *Db) error { return d.ricordaCartella(cartella) }); err != nil {
		log.Print(err)
	}
	a.esportazione.mu.Lock()
	a.esportazione.scelta = cartella
	a.esportazione.mu.Unlock()
	a.chiama("cartellaScelta", nome(cartella))
}

func (a *App) mostraNelFinder() error {
	a.esportazione.mu.Lock()
	ultima := a.esportazione.ultima
	a.esportazione.mu.Unlock()
	if ultima == "" {
		return Errore("Non c'è ancora niente di esportato.")
	}
	return a.sistema.Mostra(ultima)
}
