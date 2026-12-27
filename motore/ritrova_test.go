package motore

import (
	"os"
	"path/filepath"
	"slices"
	"testing"
)

// mancantiDi registra i file, che la prova poi toglie di mezzo.
func mancantiDi(t *testing.T, db *Db, file ...string) []Foto {
	t.Helper()
	var foto []Foto
	for _, f := range file {
		foto = append(foto, registraDb(t, db, leggiFinta(t, f))[0].foto)
	}
	return foto
}

type ritrovata struct {
	id   int64
	file string
}

func ritrovate(t *testing.T, trovate []ripresa, base string) []ritrovata {
	t.Helper()
	n := []ritrovata{}
	for _, r := range trovate {
		n = append(n, ritrovata{r.nota.ID, deve[string](t)(filepath.Rel(base, r.letta.Percorso))})
	}
	slices.SortFunc(n, func(a, b ritrovata) int { return int(a.id - b.id) })
	return n
}

func nessunAltra(string, int64) bool { return false }

func TestNellaCartellaIndicataPerIdentitàPoiPerNome(t *testing.T) {
	c := t.TempDir()
	vecchia, nuova := c+"/vecchia", c+"/nuova"
	var tutte []string
	for _, f := range [][2]string{
		{"a.jpg", "la prima"},
		{"b.jpg", "la seconda, copiata"},
		{"c.jpg", "la terza"},
		{"d.jpg", "scatto 2026-09-14T10:00:00\nprima"},
		{"e.jpg", "mai più vista"},
	} {
		scriviCatalogo(t, vecchia+"/"+f[0], f[1])
		tutte = append(tutte, vecchia+"/"+f[0])
	}
	mancanti := mancantiDi(t, dbInMemoria(t), tutte...)

	// a: spostata e rinominata (stesso file). b: copiata (stesso nome e peso). c: c'è solo un
	// omonimo qualunque. d: riesportata (stesso nome e scatto). e: niente.
	ok(t, os.MkdirAll(nuova+"/dentro", 0o755))
	ok(t, os.Rename(tutte[0], nuova+"/dentro/rinominata.jpg"))
	scriviCatalogo(t, nuova+"/B.JPG", "la seconda, copiata")
	scriviCatalogo(t, nuova+"/c.jpg", "un'altra c, di un altro peso")
	scriviCatalogo(t, nuova+"/d.jpg", "scatto 2026-09-14T10:00:00\nritoccata e più pesante")
	scriviCatalogo(t, nuova+"/e.mov", "mai più vista")

	trovate := ritrova(nuova, mancanti, Finta{}, nessunAltra)
	uguali(t, ritrovate(t, trovate, nuova), []ritrovata{{1, "dentro/rinominata.jpg"}, {2, "B.JPG"}, {4, "d.jpg"}})
	uguali(t, len(mancanti)-len(trovate), 2) // restano c ed e
}

func TestLaFotoIndicataValeELeAltreSiCercanoAccanto(t *testing.T) {
	c := cartellaCatalogo(t, "vecchia/a.jpg", "vecchia/b.jpg")
	mancanti := mancantiDi(t, dbInMemoria(t), c+"/vecchia/a.jpg", c+"/vecchia/b.jpg")
	// a ritoccata (peso diverso, senza scatto): vale solo perché è quella indicata.
	scriviCatalogo(t, c+"/nuova/a.jpg", "un peso tutto diverso da prima")
	scriviCatalogo(t, c+"/nuova/b.jpg", "vecchia/b.jpg")
	trovate := ritrova(c+"/nuova/a.jpg", mancanti, Finta{}, nessunAltra)
	uguali(t, ritrovate(t, trovate, c+"/nuova"), []ritrovata{{1, "a.jpg"}, {2, "b.jpg"}})
}

