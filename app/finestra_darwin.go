// Il lato Go di finestra_darwin.m: ciò che l'app chiede alla finestra e ciò che la finestra le dice.

package main

/*
#cgo CFLAGS: -x objective-c -fobjc-arc -Wall
#cgo LDFLAGS: -framework Foundation -framework AppKit -framework WebKit -framework CoreFoundation -framework CoreGraphics -framework ImageIO
#include <stdlib.h>
#include "finestra_darwin.h"
*/
import "C"

import (
	"strconv"
	"unsafe"

	"github.com/f-loren/parete/motore"
)

var (
	// questa è l'app in esecuzione: main la mette prima di Run.
	questa *motore.App
	// dovreiUscire è la risposta a terminate:; a parte, perché le prove la cambiano.
	dovreiUscire func() motore.Subito
)

//export goDovreiUscire
func goDovreiUscire() C.int { return C.int(dovreiUscire()) }

//export goTrascina
func goTrascina(sopra C.int) {
	chiamaPagina("trascina", strconv.FormatBool(sopra != 0))
}

//export goRilascio
func goRilascio(percorsi **C.char, quanti C.int, x, y C.double) {
	var p []string
	for _, c := range unsafe.Slice(percorsi, int(quanti)) {
		p = append(p, C.GoString(c))
	}
	px, py := float64(x), float64(y)
	questa.Rilascia(p, &px, &py)
}

// goFine: un'esportazione partita all'ultimo, o una versione scaricata e non installata, non lasciano
// la loro cartella temporanea.
//
//export goFine
func goFine() {
	questa.Ferma()
	aggiornamento.chiudi()
}

// goTrasparenza dice alla pagina «Riduci trasparenza» del Mac: WebKit non ha la media query.
//
//export goTrasparenza
func goTrasparenza() {
	chiamaPagina("senzaTrasparenza", strconv.FormatBool(bool(C.senza_trasparenza())))
}

//export goDisco
func goDisco() { questa.Ritorno() }

// chiamaPagina non usa ExecJS di Wails, che aspetta il thread principale (motore/sistema.go).
func chiamaPagina(funzione, dato string) {
	c := C.CString("window.parete?." + funzione + "(" + dato + ")")
	defer C.free(unsafe.Pointer(c))
	C.chiama_pagina(c)
}

func (*mac) Chiama(funzione string, dato []byte) { chiamaPagina(funzione, string(dato)) }

func (*mac) Rispondi(esci bool) { C.rispondi_uscita(C.bool(esci)) }

func preparaFinestra(nativa unsafe.Pointer, larghezza, altezza int) {
	C.prepara_finestra(nativa, C.int(larghezza), C.int(altezza), C.int(minimaLarghezza), C.int(minimaAltezza))
}

func nelPannello(comando string) bool {
	c := C.CString(comando)
	defer C.free(unsafe.Pointer(c))
	return bool(C.nel_pannello(c))
}

func sostituisciUscita() bool { return bool(C.sostituisci_uscita()) }

func spostaFinestra() { C.sposta_finestra() }

func ingrandisciFinestra() { C.ingrandisci_finestra() }

func chiudiFogli() { C.chiudi_fogli() }

func fuocoPagina() { C.fuoco_pagina() }
