// «Esporta…» per la strada dei comandi: eventi, cartelle, Ferma.

package motore

import (
	"encoding/json"
	"os"
	"path/filepath"
	"runtime"
	"testing"
)

func richiestaDi(chi, modo string, provini bool) string {
	return `{"nome":"Mare d'inverno",` + chi + `,"modo":"` + modo + `","lato":100,"togliGps":true,"provini":` +
		map[bool]string{true: "true", false: "false"}[provini] + `}`
}

func (p *prova) esportata() string {
	p.t.Helper()
	esito := p.s.aspetta(p.t, "esportata")
	// L'evento parte un attimo prima che un'altra esportazione possa cominciare.
	<-p.app.esportazione.finito
	return esito
}

func (p *prova) esportate(base string) []string {
	p.t.Helper()
	nomi := []string{}
	ok(p.t, filepath.WalkDir(filepath.Join(p.radice, base), func(f string, d os.DirEntry, err error) error {
		if err == nil && !d.IsDir() {
			r, _ := filepath.Rel(filepath.Join(p.radice, base), f)
			nomi = append(nomi, r)
		}
		return err
	}))
	return nomi
}

func TestEsportaIdenticaJpegETutti(t *testing.T) {
	p := nuovaProva(t)
	p.registra("foto/a.jpg", "foto/b.jpg")

	p.va("esporta", richiestaDi(`"foto":[2,1,2]`, "identica", false))
	uguali(t, p.s.aspetta(t, "esportaAvanzamento"), `{"fatte":0,"totale":3}`)
	uguali(t, p.esportata(),
		`{"cartella":"Immagini/Parete/mare-d'inverno","quante":3,"errori":[],"mancanti":[]}`)
	uguali(t, p.esportate("immagini/Parete/mare-d'inverno"),
		[]string{"mare-d'inverno-01.jpg", "mare-d'inverno-02.jpg", "mare-d'inverno-03.jpg"})
	uguali(t, contenuto(t, p.radice+"/immagini/Parete/mare-d'inverno/mare-d'inverno-01.jpg"), "foto/b.jpg")
	p.va("mostra_nel_finder", "")
	uguali(t, p.s.mostrata, p.radice+"/immagini/Parete/mare-d'inverno")

	p.va("esporta", richiestaDi(`"foto":[1]`, "jpeg", true))
	uguali(t, p.esportata(), `{"cartella":"Immagini/Parete/mare-d'inverno 2","quante":1,"errori":[],"mancanti":[]}`)
	uguali(t, p.esportate("immagini/Parete/mare-d'inverno 2"),
		[]string{"mare-d'inverno-01.jpg", "mare-d'inverno-provini.pdf"})
	// lato 100 sta sotto il minimo.
	uguali(t, contenuto(t, p.radice+"/immagini/Parete/mare-d'inverno 2/mare-d'inverno-01.jpg"), "ridotto 320 true foto/a.jpg")

	p.va("esporta", richiestaDi(`"riquadri":[{"nome":"uno","foto":[1]},{"nome":"vuoto","foto":[]},{"nome":"due","foto":[2,1]}]`,
		"identica", false))
	uguali(t, p.esportata(), `{"cartella":"Immagini/Parete/mare-d'inverno 3","quante":3,"errori":[],"mancanti":[]}`)
	uguali(t, p.esportate("immagini/Parete/mare-d'inverno 3"),
		[]string{"due/due-01.jpg", "due/due-02.jpg", "uno/uno-01.jpg"})
}

func TestUnaFotoCheMancaNonFaScrivereNiente(t *testing.T) {
	p := nuovaProva(t)
	p.registra("foto/a.jpg", "foto/b.jpg")
	ok(t, os.Remove(p.radice+"/foto/b.jpg"))
	p.va("esporta", richiestaDi(`"foto":[1,2,9,2]`, "identica", false))
	uguali(t, p.esportata(), `{"cartella":null,"quante":0,"errori":[],"mancanti":["b.jpg","foto 9"]}`)
	_, err := os.Stat(p.radice + "/immagini")
	uguali(t, os.IsNotExist(err), true)
}

func TestUnaCartellaSceltaCheNonCèPiùÈUnErrore(t *testing.T) {
	p := nuovaProva(t)
	p.registra("foto/a.jpg")
	p.s.cartella = p.radice + "/Serie"
	ok(t, os.Mkdir(p.s.cartella, 0o755))
	p.va("scegli_cartella", "")
	ok(t, os.Remove(p.s.cartella))
	p.va("esporta", richiestaDi(`"foto":[1]`, "identica", false))
	uguali(t, p.esportata(), `{"cartella":null,"quante":0,"errori":[{"nome":"Serie","motivo":"non c'è più"}],"mancanti":[]}`)

	// La scelta resta nel database: un'app riaperta la ritrova.
	ok(t, os.Mkdir(p.s.cartella, 0o755))
	p.app.esportazione.scelta = ""
	p.va("esporta", richiestaDi(`"foto":[1]`, "identica", false))
	uguali(t, p.esportata(), `{"cartella":"Serie/mare-d'inverno","quante":1,"errori":[],"mancanti":[]}`)
}

func TestUnaAllaVoltaEFermaNonLasciaCartelle(t *testing.T) {
	p := nuovaProva(t)
	p.registra("foto/a.jpg", "foto/b.jpg")
	riparti := p.s.chiudiCancello()
	defer riparti()
	richiesta := richiestaDi(`"foto":[1,2]`, "identica", false)
	p.va("esporta", richiesta)
	uguali(t, <-p.s.inizio, "a.jpg")
	const occupata = "C'è già un'esportazione in corso."
	uguali(t, p.errore("esporta", richiesta), occupata)

	fermata := make(chan struct{})
	go func() {
		p.app.Ferma()
		close(fermata)
	}()
	for !p.app.esportazione.ferma.Load() {
		runtime.Gosched()
	}
	// Anche mentre si sta uscendo.
	uguali(t, p.errore("esporta", richiesta), occupata)
	riparti()
	<-fermata
	var fine esito
	ok(t, json.Unmarshal([]byte(p.s.aspetta(t, "esportata")), &fine))
	uguali(t, fine.Errori, []Fallito{{"", "esportazione interrotta"}})
	uguali(t, dentroDi(t, p.radice+"/immagini/Parete"), []string{})

	// Fermata quella, se ne può fare un'altra.
	p.va("esporta", richiesta)
	uguali(t, p.esportata(), `{"cartella":"Immagini/Parete/mare-d'inverno","quante":2,"errori":[],"mancanti":[]}`)
}