func TestOmonimeOgnunaLaSuaEMaiIlFileDiUnAltraFoto(t *testing.T) {
	c := t.TempDir()
	scriviCatalogo(t, c+"/x/1/a.jpg", "corta")
	scriviCatalogo(t, c+"/x/2/a.jpg", "molto più lunga")
	mancanti := mancantiDi(t, dbInMemoria(t), c+"/x/1/a.jpg", c+"/x/2/a.jpg")
	scriviCatalogo(t, c+"/y/uno/a.jpg", "corta")
	scriviCatalogo(t, c+"/y/due/a.jpg", "molto più lunga")
	trovate := ritrova(c+"/y", mancanti, Finta{}, nessunAltra)
	uguali(t, ritrovate(t, trovate, c+"/y"), []ritrovata{{1, "uno/a.jpg"}, {2, "due/a.jpg"}})
	// Indicata una delle due: con due omonime mancanti decide comunque il peso.
	trovate = ritrova(c+"/y/due/a.jpg", mancanti, Finta{}, nessunAltra)
	uguali(t, ritrovate(t, trovate, c+"/y"), []ritrovata{{2, "due/a.jpg"}})
	// Se quei file sono già altre foto, restano mancanti.
	uguali(t, len(ritrova(c+"/y", mancanti, Finta{}, func(string, int64) bool { return true })), 0)
}

func TestStessoNomeEStessoPesoValeLaDataPoiLaCartella(t *testing.T) {
	c := t.TempDir()
	scriviAl := func(file, dentro string, secondi int64) {
		scriviCatalogo(t, c+"/"+file, dentro)
		dataAl(t, c+"/"+file, secondi)
	}
	scriviAl("v/rullo1/scan.tif", "rullo uno", 1_000)
	scriviAl("v/rullo2/scan.tif", "rullo due", 2_000)
	mancanti := mancantiDi(t, dbInMemoria(t), c+"/v/rullo2/scan.tif", c+"/v/rullo1/scan.tif")
	cerca := func(dove string, chi []Foto) []ritrovata {
		return ritrovate(t, ritrova(c+"/"+dove, chi, Finta{}, nessunAltra), c+"/"+dove)
	}

	// La data è la stessa anche se le cartelle hanno cambiato nome.
	scriviAl("date/a/scan.tif", "rullo uno", 1_000)
	scriviAl("date/b/scan.tif", "rullo due", 2_000)
	uguali(t, cerca("date", mancanti[:1]), []ritrovata{{1, "b/scan.tif"}})
	uguali(t, cerca("date", mancanti), []ritrovata{{1, "b/scan.tif"}, {2, "a/scan.tif"}})
	// C'è solo il file della seconda, anche se si cerca prima l'altra.
	scriviAl("solo/scan.tif", "rullo uno", 1_000)
	uguali(t, cerca("solo", mancanti), []ritrovata{{2, "scan.tif"}})
	// Date perse: decide la cartella di prima.
	scriviAl("cartelle/rullo1/scan.tif", "rullo uno", 9_000)
	scriviAl("cartelle/rullo2/scan.tif", "rullo due", 9_000)
	uguali(t, cerca("cartelle", mancanti[:1]), []ritrovata{{1, "rullo2/scan.tif"}})
	// Né data né cartella: meglio mancante che un'altra foto.
	scriviAl("boh/x/scan.tif", "rullo uno", 9_000)
	scriviAl("boh/y/scan.tif", "rullo due", 9_000)
	uguali(t, cerca("boh", mancanti[:1]), []ritrovata{})
	// Copie uguali, con la data: va bene la meno annidata.
	scriviAl("copie/scan.tif", "rullo due", 2_000)
	scriviAl("copie/altre/scan.tif", "rullo due", 2_000)
	uguali(t, cerca("copie", mancanti[:1]), []ritrovata{{1, "scan.tif"}})
}

func TestLaStessaCartellaBatteUnaCheFinisceAlloStessoModo(t *testing.T) {
	prima := "/Foto/mare/a.jpg"
	uguali(t, []int{
		inComune("/Foto/mare/b.jpg", &prima),
		inComune("/Copie/Foto/mare/b.jpg", &prima),
		inComune("/Altro/b.jpg", &prima),
		inComune("/Foto/mare/b.jpg", nil),
	}, []int{3, 2, 0, 0})
}
