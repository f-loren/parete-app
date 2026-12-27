package motore

import (
	"os"
	"path/filepath"
	"strconv"
	"testing"
)

// cartellaCatalogo: una cartella temporanea nuova, con dentro i file chiesti (anche in sottocartelle).
func cartellaCatalogo(t *testing.T, file ...string) string {
	t.Helper()
	c := t.TempDir()
	for _, f := range file {
		scriviCatalogo(t, filepath.Join(c, f), f)
	}
	return c
}

func scriviCatalogo(t *testing.T, file, dentro string) {
	t.Helper()
	ok(t, os.MkdirAll(filepath.Dir(file), 0o755))
	ok(t, os.WriteFile(file, []byte(dentro), 0o644))
}

func relativi(t *testing.T, base string, file []string) []string {
	t.Helper()
	n := []string{}
	for _, f := range file {
		n = append(n, deve[string](t)(filepath.Rel(base, f)))
	}
	return n
}

func leggiFinta(t *testing.T, percorso string) Letta {
	t.Helper()
	return deve[Letta](t)(Finta{}.Leggi(percorso))
}

func TestOrdineNaturaleCartelleAnnidateAlLoroPosto(t *testing.T) {
	c := cartellaCatalogo(t, "DSC_10.jpg", "DSC_9.jpg", "b.JPG", "a/2.tif", "a/10.tif", "a/1/x.heic",
		"C.jpeg", "d.HIF", "e.HeIf", "f.TIFF")
	file, fine := visita([]string{c})
	uguali(t, relativi(t, c, file), []string{"a/1/x.heic", "a/2.tif", "a/10.tif", "b.JPG", "C.jpeg",
		"d.HIF", "DSC_9.jpg", "DSC_10.jpg", "e.HeIf", "f.TIFF"})
	uguali(t, fine.Saltati, 0)
}

func TestAlPrimoLivelloValeLOrdineDelRilascio(t *testing.T) {
	c := cartellaCatalogo(t, "z.jpg", "a.jpg", "m/2.jpg", "m/1.jpg")
	file, _ := visita([]string{c + "/z.jpg", c + "/m", c + "/a.jpg"})
	uguali(t, relativi(t, c, file), []string{"z.jpg", "m/1.jpg", "m/2.jpg", "a.jpg"})
}

func TestSaltatiEIgnorati(t *testing.T) {
	c := cartellaCatalogo(t, "a.jpg", "a.jpg.xmp", "a.XMP", "._a.jpg", ".DS_Store", ".nascosto.jpg",
		".Trashes/buttata.jpg", "b.NEF", "c.mov", "senza_estensione")
	ok(t, os.Symlink(c+"/sparito", c+"/rotto.jpg"))
	file, fine := visita([]string{c})
	uguali(t, relativi(t, c, file), []string{"a.jpg"})
	// ._a.jpg, b.NEF, c.mov, senza_estensione
	uguali(t, fine.Saltati, 4)
	uguali(t, fine.Illeggibili, []string{"rotto.jpg"})
}

func TestIPacchettiDelMacContanoComeUnFile(t *testing.T) {
	c := cartellaCatalogo(t, "Libreria.photoslibrary/originals/0/A.jpeg", "vera.app foto/B.jpg")
	file, fine := visita([]string{c})
	uguali(t, relativi(t, c, file), []string{"vera.app foto/B.jpg"})
	uguali(t, fine.Saltati, 1)
	file, fine = visita([]string{c + "/Libreria.photoslibrary"})
	uguali(t, []int{len(file), fine.Saltati}, []int{0, 1})
}

// Ciò che impedisce di scrivere la copia di B sotto la chiave di A.
func TestUnFileSostituitoNonÈPiùQuelloDellaRiga(t *testing.T) {
	c := cartellaCatalogo(t, "A.jpg", "B.jpg")
	a, b := c+"/A.jpg", c+"/B.jpg"
	db := apriDb(t, c+"/db.sqlite")
	nota := registraDb(t, db, leggiFinta(t, a))[0].foto
	uguali(t, deve[Segni](t)(Finta{}.Segni(a)).sonoDi(nota), true)
	ok(t, os.Rename(b, a))
	uguali(t, deve[Segni](t)(Finta{}.Segni(a)).sonoDi(nota), false)
}

func TestICollegamentiSiSeguonoSenzaGirareInTondo(t *testing.T) {
	c := cartellaCatalogo(t, "a/foto.jpg")
	ok(t, os.Symlink(c, c+"/a/su"))
	ok(t, os.Symlink(c+"/a", c+"/b"))
	file, _ := visita([]string{c})
	uguali(t, relativi(t, c, file), []string{"a/foto.jpg"})
}

