// Il file `.parete` (decisione 45): uno zip non compresso con `parete.json` (la parete e i
// riferimenti alle foto), `segnalibri/<id>` e `miniature/<id>-<taglia>.jpg`. Il formato è
// quello della 0.2.1 e precedenti: i loro file si importano, e loro importano questi.
//
// Quando si importa arriva da fuori: dallo zip si leggono solo i nomi che si conoscono, non si
// scompatta niente, i file nuovi nascono solo nella cartella delle copie, e se una cosa non torna il
// database resta com'era.

package motore

import (
	"archive/zip"
	"bytes"
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"hash/crc32"
	"io"
	"io/fs"
	"maps"
	"math"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"unicode/utf8"
)

const (
	estensioneParete = "parete"
	// Il campo `formato` di `parete.json`.
	formatoParete = 1

	// I limiti di ciò che si accetta. 500 foto pesano circa 20 MB.
	pesoMassimo       = 128 * 1024 * 1024
	jsonMassimo       = 32 * 1024 * 1024
	segnalibroMassimo = 64 * 1024
	copiaMassima      = 2 * 1024 * 1024
	// Il lato di una miniatura è 400: di più è un file gonfiato, che da aperto occupa gigabyte.
	latoCopia       = 1024
	latoFoto        = 100_000
	fotoMassime     = 10_000
	stampeMassime   = 20_000
	riquadriMassimi = 1_000
	numeroMassimo   = 1e9
	testoMassimo    = 10_000

	nonSiApre = Errore("Questo file non è una parete che si possa aprire.")
)

type testata struct {
	Formato int    `json:"formato"`
	Nome    string `json:"nome"`
	Parete  any    `json:"parete"`
	Foto    []voce `json:"foto"`
}

// voce è il riferimento a una foto. Il segnalibro sta a parte, così com'è.
type voce struct {
	ID         int64    `json:"id"`
	Identita   string   `json:"identita"`
	Percorso   *string  `json:"percorso"`
	Larghezza  int      `json:"larghezza"`
	Altezza    int      `json:"altezza"`
	Modificata int64    `json:"modificata"`
	Dimensione int64    `json:"dimensione"`
	Scatto     *string  `json:"scatto"`
	Fotocamera *string  `json:"fotocamera"`
	Parole     []string `json:"parole"`
}

func nonSiScrive(err error) error {
	return Errore("Il file .parete non si scrive: " + senzaPercorso(err).Error())
}

// raccolta è ciò che serve dal database per scrivere il file: si prende in un attimo, poi il file si
// scrive senza tenerlo fermo.
type raccolta struct {
	nome   string
	parete map[string]any
	// Le foto delle stampe, ognuna una volta, in ordine di stampa.
	foto []Foto
}

func raccogli(d *Db, id int64) (*raccolta, error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	nome, testo, err := rigaSalvata(d.sql, id)
	if err != nil {
		return nil, erroreDb(err)
	}
	parete, err := aggiorna(testo)
	if err != nil {
		return nil, err
	}
	r := &raccolta{nome: nome, parete: parete}
	viste := map[int64]bool{}
	stampe, _ := parete["stampe"].([]any)
	for _, s := range stampe {
		campi, _ := s.(map[string]any)
		n := intero(campi["foto"])
		if n == nil || viste[*n] {
			continue
		}
		viste[*n] = true
		f, err := unaFoto(d.sql, "WHERE id = ?1", *n)
		if err != nil {
			return nil, erroreDb(err)
		}
		if f != nil {
			r.foto = append(r.foto, *f)
		}
	}
	return r, nil
}

// nomeFile è il nome di partenza nel pannello «Salva».
func nomeFile(parete string) string {
	pulito := strings.TrimLeft(strings.Map(func(r rune) rune {
		if r == '/' || r == ':' {
			return '-'
		}
		return r
	}, parete), ".")
	for len(pulito) > 200 {
		_, n := utf8.DecodeLastRuneInString(pulito)
		pulito = pulito[:len(pulito)-n]
	}
	if pulito == "" {
		pulito = "parete"
	}
	return pulito + "." + estensioneParete
}

// conEstensione: il pannello di macOS chiede conferma solo per il nome che mostra, quindi se
// l'estensione la si aggiunge qui quel file non deve esserci già.
func conEstensione(scelto string) (string, error) {
	base := filepath.Base(scelto)
	// «.parete» da solo è un nome senza estensione.
	if i := strings.LastIndexByte(base, '.'); i > 0 && strings.EqualFold(base[i+1:], estensioneParete) {
		return scelto, nil
	}
	intero := scelto + "." + estensioneParete
	if _, err := os.Lstat(intero); err == nil {
		return "", Errore("«" + nome(intero) + "» c'è già: scegli un altro nome.")
	}
	return intero, nil
}

