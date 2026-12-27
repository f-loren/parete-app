// Le pareti e le foto in SQLite: migrazioni (`PRAGMA user_version`), forma del JSON e comandi. È lo
// stesso file della 0.2.1 e precedenti, che deve poterlo riaprire.

package motore

import (
	"database/sql"
	"encoding/json"
	"encoding/json/jsontext"
	"errors"
	"net/url"
	"path/filepath"
	"reflect"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode"
	"unicode/utf8"

	"modernc.org/sqlite"
)

const (
	// versione è la forma attuale del JSON di una parete (il suo campo `versione`).
	versione  = 2
	nomeMax   = 120
	senzaNome = "Parete senza nome"
	codaCopia = " (copia)"

	nonCe    = Errore("La parete non c'è più.")
	rovinata = Errore("La parete è rovinata e non si apre.")
	piuNuova = Errore("La parete viene da una versione più nuova di Parete: aggiorna l'app.")

	// Quanto si aspetta un file occupato. L'uscita aspetta la pagina 1 s: l'errore deve arrivare prima.
	// shortcut: l'attesa vale per ogni scrittura; con 4 o più in coda su un file occupato si supera 1 s
	// e l'app esce senza mostrare l'errore. Da rivedere quando la pagina salverà molte voci insieme.
	attesaFileMs = "300"
)

// migrazioni, in ordine: quante ne ha avute il file sta in `PRAGMA user_version`. Una migrazione già
// uscita non si cambia più: se ne aggiunge un'altra. Il testo, commenti compresi, resta
// byte per byte: SQLite lo tiene nel file, uguale a quello della 0.2.1 e precedenti.
var migrazioni = []string{
	`CREATE TABLE pareti (
    id INTEGER PRIMARY KEY AUTOINCREMENT, -- mai riusato: un salvataggio in ritardo non finisce altrove
    nome TEXT NOT NULL,
    modificata INTEGER NOT NULL,          -- millisecondi UTC
    json TEXT NOT NULL
) STRICT;`,
	`CREATE TABLE foto (
    id INTEGER PRIMARY KEY AUTOINCREMENT, -- mai riusato: le copie su disco portano l'id nel nome
    identita TEXT NOT NULL UNIQUE,
    percorso TEXT,
    segnalibro BLOB,
    larghezza INTEGER NOT NULL,           -- già raddrizzata secondo l'EXIF
    altezza INTEGER NOT NULL,
    modificata INTEGER NOT NULL,          -- dell'originale, millisecondi UTC
    dimensione INTEGER NOT NULL,          -- byte
    scatto TEXT,                          -- ISO, con i sottosecondi quando ci sono
    fotocamera TEXT
) STRICT;`,
	`ALTER TABLE foto ADD COLUMN parole TEXT NOT NULL DEFAULT '[]'; -- di Archivista, lista JSON
ALTER TABLE foto ADD COLUMN xmp INTEGER;                       -- data del sidecar letto
CREATE TABLE etichette (
    colore INTEGER PRIMARY KEY CHECK (colore BETWEEN 1 AND 6), -- il tasto che la dà
    nome TEXT NOT NULL
) STRICT;
INSERT INTO etichette VALUES (1, 'rosso'), (2, 'arancione'), (3, 'giallo'), (4, 'verde'),
    (5, 'blu'), (6, 'viola');`,
	`CREATE TABLE scelte ( -- di «Esporta»: restano dopo la chiusura
    nome TEXT PRIMARY KEY,
    valore TEXT NOT NULL
) STRICT;`,
}

const campiFoto = `SELECT id, identita, percorso, segnalibro, larghezza, altezza,
    modificata, dimensione, scatto, fotocamera, parole, xmp FROM foto`

// Parete è una riga dell'elenco. `foto` è il numero di stampe scritte nel JSON; `stampe` e
// `riquadri` servono a disegnare la miniatura.
type Parete struct {
	ID         int64  `json:"id"`
	Nome       string `json:"nome"`
	Modificata int64  `json:"modificata"`
	Foto       int    `json:"foto"`
	Stampe     []Mini `json:"stampe"`
	// Come sono nel JSON: li legge ui/js/riquadri.js, lo stesso che disegna la parete.
	Riquadri any `json:"riquadri"`
}

