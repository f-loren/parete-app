package motore

import (
	"bytes"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"syscall"
	"testing"
	"time"
	"unicode/utf8"
)

// terreno è una cartella nuova con dentro foto/ e uscita/.
func terreno(t *testing.T) string {
	t.Helper()
	c := t.TempDir()
	for _, d := range []string{"foto", "uscita"} {
		if err := os.Mkdir(filepath.Join(c, d), 0o777); err != nil {
			t.Fatal(err)
		}
	}
	return c
}

func scriviFile(t *testing.T, percorso, testo string) {
	t.Helper()
	if err := os.WriteFile(percorso, []byte(testo), 0o666); err != nil {
		t.Fatal(err)
	}
}

func originaliIn(t *testing.T, c string, nomi ...string) []string {
	t.Helper()
	var tutti []string
	for _, n := range nomi {
		p := filepath.Join(c, "foto", n)
		scriviFile(t, p, "byte di "+n)
		tutti = append(tutti, p)
	}
	return tutti
}

func serieDi(nome string, originali []string) serie {
	return serie{nome: nome, originali: originali}
}

func miniaturaFinta(string) ([]byte, error) { return jpegFinto(4, 3, 3), nil }

func maiMiniatura(string) ([]byte, error) { panic("nessuna miniatura senza provini") }

func sempre(int) bool { return true }

func esportaCopie(base string, s serie) (string, []Fallito) {
	return esporta(base, s, Copia, miniaturaFinta, sempre)
}

func riuscita(t *testing.T) func(string, []Fallito) string {
	return func(cartella string, falliti []Fallito) string {
		t.Helper()
		if falliti != nil {
			t.Fatal(falliti)
		}
		return cartella
	}
}

// dentroDi dà i nomi dentro una cartella, anche quelli nascosti, in ordine.
func dentroDi(t *testing.T, c string) []string {
	t.Helper()
	voci, err := os.ReadDir(c)
	if err != nil {
		t.Fatal(err)
	}
	nomi := []string{}
	for _, v := range voci {
		nomi = append(nomi, v.Name())
	}
	return nomi
}

func nomi(t *testing.T, avuti []string, voluti ...string) {
	t.Helper()
	if !slices.Equal(avuti, voluti) {
		t.Fatalf("%q invece di %q", avuti, voluti)
	}
}

func contenuto(t *testing.T, percorso string) string {
	t.Helper()
	b, err := os.ReadFile(percorso)
	if err != nil {
		t.Fatal(err)
	}
	return string(b)
}

func TestNomiPuliti(t *testing.T) {
	for _, caso := range [][2]string{
		{"mare", "mare"},
		{"  Gita  al Mare ", "gita-al-mare"},
		{"a/b:c", "abc"},
		{"..", "serie"},
		{".nascosto", "nascosto"},
		{"../../etc", "etc"},
		{" /: ", "serie"},
		{"", "serie"},
		{"a\x00b\tc\nd", "ab-c-d"},
		{"Citta\u0300", "citt\u00e0"},
		// Gli stessi di test/ui/riquadri.test.js: la pagina mostra questi nomi in anteprima.
		{"Fanzine, pagine centrali", "fanzine,-pagine-centrali"},
		{"Citta\u0300 / NOTTE: 1", "città-notte-1"},
		{"a\u0085b\ufeffc\u00a0d\x07e", "a-b\ufeffc-de"},
		{"İ ΟΔΟΣ", "i\u0307-οδος"},
	} {
		if p := nomePulito(caso[0]); p != caso[1] {
			t.Errorf("%q: %q invece di %q", caso[0], p, caso[1])
		}
	}
	lungo := nomePulito(strings.Repeat("è", 300))
	atteso(t, len(lungo), 200)
	euro := nomePulito(strings.Repeat("€", 300))
	atteso(t, len(euro), 198)
	atteso(t, utf8.ValidString(euro), true)
}

