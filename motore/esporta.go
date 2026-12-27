// L'esportazione di una serie: nomi, cartella nuova senza mai sovrascrivere, file numerati e foglio
// provini. Come si fa ogni file arriva da fuori: il JPEG di macOS lo passa la parte Mac.

package motore

import (
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"syscall"
	"unicode"
	"unicode/utf8"
)

// macOS tiene 255 byte per nome: qui resta posto per «-0001.jpeg», «-provini.pdf» e « 9999».
const lunghezzaNome = 200

// Fallito è ciò che non è riuscito, col nome da mostrare.
type Fallito struct {
	Nome   string `json:"nome"`
	Motivo string `json:"motivo"`
}

func nuovoFallito(nome string, err error) Fallito {
	var motivo string
	switch {
	case errors.Is(err, fs.ErrNotExist):
		motivo = "non c'è più"
	case errors.Is(err, fs.ErrPermission):
		motivo = "manca il permesso"
	case discoPieno(err):
		motivo = "il disco è pieno"
	case errors.Is(err, syscall.EROFS):
		motivo = "il disco è in sola lettura"
	default:
		motivo = senzaPercorso(err).Error()
	}
	return Fallito{nome, motivo}
}

// nomePulito: «Mare d'inverno» → «mare-d'inverno»: minuscolo, spazi in trattino, senza «/» e «:», mai
// nascosto.
func nomePulito(nome string) string {
	tenuti := strings.Map(func(c rune) rune {
		if c == '/' || c == ':' || !unicode.IsSpace(c) && unicode.IsControl(c) {
			return -1
		}
		return c
	}, nfc(nome))
	pulito := strings.TrimLeft(minuscolo(strings.Join(strings.Fields(tenuti), "-")), ".")
	for len(pulito) > lunghezzaNome {
		_, ultimo := utf8.DecodeLastRuneInString(pulito)
		pulito = pulito[:len(pulito)-ultimo]
	}
	if pulito == "" {
		return "serie"
	}
	return pulito
}

// numero è quello nel nome del file, con gli zeri secondo quante sono le foto. i parte da 0.
func numero(i, totale int) string {
	cifre := 4
	switch {
	case totale <= 99:
		cifre = 2
	case totale <= 999:
		cifre = 3
	}
	return fmt.Sprintf("%0*d", cifre, i+1)
}

// estensioneDi è l'estensione senza il punto; un file che comincia col punto e non ne ha altri non ne
// ha (filepath.Ext direbbe di sì).
func estensioneDi(percorso string) string {
	nome := filepath.Base(percorso)
	if punto := strings.LastIndexByte(nome, '.'); punto > 0 {
		return nome[punto+1:]
	}
	return ""
}

// daCopiare è un originale: il nome da mostrare e dov'è, vuoto se non si sa.
type daCopiare struct{ nome, percorso string }

// mancanti dà gli originali che non si aprono, ogni foto una volta: se ce n'è, non si parte. foto
// sono gli id, nello stesso ordine: due foto diverse possono avere lo stesso nome. Mai nil.
func mancanti(foto []int64, originali []daCopiare) []string {
	mancano := []string{}
	viste := map[int64]bool{}
	for i, id := range foto[:min(len(foto), len(originali))] {
		if viste[id] {
			continue
		}
		viste[id] = true
		if !siApre(originali[i].percorso) {
			mancano = append(mancano, originali[i].nome)
		}
	}
	return mancano
}

func siApre(percorso string) bool {
	info, err := os.Stat(percorso)
	if err != nil || !info.Mode().IsRegular() {
		return false
	}
	f, err := os.Open(percorso)
	if err != nil {
		return false
	}
	f.Close()
	return true
}

// Copia è la copia identica: gli stessi byte e permessi, l'originale solo letto, mai sopra un file che
// c'è. Sul Mac la parte Mac passa la sua, che clona.
// shortcut: macOS clonando copia anche il blocco «Bloccato» del Finder; se un originale lo ha e la
// serie fallisce, la temporanea resta. Serve chflags se capita.
func Copia(da, a string) (err error) {
	origine, err := os.Open(da)
	if err != nil {
		return err
	}
	defer origine.Close()
	info, err := origine.Stat()
	if err != nil {
		return err
	}
	copia, err := os.OpenFile(a, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o600)
	if err != nil {
		return err
	}
	defer func() {
		if chiusura := copia.Close(); err == nil {
			err = chiusura
		}
	}()
	if _, err = io.Copy(copia, origine); err != nil {
		return err
	}
	// Dopo i byte, e non nella OpenFile: lì la umask toglierebbe dei permessi.
	return copia.Chmod(info.Mode().Perm())
}