// Mini è una stampa nella miniatura di una parete.
type Mini struct {
	ID     *int64  `json:"id"`
	Foto   *int64  `json:"foto"`
	Chiave *string `json:"chiave"`
	X      float64 `json:"x"`
	Y      float64 `json:"y"`
	W      float64 `json:"w"`
	H      float64 `json:"h"`
	Angolo float64 `json:"angolo"`
}

// Etichetta è uno dei sei colori, col nome che vale per tutte le pareti (decisione 46).
type Etichetta struct {
	Colore int64  `json:"colore"`
	Nome   string `json:"nome"`
}

// Dettagli è ciò che la foto grande scrive accanto alla foto.
type Dettagli struct {
	Nome string `json:"nome"`
	// «Disco › cartella › cartella».
	Cartella string  `json:"cartella"`
	Formato  string  `json:"formato"`
	W        int     `json:"w"`
	H        int     `json:"h"`
	Scatto   *string `json:"scatto"`
	Camera   *string `json:"camera"`
}

// Scelte di «Esporta» che restano fra un avvio e l'altro. Togliere la posizione GPS non è fra queste:
// torna attiva a ogni avvio (decisione 56).
type Scelte struct {
	// Copia identica; altrimenti il JPEG per i post.
	identica bool
	lato     int
	provini  bool
	// Vuota: Immagini/Parete.
	cartella string
}

func sceltePartenza() Scelte { return Scelte{lato: 2048, provini: true} }

// chiave è quella delle copie: cambia se l'originale cambia data o dimensione.
func (f Foto) chiave() string {
	return strconv.FormatInt(f.ID, 10) + "-" + strconv.FormatInt(f.Modificata, 10) + "-" + strconv.FormatInt(f.Dimensione, 10)
}

func (f Foto) scheda() Scheda {
	s := Scheda{ID: f.ID, W: f.Larghezza, H: f.Altezza, Chiave: f.chiave(), Parole: f.Parole, Scatto: f.Scatto}
	if f.Percorso != nil {
		s.Nome = nome(*f.Percorso)
	}
	return s
}

// dettagli è preso tutto dal database: vale anche col disco staccato. `avvio` è il nome del disco di
// avvio, vuoto se non si conosce.
func (f Foto) dettagli(avvio string) Dettagli {
	d := Dettagli{Nome: f.scheda().Nome, W: f.Larghezza, H: f.Altezza, Scatto: f.Scatto, Camera: f.Fotocamera}
	if f.Percorso == nil {
		return d
	}
	d.Cartella = cartellaLetta(*f.Percorso, avvio)
	base := nome(*f.Percorso)
	// «.jpg» da solo è un nome senza estensione.
	if i := strings.LastIndexByte(base, '.'); i > 0 {
		d.Formato = strings.ToUpper(base[i+1:])
	}
	switch d.Formato {
	case "JPG":
		d.Formato = "JPEG"
	case "TIF":
		d.Formato = "TIFF"
	case "HEIF", "HIF":
		d.Formato = "HEIC"
	}
	return d
}

// cartellaLetta è la cartella di un file come la si legge: il disco, poi le cartelle. È l'unico pezzo
// di percorso che la pagina riceve, e solo per mostrarlo.
func cartellaLetta(file, avvio string) string {
	// Le parti della cartella, non del file.
	cartelle := parti(file[:strings.LastIndexByte(strings.TrimRight(file, "/"), '/')+1])
	if len(cartelle) >= 2 && cartelle[0] == "Volumes" {
		cartelle = cartelle[1:]
	} else if avvio != "" {
		cartelle = append([]string{avvio}, cartelle...)
	}
	return strings.ToValidUTF8(strings.Join(cartelle, " › "), "\ufffd")
}

// Db è il file delle pareti. Un lavoro alla volta: alcuni leggono e poi scrivono. La connessione è
// una sola, quindi dentro una transazione si passa sempre la transazione.
type Db struct {
	mu  sync.Mutex
	sql *sql.DB
}

