// Il Sistema finto e gli aiuti per le prove dell'app intera; in fondo la strada di una foto, dal
// rilascio alla copia.

package motore

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"
)

// finto: legge con Finta; «/Volumes/Foto» è la cartella disco/ della prova, quando il disco è montato.
type finto struct {
	disco string

	mu      sync.Mutex
	dischi  []Disco
	eventi  chan evento
	visto   []string // tutto ciò che è arrivato alla pagina: eventi e risposte
	copiate []int    // i lati lunghi chiesti a Copie
	// Se non nil, Copie e Identica aspettano qui.
	cancello chan struct{}
	// Chiamata da Copie dopo aver letto il file.
	durante  func(percorso string)
	inizio   chan string // Copie, Identica e Ridotto dicono che file stanno facendo
	scegli   []string
	cartella string
	ritrova  string // ciò che si sceglie nei pannelli
	parete   string
	salva    string // dove si salva il .parete
	proposto string // il nome proposto dal pannello «Salva»
	annulla  bool   // i pannelli si chiudono senza scegliere
	mostrata string
	menu     [2][]string
	esci     chan struct{}
	risposte chan bool
	// Le versioni nuove.
	nuova                string
	nonCerca, nonScarica error
	alloScarico          func() // chiamata da ScaricaVersione
	aggiornato           chan struct{}
}

type evento struct{ funzione, dato string }

func nuovoFinto(radice string) *finto {
	return &finto{
		aggiornato: make(chan struct{}, 8),
		disco:      filepath.Join(radice, "disco"),
		eventi:     make(chan evento, 4096),
		inizio:     make(chan string, 4096),
		esci:       make(chan struct{}, 8),
		risposte:   make(chan bool, 8),
	}
}

func (s *finto) vero(p string) string { return strings.Replace(p, "/Volumes/Foto", s.disco, 1) }

func (s *finto) Leggi(p string) (Letta, error)         { return Finta{}.Leggi(s.vero(p)) }
func (s *finto) Segni(p string) (Segni, error)         { return Finta{}.Segni(s.vero(p)) }
func (s *finto) Risolvi(b []byte) (string, bool, bool) { return Finta{}.Risolvi(b) }

func (s *finto) aspettaCancello() {
	s.mu.Lock()
	c := s.cancello
	s.mu.Unlock()
	if c != nil {
		<-c
	}
}

// chiudiCancello ferma Copie e Identica; la funzione resa le fa ripartire.
func (s *finto) chiudiCancello() func() {
	c := make(chan struct{})
	s.mu.Lock()
	s.cancello = c
	s.mu.Unlock()
	return sync.OnceFunc(func() {
		s.mu.Lock()
		s.cancello = nil
		s.mu.Unlock()
		close(c)
	})
}

// copiaFinta: un JPEG che il foglio provini accetta, poi il lato e il contenuto dell'originale.
func copiaFinta(lato int, dentro string) []byte {
	return append(jpegFinto(4, 3, 3), fmt.Sprintf("%d %s", lato, dentro)...)
}

func (s *finto) Copie(p string, lati []int) ([][]byte, error) {
	s.inizio <- filepath.Base(p)
	s.aspettaCancello()
	dentro, err := os.ReadFile(s.vero(p))
	if err != nil {
		return nil, err
	}
	s.mu.Lock()
	s.copiate = append(s.copiate, lati...)
	durante := s.durante
	s.mu.Unlock()
	if durante != nil {
		durante(s.vero(p))
	}
	var fatte [][]byte
	for _, lato := range lati {
		fatte = append(fatte, copiaFinta(lato, string(dentro)))
	}
	return fatte, nil
}

func (s *finto) Identica(da, a string) error {
	s.inizio <- filepath.Base(da)
	s.aspettaCancello()
	return Copia(s.vero(da), a)
}

func (s *finto) Ridotto(da, a string, lato int, togliGps bool) error {
	s.inizio <- filepath.Base(da)
	s.aspettaCancello()
	dentro, err := os.ReadFile(s.vero(da))
	if err != nil {
		return err
	}
	return os.WriteFile(a, fmt.Appendf(nil, "ridotto %d %v %s", lato, togliGps, dentro), 0o644)
}

func (s *finto) Dischi() []Disco {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.dischi
}