func TestUnNomeLunghissimoSiScriveDavvero(t *testing.T) {
	c := terreno(t)
	s := serieDi(strings.Repeat("è", 400), originaliIn(t, c, "a.jpeg"))
	data := "22/12/2026"
	s.provini = &data
	base := filepath.Join(c, "uscita")
	fatta := riuscita(t)(esportaCopie(base, s))
	atteso(t, len(dentroDi(t, fatta)), 2)
	seconda := riuscita(t)(esportaCopie(base, s))
	atteso(t, strings.HasSuffix(seconda, " 2"), true)
}

func TestCifreSecondoIlTotale(t *testing.T) {
	atteso(t, numero(0, 1), "01")
	atteso(t, numero(98, 99), "99")
	atteso(t, numero(0, 100), "001")
	atteso(t, numero(998, 999), "999")
	atteso(t, numero(0, 1000), "0001")
	atteso(t, numero(999, 1000), "1000")
}

func TestMilleFotoConLaStessaRipetutaHannoQuattroCifre(t *testing.T) {
	c := terreno(t)
	foto := slices.Repeat(originaliIn(t, c, "a.jpg"), 1000)
	var passi, attesi []int
	for i := 0; i <= 1000; i++ {
		attesi = append(attesi, i)
	}
	fatta := riuscita(t)(esporta(filepath.Join(c, "uscita"), serieDi("mare", foto), Copia, maiMiniatura,
		func(i int) bool { passi = append(passi, i); return true }))
	n := dentroDi(t, fatta)
	atteso(t, len(n), 1000)
	atteso(t, n[0], "mare-0001.jpg")
	atteso(t, n[999], "mare-1000.jpg")
	atteso(t, slices.Equal(passi, attesi), true)
}

func TestCopiaIdenticaConEstensioneEOriginaleIntatto(t *testing.T) {
	c := terreno(t)
	foto := originaliIn(t, c, "DSC_1.TIF", "DSC_2.heic")
	prima := time.Unix(1_000_000, 0)
	for _, f := range foto {
		if err := os.Chtimes(f, prima, prima); err != nil {
			t.Fatal(err)
		}
	}
	// La seconda volta la stessa foto, di sola lettura, due volte nella serie.
	if err := os.Chmod(foto[1], 0o444); err != nil {
		t.Fatal(err)
	}
	serieTre := []string{foto[0], foto[1], foto[1]}
	base := filepath.Join(c, "uscita")
	fatta := riuscita(t)(esportaCopie(base, serieDi("Mare", serieTre)))
	atteso(t, fatta, filepath.Join(base, "mare"))
	nomi(t, dentroDi(t, fatta), "mare-01.TIF", "mare-02.heic", "mare-03.heic")
	for i, esce := range dentroDi(t, fatta) {
		da := serieTre[i]
		atteso(t, contenuto(t, filepath.Join(fatta, esce)), contenuto(t, da))
		info, err := os.Stat(da)
		if err != nil {
			t.Fatal(err)
		}
		atteso(t, info.ModTime().Equal(prima), true)
		copia, err := os.Stat(filepath.Join(fatta, esce))
		if err != nil {
			t.Fatal(err)
		}
		atteso(t, copia.Mode().Perm(), info.Mode().Perm())
	}
	nomi(t, dentroDi(t, base), "mare") // niente temporanee
}

// Solo Go: Copia non va mai sopra un file che c'è.
func TestCopiaNonSovrascrive(t *testing.T) {
	c := terreno(t)
	foto := originaliIn(t, c, "a.jpg", "b.jpg")
	atteso(t, errors.Is(Copia(foto[0], foto[1]), fs.ErrExist), true)
	atteso(t, contenuto(t, foto[1]), "byte di b.jpg")
}

func TestMaiSovrascrivereMareMare2Mare3(t *testing.T) {
	c := terreno(t)
	foto := originaliIn(t, c, "a.jpg")
	base := filepath.Join(c, "uscita")
	for _, attesa := range []string{"mare", "mare 2", "mare 3"} {
		fatta := riuscita(t)(esportaCopie(base, serieDi("mare", foto)))
		atteso(t, fatta, filepath.Join(base, attesa))
		nomi(t, dentroDi(t, fatta), "mare-01.jpg")
	}
	nomi(t, dentroDi(t, base), "mare", "mare 2", "mare 3")
}