// interroga è il database o una transazione.
type interroga interface {
	Query(string, ...any) (*sql.Rows, error)
	QueryRow(string, ...any) *sql.Row
	Exec(string, ...any) (sql.Result, error)
}

// caricaDb apre il file delle pareti (lo crea se manca) e lo porta alla forma attuale.
func caricaDb(percorso string) (*Db, error) {
	// Come URI, così «?», «#» e «%» restano parte del nome.
	dsn := "file:" + (&url.URL{Path: percorso}).EscapedPath() +
		"?_pragma=busy_timeout(" + attesaFileMs + ")&_txlock=immediate"
	c, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, erroreDb(err)
	}
	c.SetMaxOpenConns(1)
	if err := migra(c, migrazioni); err != nil {
		c.Close()
		return nil, erroreDb(err)
	}
	return &Db{sql: c}, nil
}

func (d *Db) chiudi() error {
	d.mu.Lock()
	defer d.mu.Unlock()
	return erroreDb(d.sql.Close())
}

// copia scrive in a, che non deve esserci, un file delle pareti uguale a questo.
func (d *Db) copia(a string) error {
	d.mu.Lock()
	defer d.mu.Unlock()
	_, err := d.sql.Exec("VACUUM INTO ?", a)
	return erroreDb(err)
}

// erroreDb mette in italiano un errore del database.
func erroreDb(err error) error {
	var italiano Errore
	if err == nil || errors.As(err, &italiano) {
		return err
	}
	var s *sqlite.Error
	if errors.As(err, &s) {
		// Il codice primario: modernc rende quello esteso.
		switch s.Code() & 0xff {
		case 11, 26: // CORRUPT, NOTADB
			return Errore("Il file delle pareti è rovinato.")
		case 13: // FULL
			return Errore("Il disco è pieno.")
		case 5, 6: // BUSY, LOCKED
			return Errore("Il file delle pareti è occupato da un altro programma.")
		case 3, 8, 14: // PERM, READONLY, CANTOPEN
			return Errore("Il file delle pareti non si può aprire o scrivere.")
		}
	}
	return Errore("Errore del database: " + err.Error())
}

// migra applica le migrazioni che mancano, tutte in una transazione: se una fallisce il file resta
// com'era. Un file di una versione più nuova non si tocca.
func migra(c *sql.DB, passi []string) error {
	var fatti int64
	if err := c.QueryRow("PRAGMA user_version").Scan(&fatti); err != nil {
		return err
	}
	if fatti < 0 || fatti > int64(len(passi)) {
		return Errore("Le pareti vengono da una versione più nuova di Parete: aggiorna l'app.")
	}
	if fatti == int64(len(passi)) {
		return nil
	}
	t, err := c.Begin()
	if err != nil {
		return err
	}
	defer t.Rollback()
	for _, passo := range passi[fatti:] {
		if _, err := t.Exec(passo); err != nil {
			return err
		}
	}
	if _, err := t.Exec("PRAGMA user_version = " + strconv.Itoa(len(passi))); err != nil {
		return err
	}
	return t.Commit()
}

// leggiFoto rende le righe di `foto` chieste da `coda`, e le chiude: la connessione è una sola.
func leggiFoto(q interroga, coda string, argomenti ...any) ([]Foto, error) {
	righe, err := q.Query(campiFoto+" "+coda, argomenti...)
	if err != nil {
		return nil, err
	}
	defer righe.Close()
	var tutte []Foto
	for righe.Next() {
		var f Foto
		var parole string
		err := righe.Scan(&f.ID, &f.Identita, &f.Percorso, &f.Segnalibro, &f.Larghezza, &f.Altezza,
			&f.Modificata, &f.Dimensione, &f.Scatto, &f.Fotocamera, &parole, &f.Xmp)
		if err != nil {
			return nil, err
		}
		f.Parole = paroleSalvate(parole)
		tutte = append(tutte, f)
	}
	return tutte, righe.Err()
}