// accanto crea un file nuovo vicino a `dove`, senza toccare ciò che c'è.
func accanto(dove string) (*os.File, error) {
	for n := 0; ; n++ {
		file := filepath.Join(filepath.Dir(dove), fmt.Sprintf(".parete-%d-%d.parziale", os.Getpid(), n))
		aperto, err := os.OpenFile(file, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o666)
		if !errors.Is(err, fs.ErrExist) || n >= 999 {
			return aperto, err
		}
	}
}

// scrivi mette il file in `dove` (già confermato dal pannello di macOS): prima accanto, poi lo
// rinomina, così un file c'è tutto o non c'è. Rende quante foto sono partite senza miniatura.
// shortcut: se l'app si chiude mentre scrive resta il file nascosto `.parete-….parziale`.
func scrivi(r *raccolta, miniature, dove string) (int, error) {
	file, err := accanto(dove)
	if err != nil {
		return 0, nonSiScrive(err)
	}
	senza, err := impacchetta(r, miniature, file)
	if chiusura := file.Close(); err == nil && chiusura != nil {
		err = nonSiScrive(chiusura)
	}
	if err == nil {
		if err = os.Rename(file.Name(), dove); err != nil {
			err = nonSiScrive(err)
		}
	}
	if err != nil {
		os.Remove(file.Name())
		return 0, err
	}
	return senza, nil
}

func impacchetta(r *raccolta, miniature string, file *os.File) (int, error) {
	z := zip.NewWriter(file)
	// CreateRaw: misure e CRC stanno nell'intestazione, senza «data descriptor», come nei file della
	// 0.2.1.
	metti := func(nome string, dati []byte) error {
		w, err := z.CreateRaw(&zip.FileHeader{Name: nome, Method: zip.Store, CRC32: crc32.ChecksumIEEE(dati),
			CompressedSize64: uint64(len(dati)), UncompressedSize64: uint64(len(dati)),
			ModifiedDate: 1<<5 | 1}) // 1º gennaio 1980, la prima data di uno zip
		if err == nil {
			_, err = w.Write(dati)
		}
		if err != nil {
			return nonSiScrive(err)
		}
		return nil
	}
	t := testata{Formato: formatoParete, Nome: r.nome, Parete: r.parete, Foto: []voce{}}
	for _, f := range r.foto {
		t.Foto = append(t.Foto, voce{f.ID, f.Identita, f.Percorso, f.Larghezza, f.Altezza, f.Modificata,
			f.Dimensione, f.Scatto, f.Fotocamera, f.Parole})
	}
	testo, err := json.Marshal(t)
	if err != nil {
		return 0, nonSiScrive(err)
	}
	if err := metti("parete.json", testo); err != nil {
		return 0, err
	}
	for _, f := range r.foto {
		if f.Segnalibro != nil {
			if err := metti(fmt.Sprintf("segnalibri/%d", f.ID), f.Segnalibro); err != nil {
				return 0, err
			}
		}
	}
	senza := 0
	for _, f := range r.foto {
		mancata := false
		for _, taglia := range GenerePiccole.taglie() {
			dati, err := os.ReadFile(filepath.Join(miniature, nomeCopia(f.chiave(), taglia)))
			if err != nil {
				mancata = true
				continue
			}
			if err := metti(nomeVoce(f.ID, taglia), dati); err != nil {
				return 0, err
			}
		}
		if mancata {
			senza++
		}
	}
	if err := z.Close(); err != nil {
		return 0, nonSiScrive(err)
	}
	if err := file.Sync(); err != nil && !nonSupportato(err) {
		return 0, nonSiScrive(err)
	}
	// Un file che poi non si potrebbe importare non si scrive.
	info, err := file.Stat()
	if err != nil {
		return 0, nonSiScrive(err)
	}
	if info.Size() > pesoMassimo {
		return 0, Errore("La parete è troppo grande per un file .parete.")
	}
	return senza, nil
}

// nonSupportato: certi dischi di rete non sanno forzare la scrittura; è l'unico errore di Sync che si
// salta.
func nonSupportato(err error) bool { return errors.Is(err, errors.ErrUnsupported) }

func nomeVoce(id int64, t Taglia) string { return fmt.Sprintf("miniature/%d-%s.jpg", id, t.nome()) }