func TestUnNomePresoConMaiuscoleOScompostoODaUnFileNonSiUsa(t *testing.T) {
	c := terreno(t)
	foto := originaliIn(t, c, "a.jpg")
	base := filepath.Join(c, "uscita")
	// «città» come la può tenere il Mac (scomposta) e con la maiuscola.
	if err := os.Mkdir(filepath.Join(base, "Citta\u0300"), 0o777); err != nil {
		t.Fatal(err)
	}
	scriviFile(t, filepath.Join(base, "mare"), "un file")
	fatta := riuscita(t)(esportaCopie(base, serieDi("città", foto)))
	atteso(t, fatta, filepath.Join(base, "città 2"))
	fatta = riuscita(t)(esportaCopie(base, serieDi("mare", foto)))
	atteso(t, fatta, filepath.Join(base, "mare 2"))
	atteso(t, contenuto(t, filepath.Join(base, "mare")), "un file")
}

func TestUnaMareVuotaCreataDaAltriMentreSiLavoraRestaComÈ(t *testing.T) {
	c := terreno(t)
	foto := originaliIn(t, c, "a.jpg")
	base := filepath.Join(c, "uscita")
	fatta := riuscita(t)(esporta(base, serieDi("mare", foto), func(da, a string) error {
		if err := os.Mkdir(filepath.Join(base, "mare"), 0o777); err != nil {
			return err
		}
		return Copia(da, a)
	}, maiMiniatura, sempre))
	atteso(t, fatta, filepath.Join(base, "mare 2"))
	nomi(t, dentroDi(t, filepath.Join(base, "mare")))
}

func TestFraPrenotazioneERinominaAltriScrivono(t *testing.T) {
	c := terreno(t)
	base := filepath.Join(c, "uscita")
	lavoro := filepath.Join(base, ".parete-x")
	if err := os.Mkdir(lavoro, 0o777); err != nil {
		t.Fatal(err)
	}
	scriviFile(t, filepath.Join(lavoro, "mare-01.jpg"), "mia")
	volte := 0
	fatta, err := posa(lavoro, base, "mare", func(prenotata string) {
		volte++
		switch volte {
		case 1: // Un file dentro la cartella prenotata.
			scriviFile(t, filepath.Join(prenotata, "loro"), "loro")
		case 2: // Un file al posto della cartella prenotata.
			if err := syscall.Rmdir(prenotata); err != nil {
				t.Fatal(err)
			}
			scriviFile(t, prenotata, "file loro")
		}
	})
	if err != nil {
		t.Fatal(err)
	}
	atteso(t, volte, 3)
	atteso(t, fatta, filepath.Join(base, "mare 3"))
	nomi(t, dentroDi(t, fatta), "mare-01.jpg")
	nomi(t, dentroDi(t, filepath.Join(base, "mare")), "loro")
	atteso(t, contenuto(t, filepath.Join(base, "mare 2")), "file loro")
}

func TestUnErroreAMetàNonLasciaNienteEDiceTuttiINomi(t *testing.T) {
	c := terreno(t)
	base := filepath.Join(c, "uscita")
	s := serieDi("mare", originaliIn(t, c, "a.jpg", "b.jpg", "c.jpg", "d.jpg"))
	data := "22/12/2026"
	s.provini = &data
	_, falliti := esporta(base, s, func(da, a string) error {
		if nome(da) == "b.jpg" {
			return fs.ErrPermission
		}
		return Copia(da, a)
	}, func(da string) ([]byte, error) {
		if nome(da) == "d.jpg" {
			return nil, Errore("l'immagine non si legge")
		}
		return jpegFinto(4, 3, 3), nil
	}, sempre)
	atteso(t, fmt.Sprint(falliti), fmt.Sprint([]Fallito{
		{"b.jpg", "manca il permesso"}, {"d.jpg", "l'immagine non si legge"},
	}))
	nomi(t, dentroDi(t, base))
}

