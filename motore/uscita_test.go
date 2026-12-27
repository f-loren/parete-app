package motore

import "testing"

func atteso[T comparable](t *testing.T, avuto, voluto T) {
	t.Helper()
	if avuto != voluto {
		t.Fatalf("%v invece di %v", avuto, voluto)
	}
}

func TestDaMenuUnaDomandaSolaPoiSiEsceOSiResta(t *testing.T) {
	var u uscita
	atteso(t, u.chiedi(), true)
	atteso(t, u.chiedi(), false) // un secondo ⌘Q non fa niente
	atteso(t, u.concludi(true), fineResta)
	atteso(t, u.autorizzata, false)
	atteso(t, u.chiedi(), true)
	atteso(t, u.concludi(false), fineEsci)
	atteso(t, u.autorizzata, true)
}

func TestAMacosSiRispondeSempre(t *testing.T) {
	var u uscita
	atteso(t, u.daMacos(), subitoDopoEChiedi)
	atteso(t, u.daMacos(), subitoAnnulla)
	atteso(t, u.chiedi(), false) // ⌘Q mentre si aspetta
	atteso(t, u.concludi(true), fineRispondiNo)
	// Rifiutata, si può richiedere.
	atteso(t, u.daMacos(), subitoDopoEChiedi)
	atteso(t, u.concludi(false), fineRispondiSi)
	atteso(t, u.daMacos(), subitoEsci) // già autorizzata
}

func TestIlDockDopoCmdQHaLaSuaRisposta(t *testing.T) {
	for resta, attesa := range map[bool]fineUscita{false: fineRispondiSi, true: fineRispondiNo} {
		var u uscita
		atteso(t, u.chiedi(), true)
		atteso(t, u.daMacos(), subitoDopo)
		atteso(t, u.concludi(resta), attesa)
	}
}