// unaFoto rende nil se non c'è.
func unaFoto(q interroga, coda string, argomento any) (*Foto, error) {
	tutte, err := leggiFoto(q, coda, argomento)
	if err != nil || len(tutte) == 0 {
		return nil, err
	}
	return &tutte[0], nil
}

// laFoto è la riga di un id che ci deve essere.
func laFoto(q interroga, id int64) (Foto, error) {
	f, err := unaFoto(q, "WHERE id = ?1", id)
	if err == nil && f == nil {
		err = nonCe
	}
	if err != nil {
		return Foto{}, err
	}
	return *f, nil
}

// paroleSalvate: una lista di testi, o niente.
func paroleSalvate(testo string) []string {
	var voci []*string
	parole := []string{}
	if json.Unmarshal([]byte(testo), &voci) != nil {
		return parole
	}
	for _, v := range voci {
		if v == nil {
			return []string{}
		}
		parole = append(parole, *v)
	}
	return parole
}

// elenco delle pareti, la più recente per prima.
func (d *Db) elenco() ([]Parete, error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	p, err := leggiPareti(d.sql, "ORDER BY modificata DESC, id DESC")
	return p, erroreDb(err)
}

func leggiPareti(q interroga, coda string, argomenti ...any) ([]Parete, error) {
	foto, err := leggiFoto(q, "")
	if err != nil {
		return nil, err
	}
	chiavi := make(map[int64]string, len(foto))
	for _, f := range foto {
		chiavi[f.ID] = f.chiave()
	}
	righe, err := q.Query("SELECT id, nome, modificata, json FROM pareti "+coda, argomenti...)
	if err != nil {
		return nil, err
	}
	defer righe.Close()
	pareti := []Parete{}
	for righe.Next() {
		p := Parete{Stampe: []Mini{}}
		var testo string
		if err := righe.Scan(&p.ID, &p.Nome, &p.Modificata, &testo); err != nil {
			return nil, err
		}
		// Un JSON che non si legge è una parete senza stampe: l'elenco resta.
		valore, _ := leggiJSON(testo)
		campi, _ := valore.(map[string]any)
		stampe, _ := campi["stampe"].([]any)
		p.Foto, p.Riquadri = len(stampe), campi["riquadri"]
		for _, s := range stampe {
			if m, ok := mini(s, chiavi); ok {
				p.Stampe = append(p.Stampe, m)
			}
		}
		pareti = append(pareti, p)
	}
	return pareti, righe.Err()
}

// mini: una stampa senza posto o misura non si disegna.
func mini(valore any, chiavi map[int64]string) (Mini, bool) {
	s, _ := valore.(map[string]any)
	m := Mini{ID: intero(s["id"]), Foto: intero(s["foto"])}
	var ok [4]bool
	m.X, ok[0] = decimale(s["x"])
	m.Y, ok[1] = decimale(s["y"])
	m.W, ok[2] = decimale(s["w"])
	m.H, ok[3] = decimale(s["h"])
	m.Angolo, _ = decimale(s["angolo"])
	if m.Foto != nil {
		if c, presente := chiavi[*m.Foto]; presente {
			m.Chiave = &c
		}
	}
	return m, ok == [4]bool{true, true, true, true}
}

// intero: 2.0 non è un intero, "2" non è un numero.
func intero(valore any) *int64 {
	n, _ := comparabile(valore, 0)
	if i, ok := n.(int64); ok {
		return &i
	}
	return nil
}

// senzaSegno: un intero da zero in su, scritto senza virgola né esponente.
func senzaSegno(valore any) (uint64, bool) {
	n, ok := valore.(json.Number)
	if !ok {
		return 0, false
	}
	u, err := strconv.ParseUint(n.String(), 10, 64)
	return u, err == nil
}

// decimale: un numero qualsiasi, come float64.
func decimale(valore any) (float64, bool) {
	n, ok := valore.(json.Number)
	if !ok {
		return 0, false
	}
	f, err := n.Float64()
	return f, err == nil
}

