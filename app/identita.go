// L'identità di un file e la sua data: uguali byte per byte a quelle salvate dalla 0.2.1 e precedenti,
// o le foto già sulle pareti risulterebbero nuove. Senza nulla di macOS, così si provano nel cloud.

package main

import (
	"fmt"
	"strings"
	"time"
)

// millisecondi tronca verso lo zero anche prima del 1970, come le date già salvate dalla 0.2.1.
func millisecondi(t time.Time) int64 {
	ms := t.UnixMilli()
	if ms < 0 && t.Nanosecond()%1_000_000 != 0 {
		ms++
	}
	return ms
}

// componiIdentita: su APFS e HFS+ il numero del file resta anche se cambiano nome, cartella o nome del
// disco, e basta col UUID del volume. Altrove: dove sta nel disco, dimensione e data. tipo e radice
// (dove è montato) vengono da statfs; volume è vuoto se il disco non ha un UUID.
//
// shortcut: sugli altri dischi (exFAT, di rete) una foto spostata o rinominata risulta mancante.
// «Ritrova cartella…» la recupera per nome, non se è anche rinominata; serve altro solo se capita.
func componiIdentita(tipo, radice, volume, percorso string, inode uint64, dimensione, modificata int64) string {
	if (tipo == "apfs" || tipo == "hfs") && volume != "" {
		return fmt.Sprintf("i:%s:%d", volume, inode)
	}
	// radice si toglie per nomi interi; il percorso resta com'è se non ci sta sotto.
	dentro := percorso
	if percorso == radice {
		dentro = ""
	} else if resto, ok := strings.CutPrefix(percorso, strings.TrimSuffix(radice, "/")+"/"); ok {
		dentro = strings.TrimLeft(resto, "/")
	}
	if volume == "" {
		volume = segnaNonValidi(radice)
	}
	return fmt.Sprintf("p:%s:%s:%d:%d", volume, segnaNonValidi(dentro), dimensione, modificata)
}

// segnaNonValidi: un segno per ogni byte non valido, non uno per tutta la fila, come nelle identità
// salvate dalla 0.2.1 e precedenti.
// shortcut: per un carattere tagliato a metà (E2 82) quelle ne hanno uno solo; mai visto nel nome di una foto.
func segnaNonValidi(s string) string { return string([]rune(s)) }
