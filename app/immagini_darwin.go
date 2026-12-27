// Le immagini col Mac: intestazioni, copie, JPEG dell'esportazione e copia identica. L'originale si
// legge soltanto.

package main

/*
#include <stdlib.h>
#include "immagini_darwin.h"
*/
import "C"

import (
	"os"
	"path/filepath"
	"syscall"
	"unsafe"

	"github.com/f-loren/parete/motore"
)

const nonEUnaFoto = motore.Errore("l'immagine non si legge")

// conPercorso apre prima il file, per l'errore giusto (permesso, file sparito): ImageIO direbbe solo «no».
func conPercorso(percorso string, lavoro func(p *C.char) error) error {
	f, err := os.Open(percorso)
	if err != nil {
		return err
	}
	f.Close()
	p := C.CString(percorso)
	defer C.free(unsafe.Pointer(p))
	return lavoro(p)
}

// prendi porta in Go un testo di C e lo libera; NULL è vuoto.
func prendi(c *C.char) string {
	if c == nil {
		return ""
	}
	defer C.free(unsafe.Pointer(c))
	return C.GoString(c)
}

// byteDa porta in Go i byte di C e li libera.
func byteDa(u C.Uscita) []byte {
	if u.dati == nil {
		return nil
	}
	defer C.free(u.dati)
	return C.GoBytes(u.dati, C.int(u.lunga))
}

// intestazione: misure, data di scatto e fotocamera, senza decodificare l'immagine.
func intestazione(percorso string) (l motore.Letta, err error) {
	err = conPercorso(percorso, func(p *C.char) error {
		var i C.Intestazione
		if C.leggi_intestazione(p, &i) != 0 {
			return nonEUnaFoto
		}
		l.Larghezza, l.Altezza = int(i.larghezza), int(i.altezza)
		l.Scatto = motore.DataISO(prendi(i.data), prendi(i.frazione))
		l.Fotocamera = motore.Fotocamera(prendi(i.marca), prendi(i.modello))
		return nil
	})
	return l, err
}

// Copie: dalla più grande; una foto più piccola del lato chiesto resta com'è.
func (*mac) Copie(percorso string, lati []int) (uscite [][]byte, err error) {
	if len(lati) == 0 {
		return nil, nil
	}
	err = conPercorso(percorso, func(p *C.char) error {
		chiesti := make([]C.int, len(lati))
		for i, l := range lati {
			chiesti[i] = C.int(l)
		}
		fatte := make([]C.Uscita, len(lati))
		esito := C.fai_copie(p, &chiesti[0], C.int(len(lati)), &fatte[0])
		for _, u := range fatte {
			uscite = append(uscite, byteDa(u))
		}
		if esito != 0 {
			return nonEUnaFoto
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return uscite, nil
}

// Ridotto scrive il file solo se tutto è riuscito: un originale tagliato non esce.
func (*mac) Ridotto(da, a string, lato int, togliGPS bool) error {
	return conPercorso(da, func(p *C.char) error {
		var u C.Uscita
		esito := C.jpeg_ridotto(p, C.int(lato), C.bool(togliGPS), &u)
		dati := byteDa(u)
		if esito != 0 {
			return nonEUnaFoto
		}
		if err := motore.Controlla(da); err != nil {
			return err
		}
		return os.WriteFile(a, dati, 0o666)
	})
}

// Identica: gli stessi byte, mai sopra un file che c'è.
func (*mac) Identica(da, a string) error {
	// Un collegamento si segue: COPYFILE_CLONE copierebbe il collegamento.
	vero, err := filepath.EvalSymlinks(da)
	if err != nil {
		return err
	}
	d, v := C.CString(vero), C.CString(a)
	defer C.free(unsafe.Pointer(d))
	defer C.free(unsafe.Pointer(v))
	if e := C.copia_file(d, v); e != 0 {
		return syscall.Errno(e)
	}
	return nil
}