func TestLaStessaFotoDaDuePercorsiÈUnaRigaSola(t *testing.T) {
	c := cartellaCatalogo(t, "a.jpg", "altra/b.jpg")
	ok(t, os.Symlink(c+"/a.jpg", c+"/altra/c.jpg"))
	db := dbInMemoria(t)
	var id []int64
	cataloga([]string{c + "/a.jpg", c + "/altra"}, Finta{}, func(lette []Letta, _ int, _ *Fine) bool {
		for _, r := range registraDb(t, db, lette...) {
			id = append(id, r.foto.ID)
		}
		return true
	})
	// a.jpg, altra/b.jpg, altra/c.jpg (che è a.jpg)
	uguali(t, len(id), 3)
	uguali(t, id[0], id[2])
	if id[0] == id[1] {
		t.Fatal(id)
	}
}

func TestALottiColTotaleSubitoELaFineSoloAllUltimo(t *testing.T) {
	var nomi []string
	for i := range 101 {
		nomi = append(nomi, strconv.Itoa(i)+".jpg")
	}
	c := cartellaCatalogo(t, nomi...)
	scriviCatalogo(t, c+"/50.jpg", "rotta")
	scriviCatalogo(t, c+"/x.mov", "")
	type consegnato struct {
		lette, totale, saltati int
		fine                   bool
		illeggibili            []string
	}
	var lotti []consegnato
	cataloga([]string{c}, Finta{}, func(lette []Letta, totale int, fine *Fine) bool {
		l := consegnato{lette: len(lette), totale: totale}
		if fine != nil {
			l.fine, l.saltati, l.illeggibili = true, fine.Saltati, fine.Illeggibili
		}
		lotti = append(lotti, l)
		return true
	})
	// 0-19, poi 40 per volta: 50.jpg, rotta, è nel secondo lotto.
	uguali(t, lotti, []consegnato{
		{lette: 20, totale: 101},
		{lette: 39, totale: 101},
		{lette: 40, totale: 101},
		{lette: 1, totale: 101, fine: true, saltati: 1, illeggibili: []string{"50.jpg"}},
	})
	// `consegna` falso ferma il giro.
	consegne := 0
	cataloga([]string{c}, Finta{}, func([]Letta, int, *Fine) bool { consegne++; return false })
	uguali(t, consegne, 1)
}

func TestUnRilascioSenzaFotoConsegnaLoStessoLaFine(t *testing.T) {
	c := cartellaCatalogo(t, "a.mov")
	consegne := 0
	cataloga([]string{c}, Finta{}, func(lette []Letta, totale int, fine *Fine) bool {
		consegne++
		uguali(t, []int{len(lette), totale, fine.Saltati}, []int{0, 0, 1})
		return true
	})
	uguali(t, consegne, 1)
}

func TestSenzaPermessoSiDiceQualeCartellaESiVaAvanti(t *testing.T) {
	c := cartellaCatalogo(t, "chiusa/a.jpg", "file/b.jpg", "c.jpg")
	permessi := func(p string, m os.FileMode) { ok(t, os.Chmod(filepath.Join(c, p), m)) }
	permessi("chiusa", 0)
	permessi("file/b.jpg", 0)
	t.Cleanup(func() { os.Chmod(c+"/chiusa", 0o755) })
	if _, err := os.ReadFile(c + "/file/b.jpg"); err == nil {
		t.Skip("da amministratore i permessi non fermano: la prova non dice nulla")
	}
	var finale *Fine
	lette := 0
	cataloga([]string{c}, Finta{}, func(l []Letta, _ int, f *Fine) bool {
		lette += len(l)
		finale = f
		return true
	})
	uguali(t, lette, 1)
	uguali(t, finale.Negate, []string{"chiusa", "file"})
	uguali(t, len(finale.Illeggibili), 0)
}

func TestDataConSottosecondi(t *testing.T) {
	d := "2026:09:14 16:05:00"
	for sotto, attesa := range map[string]string{
		"":     "2026-09-14T16:05:00",
		"12":   "2026-09-14T16:05:00.12",
		"007 ": "2026-09-14T16:05:00.007",
		"  ":   "2026-09-14T16:05:00",
		"x":    "2026-09-14T16:05:00",
	} {
		uguali(t, *DataISO(d, sotto), attesa)
	}
	// La raffica si ordina come testo.
	uguali(t, *DataISO(d, "12") < *DataISO(d, "5"), true)
	for _, no := range []string{
		"",
		"0000:00:00 00:00:00",
		"2026-09-14 16:05:00",
		"    :  :     :  :  ",
		"2026:09:14",
		"è026:09:14 16:05:0",
	} {
		uguali(t, DataISO(no, ""), (*string)(nil))
	}
}