func (s *finto) Mostra(cartella string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.mostrata = cartella
	return nil
}

func (s *finto) Chiama(funzione string, dato []byte) {
	s.mu.Lock()
	s.visto = append(s.visto, funzione+" "+string(dato))
	s.mu.Unlock()
	s.eventi <- evento{funzione, string(dato)}
}

func (s *finto) ScegliFoto(poi func([]string)) error {
	poi(s.scegli)
	return nil
}

func (s *finto) ScegliCartella(poi func(string)) error {
	poi(s.cartella)
	return nil
}

func (s *finto) ScegliRitrova(poi func(string)) error {
	poi(s.ritrova)
	return nil
}

func (s *finto) ScegliParete(poi func(string)) error {
	if !s.annulla {
		poi(s.parete)
	}
	return nil
}

func (s *finto) SalvaParete(nome string, poi func(string)) error {
	s.proposto = nome
	if !s.annulla {
		poi(s.salva)
	}
	return nil
}

func (s *finto) MenuStato(spente, etichette []string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.menu = [2][]string{spente, etichette}
}

func (s *finto) Esci()              { s.esci <- struct{}{} }
func (s *finto) Rispondi(esci bool) { s.risposte <- esci }
func (s *finto) Versione() string   { return "0.2.6" }
func (s *finto) EsciPerAggiornare() { s.aggiornato <- struct{}{} }

func (s *finto) CercaVersione() (string, error) { return s.nuova, s.nonCerca }

func (s *finto) ScaricaVersione(avanza func(int)) error {
	if s.alloScarico != nil {
		s.alloScarico()
	}
	if s.nonScarica != nil {
		return s.nonScarica
	}
	avanza(45)
	avanza(100)
	return nil
}

// aspetta il prossimo evento di quel nome, saltando gli altri.
func (s *finto) aspetta(t *testing.T, funzione string) string {
	t.Helper()
	limite := time.After(5 * time.Second)
	for {
		select {
		case e := <-s.eventi:
			if e.funzione == funzione {
				return e.dato
			}
		case <-limite:
			t.Fatalf("l'evento %s non arriva", funzione)
		}
	}
}

// scarta gli eventi già arrivati e rende quanti ne aveva di quel nome.
func (s *finto) scarta(funzione string) (quanti int) {
	for {
		select {
		case e := <-s.eventi:
			if e.funzione == funzione {
				quanti++
			}
		default:
			return quanti
		}
	}
}

type prova struct {
	t      *testing.T
	radice string
	app    *App
	s      *finto
}

func cartelleIn(radice string) Cartelle {
	return Cartelle{filepath.Join(radice, "dati"), filepath.Join(radice, "cache"), filepath.Join(radice, "immagini")}
}

// nuovaProva: un'app in una cartella temporanea. Alla fine controlla che il suo percorso non sia mai
// arrivato alla pagina (SPEC §11).
func nuovaProva(t *testing.T) *prova {
	return provaIn(t, t.TempDir())
}

func provaIn(t *testing.T, radice string) *prova {
	t.Helper()
	p := &prova{t: t, radice: radice, s: nuovoFinto(radice)}
	p.app = Nuova(cartelleIn(radice), p.s)
	t.Cleanup(func() {
		p.app.chiudi()
		p.s.mu.Lock()
		defer p.s.mu.Unlock()
		for _, testo := range p.s.visto {
			if strings.Contains(testo, radice) {
				t.Errorf("un percorso è arrivato alla pagina: %s", testo)
			}
		}
	})
	return p
}

// file scrive un file sotto la radice e ne rende il percorso.
func (p *prova) file(nome, dentro string) string {
	p.t.Helper()
	f := filepath.Join(p.radice, nome)
	scriviCatalogo(p.t, f, dentro)
	return f
}

// registra mette in catalogo dei file nuovi, senza preparare copie.
func (p *prova) registra(nomi ...string) []Foto {
	p.t.Helper()
	var lette []Letta
	for _, n := range nomi {
		lette = append(lette, leggiFinta(p.t, p.file(n, n)))
	}
	var foto []Foto
	for _, r := range registraDb(p.t, p.app.db, lette...) {
		foto = append(foto, r.foto)
	}
	return foto
}

