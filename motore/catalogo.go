// Dal Finder al database: quali file entrano, in che ordine, che cosa si legge di ognuno e quando
// rileggerlo. La lettura vera arriva da fuori (`Lettore`): sul Mac è ImageIO, nelle prove una finta
// (finta_test.go).

package motore

import (
	"cmp"
	"encoding/json"
	"errors"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"
)

var estensioni = []string{"jpg", "jpeg", "tif", "tiff", "heic", "heif", "hif"}

var pacchetti = []string{"photoslibrary", "photolibrary", "aplibrary", "lrdata", "app"}

// Le prime stampe vanno sulla parete subito, le altre a gruppi un po' più grandi.
const (
	primoLotto    = 20
	lottoSeguente = 40
)

// sonoDi: il file è ancora quello della riga, e non è cambiato.
func (s Segni) sonoDi(nota Foto) bool {
	return s.Identita == nota.Identita && s.Modificata == nota.Modificata && s.Dimensione == nota.Dimensione
}

// Fine è ciò che un rilascio non ha portato dentro, per l'avviso.
type Fine struct {
	Saltati     int      `json:"saltati"`
	Illeggibili []string `json:"illeggibili"`
	// Nomi delle cartelle senza permesso di lettura.
	Negate []string `json:"negate"`
	// Il database ha rifiutato le foto: il giro si è fermato.
	Errore *string `json:"errore"`
}

// MarshalJSON: le liste vuote escono [] anche da una Fine{} appena fatta.
func (f Fine) MarshalJSON() ([]byte, error) {
	type campi Fine
	if f.Illeggibili == nil {
		f.Illeggibili = []string{}
	}
	if f.Negate == nil {
		f.Negate = []string{}
	}
	return json.Marshal(campi(f))
}

func (f *Fine) negata(cartella string) {
	if n := nome(cartella); !slices.Contains(f.Negate, n) {
		f.Negate = append(f.Negate, n)
	}
}

type tipoFile int

const (
	tipoFoto tipoFile = iota
	tipoSaltato
	// File nascosti di sistema e sidecar `.xmp` (li legge xmp): non si contano.
	tipoIgnorato
)

// estensione in minuscolo, di ciò che segue l'ultimo punto.
func estensione(nome string) string {
	if i := strings.LastIndexByte(nome, '.'); i >= 0 {
		return strings.ToLower(nome[i+1:])
	}
	return ""
}

func tipo(nome string) tipoFile {
	switch {
	case strings.HasPrefix(nome, "._"):
		return tipoSaltato
	case strings.HasPrefix(nome, "."):
		return tipoIgnorato
	}
	switch e := estensione(nome); {
	case e == "xmp":
		return tipoIgnorato
	case slices.Contains(estensioni, e):
		return tipoFoto
	}
	return tipoSaltato
}

// eFoto: un file che la parete accetta, a giudicare dal nome.
func eFoto(percorso string) bool { return tipo(nome(percorso)) == tipoFoto }

// pacchetto: cartelle che il Finder mostra come un file solo. Dentro una libreria di Foto ci sono
// migliaia di copie interne, non foto da mettere sulla parete.
func pacchetto(nome string) bool { return slices.Contains(pacchetti, estensione(nome)) }

type visitatore struct {
	file []string
	fine Fine
	// Cartelle già visitate (percorso vero): un collegamento non fa girare in tondo.
	viste map[string]bool
}

func (v *visitatore) entra(percorso string, primo bool) {
	n := nome(percorso)
	// Stat segue i collegamenti simbolici.
	info, err := os.Stat(percorso)
	switch {
	case errors.Is(err, fs.ErrPermission):
		v.fine.negata(filepath.Dir(percorso))
	case err != nil:
		switch tipo(n) {
		case tipoFoto:
			v.fine.Illeggibili = append(v.fine.Illeggibili, n)
		case tipoSaltato:
			v.fine.Saltati++
		}
	case info.IsDir() && pacchetto(n):
		v.fine.Saltati++
	case info.IsDir():
		if primo || !strings.HasPrefix(n, ".") {
			v.cartella(percorso)
		}
	case tipo(n) == tipoFoto && info.Mode().IsRegular():
		v.file = append(v.file, percorso)
	case tipo(n) != tipoIgnorato:
		v.fine.Saltati++
	}
}

func (v *visitatore) cartella(cartella string) {
	vera, err := filepath.EvalSymlinks(cartella)
	if err != nil {
		vera = cartella
	}
	if v.viste[vera] {
		return
	}
	v.viste[vera] = true
	voci, err := os.ReadDir(cartella)
	switch {
	case errors.Is(err, fs.ErrPermission):
		v.fine.negata(cartella)
		return
	case err != nil:
		v.fine.Illeggibili = append(v.fine.Illeggibili, nome(cartella))
		return
	}
	slices.SortStableFunc(voci, func(a, b os.DirEntry) int {
		return confrontaNomi(nome(a.Name()), nome(b.Name()))
	})
	for _, voce := range voci {
		v.entra(filepath.Join(cartella, voce.Name()), false)
	}
}

