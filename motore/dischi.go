// I dischi: di chi è una foto, se il suo c'è, e il nome di quello di avvio.

package motore

import (
	"os"
	"path/filepath"
	"slices"
	"strings"
)

// volume è il disco di un'identità: `i:<disco>:<numero>` o `p:<disco>:<percorso>:…`. È l'UUID, o
// dove è montato se non ne ha.
func volume(identita string) string {
	_, resto, _ := strings.Cut(identita, ":")
	disco, _, _ := strings.Cut(resto, ":")
	return disco
}

// parti sono i nomi che compongono un percorso, senza «.» e «..».
func parti(percorso string) []string {
	return slices.DeleteFunc(strings.Split(percorso, "/"), func(p string) bool {
		return p == "" || p == "." || p == ".."
	})
}

// discoPresente: falso solo per una foto di un disco esterno che non è montato, né con quel nome né,
// rinominato, con quell'UUID. Allora non si tenta niente.
func discoPresente(nota Foto, dischi []Disco) bool {
	if nota.Percorso == nil || !strings.HasPrefix(*nota.Percorso, "/") {
		return true
	}
	p := parti(*nota.Percorso)
	if len(p) < 2 || p[0] != "Volumes" {
		return true
	}
	radice, suo := "/Volumes/"+p[1], volume(nota.Identita)
	return slices.ContainsFunc(dischi, func(d Disco) bool {
		return filepath.Clean(d.Radice) == radice || d.UUID != "" && d.UUID == suo
	})
}

func nelCestino(percorso string) bool {
	return slices.ContainsFunc(parti(percorso), func(p string) bool { return p == ".Trash" || p == ".Trashes" })
}

// discoDiAvvio: sul Mac il disco di avvio compare in /Volumes come collegamento a «/». Vuoto se non
// si trova.
func discoDiAvvio() string {
	voci, _ := os.ReadDir("/Volumes")
	for _, v := range voci {
		if d, err := os.Readlink("/Volumes/" + v.Name()); err == nil && d == "/" {
			return nome(v.Name())
		}
	}
	return ""
}