// manda fa una richiesta al gestore, come la pagina.
func (p *prova) manda(metodo, indirizzo, corpo string) *httptest.ResponseRecorder {
	w := httptest.NewRecorder()
	p.app.ServeHTTP(w, httptest.NewRequest(metodo, indirizzo, strings.NewReader(corpo)))
	return w
}

// comando rende la risposta di un comando che deve avere quello stato.
func (p *prova) comando(nome, corpo string, stato int) string {
	p.t.Helper()
	w := p.manda("POST", "/comando/"+nome, corpo)
	if w.Code != stato {
		p.t.Fatalf("%s %s: %d %s invece di %d", nome, corpo, w.Code, w.Body, stato)
	}
	uguali(p.t, w.Header().Get("Cache-Control"), "no-store")
	p.s.mu.Lock()
	p.s.visto = append(p.s.visto, w.Body.String())
	p.s.mu.Unlock()
	return w.Body.String()
}

func (p *prova) va(nome, corpo string) string {
	p.t.Helper()
	return p.comando(nome, corpo, http.StatusOK)
}

// errore rende il testo di un comando che non riesce.
func (p *prova) errore(nome, corpo string) string {
	p.t.Helper()
	var testo string
	ok(p.t, json.Unmarshal([]byte(p.comando(nome, corpo, http.StatusBadRequest)), &testo))
	return testo
}

// attendiCatalogo: tutto ciò che è in fila è fatto.
func (p *prova) attendiCatalogo() {
	fatto := make(chan struct{})
	p.app.inFila(func() { close(fatto) })
	<-fatto
}

// attendi che la coda delle copie sia come si vuole: la sveglia ogni cambiamento.
func (p *prova) attendi(vale func(*Coda[inAttesa]) bool) {
	c := &p.app.copie
	c.mu.Lock()
	defer c.mu.Unlock()
	for !vale(&c.coda) {
		c.cambiata.Wait()
	}
}

func (p *prova) attendiCopie() {
	p.attendi(func(c *Coda[inAttesa]) bool { return len(c.voci) == 0 })
}

// chiedi una foto senza aspettare: la risposta arriva sul canale.
func (p *prova) chiedi(indirizzo string) chan *httptest.ResponseRecorder {
	r := make(chan *httptest.ResponseRecorder, 1)
	go func() { r <- p.manda("GET", indirizzo, "") }()
	return r
}

func (p *prova) copieDi(cartella string) []string {
	nomi := []string{}
	voci, _ := os.ReadDir(filepath.Join(p.radice, cartella))
	for _, v := range voci {
		nomi = append(nomi, v.Name())
	}
	return nomi
}

func indirizzoFoto(f Foto, taglia string) string {
	return fmt.Sprintf("/foto/%d/%s?v=%s", f.ID, taglia, f.chiave())
}

func vuota(t *testing.T, w *httptest.ResponseRecorder, stato int) {
	t.Helper()
	uguali(t, []any{w.Code, w.Body.Len(), w.Header().Get("Cache-Control")}, []any{stato, 0, "no-store"})
}

