// Package motore è Parete senza nulla di macOS: database, catalogo, coda delle copie, esportazione e
// gestore dei comandi della pagina. Si prova nel cloud e servirà anche al server.
package motore

import (
	"errors"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"syscall"

	"golang.org/x/text/cases"
	"golang.org/x/text/language"
	"golang.org/x/text/unicode/norm"
)

// Errore è un testo già in italiano, così com'è mostrato nella pagina.
type Errore string

func (e Errore) Error() string { return string(e) }

// Foto è una riga del catalogo. I campi facoltativi sono nil come nel database.
type Foto struct {
	ID         int64
	Identita   string
	Percorso   *string
	Segnalibro []byte
	// Già raddrizzate secondo l'EXIF.
	Larghezza, Altezza int
	// Dell'originale, millisecondi UTC.
	Modificata int64
	Dimensione int64
	Scatto     *string
	Fotocamera *string
	Parole     []string // di Archivista, mai nil
	Xmp        *int64   // la data del sidecar da cui vengono le parole
}

// Scheda è ciò che la pagina sa di una foto: mai il percorso.
type Scheda struct {
	ID     int64    `json:"id"`
	W      int      `json:"w"`
	H      int      `json:"h"`
	Nome   string   `json:"nome"`
	Chiave string   `json:"chiave"`
	Parole []string `json:"parole"`
	// ISO con i sottosecondi: serve a Riordina.
	Scatto *string `json:"scatto"`
}

// Letta è una foto appena letta dal disco.
type Letta struct {
	// Chi è il file, anche se cambia nome o cartella: serve ai doppioni e a ritrovarlo.
	Identita           string
	Percorso           string
	Segnalibro         []byte
	Larghezza, Altezza int
	Modificata         int64
	Dimensione         int64
	Scatto             *string
	Fotocamera         *string
}

// Segni è ciò che si sa di un file senza aprirlo.
type Segni struct {
	Identita   string
	Modificata int64
	Dimensione int64
}

// Lettore legge le foto: sul Mac con ImageIO, nelle prove una finta.
type Lettore interface {
	// Leggi: dalle intestazioni, senza decodificare l'immagine.
	Leggi(percorso string) (Letta, error)
	Segni(percorso string) (Segni, error)
	// Risolvi dice dove porta un segnalibro e se è invecchiato (va rifatto), senza finestre e senza
	// montare dischi.
	Risolvi(segnalibro []byte) (percorso string, vecchio, ok bool)
}

// Disco è un disco montato adesso: dove sta (/Volumes/<nome>) e il suo UUID, vuoto se non ne ha.
type Disco struct {
	Radice string
	UUID   string
}

// nome è il nome del file, o il percorso intero se non ne ha; sempre UTF-8 valido.
func nome(percorso string) string {
	n := filepath.Base(percorso)
	if n == "/" || n == "." {
		n = percorso
	}
	return strings.ToValidUTF8(n, "\ufffd")
}

func nfc(testo string) string { return norm.NFC.String(testo) }

// minuscolo tratta la sigma finale e la İ come la pagina; strings.ToLower no.
func minuscolo(testo string) string { return cases.Lower(language.Und).String(testo) }

// uguale: come si confrontano i nomi sul Mac, dove la forma scomposta e le maiuscole non contano.
func uguale(nome string) string { return minuscolo(nfc(nome)) }

// senzaPercorso toglie il percorso da un errore di sistema: la pagina non ne riceve mai.
func senzaPercorso(err error) error {
	var p *fs.PathError
	if errors.As(err, &p) {
		return p.Err
	}
	var l *os.LinkError
	if errors.As(err, &l) {
		return l.Err
	}
	var s *os.SyscallError
	if errors.As(err, &s) {
		return s.Err
	}
	return err
}

func discoPieno(err error) bool { return errors.Is(err, syscall.ENOSPC) }