// leggiJSON accetta ciò che accettava la 0.2.1, che deve poter riaprire questi file: rifiuta UTF-8
// rotto, surrogati spaiati e roba in coda, accetta i nomi ripetuti (vale l'ultimo). I numeri restano come sono scritti.
func leggiJSON(testo string) (any, bool) {
	if !jsontext.Value(testo).IsValid(jsontext.AllowDuplicateNames(true)) {
		return nil, false
	}
	d := json.NewDecoder(strings.NewReader(testo))
	d.UseNumber()
	var v any
	if d.Decode(&v) != nil {
		return nil, false
	}
	if _, ok := comparabile(v, 0); !ok {
		return nil, false
	}
	return v, true
}

// comparabile rende il valore come si confronta (1.5 e 1.50 sono uguali, 1 e 1.0 no). Falso per ciò
// che la 0.2.1 non sa leggere: più di 127 livelli o un numero fuori misura.
func comparabile(valore any, livello int) (any, bool) {
	switch v := valore.(type) {
	case json.Number:
		s := v.String()
		if !strings.ContainsAny(s, ".eE") && s != "-0" {
			if i, err := strconv.ParseInt(s, 10, 64); err == nil {
				return i, true
			}
			if u, err := strconv.ParseUint(s, 10, 64); err == nil {
				return u, true
			}
		}
		f, err := strconv.ParseFloat(s, 64)
		return f, err == nil
	case []any:
		lista := make([]any, len(v))
		for i, x := range v {
			c, ok := comparabile(x, livello+1)
			if !ok {
				return nil, false
			}
			lista[i] = c
		}
		return lista, livello < 127
	case map[string]any:
		campi := make(map[string]any, len(v))
		for k, x := range v {
			c, ok := comparabile(x, livello+1)
			if !ok {
				return nil, false
			}
			campi[k] = c
		}
		return campi, livello < 127
	}
	return valore, true
}

// scelte: un valore che non si capisce o fuori misura vale quello di partenza.
func (d *Db) scelte() (Scelte, error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	s := sceltePartenza()
	righe, err := d.sql.Query("SELECT nome, valore FROM scelte")
	if err != nil {
		return s, erroreDb(err)
	}
	defer righe.Close()
	for righe.Next() {
		var voce, valore string
		if err := righe.Scan(&voce, &valore); err != nil {
			return s, erroreDb(err)
		}
		switch voce {
		case "modo":
			s.identica = valore == "identica"
		case "lato":
			if lato, err := strconv.Atoi(valore); err == nil && lato >= 320 && lato <= 8000 {
				s.lato = lato
			}
		case "provini":
			s.provini = valore != "0"
		case "cartella":
			if filepath.IsAbs(valore) {
				s.cartella = valore
			}
		}
	}
	return s, erroreDb(righe.Err())
}

func (d *Db) ricordaScelte(identica bool, lato int, provini bool) error {
	modo, conProvini := "jpeg", "0"
	if identica {
		modo = "identica"
	}
	if provini {
		conProvini = "1"
	}
	d.mu.Lock()
	defer d.mu.Unlock()
	_, err := d.sql.Exec("INSERT OR REPLACE INTO scelte VALUES ('modo', ?1), ('lato', ?2), ('provini', ?3)",
		modo, strconv.Itoa(lato), conProvini)
	return erroreDb(err)
}

func (d *Db) ricordaCartella(cartella string) error {
	d.mu.Lock()
	defer d.mu.Unlock()
	_, err := d.sql.Exec("INSERT OR REPLACE INTO scelte VALUES ('cartella', ?1)",
		strings.ToValidUTF8(cartella, "\ufffd"))
	return erroreDb(err)
}

// oggi è la data all'italiana, per la testa del foglio provini.
func oggi() string { return time.Now().Format("02/01/2006") }

// foto rende nil se non c'è.
func (d *Db) foto(id int64) (*Foto, error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	f, err := unaFoto(d.sql, "WHERE id = ?1", id)
	return f, erroreDb(err)
}

// registrata è una riga dopo `registra`; `prima` è la chiave di prima se è cambiata (copie da
// togliere), altrimenti vuota.
type registrata struct {
	foto  Foto
	prima string
}