type serie struct {
	// Il nome del riquadro, com'è scritto.
	nome string
	// Nell'ordine della serie; la stessa foto può starci più volte.
	originali []string
	// I file escono .jpg; altrimenti con l'estensione dell'originale.
	jpeg bool
	// Con la data, si fa anche il foglio provini.
	provini *string
}

// temporanea crea la cartella di lavoro, accanto a quella che nascerà.
func temporanea(base string) (string, error) {
	for n := 0; ; n++ {
		cartella := filepath.Join(base, fmt.Sprintf(".parete-%d-%d", os.Getpid(), n))
		err := os.Mkdir(cartella, 0o777)
		if err == nil {
			return cartella, nil
		}
		if !errors.Is(err, fs.ErrExist) || n >= 999 {
			return "", err
		}
	}
}

// esporta scrive la serie in una cartella nuova dentro base (che deve già esserci) e dice quale. Se
// anche un solo file non riesce non nasce nessuna cartella, e tornano quelli falliti, col nome
// dell'originale; a disco pieno ci si ferma al primo. Riuscita se i falliti sono nil.
// avanti è chiamata prima di ogni file e alla fine, con quanti sono fatti: falso ferma tutto.
func esporta(
	base string,
	s serie,
	produci func(da, a string) error,
	miniatura func(da string) ([]byte, error),
	avanti func(fatte int) bool,
) (string, []Fallito) {
	return scriviSerie(base, nomePulito(s.nome), false, []serie{s}, produci, miniatura, avanti)
}

// esportaTutti è come esporta, per più serie insieme: dentro base nasce una cartella col nome della
// parete, e dentro quella una per serie (mare, mare 2 se due nomi puliti sono uguali). Le serie vuote
// non escono. Tutto o niente per l'insieme, e avanti conta le foto di tutte.
func esportaTutti(
	base, parete string,
	tutte []serie,
	produci func(da, a string) error,
	miniatura func(da string) ([]byte, error),
	avanti func(fatte int) bool,
) (string, []Fallito) {
	return scriviSerie(base, nomePulito(parete), true, tutte, produci, miniatura, avanti)
}

// numerata è il nome della n-esima cartella con lo stesso nome: mare, mare 2, mare 3…
func numerata(stem string, n int) string {
	if n == 1 {
		return stem
	}
	return fmt.Sprintf("%s %d", stem, n)
}

const troppeCartelle = Errore("ci sono troppe cartelle con questo nome")

// sottocartella crea in dentro, che è nostra e nuova, la cartella di una serie. Che due nomi siano lo
// stesso lo decide il disco: sul Mac anche maiuscole e forma scomposta non fanno differenza.
func sottocartella(dentro, stem string) (string, error) {
	for n := 1; n <= 9999; n++ {
		cartella := filepath.Join(dentro, numerata(stem, n))
		if err := os.Mkdir(cartella, 0o777); !errors.Is(err, fs.ErrExist) {
			return cartella, err
		}
	}
	return "", troppeCartelle
}

