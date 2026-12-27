// Chi aspetta di uscire. Senza AppKit e senza pagina, così l'ordine delle richieste si prova anche
// nel cloud. Non è sicura fra goroutine: chi la usa la protegge con un mutex.

package motore

// uscita: la pagina si interroga una volta per volta; a macOS, se ha chiesto, si risponde sempre.
type uscita struct {
	autorizzata bool
	domanda     bool
	macos       bool
}

// subitoUscita è la risposta immediata a terminate: («Esci» dal Dock, spegnimento).
type subitoUscita int

const (
	subitoEsci subitoUscita = iota
	// La risposta vera arriva con fineRispondiSi o fineRispondiNo; qui va interrogata la pagina…
	subitoDopoEChiedi
	// …e qui la si sta già interrogando.
	subitoDopo
	// Una seconda richiesta mentre la prima aspetta: la risposta è già dovuta a quella.
	subitoAnnulla
)

// fineUscita è cosa fare quando la pagina ha risposto, o non ha risposto in tempo.
type fineUscita int

const (
	fineResta fineUscita = iota
	fineEsci
	// macOS aspetta: si risponde a lui e basta.
	fineRispondiSi
	fineRispondiNo
)

// chiedi: ⌘Q o la finestra chiusa. Vero se va interrogata la pagina, falso se lo si sta già facendo.
func (u *uscita) chiedi() bool {
	prima := u.domanda
	u.domanda = true
	return !prima
}

func (u *uscita) daMacos() subitoUscita {
	switch {
	case u.autorizzata:
		return subitoEsci
	case u.macos:
		return subitoAnnulla
	}
	u.macos = true
	if u.chiedi() {
		return subitoDopoEChiedi
	}
	return subitoDopo
}

func (u *uscita) concludi(resta bool) fineUscita {
	macos := u.macos
	u.domanda, u.macos = false, false
	u.autorizzata = u.autorizzata || !resta
	switch {
	case macos && resta:
		return fineRispondiNo
	case macos:
		return fineRispondiSi
	case resta:
		return fineResta
	}
	return fineEsci
}
