package motore

import (
	"testing"
	"testing/synctest"
	"time"
)

// conUscita: l'app quanto basta per uscire, dentro la bolla di synctest (l'attesa non è vera).
func conUscita(t *testing.T, prova func(a *App, s *finto)) {
	synctest.Test(t, func(t *testing.T) {
		s := nuovoFinto(t.TempDir())
		prova(&App{sistema: s}, s)
	})
}

func uscito(s *finto) bool {
	synctest.Wait()
	select {
	case <-s.esci:
		return true
	default:
		return false
	}
}

func TestSeLaPaginaSalvaSiEsce(t *testing.T) {
	conUscita(t, func(a *App, s *finto) {
		a.ChiediUscita()
		a.ChiediUscita()
		synctest.Wait()
		uguali(t, s.scarta("salvaPerUscire"), 1)
		uguali(t, s.visto, []string{"salvaPerUscire "})
		a.uscitaPronta(true)
		a.uscitaPronta(false) // una risposta in più non conta
		uguali(t, uscito(s), true)
		uguali(t, a.DaMacos(), TerminaOra)
	})
}

func TestSeIlSalvataggioFallisceSiRestaELaVoltaDopoSiRichiede(t *testing.T) {
	conUscita(t, func(a *App, s *finto) {
		a.uscitaPronta(true) // nessuno ha chiesto
		a.ChiediUscita()
		a.uscitaPronta(false)
		uguali(t, uscito(s), false)
		a.ChiediUscita()
		synctest.Wait()
		uguali(t, s.scarta("salvaPerUscire"), 2)
		a.uscitaPronta(true)
		uguali(t, uscito(s), true)
	})
}

func TestSenzaRispostaSiEsceDopoUnSecondo(t *testing.T) {
	conUscita(t, func(a *App, s *finto) {
		inizio := time.Now()
		a.ChiediUscita()
		time.Sleep(attesaUscita - time.Millisecond)
		uguali(t, uscito(s), false)
		<-s.esci
		uguali(t, time.Since(inizio), time.Second)
	})
}

func TestDalDockSiRispondeAMacos(t *testing.T) {
	conUscita(t, func(a *App, s *finto) {
		// «Esci» dal Dock mentre si sta già interrogando dopo ⌘Q.
		a.ChiediUscita()
		uguali(t, a.DaMacos(), TerminaDopo)
		uguali(t, a.DaMacos(), TerminaAnnulla)
		a.uscitaPronta(false)
		uguali(t, <-s.risposte, false)
		synctest.Wait()
		uguali(t, s.scarta("salvaPerUscire"), 1)

		uguali(t, a.DaMacos(), TerminaDopo)
		a.uscitaPronta(true)
		uguali(t, <-s.risposte, true)
		// A macOS la risposta, mai anche Esci.
		uguali(t, uscito(s), false)
		uguali(t, a.DaMacos(), TerminaOra)
	})
}

func TestPrimaDiUscireLEsportazioneSiFerma(t *testing.T) {
	conUscita(t, func(a *App, s *finto) {
		finita := make(chan struct{})
		a.esportazione.finito = finita
		a.ChiediUscita()
		a.uscitaPronta(true)
		uguali(t, uscito(s), false)
		uguali(t, a.esportazione.ferma.Load(), true)
		close(finita)
		uguali(t, uscito(s), true)
	})
}