// pacco è un file `.parete` letto e controllato, non ancora entrato. Sta tutto in memoria: mentre si
// importa non si dipende più dalla chiavetta, e il file non può cambiare sotto.
type pacco struct {
	nome   string
	parete map[string]any
	// L'ID è il numero che la foto aveva di là: qui ne prende uno suo.
	foto []Foto
	zip  map[string]*zip.File
}

// voceZip è una voce dello zip, o nil se non c'è, al massimo di `massimo` byte veri (non quelli
// dichiarati). Si accetta solo com'è scritta: non compressa e non cifrata, perché qui non si
// scompatta niente.
func voceZip(voci map[string]*zip.File, nome string, massimo int64) ([]byte, error) {
	f := voci[nome]
	if f == nil {
		return nil, nil
	}
	if f.Method != zip.Store || f.Flags&1 != 0 {
		return nil, nonSiApre
	}
	grezza, err := f.OpenRaw()
	if err != nil {
		return nil, nonSiApre
	}
	dati, err := io.ReadAll(io.LimitReader(grezza, massimo+1))
	// OpenRaw non controlla niente: la misura dichiarata e il CRC si guardano qui.
	if err != nil || int64(len(dati)) > massimo || uint64(len(dati)) > f.UncompressedSize64 ||
		crc32.ChecksumIEEE(dati) != f.CRC32 {
		return nil, nonSiApre
	}
	// Mai nil se la voce c'è, anche vuota.
	if dati == nil {
		dati = []byte{}
	}
	return dati, nil
}

// sensato: numeri e testi di misura umana, ovunque nel JSON della parete.
func sensato(valore any) bool {
	switch v := valore.(type) {
	case json.Number:
		n, ok := decimale(v)
		return ok && math.Abs(n) <= numeroMassimo
	case string:
		return len(v) <= testoMassimo
	case []any:
		return !slices.ContainsFunc(v, func(x any) bool { return !sensato(x) })
	case map[string]any:
		for k, x := range v {
			if len(k) > testoMassimo || !sensato(x) {
				return false
			}
		}
	}
	return true
}

func pareteBuona(parete map[string]any) bool {
	lista := func(campo string, massimo int) bool {
		voci, ok := parete[campo].([]any)
		return ok && len(voci) <= massimo && !slices.ContainsFunc(voci, func(x any) bool {
			_, oggetto := x.(map[string]any)
			return !oggetto
		})
	}
	return lista("stampe", stampeMassime) && lista("riquadri", riquadriMassimi) && sensato(parete)
}

// percorsoBuono: intero, senza `..`, con un'estensione che la parete accetta. Così un file costruito
// apposta non fa leggere altro.
func percorsoBuono(percorso string) bool {
	return len(percorso) <= 4096 && !strings.ContainsRune(percorso, 0) && filepath.IsAbs(percorso) &&
		!slices.Contains(strings.Split(percorso, "/"), "..") && eFoto(percorso)
}

// leggiVoce legge una voce di `foto`: falso se un campo obbligatorio manca o
// ha un altro tipo. I campi in più si ignorano.
func leggiVoce(valore any) (Foto, bool) {
	campi, buona := valore.(map[string]any)
	testo := func(v any) string {
		s, ok := v.(string)
		buona = buona && ok
		return s
	}
	// Può mancare o essere null.
	facoltativo := func(nome string) *string {
		if campi[nome] == nil {
			return nil
		}
		s := testo(campi[nome])
		return &s
	}
	numero := func(nome string) int64 {
		n := intero(campi[nome])
		if n == nil {
			buona = false
			return 0
		}
		return *n
	}
	// Il tetto serve perché il numero entri in un int; i limiti veri sono in voceBuona.
	lato := func(nome string) int {
		n, ok := senzaSegno(campi[nome])
		buona = buona && ok && n <= math.MaxUint32
		return int(n)
	}
	f := Foto{ID: numero("id"), Identita: testo(campi["identita"]), Percorso: facoltativo("percorso"),
		Larghezza: lato("larghezza"), Altezza: lato("altezza"), Modificata: numero("modificata"),
		Scatto: facoltativo("scatto"), Fotocamera: facoltativo("fotocamera"), Parole: []string{}}
	// u64 che sta in un i64.
	dimensione, ok := senzaSegno(campi["dimensione"])
	buona = buona && ok && dimensione <= math.MaxInt64
	f.Dimensione = int64(dimensione)
	// `parole` può mancare, ma non essere null.
	if v, presente := campi["parole"]; presente {
		parole, lista := v.([]any)
		buona = buona && lista
		for _, p := range parole {
			f.Parole = append(f.Parole, testo(p))
		}
	}
	return f, buona
}