func TestDalRilascioAllaCopia(t *testing.T) {
	p := nuovaProva(t)
	for i := range 25 {
		p.file(fmt.Sprintf("foto/%02d.jpg", i), fmt.Sprintf("foto %d", i))
	}
	p.file("foto/note.txt", "")
	riparti := p.s.chiudiCancello()
	defer riparti()
	x, y := 10.5, 20.0
	p.app.Rilascia([]string{p.radice + "/foto"}, &x, &y)
	uguali(t, p.s.aspetta(t, "rilascio"), `{"giro":1,"x":10.5,"y":20}`)
	uguali(t, p.va("cataloga", `{"giro":1}`), "null")
	type entrate struct {
		Giro, Totale int
		Foto         []json.RawMessage
		Fine         json.RawMessage
	}
	lotto := func() (e entrate) {
		ok(t, json.Unmarshal([]byte(p.s.aspetta(t, "entrate")), &e))
		return e
	}
	primo := lotto()
	uguali(t, []any{primo.Giro, primo.Totale, len(primo.Foto), string(primo.Fine)}, []any{1, 25, 20, "null"})
	nota := p.app.nota(1)
	uguali(t, string(primo.Foto[0]), `{"id":1,"w":6000,"h":4000,"nome":"00.jpg","chiave":"`+nota.chiave()+`","parole":[],"scatto":null}`)
	secondo := lotto()
	uguali(t, []any{len(secondo.Foto), string(secondo.Fine)}, []any{5, `{"saltati":1,"illeggibili":[],"negate":[],"errore":null}`})
	// Un giro si cataloga una volta sola.
	p.va("cataloga", `{"giro":1}`)
	p.attendiCatalogo()
	riparti()
	p.attendiCopie()
	for p.s.aspetta(t, "avanzamento") != `{"fatte":25,"totale":25}` {
	}
	for taglia, lato := range map[string]int{"miniatura": 400, "piccola": 100, "grande": 2048, "intera": 16384} {
		w := p.manda("GET", indirizzoFoto(*nota, taglia), "")
		uguali(t, []any{w.Code, w.Body.String()}, []any{200, string(copiaFinta(lato, "foto 0"))})
		uguali(t, []string{w.Header().Get("Content-Type"), w.Header().Get("Cache-Control")},
			[]string{"image/jpeg", "max-age=31536000, immutable"})
	}
	// Cartelle e nomi delle copie sono quelli della 0.2.1, che così le ritrova.
	uguali(t, len(p.copieDi("dati/miniature")), 50)
	uguali(t, p.copieDi("cache/grandi"), []string{nota.chiave() + "-grande.jpg"})
	uguali(t, p.copieDi("cache/intere"), []string{nota.chiave() + "-intera.jpg"})
}

func TestDueRichiesteDellaStessaCopiaUnaLavorazioneSola(t *testing.T) {
	p := nuovaProva(t)
	f := p.registra("a.jpg")[0]
	riparti := p.s.chiudiCancello()
	defer riparti()
	prima, seconda := p.chiedi(indirizzoFoto(f, "grande")), p.chiedi(indirizzoFoto(f, "grande"))
	p.attendi(func(c *Coda[inAttesa]) bool {
		v := c.voci[Lavoro{f.ID, GenereGrande}]
		return v != nil && len(v.attesa) == 2
	})
	riparti()
	for _, r := range []chan *httptest.ResponseRecorder{prima, seconda} {
		w := <-r
		uguali(t, []any{w.Code, w.Body.String()}, []any{200, string(copiaFinta(2048, "a.jpg"))})
	}
	uguali(t, p.s.copiate, []int{2048})
}

func TestChiÈUscitoDallaVistaHaUnaRispostaVuota(t *testing.T) {
	p := nuovaProva(t)
	foto := p.registra("1.jpg", "2.jpg", "3.jpg", "4.jpg", "5.jpg")
	riparti := p.s.chiudiCancello()
	defer riparti()
	var risposte []chan *httptest.ResponseRecorder
	for _, f := range foto {
		risposte = append(risposte, p.chiedi(indirizzoFoto(f, "piccola")))
		p.attendi(func(c *Coda[inAttesa]) bool { return len(c.voci) == len(risposte) })
		// Le prime quattro sono in lavorazione prima che arrivi la quinta, che aspetta.
		if len(risposte) <= threadCopie {
			<-p.s.inizio
		}
	}
	uguali(t, p.va("in_vista", `{"ids":[]}`), "null")
	vuota(t, <-risposte[4], http.StatusNoContent)
	riparti()
	for _, r := range risposte[:4] {
		uguali(t, (<-r).Code, 200)
	}
}

func TestDiIntereSiAspettaSoloLUltimaChiesta(t *testing.T) {
	p := nuovaProva(t)
	foto := p.registra("1.jpg", "2.jpg", "3.jpg")
	riparti := p.s.chiudiCancello()
	defer riparti()
	prima := p.chiedi(indirizzoFoto(foto[0], "intera"))
	<-p.s.inizio
	seconda := p.chiedi(indirizzoFoto(foto[1], "intera"))
	p.attendi(func(c *Coda[inAttesa]) bool { return len(c.voci) == 2 })
	terza := p.chiedi(indirizzoFoto(foto[2], "intera"))
	vuota(t, <-seconda, http.StatusNoContent)
	riparti()
	uguali(t, []int{(<-prima).Code, (<-terza).Code}, []int{200, 200})
}

