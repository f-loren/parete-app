// Leggere le foto, ritrovarle e vedere i dischi.

package main

/*
#include <stdlib.h>
#include "file_darwin.h"
*/
import "C"

import (
	"os"
	"os/exec"
	"syscall"
	"unsafe"

	"github.com/f-loren/parete/motore"
)

func uuidDelVolume(percorso string) string {
	p := C.CString(percorso)
	defer C.free(unsafe.Pointer(p))
	return prendi(C.uuid_del_volume(p))
}

// testoDi legge un campo di statfs, chiuso da NUL.
func testoDi(campo *int8) string { return C.GoString((*C.char)(unsafe.Pointer(campo))) }

func identita(percorso string, info os.FileInfo) (string, error) {
	var disco syscall.Statfs_t
	if err := syscall.Statfs(percorso, &disco); err != nil {
		return "", &os.PathError{Op: "statfs", Path: percorso, Err: err}
	}
	return componiIdentita(
		testoDi(&disco.Fstypename[0]), testoDi(&disco.Mntonname[0]), uuidDelVolume(percorso), percorso,
		info.Sys().(*syscall.Stat_t).Ino, info.Size(), millisecondi(info.ModTime()),
	), nil
}

// Segni di un file, senza aprirlo.
func (*mac) Segni(percorso string) (motore.Segni, error) {
	info, err := os.Stat(percorso)
	if err != nil {
		return motore.Segni{}, err
	}
	chi, err := identita(percorso, info)
	if err != nil {
		return motore.Segni{}, err
	}
	return motore.Segni{Identita: chi, Modificata: millisecondi(info.ModTime()), Dimensione: info.Size()}, nil
}

// Leggi: dalle intestazioni, più chi è il file e il suo segnalibro.
func (m *mac) Leggi(percorso string) (motore.Letta, error) {
	info, err := os.Stat(percorso)
	if err != nil {
		return motore.Letta{}, err
	}
	l, err := intestazione(percorso)
	if err != nil {
		return motore.Letta{}, err
	}
	if l.Identita, err = identita(percorso, info); err != nil {
		return motore.Letta{}, err
	}
	l.Percorso, l.Modificata, l.Dimensione = percorso, millisecondi(info.ModTime()), info.Size()
	p := C.CString(percorso)
	defer C.free(unsafe.Pointer(p))
	l.Segnalibro = byteDa(C.segnalibro_crea(p))
	return l, nil
}

func (*mac) Risolvi(segnalibro []byte) (percorso string, vecchio, ok bool) {
	if len(segnalibro) == 0 {
		return "", false, false
	}
	var invecchiato C.bool
	dati := C.CBytes(segnalibro)
	defer C.free(dati)
	percorso = prendi(C.segnalibro_risolvi(dati, C.size_t(len(segnalibro)), &invecchiato))
	return percorso, bool(invecchiato), percorso != ""
}

func (*mac) Dischi() []motore.Disco {
	voci, _ := os.ReadDir("/Volumes")
	var dischi []motore.Disco
	for _, v := range voci {
		radice := "/Volumes/" + v.Name()
		dischi = append(dischi, motore.Disco{Radice: radice, UUID: uuidDelVolume(radice)})
	}
	return dischi
}

// Mostra nel Finder: apre la cartella che la contiene, con lei scelta.
func (*mac) Mostra(cartella string) error {
	if exec.Command("/usr/bin/open", "-R", cartella).Run() != nil {
		return motore.Errore("La cartella non c'è più.")
	}
	return nil
}