// visita rende le foto di un rilascio, nell'ordine in cui vanno sulla parete: il primo livello come è
// stato rilasciato, dentro ogni cartella i nomi in ordine naturale. Legge solo i nomi.
func visita(rilascio []string) ([]string, Fine) {
	v := visitatore{viste: map[string]bool{}}
	for _, percorso := range rilascio {
		v.entra(percorso, true)
	}
	return v.file, v.fine
}

// confrontaNomi: come il Finder, i numeri per valore, maiuscole e minuscole uguali.
// shortcut: le lettere accentate vanno dopo la z; serve un confronto di lingua se capita nei nomi.
func confrontaNomi(a, b string) int {
	cifra := func(s string) bool { return s != "" && s[0] >= '0' && s[0] <= '9' }
	// Le cifre in testa, senza gli zeri davanti.
	cifre := func(s *string) string {
		n := 0
		for cifra((*s)[n:]) {
			n++
		}
		testo := strings.TrimLeft((*s)[:n], "0")
		*s = (*s)[n:]
		return testo
	}
	// La İ diventa due caratteri, come fa `minuscolo` (tipi.go).
	piccola := func(r rune) string {
		if r == 'İ' {
			return "i\u0307"
		}
		return string(unicode.ToLower(r))
	}
	x, y := a, b
	for x != "" && y != "" {
		var ordine int
		if cifra(x) && cifra(y) {
			n, m := cifre(&x), cifre(&y)
			ordine = cmp.Or(cmp.Compare(len(n), len(m)), strings.Compare(n, m))
		} else {
			c, lc := utf8.DecodeRuneInString(x)
			d, ld := utf8.DecodeRuneInString(y)
			x, y = x[lc:], y[ld:]
			ordine = strings.Compare(piccola(c), piccola(d))
		}
		if ordine != 0 {
			return ordine
		}
	}
	// Chi ha ancora da dire viene dopo; alla pari decide il nome com'è.
	return cmp.Or(cmp.Compare(min(len(x), 1), min(len(y), 1)), strings.Compare(a, b))
}

// cataloga visita il rilascio, poi legge le foto a lotti e li consegna: `fine` c'è solo nell'ultimo.
// Un file che non si legge non ferma gli altri. `consegna` falso ferma il giro.
func cataloga(rilascio []string, lettore Lettore, consegna func(lette []Letta, totale int, fine *Fine) bool) {
	file, fine := visita(rilascio)
	resto := file
	for quante := primoLotto; ; quante = lottoSeguente {
		lotto := resto[:min(quante, len(resto))]
		lette := make([]Letta, 0, len(lotto))
		for _, percorso := range lotto {
			letta, err := lettore.Leggi(percorso)
			switch {
			case errors.Is(err, fs.ErrPermission):
				fine.negata(filepath.Dir(percorso))
			case err != nil:
				fine.Illeggibili = append(fine.Illeggibili, nome(percorso))
			default:
				lette = append(lette, letta)
			}
		}
		resto = resto[len(lotto):]
		ultimo := len(resto) == 0
		var chiusura *Fine
		if ultimo {
			chiusura = &fine
		}
		if !consegna(lette, len(file), chiusura) || ultimo {
			return
		}
	}
}

// riesportata: un file con un'altra identità al posto di una foto è lei, riesportata, solo se sta
// sullo stesso disco: un altro disco montato allo stesso percorso (una scheda riformattata, le foto
// di un altro Mac) ne porta un'altra, che prenderebbe il posto e la miniatura di quella giusta.
//
// Sui dischi exFAT e di rete l'identità cambia a ogni ritocco: rifiutare e basta segnerebbe come
// mancante ogni foto riesportata, quindi anche lì conta il disco. Se il disco non ha un UUID (rete)
// si conosce solo dove è montato, troppo poco: serve anche la stessa data di scatto, se la foto ne
// ha una.
func riesportata(nota Foto, ora Segni, percorso string, lettore Lettore) bool {
	disco := volume(ora.Identita)
	if disco != volume(nota.Identita) {
		return false
	}
	if !strings.HasPrefix(disco, "/") || nota.Scatto == nil {
		return true
	}
	l, err := lettore.Leggi(percorso)
	return err == nil && l.Scatto != nil && *l.Scatto == *nota.Scatto
}

