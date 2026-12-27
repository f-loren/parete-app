package motore

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"syscall"
)

// Finta è la lettura finta: identità da dispositivo e inode, misure fisse. Il segnalibro è un file di
// testo con dentro dove sta ora la foto, così una prova può «spostarla»; con «vecchio » davanti è
// invecchiato. Un file che comincia con «scatto …» ha quella data di scatto, con «rotta» non si legge.
type Finta struct{}

func (f Finta) Leggi(percorso string) (Letta, error) {
	dentro, err := os.ReadFile(percorso)
	if err != nil {
		return Letta{}, err
	}
	if strings.HasPrefix(string(dentro), "rotta") {
		return Letta{}, errors.New("dati non validi")
	}
	var scatto *string
	if resto, ok := strings.CutPrefix(string(dentro), "scatto "); ok && resto != "" {
		riga, _, _ := strings.Cut(resto, "\n")
		riga = strings.TrimSuffix(riga, "\r")
		scatto = &riga
	}
	s, err := f.Segni(percorso)
	if err != nil {
		return Letta{}, err
	}
	return Letta{
		Identita:   s.Identita,
		Percorso:   percorso,
		Segnalibro: []byte(strings.TrimSuffix(percorso, filepath.Ext(percorso)) + ".segno"),
		Larghezza:  6000,
		Altezza:    4000,
		Modificata: s.Modificata,
		Dimensione: s.Dimensione,
		Scatto:     scatto,
	}, nil
}

func (Finta) Segni(percorso string) (Segni, error) {
	m, err := os.Stat(percorso)
	if err != nil {
		return Segni{}, err
	}
	s := m.Sys().(*syscall.Stat_t)
	return Segni{
		Identita:   fmt.Sprintf("i:%d:%d", s.Dev, s.Ino),
		Modificata: m.ModTime().UnixMilli(),
		Dimensione: m.Size(),
	}, nil
}

func (Finta) Risolvi(segnalibro []byte) (string, bool, bool) {
	dentro, err := os.ReadFile(string(segnalibro))
	if err != nil {
		return "", false, false
	}
	percorso, vecchio := strings.CutPrefix(string(dentro), "vecchio ")
	return percorso, vecchio, true
}