func TestADiscoPienoNonSiLavoranoLeAltre(t *testing.T) {
	c := terreno(t)
	base := filepath.Join(c, "uscita")
	lavorate := 0
	_, falliti := esporta(base, serieDi("mare", originaliIn(t, c, "a.jpg", "b.jpg", "c.jpg")),
		func(string, string) error { lavorate++; return syscall.ENOSPC }, maiMiniatura, sempre)
	atteso(t, lavorate, 1)
	atteso(t, len(falliti), 1)
	atteso(t, falliti[0].Motivo, "il disco è pieno")
	nomi(t, dentroDi(t, base))
}

func TestColJpegLaMiniaturaSiFaDalFileAppenaScritto(t *testing.T) {
	c := terreno(t)
	s := serieDi("mare", originaliIn(t, c, "a.tif"))
	s.jpeg = true
	data := "22/12/2026"
	s.provini = &data
	var lette []string
	riuscita(t)(esporta(filepath.Join(c, "uscita"), s, Copia, func(da string) ([]byte, error) {
		lette = append(lette, nome(da))
		return jpegFinto(4, 3, 3), nil
	}, sempre))
	nomi(t, lette, "mare-01.jpg")
}

func TestFermataAMetàNonLasciaNiente(t *testing.T) {
	c := terreno(t)
	foto := originaliIn(t, c, "a.jpg", "b.jpg")
	base := filepath.Join(c, "uscita")
	// Prima del secondo file, e dopo l'ultimo ma prima della rinomina.
	for _, fermaA := range []int{1, 2} {
		_, falliti := esporta(base, serieDi("mare", foto), Copia, maiMiniatura,
			func(i int) bool { return i < fermaA })
		atteso(t, fmt.Sprint(falliti), fmt.Sprint([]Fallito{{"", "esportazione interrotta"}}))
		nomi(t, dentroDi(t, base))
	}
}

// Solo Go: la temporanea sparisce anche se chi fa i file va in panic.
func TestColPanicNonRestaLaTemporanea(t *testing.T) {
	c := terreno(t)
	base := filepath.Join(c, "uscita")
	func() {
		defer func() { atteso(t, recover() != nil, true) }()
		esporta(base, serieDi("mare", originaliIn(t, c, "a.jpg")),
			func(string, string) error { panic("rotto") }, maiMiniatura, sempre)
	}()
	nomi(t, dentroDi(t, base))
}

func TestTuttiUnaCartellaDellaPareteConDentroUnaPerRiquadroEIVuotiNo(t *testing.T) {
	c := terreno(t)
	foto := originaliIn(t, c, "a.jpg", "b.jpg", "c.tif")
	base := filepath.Join(c, "uscita")
	tre := []serie{serieDi("mare", foto[:2]), serieDi("forse", nil), serieDi("Notte", foto[2:])}
	data := "23/12/2026"
	for i := range tre {
		tre[i].provini = &data
	}
	var passi []int
	for _, attesa := range []string{"uscita-al-mare", "uscita-al-mare 2"} {
		passi = nil
		fatta := riuscita(t)(esportaTutti(base, "Uscita al mare", tre, Copia, miniaturaFinta,
			func(i int) bool { passi = append(passi, i); return true }))
		atteso(t, fatta, filepath.Join(base, attesa))
		nomi(t, dentroDi(t, fatta), "mare", "notte")
		nomi(t, dentroDi(t, filepath.Join(fatta, "mare")), "mare-01.jpg", "mare-02.jpg", "mare-provini.pdf")
		nomi(t, dentroDi(t, filepath.Join(fatta, "notte")), "notte-01.tif", "notte-provini.pdf")
	}
	atteso(t, slices.Equal(passi, []int{0, 1, 2, 3}), true) // l'avanzamento conta tutte le foto
	nomi(t, dentroDi(t, base), "uscita-al-mare", "uscita-al-mare 2")
}