// registra un lotto di foto lette, in una transazione: un'identità già nota tiene la sua riga, con
// ciò che si è appena letto.
func (d *Db) registra(lotto []Letta) ([]registrata, error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	righe, err := registraLotto(d.sql, lotto)
	return righe, erroreDb(err)
}

func registraLotto(c *sql.DB, lotto []Letta) ([]registrata, error) {
	t, err := c.Begin()
	if err != nil {
		return nil, err
	}
	defer t.Rollback()
	righe := make([]registrata, 0, len(lotto))
	for _, l := range lotto {
		prima, err := unaFoto(t, "WHERE identita = ?1", l.Identita)
		if err != nil {
			return nil, err
		}
		var id int64
		err = t.QueryRow(`INSERT INTO foto (identita, percorso, segnalibro, larghezza, altezza, modificata,
                    dimensione, scatto, fotocamera)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
                 ON CONFLICT(identita) DO UPDATE SET percorso = excluded.percorso,
                    segnalibro = coalesce(excluded.segnalibro, segnalibro),
                    larghezza = excluded.larghezza, altezza = excluded.altezza,
                    modificata = excluded.modificata, dimensione = excluded.dimensione,
                    scatto = excluded.scatto, fotocamera = excluded.fotocamera
                 RETURNING id`, valori(l)...).Scan(&id)
		if err != nil {
			return nil, err
		}
		f, err := laFoto(t, id)
		if err != nil {
			return nil, err
		}
		r := registrata{foto: f}
		if prima != nil && prima.chiave() != f.chiave() {
			r.prima = prima.chiave()
		}
		righe = append(righe, r)
	}
	if err := t.Commit(); err != nil {
		return nil, err
	}
	return righe, nil
}

// valori sono le colonne di una foto, nell'ordine di INSERT e UPDATE.
func valori(l Letta) []any {
	return []any{l.Identita, soloUTF8(l.Percorso), l.Segnalibro, l.Larghezza, l.Altezza, l.Modificata,
		l.Dimensione, l.Scatto, l.Fotocamera}
}

// soloUTF8: un percorso non UTF-8 resta vuoto (NULL).
func soloUTF8(percorso string) any {
	if !utf8.ValidString(percorso) {
		return nil
	}
	return percorso
}

// alPostoDi rende le righe che stanno al percorso di un file letto ma hanno un'altra identità: forse
// sono lui, riesportato sul posto, e vanno ricontrollate prima di `registra`.
func (d *Db) alPostoDi(lette []Letta) ([]Foto, error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	var righe []Foto
	for _, l := range lette {
		foto, err := leggiFoto(d.sql, "WHERE percorso = ?1 AND identita <> ?2", soloUTF8(l.Percorso), l.Identita)
		if err != nil {
			return nil, erroreDb(err)
		}
		righe = append(righe, foto...)
	}
	return righe, nil
}

// identitaDiUnAltra: vero se quell'identità è di una foto diversa da `id`.
func (d *Db) identitaDiUnAltra(identita string, id int64) (bool, error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	f, err := unaFoto(d.sql, "WHERE identita = ?1", identita)
	return f != nil && f.ID != id, erroreDb(err)
}

// aggiornaFoto riscrive una riga con ciò che si è riletto (riapertura di una parete).
func (d *Db) aggiornaFoto(id int64, l Letta) (Foto, error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	_, err := d.sql.Exec(`UPDATE foto SET identita = ?1, percorso = ?2, segnalibro = coalesce(?3, segnalibro),
                larghezza = ?4, altezza = ?5, modificata = ?6, dimensione = ?7, scatto = ?8,
                fotocamera = ?9 WHERE id = ?10`, append(valori(l), id)...)
	if err != nil {
		return Foto{}, erroreDb(err)
	}
	f, err := laFoto(d.sql, id)
	return f, erroreDb(err)
}