func TestLeFotoCheNonCiSonoOCheNonSiLeggono(t *testing.T) {
	p := nuovaProva(t)
	f := p.registra("a.jpg")[0]
	for _, indirizzo := range []string{"/foto/999/miniatura", "/foto/1/enorme", "/foto/x/miniatura", "/altro", "/comando"} {
		vuota(t, p.manda("GET", indirizzo, ""), http.StatusNotFound)
	}
	ok(t, os.Remove(p.radice+"/a.jpg"))
	vuota(t, p.manda("GET", indirizzoFoto(f, "miniatura"), ""), http.StatusInternalServerError)
}

func TestSeLaPaginaSeNeVaLaRichiestaFinisce(t *testing.T) {
	p := nuovaProva(t)
	f := p.registra("a.jpg")[0]
	riparti := p.s.chiudiCancello()
	defer riparti()
	ctx, via := context.WithCancel(t.Context())
	finita := make(chan struct{})
	go func() {
		defer close(finita)
		p.app.ServeHTTP(httptest.NewRecorder(), httptest.NewRequestWithContext(ctx, "GET", indirizzoFoto(f, "grande"), nil))
	}()
	p.attendi(func(c *Coda[inAttesa]) bool { return len(c.voci) == 1 })
	via()
	<-finita
	// La copia si fa lo stesso, e nessuno resta appeso a consegnarla.
	riparti()
	p.attendiCopie()
}

func TestUnFileSostituitoMentreSiLeggeNonLasciaCopie(t *testing.T) {
	p := nuovaProva(t)
	f := p.registra("a.jpg")[0]
	p.s.durante = func(percorso string) {
		ok(t, os.Rename(p.file("b.jpg", "un'altra foto"), percorso))
	}
	vuota(t, p.manda("GET", indirizzoFoto(f, "miniatura"), ""), http.StatusInternalServerError)
	uguali(t, p.copieDi("dati/miniature"), []string{})
}

func TestRestanoVentiCopieIntere(t *testing.T) {
	p := nuovaProva(t)
	var nomi []string
	for i := range 22 {
		nomi = append(nomi, fmt.Sprintf("%02d.jpg", i))
	}
	foto := p.registra(nomi...)
	var attese []string
	for i, f := range foto {
		uguali(t, p.manda("GET", indirizzoFoto(f, "intera"), "").Code, 200)
		// Date in fila, nel passato: la risoluzione del disco non basta a ordinarle.
		data := time.Now().Add(time.Duration(i-100) * time.Second)
		copia := p.app.fileCopia(f.chiave(), TagliaIntera)
		ok(t, os.Chtimes(copia, data, data))
		if i >= 2 {
			attese = append(attese, filepath.Base(copia))
		}
	}
	slices.Sort(attese)
	uguali(t, p.copieDi("cache/intere"), attese)
}

func TestOriginaleCambiatoSparitoEDiscoTornato(t *testing.T) {
	p := nuovaProva(t)
	f := p.registra("a.jpg")[0]
	uguali(t, p.manda("GET", indirizzoFoto(f, "grande"), "").Code, 200)
	uguali(t, p.manda("GET", indirizzoFoto(f, "miniatura"), "").Code, 200)

	p.file("a.jpg", "ritoccata, più lunga")
	uguali(t, p.va("verifica_foto", `{"ids":[1]}`), "null")
	cambiate := p.s.aspetta(t, "fotoCambiate")
	uguali(t, p.s.aspetta(t, "mancanti"), `{"foto":[1],"mancanti":[]}`)
	p.attendiCatalogo()
	p.attendiCopie()
	nuova := *p.app.nota(1)
	uguali(t, strings.Contains(cambiate, nuova.chiave()) && nuova.chiave() != f.chiave(), true)
	// Via le copie di prima, pronte le piccole nuove.
	uguali(t, p.copieDi("cache/grandi"), []string{})
	uguali(t, p.copieDi("dati/miniature"),
		[]string{nuova.chiave() + "-miniatura.jpg", nuova.chiave() + "-piccola.jpg"})

	ok(t, os.Remove(p.radice+"/a.jpg"))
	p.app.Ritorno()
	uguali(t, p.s.aspetta(t, "mancanti"), `{"foto":[1],"mancanti":[1]}`)

	// Su un disco staccato la foto manca; tornato il disco, c'è di nuovo.
	letta := leggiFinta(t, p.file("disco/b.jpg", "sul disco"))
	letta.Percorso = "/Volumes/Foto/b.jpg"
	registraDb(t, p.app.db, letta)
	p.va("verifica_foto", `{"ids":[2]}`)
	uguali(t, p.s.aspetta(t, "mancanti"), `{"foto":[2],"mancanti":[2]}`)
	p.s.mu.Lock()
	p.s.dischi = []Disco{{Radice: "/Volumes/Foto"}}
	p.s.mu.Unlock()
	p.app.Ritorno()
	uguali(t, p.s.aspetta(t, "mancanti"), `{"foto":[2],"mancanti":[]}`)
}

