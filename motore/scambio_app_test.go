// «Esporta parete…» e «Importa parete…» nell'app intera: comandi, pannelli finti, eventi.

package motore

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// conUnaParete: un'app con la parete «mare», con queste foto, ancora senza copie.
func conUnaParete(t *testing.T, nomi ...string) *prova {
	t.Helper()
	p := nuovaProva(t)
	var stampe []string
	for _, f := range p.registra(nomi...) {
		stampe = append(stampe, `{"foto":`+testoJSON(t, f.ID)+`}`)
	}
	id := nuovaParete(t, p.app.db).ID
	ok(t, p.app.db.rinomina(id, "mare"))
	salvaStampe(t, p.app.db, id, strings.Join(stampe, ","))
	return p
}

// esporta col pannello che sceglie `dove` e rende l'evento.
func (p *prova) esporta(dove string) string {
	p.t.Helper()
	p.s.salva = dove
	uguali(p.t, p.va("esporta_parete", `{"id":1}`), "null")
	return p.s.aspetta(p.t, "pareteEsportata")
}

// importa col pannello che sceglie `file`.
func (p *prova) importa(file string) {
	p.t.Helper()
	p.s.parete = file
	uguali(p.t, p.va("importa_parete", ""), "null")
}

func TestEsportaPoiImportaInUnAltraApp(t *testing.T) {
	p := conUnaParete(t, "foto/a.jpg", "foto/b.jpg")
	// Senza estensione: la aggiunge l'app. Le miniature che mancano si preparano ora.
	uguali(t, p.esporta(p.radice+"/uscita"), `{"nome":"uscita.parete","senzaMiniatura":0}`)
	uguali(t, p.s.proposto, "mare.parete")
	uguali(t, len(p.copieDi("dati/miniature")), 4)

	q := nuovaProva(t)
	q.importa(p.radice + "/uscita.parete")
	uguali(t, q.s.aspetta(t, "importata"), `{"id":1,"nome":"mare","senzaMiniatura":0}`)
	uguali(t, diQualiFoto(t, q.app.db, 1), []int64{1, 2})
	for i, lato := range []string{"a.jpg", "b.jpg"} {
		f := *q.app.nota(int64(i + 1))
		w := q.manda("GET", indirizzoFoto(f, "miniatura"), "")
		uguali(t, []any{w.Code, w.Body.String()}, []any{200, string(copiaFinta(400, "foto/"+lato))})
	}
	// Di là nessun percorso dell'app che ha scritto il file.
	q.s.mu.Lock()
	defer q.s.mu.Unlock()
	uguali(t, strings.Contains(strings.Join(q.s.visto, "\n"), p.radice), false)
}

func TestImportaUnNomeCheCeGiaELeTreScelte(t *testing.T) {
	p := conUnaParete(t, "a.jpg")
	p.esporta(p.radice + "/mare.parete")
	era := jsonGrezzo(t, p.app.db, 1)
	salvaStampe(t, p.app.db, 1, "")
	cambiata := jsonGrezzo(t, p.app.db, 1)
	chiede := func() {
		t.Helper()
		p.importa(p.radice + "/mare.parete")
		uguali(t, p.s.aspetta(t, "importaScelta"), `{"nome":"mare"}`)
	}
	conferma := func(scelta string) { p.va("importa_conferma", `{"scelta":"`+scelta+`"}`) }

	chiede()
	conferma("annulla")
	uguali(t, p.s.scarta("importata"), 0)
	uguali(t, []any{nomiPareti(t, p.app.db), jsonGrezzo(t, p.app.db, 1)}, []any{[]string{"mare"}, cambiata})
	uguali(t, p.errore("importa_conferma", `{"scelta":"tieni"}`), "Non c'è niente da importare.")

	chiede()
	conferma("tieni")
	uguali(t, p.s.aspetta(t, "importata"), `{"id":2,"nome":"mare 2","senzaMiniatura":0}`)
	uguali(t, jsonGrezzo(t, p.app.db, 1), cambiata)

	chiede()
	conferma("sostituisci")
	uguali(t, p.s.aspetta(t, "importata"), `{"id":1,"nome":"mare","senzaMiniatura":0}`)
	uguali(t, valoreJSON(t, jsonGrezzo(t, p.app.db, 1)), valoreJSON(t, era))
	uguali(t, len(pareti(t, p.app.db)), 2)
}