// segnaParole scrive le parole lette dal sidecar con data `xmp`; rende la riga com'è ora.
func (d *Db) segnaParole(id int64, xmp *int64, parole []string) (Foto, error) {
	if parole == nil {
		parole = []string{}
	}
	testo, err := json.Marshal(parole)
	if err != nil {
		return Foto{}, erroreDb(err)
	}
	d.mu.Lock()
	defer d.mu.Unlock()
	if _, err := d.sql.Exec("UPDATE foto SET parole = ?1, xmp = ?2 WHERE id = ?3", string(testo), xmp, id); err != nil {
		return Foto{}, erroreDb(err)
	}
	f, err := laFoto(d.sql, id)
	return f, erroreDb(err)
}

// etichette: i sei colori, nell'ordine dei tasti.
func (d *Db) etichette() ([]Etichetta, error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	righe, err := d.sql.Query("SELECT colore, nome FROM etichette ORDER BY colore")
	if err != nil {
		return nil, erroreDb(err)
	}
	defer righe.Close()
	etichette := []Etichetta{}
	for righe.Next() {
		var e Etichetta
		if err := righe.Scan(&e.Colore, &e.Nome); err != nil {
			return nil, erroreDb(err)
		}
		etichette = append(etichette, e)
	}
	return etichette, erroreDb(righe.Err())
}

func (d *Db) rinominaEtichetta(colore int64, nuovo string) error {
	nuovo, err := pulisci(nuovo)
	if err != nil {
		return err
	}
	d.mu.Lock()
	defer d.mu.Unlock()
	return toccaUna(d.sql, Errore("Questa etichetta non c'è."),
		"UPDATE etichette SET nome = ?1 WHERE colore = ?2", nuovo, colore)
}

// toccaUna esegue e rende `assente` se non ha cambiato nessuna riga.
func toccaUna(q interroga, assente Errore, comando string, argomenti ...any) error {
	r, err := q.Exec(comando, argomenti...)
	if err != nil {
		return erroreDb(err)
	}
	n, err := r.RowsAffected()
	if err == nil && n == 0 {
		return assente
	}
	return erroreDb(err)
}

func (d *Db) nome(id int64) (string, error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	n, _, err := rigaSalvata(d.sql, id)
	return n, erroreDb(err)
}

func rigaSalvata(q interroga, id int64) (nome, testo string, err error) {
	err = q.QueryRow("SELECT nome, json FROM pareti WHERE id = ?1", id).Scan(&nome, &testo)
	if errors.Is(err, sql.ErrNoRows) {
		err = nonCe
	}
	return nome, testo, err
}

func (d *Db) nuova() (Parete, error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	p, err := inserisci(d.sql, senzaNome, `{"riquadri":[],"stampe":[],"versione":`+strconv.Itoa(versione)+`}`)
	return p, erroreDb(err)
}

func inserisci(q interroga, nome, testo string) (Parete, error) {
	r, err := q.Exec("INSERT INTO pareti (nome, modificata, json) VALUES (?1, ?2, ?3)", nome, adesso(), testo)
	if err != nil {
		return Parete{}, err
	}
	id, err := r.LastInsertId()
	if err != nil {
		return Parete{}, err
	}
	pareti, err := leggiPareti(q, "WHERE id = ?1", id)
	if err == nil && len(pareti) == 0 {
		err = nonCe
	}
	if err != nil {
		return Parete{}, err
	}
	return pareti[0], nil
}

// rinomina: lo stesso nome di prima non cambia la data.
func (d *Db) rinomina(id int64, nuovo string) error {
	nuovo, err := pulisci(nuovo)
	if err != nil {
		return err
	}
	d.mu.Lock()
	defer d.mu.Unlock()
	vecchio, _, err := rigaSalvata(d.sql, id)
	if err != nil || vecchio == nuovo {
		return erroreDb(err)
	}
	_, err = d.sql.Exec("UPDATE pareti SET nome = ?1, modificata = ?2 WHERE id = ?3", nuovo, adesso(), id)
	return erroreDb(err)
}

func (d *Db) duplica(id int64) (Parete, error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	n, testo, err := rigaSalvata(d.sql, id)
	if err != nil {
		return Parete{}, erroreDb(err)
	}
	p, err := inserisci(d.sql, tronca(n, nomeMax-len(codaCopia))+codaCopia, testo)
	return p, erroreDb(err)
}