func TestDueRitorniInFilaNeValgonoUno(t *testing.T) {
	p := nuovaProva(t)
	p.registra("a.jpg")
	p.va("verifica_foto", `{"ids":[1]}`)
	p.attendiCatalogo()
	p.s.scarta("")
	aperto := make(chan struct{})
	p.app.inFila(func() { <-aperto })
	p.app.Ritorno()
	p.app.Ritorno()
	close(aperto)
	p.attendiCatalogo()
	uguali(t, p.s.scarta("mancanti"), 1)
}

func TestRiesportataETrascinataDiNuovoTieneIlSuoNumero(t *testing.T) {
	p := nuovaProva(t)
	f := p.registra("a.jpg")[0]
	// Riesportata: un file nuovo allo stesso posto.
	ok(t, os.Rename(p.file("nuova.jpg", "riesportata"), p.radice+"/a.jpg"))
	p.app.Rilascia([]string{p.radice + "/a.jpg"}, nil, nil)
	uguali(t, p.s.aspetta(t, "rilascio"), `{"giro":1,"x":null,"y":null}`)
	p.va("cataloga", `{"giro":1}`)
	uguali(t, strings.HasPrefix(p.s.aspetta(t, "fotoCambiate"), `[{"id":1,`), true)
	uguali(t, strings.Contains(p.s.aspetta(t, "entrate"), `"foto":[{"id":1,`), true)
	uguali(t, p.app.nota(2) == nil && p.app.nota(1).chiave() != f.chiave(), true)
}

// Un errore del Sistema col percorso dentro arriva alla pagina senza.
type sceltaRotta struct{ *finto }

func (sceltaRotta) ScegliFoto(func([]string)) error {
	return &os.PathError{Op: "open", Path: "/segreto/a.jpg", Err: errors.New("il pannello non si apre")}
}

func TestIlPercorsoDiUnErroreDelSistemaNonArriva(t *testing.T) {
	p := nuovaProva(t)
	p.app.sistema = sceltaRotta{p.s}
	uguali(t, p.errore("aggiungi_foto", ""), "il pannello non si apre")
}

// Ritoccata sul posto (stesso file) e trascinata di nuovo: via le copie di prima.
func TestRitoccataETrascinataDiNuovoNonTieneLeCopieDiPrima(t *testing.T) {
	p := nuovaProva(t)
	f := p.registra("a.jpg")[0]
	uguali(t, p.manda("GET", indirizzoFoto(f, "grande"), "").Code, 200)
	uguali(t, len(p.copieDi("cache/grandi")), 1)
	p.file("a.jpg", "ritoccata, più lunga")
	p.app.Rilascia([]string{p.radice + "/a.jpg"}, nil, nil)
	p.s.aspetta(t, "rilascio")
	p.va("cataloga", `{"giro":1}`)
	uguali(t, strings.Contains(p.s.aspetta(t, "entrate"), `"foto":[{"id":1,`), true)
	p.attendiCatalogo()
	p.attendiCopie()
	uguali(t, p.app.nota(1).chiave() != f.chiave(), true)
	uguali(t, p.copieDi("cache/grandi"), []string{})
}

// Le scelte non si leggono: lo si dice, senza esportare in un'altra cartella.
func TestSeIlDatabaseNonRispondeNonSiEsportaAltrove(t *testing.T) {
	p := nuovaProva(t)
	p.app.guasto = Errore("Il file delle pareti è rovinato.")
	cartella, _, fallito := p.app.base()
	uguali(t, cartella, "")
	uguali(t, fallito, &Fallito{"Cartella", "Il file delle pareti è rovinato."})
	_, err := os.Stat(p.radice + "/immagini/Parete")
	uguali(t, os.IsNotExist(err), true)
}
