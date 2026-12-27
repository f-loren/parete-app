package motore

import "testing"

func TestUnDiscoCheNonCèSiRiconosceDalNomeEDallUuid(t *testing.T) {
	percorso := "/Volumes/Foto/mare/a.jpg"
	nota := Foto{Identita: "i:AAAA:12", Percorso: &percorso}
	disco := func(radice, uuid string) Disco { return Disco{Radice: radice, UUID: uuid} }
	uguali(t, discoPresente(nota, nil), false)
	uguali(t, discoPresente(nota, []Disco{disco("/Volumes/Altro", "BBBB")}), false)
	uguali(t, discoPresente(nota, []Disco{disco("/Volumes/Foto", "BBBB")}), true)
	uguali(t, discoPresente(nota, []Disco{disco("/Volumes/Rinominato", "AAAA")}), true)
	interna := "/Users/x/a.jpg"
	nota.Percorso = &interna
	uguali(t, discoPresente(nota, nil), true)
}