// elimina una parete.
// shortcut: le righe di `foto` e le copie su disco di pareti eliminate restano (servono a chi le ha
// duplicate); la pulizia va fatta quando pesano.
func (d *Db) elimina(id int64) error {
	d.mu.Lock()
	defer d.mu.Unlock()
	return toccaUna(d.sql, nonCe, "DELETE FROM pareti WHERE id = ?1", id)
}

// apri rende il JSON della parete nella forma attuale. Non scrive nulla.
func (d *Db) apri(id int64) (map[string]any, error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	_, testo, err := rigaSalvata(d.sql, id)
	if err != nil {
		return nil, erroreDb(err)
	}
	return aggiorna(testo)
}

// salva il testo ricevuto com'è. Un JSON non valido è rifiutato e quello salvato resta; uno identico
// non cambia la data.
func (d *Db) salva(id int64, testo string) error {
	nuovo, _ := leggiJSON(testo)
	campi, _ := nuovo.(map[string]any)
	if v, ok := senzaSegno(campi["versione"]); !ok || v != versione || !haLeListe(campi) {
		return Errore("Salvataggio rifiutato: la parete non è leggibile.")
	}
	d.mu.Lock()
	defer d.mu.Unlock()
	_, vecchio, err := rigaSalvata(d.sql, id)
	if err != nil {
		return erroreDb(err)
	}
	if prima, ok := leggiJSON(vecchio); ok {
		campiPrima, _ := prima.(map[string]any)
		if v, ok := senzaSegno(campiPrima["versione"]); ok && v > versione {
			return piuNuova
		}
		a, _ := comparabile(prima, 0)
		b, _ := comparabile(nuovo, 0)
		if reflect.DeepEqual(a, b) {
			return nil
		}
	}
	_, err = d.sql.Exec("UPDATE pareti SET json = ?1, modificata = ?2 WHERE id = ?3", testo, adesso(), id)
	return erroreDb(err)
}

func haLeListe(campi map[string]any) bool {
	_, stampe := campi["stampe"].([]any)
	_, riquadri := campi["riquadri"].([]any)
	return stampe && riquadri
}

// aggiorna legge il JSON salvato e lo porta alla forma attuale.
func aggiorna(testo string) (map[string]any, error) {
	valore, _ := leggiJSON(testo)
	campi, ok := valore.(map[string]any)
	if !ok {
		return nil, rovinata
	}
	var v uint64
	if x, presente := campi["versione"]; presente {
		if v, ok = senzaSegno(x); !ok {
			return nil, rovinata
		}
	}
	if v > versione {
		return nil, piuNuova
	}
	if v == 0 {
		// 0 → 1: mancava il numero di versione, e le liste possono mancare.
		for _, lista := range []string{"stampe", "riquadri"} {
			if _, presente := campi[lista]; !presente {
				campi[lista] = []any{}
			}
		}
	}
	// 1 → 2: `riquadri`, fin qui sempre vuoto, si riempie. Il numero ferma un'app vecchia, che li
	// ignorerebbe e al primo salvataggio li potrebbe perdere.
	if v < versione {
		campi["versione"] = json.Number(strconv.Itoa(versione))
	}
	if !haLeListe(campi) {
		return nil, rovinata
	}
	return campi, nil
}

// tronca tiene i primi `max` caratteri, senza spazi in coda.
func tronca(testo string, max int) string {
	if r := []rune(testo); len(r) > max {
		testo = string(r[:max])
	}
	return strings.TrimRightFunc(testo, unicode.IsSpace)
}

// pulisci: spazi ai lati tolti, mai vuoto, al massimo 120 caratteri.
func pulisci(nome string) (string, error) {
	nome = strings.Map(func(r rune) rune {
		if unicode.IsControl(r) {
			return -1
		}
		return r
	}, nome)
	if nome = tronca(strings.TrimSpace(nome), nomeMax); nome == "" {
		return "", Errore("Il nome non può essere vuoto.")
	}
	return nome, nil
}

func adesso() int64 { return time.Now().UnixMilli() }