func TestTuttiDueNomiUgualiUnaVoltaPuliti(t *testing.T) {
	c := terreno(t)
	foto := originaliIn(t, c, "a.jpg", "b.jpg")
	base := filepath.Join(c, "uscita")
	due := []serie{serieDi("Città", foto[:1]), serieDi(" citta\u0300 ", foto[1:])}
	fatta := riuscita(t)(esportaTutti(base, " /: ", due, Copia, maiMiniatura, sempre))
	atteso(t, fatta, filepath.Join(base, "serie"))
	nomi(t, dentroDi(t, fatta), "città", "città 2")
	// Il file si chiama come il riquadro, non come la cartella.
	nomi(t, dentroDi(t, filepath.Join(fatta, "città 2")), "città-01.jpg")
	atteso(t, contenuto(t, filepath.Join(fatta, "città 2", "città-01.jpg")), "byte di b.jpg")
}

func TestTuttiUnFileFallitoNonLasciaNienteEDiceIlRiquadro(t *testing.T) {
	c := terreno(t)
	foto := originaliIn(t, c, "a.jpg", "b.jpg", "c.jpg")
	base := filepath.Join(c, "uscita")
	due := []serie{serieDi("mare", foto[:2]), serieDi("Notte", foto[2:])}
	lavorate := 0
	_, falliti := esportaTutti(base, "gita", due, func(da, a string) error {
		lavorate++
		switch nome(da) {
		case "b.jpg":
			return fs.ErrPermission
		case "c.jpg":
			return Errore("l'immagine non si legge")
		}
		return Copia(da, a)
	}, maiMiniatura, sempre)
	atteso(t, lavorate, 3) // si provano anche le altre
	var detti []string
	for _, f := range falliti {
		detti = append(detti, f.Nome)
	}
	nomi(t, detti, "b.jpg, in «mare»", "c.jpg, in «Notte»")
	nomi(t, dentroDi(t, base))
}

func TestTuttiADiscoPienoCiSiFermaAncheNegliAltriRiquadri(t *testing.T) {
	c := terreno(t)
	foto := originaliIn(t, c, "a.jpg", "b.jpg")
	base := filepath.Join(c, "uscita")
	due := []serie{serieDi("mare", foto[:1]), serieDi("notte", foto[1:])}
	lavorate := 0
	_, falliti := esportaTutti(base, "gita", due,
		func(string, string) error { lavorate++; return syscall.ENOSPC }, maiMiniatura, sempre)
	atteso(t, lavorate, 1)
	atteso(t, len(falliti), 1)
	nomi(t, dentroDi(t, base))
}

func TestTuttiFermataAMetàOSenzaFotoNonLasciaNiente(t *testing.T) {
	c := terreno(t)
	foto := originaliIn(t, c, "a.jpg", "b.jpg")
	base := filepath.Join(c, "uscita")
	due := []serie{serieDi("mare", foto[:1]), serieDi("notte", foto[1:])}
	// Fra un riquadro e l'altro, e dopo l'ultimo ma prima della rinomina.
	for _, fermaA := range []int{1, 2} {
		_, falliti := esportaTutti(base, "gita", due, Copia, maiMiniatura,
			func(i int) bool { return i < fermaA })
		atteso(t, len(falliti), 1)
		nomi(t, dentroDi(t, base))
	}
	_, falliti := esportaTutti(base, "gita", []serie{serieDi("mare", nil)}, Copia, maiMiniatura, sempre)
	atteso(t, len(falliti), 1)
	atteso(t, falliti[0].Motivo, "non ci sono foto")
	nomi(t, dentroDi(t, base))
}