// scriviSerie usa una cartella temporanea sola accanto alla finale, stem, posata con una rinomina
// quando c'è tutto. Con divise ogni serie ha dentro la sua cartella, e gli errori dicono di quale
// serie sono.
func scriviSerie(
	base, stem string,
	divise bool,
	tutte []serie,
	produci func(da, a string) error,
	miniatura func(da string) ([]byte, error),
	avanti func(fatte int) bool,
) (string, []Fallito) {
	solo := func(nome string, err error) (string, []Fallito) {
		return "", []Fallito{nuovoFallito(nome, err)}
	}
	const interrotta = Errore("esportazione interrotta")
	if !slices.ContainsFunc(tutte, func(s serie) bool { return len(s.originali) > 0 }) {
		return solo(stem, Errore("non ci sono foto"))
	}
	lavoro, err := temporanea(base)
	if err != nil {
		return solo(nome(base), err)
	}
	// Anche con un panic; dopo la rinomina non c'è più nulla da togliere.
	defer os.RemoveAll(lavoro)
	var falliti []Fallito
	fatte := 0
tutte:
	for _, s := range tutte {
		if len(s.originali) == 0 {
			continue
		}
		detto := func(cosa string) string {
			if divise {
				return cosa + ", in «" + s.nome + "»"
			}
			return cosa
		}
		fileStem := nomePulito(s.nome)
		dove := lavoro
		if divise {
			if dove, err = sottocartella(lavoro, fileStem); err != nil {
				return solo(detto(fileStem), err)
			}
		}
		var provini []provino
		for i, originale := range s.originali {
			if !avanti(fatte) {
				return solo("", interrotta)
			}
			fatte++
			n := numero(i, len(s.originali))
			estensione := "jpg"
			if !s.jpeg {
				estensione = estensioneDi(originale)
			}
			file := filepath.Join(dove, fileStem+"-"+n+"."+estensione)
			err := produci(originale, file)
			if err == nil && s.provini != nil {
				// Il JPEG appena scritto è già ridotto: per i provini non si rilegge l'originale
				// pesante.
				perMiniatura := originale
				if s.jpeg {
					perMiniatura = file
				}
				var jpeg []byte
				if jpeg, err = miniatura(perMiniatura); err == nil {
					provini = append(provini, provino{n, nome(originale), jpeg})
				}
			}
			if err != nil {
				fallito := nuovoFallito(detto(nome(originale)), err)
				if !slices.Contains(falliti, fallito) {
					falliti = append(falliti, fallito)
				}
				// A disco pieno le altre fallirebbero tutte, dopo minuti di lavoro.
				if discoPieno(err) {
					break tutte
				}
			}
		}
		// Con una foto già fallita non nascerà niente: il foglio non serve.
		if s.provini == nil || len(falliti) > 0 {
			continue
		}
		file := fileStem + "-provini.pdf"
		titolo := strings.TrimSpace(s.nome)
		if titolo == "" {
			titolo = fileStem
		}
		pdf, err := foglio(titolo, *s.provini, provini)
		if err == nil {
			err = os.WriteFile(filepath.Join(dove, file), pdf, 0o666)
		}
		if err != nil {
			falliti = append(falliti, nuovoFallito(detto(file), err))
			if discoPieno(err) {
				break
			}
		}
	}
	if len(falliti) > 0 {
		return "", falliti
	}
	if !avanti(fatte) {
		return solo("", interrotta)
	}
	finale, err := posa(lavoro, base, stem, func(string) {})
	if err != nil {
		return solo(stem, err)
	}
	return finale, nil
}

// posa prenota il nome creando la cartella vuota, poi la temporanea la sostituisce con una rinomina:
// non si sovrascrive mai niente e la cartella finale nasce intera. mare, mare 2, mare 3…
// prenotata sta fra le due mosse: serve alle prove.
func posa(lavoro, base, stem string, prenotata func(finale string)) (string, error) {
	presi := map[string]bool{}
	voci, _ := os.ReadDir(base) // se non si legge, decide la Mkdir
	for _, v := range voci {
		presi[uguale(v.Name())] = true
	}
	for n := 1; n <= 9999; n++ {
		cosa := numerata(stem, n)
		if presi[uguale(cosa)] {
			continue
		}
		finale := filepath.Join(base, cosa)
		// Mai MkdirAll: deve fallire se intanto la cartella è nata, anche vuota.
		if err := os.Mkdir(finale, 0o777); errors.Is(err, fs.ErrExist) {
			continue
		} else if err != nil {
			return "", err
		}
		prenotata(finale)
		// syscall e non os: os.Rename rifiuta una cartella che c'è, anche vuota.
		err := syscall.Rename(lavoro, finale)
		if err == nil {
			return finale, nil
		}
		// syscall.Rmdir toglie solo una cartella vuota (os.Remove toglierebbe anche un file): ciò che
		// altri hanno messo lì resta.
		if syscall.Rmdir(finale) == nil {
			// Era ancora vuota: la colpa non è di altri. Un secondo tentativo, poi l'errore.
			if err := syscall.Rename(lavoro, finale); err != nil {
				return "", err
			}
			return finale, nil
		}
		if !errors.Is(err, syscall.ENOTEMPTY) && !errors.Is(err, syscall.ENOTDIR) && !errors.Is(err, syscall.EEXIST) {
			return "", err
		}
	}
	return "", troppeCartelle
}