func TestNomeDellaFotocamera(t *testing.T) {
	uguali(t, *Fotocamera("NIKON CORPORATION", "NIKON Z 6"), "NIKON Z 6")
	uguali(t, *Fotocamera("FUJIFILM", "X-T5\x00"), "FUJIFILM X-T5")
	uguali(t, *Fotocamera("", "X-T5"), "X-T5")
	uguali(t, *Fotocamera("Epson", ""), "Epson")
	uguali(t, Fotocamera(" ", ""), (*string)(nil))
}

func notaDi(t *testing.T, db *Db, percorso string) Foto {
	t.Helper()
	return registraDb(t, db, leggiFinta(t, percorso))[0].foto
}

func libera(string) bool { return false }

func TestAllaRiaperturaSiRileggeSoloCiòCheÈCambiato(t *testing.T) {
	c := cartellaCatalogo(t, "a.jpg", "b.jpg")
	db := dbInMemoria(t)
	a := notaDi(t, db, c+"/a.jpg")
	_, riletta, trovata := verifica(a, Finta{}, nil, libera)
	uguali(t, []any{riletta, trovata}, []any{(*Letta)(nil), true})

	// Stesso file, contenuto cambiato: chiave nuova.
	scriviCatalogo(t, c+"/a.jpg", "riesportata sul posto, più lunga")
	_, l, _ := verifica(a, Finta{}, nil, libera)
	uguali(t, l.Identita, a.Identita)
	b := deve[Foto](t)(db.aggiornaFoto(a.ID, *l))
	if b.chiave() == a.chiave() {
		t.Fatal(b.chiave())
	}

	// Sostituito da un file nuovo (altra identità) allo stesso percorso: riesportazione.
	scriviCatalogo(t, c+"/nuovo", "x")
	ok(t, os.Rename(c+"/nuovo", c+"/a.jpg"))
	_, l, _ = verifica(b, Finta{}, nil, libera)
	if l.Identita == b.Identita {
		t.Fatal(l.Identita)
	}
	// …a meno che quel file sia già un'altra foto.
	_, _, trovata = verifica(b, Finta{}, nil, func(string) bool { return true })
	uguali(t, trovata, false)

	// Sparito: manca, e non c'è niente da scrivere.
	ok(t, os.Remove(c+"/a.jpg"))
	_, l, trovata = verifica(b, Finta{}, nil, libera)
	uguali(t, []any{l, trovata}, []any{(*Letta)(nil), false})
}

func TestIlSegnalibroRitrovaIlFileSpostatoQuandoAlSuoPostoCeNÈUnAltro(t *testing.T) {
	c := cartellaCatalogo(t, "a.jpg")
	db := dbInMemoria(t)
	a := notaDi(t, db, c+"/a.jpg")
	ok(t, os.Rename(c+"/a.jpg", c+"/spostata.jpg"))
	scriviCatalogo(t, c+"/a.jpg", "un'altra")
	scriviCatalogo(t, c+"/a.segno", c+"/spostata.jpg")
	percorso, l, _ := verifica(a, Finta{}, nil, libera)
	uguali(t, []string{percorso, l.Identita, l.Percorso}, []string{c + "/spostata.jpg", a.Identita, c + "/spostata.jpg"})
}

func TestIlSegnalibroRitrovaLaCartellaSpostataMaNonDalCestino(t *testing.T) {
	c := cartellaCatalogo(t, "mare/a.jpg")
	db := dbInMemoria(t)
	a := notaDi(t, db, c+"/mare/a.jpg")
	sposta := func(dove string) {
		ok(t, os.MkdirAll(c+"/"+dove, 0o755))
		ok(t, os.Rename(c+"/mare/a.jpg", c+"/"+dove+"/a.jpg"))
		scriviCatalogo(t, c+"/mare/a.segno", c+"/"+dove+"/a.jpg")
	}

	sposta("archivio")
	_, l, _ := verifica(a, Finta{}, nil, libera)
	uguali(t, l.Percorso, c+"/archivio/a.jpg")
	ok(t, os.Rename(c+"/archivio/a.jpg", c+"/mare/a.jpg"))

	sposta(".Trash")
	_, _, trovata := verifica(a, Finta{}, nil, libera)
	uguali(t, trovata, false)
}

// lettoreFisso: un file fisso, qualunque sia il percorso.
type lettoreFisso struct{ identita, scatto string }

func (s lettoreFisso) Leggi(p string) (Letta, error) {
	return Letta{Identita: s.identita, Percorso: p, Larghezza: 10, Altezza: 10, Modificata: 555,
		Dimensione: 555, Scatto: &s.scatto}, nil
}
func (s lettoreFisso) Segni(string) (Segni, error)       { return Segni{s.identita, 555, 555}, nil }
func (lettoreFisso) Risolvi([]byte) (string, bool, bool) { return "", false, false }