func TestSenzaPermessoOSenzaLaCartellaSiDiceENonSiScrive(t *testing.T) {
	c := terreno(t)
	foto := originaliIn(t, c, "a.jpg")
	_, falliti := esportaCopie(filepath.Join(c, "non-c-è"), serieDi("mare", foto))
	atteso(t, falliti[0].Motivo, "non c'è più")
	base := filepath.Join(c, "uscita")
	if err := os.Chmod(base, 0o555); err != nil {
		t.Fatal(err)
	}
	defer os.Chmod(base, 0o755)
	// Da amministratore i permessi non fermano: la prova non dice nulla.
	if os.WriteFile(filepath.Join(base, "x"), nil, 0o666) == nil {
		t.Log("da root: il caso senza permesso si salta")
		return
	}
	_, falliti = esportaCopie(base, serieDi("mare", foto))
	atteso(t, falliti[0].Nome, "uscita")
	atteso(t, falliti[0].Motivo, "manca il permesso")
	nomi(t, dentroDi(t, base))
}

// Solo Go: i testi dei guasti di sistema, anche quelli che qui non si provocano, e mai un percorso.
func TestIMotiviNonPortanoPercorsi(t *testing.T) {
	percorso := func(err error) error { return &fs.PathError{Op: "open", Path: "/Users/x/segreta", Err: err} }
	for err, motivo := range map[error]string{
		percorso(syscall.ENOENT): "non c'è più",
		percorso(syscall.EACCES): "manca il permesso",
		percorso(syscall.EPERM):  "manca il permesso",
		percorso(syscall.ENOSPC): "il disco è pieno",
		percorso(syscall.EROFS):  "il disco è in sola lettura",
		percorso(syscall.EISDIR): "is a directory",
		&os.LinkError{Op: "rename", Old: "/a/segreta", New: "/b/segreta", Err: syscall.EXDEV}: syscall.EXDEV.Error(),
		os.NewSyscallError("fsync", syscall.EIO):                                              syscall.EIO.Error(),
	} {
		atteso(t, nuovoFallito("a", err).Motivo, motivo)
	}
}

func TestMancantiUnaVoltaSola(t *testing.T) {
	c := terreno(t)
	foto := originaliIn(t, c, "a.jpg")
	sparita := daCopiare{"b.jpg", filepath.Join(c, "foto", "b.jpg")}
	originali := []daCopiare{
		{"a.jpg", foto[0]},
		sparita,
		sparita,
		{"foto 7", ""},
		{"cartella", filepath.Join(c, "foto")},
		{"b.jpg", filepath.Join(c, "altra scheda", "b.jpg")},
	}
	nomi(t, mancanti([]int64{1, 2, 2, 7, 4, 5}, originali), "b.jpg", "foto 7", "cartella", "b.jpg")
}

func TestIlPdfDi21FotoConNomiAccentatiAncheScomposti(t *testing.T) {
	c := terreno(t)
	foto := slices.Repeat(originaliIn(t, c, "Citta\u0300 e\u0300.jpg"), 21)
	base := filepath.Join(c, "uscita")
	s := serieDi("Perché", foto)
	data := "22/12/2026"
	s.provini = &data
	fatta := riuscita(t)(esportaCopie(base, s))
	atteso(t, fatta, filepath.Join(base, "perché"))
	pdf := []byte(contenuto(t, filepath.Join(fatta, "perché-provini.pdf")))
	// Il testo nel PDF è WinAnsi: intero in chiaro, o in esadecimale se ha byte alti.
	for _, testo := range []string{"Perch\xe9", "21 \xb7 Citt\xe0 \xe8.jpg", "2 / 2"} {
		if !bytes.Contains(pdf, []byte(testo)) && !bytes.Contains(pdf, fmt.Appendf(nil, "<%X>", testo)) {
			t.Errorf("manca %q", testo)
		}
	}
}

func TestSenzaFotoNonNasceUnaCartellaVuota(t *testing.T) {
	c := terreno(t)
	base := filepath.Join(c, "uscita")
	_, falliti := esportaCopie(base, serieDi("mare", nil))
	atteso(t, len(falliti), 1)
	nomi(t, dentroDi(t, base))
}