// Le foto già note che qui ci sono restano com'erano; per quelle che mancano vale il file.
func TestImportandoValeIlFileSoloPerLeFotoCheMancano(t *testing.T) {
	p := conUnaParete(t, "a.jpg", "b.jpg")
	for _, id := range []int64{1, 2} {
		deve[Foto](t)(p.app.db.segnaParole(id, nil, []string{"nel file"}))
	}
	p.esporta(p.radice + "/mare.parete")
	for _, id := range []int64{1, 2} {
		deve[Foto](t)(p.app.db.segnaParole(id, nil, []string{"di qui"}))
	}
	ok(t, os.Remove(filepath.Join(p.radice, "b.jpg")))
	p.importa(p.radice + "/mare.parete")
	p.va("importa_conferma", `{"scelta":"tieni"}`)
	p.s.aspetta(t, "importata")
	uguali(t, []any{p.app.nota(1).Parole, p.app.nota(2).Parole}, []any{[]string{"di qui"}, []string{"nel file"}})
}

func TestImportareUnFileStortoDaUnErrore(t *testing.T) {
	p := nuovaProva(t)
	for _, caso := range [][2]string{
		{p.file("storto.parete", "non è uno zip"), string(nonSiApre)},
		{p.radice + "/non c'è.parete", string(nonSiApre)},
		{aMano(t, p.radice, nelJson(`{"formato":9}`)), "Il file viene da una versione più nuova di Parete: aggiorna l'app."},
		// Un nome vuoto lo rifiuta il database.
		{aMano(t, t.TempDir(), nelJson(cambiata(t, "/nome", "  "))), "Il nome non può essere vuoto."},
	} {
		p.importa(caso[0])
		uguali(t, p.s.aspetta(t, "importata"), `{"errore":`+testoJSON(t, caso[1])+`}`)
	}
	uguali(t, len(pareti(t, p.app.db)), 0)
}

func TestSeIlFileNonSiScriveLoSiDiceSenzaPercorso(t *testing.T) {
	p := conUnaParete(t, "a.jpg", "b.jpg")
	uguali(t, p.esporta(p.radice+"/non c'è/x.parete"),
		`{"errore":"Il file .parete non si scrive: no such file or directory"}`)
	p.file("preso.parete", "")
	uguali(t, p.esporta(p.radice+"/preso"), `{"errore":"«preso.parete» c'è già: scegli un altro nome."}`)
	ok(t, os.MkdirAll(p.radice+"/cartella.parete/dentro", 0o755))
	uguali(t, strings.HasPrefix(p.esporta(p.radice+"/cartella.parete"), `{"errore":"Il file .parete non si scrive: `), true)
	// L'originale sparito prima che la sua miniatura fosse pronta: la foto parte senza.
	q := conUnaParete(t, "a.jpg", "b.jpg")
	ok(t, os.Remove(q.radice+"/b.jpg"))
	uguali(t, q.esporta(q.radice+"/x.parete"), `{"nome":"x.parete","senzaMiniatura":1}`)
}

func TestColPannelloAnnullatoNonSuccedeNiente(t *testing.T) {
	p := conUnaParete(t, "a.jpg")
	p.s.annulla = true
	uguali(t, p.va("esporta_parete", `{"id":1}`), "null")
	uguali(t, p.va("importa_parete", ""), "null")
	uguali(t, p.s.scarta("pareteEsportata")+p.s.scarta("importata")+p.s.scarta("importaScelta"), 0)
	uguali(t, p.s.proposto, "mare.parete")
}

func TestColFileDellePareteRovinatoNonSiImporta(t *testing.T) {
	radice := t.TempDir()
	scriviCatalogo(t, radice+"/dati/pareti.sqlite", strings.Repeat("non è un database ", 100))
	p := provaIn(t, radice)
	p.importa(aMano(t, p.radice, nelJson(testataAMano)))
	uguali(t, p.s.aspetta(t, "importata"), `{"errore":"Il file delle pareti è rovinato."}`)
	uguali(t, p.errore("importa_conferma", `{"scelta":"tieni"}`), "Non c'è niente da importare.")
	uguali(t, p.errore("esporta_parete", `{"id":1}`), "Il file delle pareti è rovinato.")
}