func TestAlloStessoPercorsoMaSuUnAltroDiscoLaFotoManca(t *testing.T) {
	db := dbInMemoria(t)
	nota := func(identita string) Foto {
		l := deve[Letta](t)(lettoreFisso{identita, "ieri"}.Leggi("/Volumes/Foto/DSC_0001.jpg"))
		l.Dimensione = 10
		return registraDb(t, db, l)[0].foto
	}
	dischi := []Disco{{Radice: "/Volumes/Foto", UUID: "BBBB"}}
	trova := func(n Foto, file lettoreFisso) bool {
		_, _, trovata := verifica(n, file, dischi, libera)
		return trovata
	}
	for _, caso := range []struct {
		prima, ora, scatto string
		vale               bool
	}{
		// APFS: stesso disco sì, un altro no.
		{"i:AAAA:1", "i:AAAA:2", "oggi", true},
		{"i:AAAA:3", "i:BBBB:7", "ieri", false},
		// exFAT con UUID: cambia tutto tranne il disco.
		{"p:U:a.jpg:1:1", "p:U:a.jpg:2:2", "oggi", true},
		{"p:U:b.jpg:1:1", "p:V:b.jpg:2:2", "ieri", false},
		// Rete senza UUID: stesso punto di montaggio, decide la data di scatto.
		{"p:/Volumes/Foto:c:1:1", "p:/Volumes/Foto:c:2:2", "ieri", true},
		{"p:/Volumes/Foto:d:1:1", "p:/Volumes/Foto:d:2:2", "oggi", false},
	} {
		if trova(nota(caso.prima), lettoreFisso{caso.ora, caso.scatto}) != caso.vale {
			t.Error(caso.ora)
		}
	}
	// Senza data di scatto non c'è altro da guardare.
	senza := nota("p:/Volumes/Foto:e:1:1")
	senza.Scatto = nil
	uguali(t, trova(senza, lettoreFisso{"p:/Volumes/Foto:e:2:2", "oggi"}), true)
}

func TestUnSegnalibroInvecchiatoSiRifa(t *testing.T) {
	c := cartellaCatalogo(t, "a.jpg")
	db := dbInMemoria(t)
	a := notaDi(t, db, c+"/a.jpg")
	scriviCatalogo(t, c+"/a.segno", "vecchio "+c+"/a.jpg")
	_, l, _ := verifica(a, Finta{}, nil, libera)
	if l == nil || l.Segnalibro == nil {
		t.Fatal("non riletta")
	}
}

// vietata: un lettore che non si deve toccare.
type vietata struct{}

func (vietata) Leggi(string) (Letta, error)         { panic("letto") }
func (vietata) Segni(string) (Segni, error)         { panic("guardato") }
func (vietata) Risolvi([]byte) (string, bool, bool) { panic("segnalibro risolto") }

func TestConIlDiscoStaccatoNonSiTentaNiente(t *testing.T) {
	c := cartellaCatalogo(t, "a.jpg")
	db := dbInMemoria(t)
	letta := leggiFinta(t, c+"/a.jpg")
	letta.Percorso = "/Volumes/Staccato/a.jpg"
	a := registraDb(t, db, letta)[0].foto
	_, _, trovata := verifica(a, vietata{}, nil, libera)
	uguali(t, trovata, false)
	uguali(t, fotoDi(t, db, a.ID).Segnalibro, a.Segnalibro)
}

func TestRiesportataETrascinataDiNuovoRestaLaSuaRiga(t *testing.T) {
	c := cartellaCatalogo(t, "mare.jpg")
	file := c + "/mare.jpg"
	db := dbInMemoria(t)
	prima := notaDi(t, db, file)
	// Riesportata sopra: un file nuovo, con un numero nuovo.
	scriviCatalogo(t, c+"/nuova", "ritoccata, più pesante")
	ok(t, os.Rename(c+"/nuova", file))

	lette := []Letta{leggiFinta(t, file)}
	note := deve[[]Foto](t)(db.alPostoDi(lette))
	altra := func(i string, id int64) bool { return deve[bool](t)(db.identitaDiUnAltra(i, id)) }
	for _, r := range riprese(note, Finta{}, nil, altra) {
		deve[Foto](t)(db.aggiornaFoto(r.nota.ID, r.letta))
	}
	dopo := registraDb(t, db, lette...)[0].foto
	uguali(t, dopo.ID, prima.ID)
	_, _, trovata := verifica(dopo, Finta{}, nil, func(i string) bool { return altra(i, dopo.ID) })
	uguali(t, trovata, true)
}