// verifica dice dove sta oggi una foto già nota: il disco, poi il segnalibro, poi il percorso
// (SPEC §8). `trovata` falso: disco staccato o file sparito, la riga e il segnalibro restano come
// sono. `riletta` c'è se la riga va aggiornata: file cambiato, spostato, o segnalibro invecchiato.
func verifica(nota Foto, lettore Lettore, dischi []Disco, diUnAltra func(identita string) bool) (percorso string, riletta *Letta, trovata bool) {
	if !discoPresente(nota, dischi) {
		return "", nil, false
	}
	prima := ""
	if nota.Percorso != nil {
		prima = *nota.Percorso
	}

	// Dove porta il segnalibro, se è ancora lei.
	var spostata string
	var suoi Segni
	var vecchio, colSegnalibro bool
	if nota.Segnalibro != nil {
		if p, invecchiato, ok := lettore.Risolvi(nota.Segnalibro); ok {
			// Un segnalibro segue il file anche nel Cestino, e quella è una foto buttata. E da un file
			// `.parete` può arrivarne uno che punta a qualcosa che non è una foto.
			altrove := nota.Percorso == nil || p != prima
			if !altrove || !nelCestino(p) && eFoto(p) {
				if s, err := lettore.Segni(p); err == nil && s.Identita == nota.Identita {
					spostata, suoi, vecchio, colSegnalibro = p, s, invecchiato, true
				}
			}
		}
	}

	var alPosto Segni
	occupato := false
	if nota.Percorso != nil {
		if s, err := lettore.Segni(prima); err == nil {
			alPosto, occupato = s, true
		}
	}

	var segni Segni
	switch {
	case occupato && alPosto.Identita == nota.Identita:
		percorso, segni = prima, alPosto
	case colSegnalibro:
		// Spostata o rinominata, anche se al suo posto ora c'è un altro file.
		percorso, segni = spostata, suoi
	case occupato && !diUnAltra(alPosto.Identita) && riesportata(nota, alPosto, prima, lettore):
		// Riesportata sul posto, e quel file non è già un'altra foto.
		percorso, segni = prima, alPosto
	default:
		return "", nil, false
	}
	if vecchio || !segni.sonoDi(nota) || nota.Percorso == nil || percorso != prima {
		if l, err := lettore.Leggi(percorso); err == nil {
			riletta = &l
		}
	}
	return percorso, riletta, true
}

// ripresa è una riga da riscrivere con ciò che si è riletto.
type ripresa struct {
	nota  Foto
	letta Letta
}

// riprese: prima di registrare, fra le righe di `alPostoDi` quelle da riscrivere. Così il file nuovo
// ricade sulla riga di prima, e le pareti che l'hanno lo ritrovano.
func riprese(note []Foto, lettore Lettore, dischi []Disco, diUnAltra func(identita string, id int64) bool) []ripresa {
	var fatte []ripresa
	for _, nota := range note {
		_, riletta, _ := verifica(nota, lettore, dischi, func(i string) bool { return diUnAltra(i, nota.ID) })
		if riletta != nil {
			fatte = append(fatte, ripresa{nota, *riletta})
		}
	}
	return fatte
}

// DataISO: EXIF «2026:09:14 16:05:00» e sottosecondi «12» → «2026-09-14T16:05:00.12», che si ordina
// com'è. Una data mancante (vuota), a zeri o scritta in altro modo: nil.
func DataISO(data, sottosecondi string) *string {
	const forma = "0000:00:00 00:00:00"
	data = pulito(data)
	if len(data) != len(forma) || strings.HasPrefix(data, "0000") {
		return nil
	}
	for i := range len(forma) {
		c := data[i]
		if forma[i] == '0' && (c < '0' || c > '9') || forma[i] != '0' && c != forma[i] {
			return nil
		}
	}
	iso := data[0:4] + "-" + data[5:7] + "-" + data[8:10] + "T" + data[11:]
	if f := pulito(sottosecondi); f != "" && strings.Trim(f, "0123456789") == "" {
		iso += "." + f
	}
	return &iso
}

// Fotocamera: «NIKON CORPORATION» + «NIKON Z 6» → «NIKON Z 6»; «FUJIFILM» + «X-T5» → «FUJIFILM
// X-T5». Vuoto vale mancante; senza nessuno dei due, nil.
func Fotocamera(marca, modello string) *string {
	marca, modello = pulito(marca), pulito(modello)
	n := modello
	switch {
	case marca == "" && modello == "":
		return nil
	case modello == "":
		n = marca
	case marca != "" && !strings.HasPrefix(minuscolo(modello), minuscolo(strings.Fields(marca)[0])):
		n = marca + " " + modello
	}
	return &n
}

// pulito toglie i NUL in coda e poi gli spazi ai lati, in quest'ordine.
func pulito(testo string) string { return strings.TrimSpace(strings.TrimRight(testo, "\x00")) }