func voceBuona(f Foto) bool {
	lato := func(n int) bool { return n >= 1 && n <= latoFoto }
	corto := func(t *string) bool { return t == nil || len(*t) <= 200 }
	return f.Identita != "" && len(f.Identita) <= 8192 &&
		(f.Percorso == nil || percorsoBuono(*f.Percorso)) &&
		lato(f.Larghezza) && lato(f.Altezza) && corto(f.Scatto) && corto(f.Fotocamera) &&
		len(f.Parole) <= 500 && !slices.ContainsFunc(f.Parole, func(p string) bool { return len(p) > 800 })
}

// leggi legge e controlla il file; non scrive niente.
func leggi(file string) (*pacco, error) {
	info, err := os.Stat(file)
	if err != nil || !info.Mode().IsRegular() || info.Size() > pesoMassimo {
		return nil, nonSiApre
	}
	aperto, err := os.Open(file)
	if err != nil {
		return nil, nonSiApre
	}
	defer aperto.Close()
	dati, err := io.ReadAll(io.LimitReader(aperto, pesoMassimo))
	if err != nil {
		return nil, nonSiApre
	}
	z, err := zip.NewReader(bytes.NewReader(dati), int64(len(dati)))
	// I nomi strani non contano: se ne leggono solo di noti.
	if err != nil && !errors.Is(err, zip.ErrInsecurePath) {
		return nil, nonSiApre
	}
	p := &pacco{zip: make(map[string]*zip.File, len(z.File))}
	// Di un nome ripetuto vale l'ultimo.
	for _, f := range z.File {
		p.zip[f.Name] = f
	}
	testo, err := voceZip(p.zip, "parete.json", jsonMassimo)
	if err != nil || testo == nil {
		return nil, nonSiApre
	}
	valore, ok := leggiJSON(string(testo))
	if !ok {
		return nil, nonSiApre
	}
	campi, _ := valore.(map[string]any)
	p.parete, _ = campi["parete"].(map[string]any)
	// Prima di tutto il resto: un file più nuovo può avere un'altra forma.
	formato, ceFormato := senzaSegno(campi["formato"])
	v, ceVersione := senzaSegno(p.parete["versione"])
	if ceFormato && formato > formatoParete || ceVersione && v > versione {
		return nil, Errore("Il file viene da una versione più nuova di Parete: aggiorna l'app.")
	}
	var nomeBuono bool
	p.nome, nomeBuono = campi["nome"].(string)
	voci, lista := campi["foto"].([]any)
	if !nomeBuono || !lista || formato != formatoParete || v < 1 || !pareteBuona(p.parete) ||
		len(voci) > fotoMassime {
		return nil, nonSiApre
	}
	numeri, identita := map[int64]bool{}, map[string]bool{}
	for _, x := range voci {
		f, ok := leggiVoce(x)
		if !ok || !voceBuona(f) || numeri[f.ID] || identita[f.Identita] {
			return nil, nonSiApre
		}
		numeri[f.ID], identita[f.Identita] = true, true
		p.foto = append(p.foto, f)
	}
	for i := range p.foto {
		f := &p.foto[i]
		// Le copie si controllano tutte qui: dopo, le si scrive e basta.
		for _, taglia := range GenerePiccole.taglie() {
			copia, err := voceZip(p.zip, nomeVoce(f.ID, taglia), copiaMassima)
			if err != nil || copia != nil && !copiaBuona(copia) {
				return nil, nonSiApre
			}
		}
		if f.Segnalibro, err = voceZip(p.zip, fmt.Sprintf("segnalibri/%d", f.ID), segnalibroMassimo); err != nil {
			return nil, err
		}
	}
	return p, nil
}

// misureJPEG sono le misure scritte in un JPEG, senza decodificarlo. Non è `misure` del foglio
// provini, che vuole anche 8 bit e i canali.
func misureJPEG(dati []byte) (largo, alto int, ok bool) {
	resto, ok := bytes.CutPrefix(dati, []byte{0xff, 0xd8})
	for ok && len(resto) > 0 && resto[0] == 0xff {
		// I riempitivi a mano: per bytes.TrimLeft «\xff» non è un byte.
		dopo := resto[1:]
		for len(dopo) > 0 && dopo[0] == 0xff {
			dopo = dopo[1:]
		}
		if len(dopo) == 0 {
			break
		}
		segno := dopo[0]
		dopo = dopo[1:]
		if segno == 0x01 || segno >= 0xd0 && segno <= 0xd7 {
			resto = dopo
			continue
		}
		if len(dopo) < 2 {
			break
		}
		lungo := int(binary.BigEndian.Uint16(dopo))
		// I segni «inizio del fotogramma»: C0-CF, tranne tabelle e riservati.
		if segno >= 0xc0 && segno <= 0xcf && segno != 0xc4 && segno != 0xc8 && segno != 0xcc {
			if len(dopo) < 7 {
				break
			}
			return int(binary.BigEndian.Uint16(dopo[5:])), int(binary.BigEndian.Uint16(dopo[3:])), true
		}
		if segno == 0xd9 || segno == 0xda || lungo < 2 || lungo > len(dopo) {
			break
		}
		resto = dopo[lungo:]
	}
	return 0, 0, false
}

func copiaBuona(dati []byte) bool {
	w, h, ok := misureJPEG(dati)
	return ok && w >= 1 && w <= latoCopia && h >= 1 && h <= latoCopia
}

// componi è il JSON della parete con i numeri delle foto di qui. Un numero che il file non accompagna
// non deve indicare una foto di qui: 0 non è di nessuna.
func (p *pacco) componi(mappa map[int64]int64) (string, error) {
	parete := maps.Clone(p.parete)
	stampe, _ := parete["stampe"].([]any)
	nuove := make([]any, len(stampe))
	for i, s := range stampe {
		campi, _ := s.(map[string]any)
		if vecchio, presente := campi["foto"]; presente {
			var nuovo int64
			if n := intero(vecchio); n != nil {
				nuovo = mappa[*n]
			}
			campi = maps.Clone(campi)
			campi["foto"] = nuovo
		}
		nuove[i] = campi
	}
	parete["stampe"] = nuove
	testo, err := json.Marshal(parete)
	return string(testo), err
}

// entra: la parete va nel database, nuova (se il nome c'è già diventa «nome 2») o al posto di quella
// che rende `alPostoDi`. Le copie si scrivono dopo, con `posaCopie`.
func (p *pacco) entra(d *Db, alPostoDi func(interroga, string) (*int64, error), mancanti map[int64]bool) (importata, error) {
	conCopie := map[int64]bool{}
	for _, f := range p.foto {
		if p.zip[nomeVoce(f.ID, TagliaMiniatura)] != nil {
			conCopie[f.ID] = true
		}
	}
	return d.importa(p.nome, alPostoDi, p.foto, mancanti, conCopie, p.componi)
}

// posaCopie scrive le copie delle foto entrate, senza il database: quelle che mancano, e per le foto
// che qui non si trovano anche quelle che ci sono. Una copia che non si scrive non annulla niente;
// rende quante foto ne hanno avuta almeno una mancata.
func posaCopie(p *pacco, fatta importata, miniature string) int {
	// Se la cartella non si crea, falliscono le scritture, e si contano.
	os.MkdirAll(miniature, 0o777)
	di := GenerePiccole.taglie()
	mancate := 0
	for _, e := range fatta.entrate {
		i := slices.IndexFunc(p.foto, func(f Foto) bool { return f.ID == e.da })
		// Di un'altra versione dell'originale: non sono le sue copie.
		if i < 0 || e.foto.Modificata != p.foto[i].Modificata || e.foto.Dimensione != p.foto[i].Dimensione {
			continue
		}
		file := func(chiave string, t Taglia) string { return filepath.Join(miniature, nomeCopia(chiave, t)) }
		ceGia := func(chiave string, t Taglia) bool {
			_, err := os.Stat(file(chiave, t))
			return err == nil
		}
		mancata := false
		for _, taglia := range di {
			dove := file(e.foto.chiave(), taglia)
			if !e.quiManca && ceGia(e.foto.chiave(), taglia) {
				continue
			}
			dati, err := voceZip(p.zip, nomeVoce(e.da, taglia), copiaMassima)
			if err != nil || dati == nil {
				continue
			}
			parziale := strings.TrimSuffix(dove, ".jpg") + ".importata"
			err = os.WriteFile(parziale, dati, 0o666)
			if err == nil {
				err = os.Rename(parziale, dove)
			}
			if err != nil {
				os.Remove(parziale)
				mancata = true
			}
		}
		if mancata {
			mancate++
		}
		// Le copie della versione di prima se ne vanno solo quando le nuove ci sono tutte.
		if e.prima != "" && !slices.ContainsFunc(di, func(t Taglia) bool { return !ceGia(e.foto.chiave(), t) }) {
			for _, taglia := range di {
				os.Remove(file(e.prima, taglia))
			}
		}
	}
	return mancate
}
