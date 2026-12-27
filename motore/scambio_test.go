// Il file `.parete`: andata, ritorno, ciò che si rifiuta e le trappole di Go. In fondo lo scambio coi
// file della 0.2.1.

package motore

import (
	"archive/zip"
	"encoding/binary"
	"encoding/json"
	"errors"
	"hash/crc32"
	"io"
	"io/fs"
	"maps"
	"math"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"syscall"
	"testing"
)

// jpegDi è l'inizio di un JPEG con quelle misure, quanto basta per leggerle.
func jpegDi(w, h uint16) []byte {
	d := []byte{0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2, 0xff, 0xc0, 0, 11, 8}
	d = binary.BigEndian.AppendUint16(binary.BigEndian.AppendUint16(d, h), w)
	return append(d, 1, 1, 0x11, 0, 0xff, 0xd9)
}

func lettaScambio(identita string) Letta {
	scatto := "2026-09-14T16:05:00"
	return Letta{Identita: identita, Percorso: "/Volumes/Foto/" + identita + ".jpg", Segnalibro: []byte{0, 1, 2, 255},
		Larghezza: 6000, Altezza: 4000, Modificata: 1000, Dimensione: 10, Scatto: &scatto}
}

// salvaStampe: un salvataggio nella versione di qui, perché `salva` non ne accetta altre.
func salvaStampe(t *testing.T, db *Db, id int64, stampe string) {
	t.Helper()
	ok(t, db.salva(id, `{"versione":`+strconv.Itoa(versione)+`,"riquadri":[],"stampe":[`+stampe+`]}`))
}

func scriviCopie(t *testing.T, cartella, chiave string, dati []byte) {
	t.Helper()
	for _, taglia := range GenerePiccole.taglie() {
		scriviCatalogo(t, filepath.Join(cartella, nomeCopia(chiave, taglia)), string(dati))
	}
}

// pareteMare: una parete «mare» con le foto «a» e «b», le loro copie e tre stampe.
func pareteMare(t *testing.T, c string) (*Db, int64) {
	t.Helper()
	db := dbInMemoria(t)
	foto := registraDb(t, db, lettaScambio("a"), lettaScambio("b"))
	settimo := int64(7)
	deve[Foto](t)(db.segnaParole(1, &settimo, []string{"mare"}))
	for _, r := range foto {
		scriviCopie(t, filepath.Join(c, "miniature"), r.foto.chiave(), jpegDi(400, 267))
	}
	id := nuovaParete(t, db).ID
	ok(t, db.rinomina(id, "mare"))
	salvaStampe(t, db, id, `{"id":1,"foto":2,"x":1.5,"etichetta":1},{"id":2,"foto":1},{"id":3,"foto":2}`)
	return db, id
}

func raccoltaDi(t *testing.T, db *Db, id int64) *raccolta {
	t.Helper()
	return deve[*raccolta](t)(raccogli(db, id))
}

func esportata(t *testing.T, db *Db, id int64, c string) string {
	t.Helper()
	dove := filepath.Join(c, "mare.parete")
	uguali(t, deve[int](t)(scrivi(raccoltaDi(t, db, id), filepath.Join(c, "miniature"), dove)), 0)
	return dove
}

// quella è la scelta di «Sostituisci» su una parete precisa.
func quella(id int64) func(interroga, string) (*int64, error) {
	return func(interroga, string) (*int64, error) { return &id, nil }
}

// entraFile è il giro di chi importa: la parete, poi le copie. `manca` dice se le foto già note qui
// non ci sono.
func entraFile(t *testing.T, db *Db, file, miniature string, alPostoDi func(interroga, string) (*int64, error), manca bool) (int64, int, error) {
	t.Helper()
	p, err := leggi(file)
	if err != nil {
		return 0, 0, err
	}
	mancanti := map[int64]bool{}
	if manca {
		for _, f := range deve[[]Foto](t)(db.giaNote(p.foto)) {
			mancanti[f.ID] = true
		}
	}
	fatta, err := p.entra(db, alPostoDi, mancanti)
	if err != nil {
		return 0, 0, err
	}
	return fatta.id, posaCopie(p, fatta, miniature), nil
}

func dentro(t *testing.T, db *Db, file, miniature string) int64 {
	t.Helper()
	id, _, err := entraFile(t, db, file, miniature, nil, false)
	ok(t, err)
	return id
}

func diQualiFoto(t *testing.T, db *Db, id int64) []int64 {
	t.Helper()
	parete := deve[map[string]any](t)(db.apri(id))
	var numeri []int64
	for _, s := range parete["stampe"].([]any) {
		numeri = append(numeri, *intero(s.(map[string]any)["foto"]))
	}
	return numeri
}

func leggiCopia(cartella, chiave string, taglia Taglia) []byte {
	dati, err := os.ReadFile(filepath.Join(cartella, nomeCopia(chiave, taglia)))
	if err != nil {
		return nil
	}
	return dati
}

func quantiFile(t *testing.T, cartella string) int {
	t.Helper()
	return len(deve[[]fs.DirEntry](t)(os.ReadDir(cartella)))
}

func TestEsportataEReimportataELaStessaConLeFotoRimappate(t *testing.T) {
	c := t.TempDir()
	diQua, id := pareteMare(t, c)
	file := esportata(t, diQua, id, c)
	// Di là c'è già una foto: i numeri cambiano.
	diLa := dbInMemoria(t)
	registraDb(t, diLa, lettaScambio("z"))
	miniature := filepath.Join(c, "di-la")
	uguali(t, deve[*pacco](t)(leggi(file)).nome, "mare")
	nuovo, mancate, err := entraFile(t, diLa, file, miniature, nil, false)
	ok(t, err)
	uguali(t, mancate, 0)

	// Nel file le foto vanno in ordine di stampa: prima b, poi a.
	uguali(t, diQualiFoto(t, diLa, nuovo), []int64{2, 3, 2})
	attesa := deve[map[string]any](t)(diQua.apri(id))
	for i, foto := range []string{"2", "3", "2"} {
		attesa["stampe"].([]any)[i].(map[string]any)["foto"] = json.Number(foto)
	}
	uguali(t, deve[map[string]any](t)(diLa.apri(nuovo)), attesa)
	a := fotoDi(t, diLa, 3)
	uguali(t, []any{a.Identita, *a.Percorso, a.Segnalibro, a.Parole, a.Xmp},
		[]any{"a", "/Volumes/Foto/a.jpg", []byte{0, 1, 2, 255}, []string{"mare"}, (*int64)(nil)})
	for _, id := range []int64{2, 3} {
		chiave := fotoDi(t, diLa, id).chiave()
		for _, taglia := range GenerePiccole.taglie() {
			uguali(t, leggiCopia(miniature, chiave, taglia), jpegDi(400, 267))
		}
	}
	uguali(t, quantiFile(t, miniature), 4)
}

func TestUnaPareteCheCeGiaSiSostituisceOSiTieneInDue(t *testing.T) {
	c := t.TempDir()
	db, id := pareteMare(t, c)
	file := esportata(t, db, id, c)
	miniature := filepath.Join(c, "miniature")
	uguali(t, deve[*int64](t)(conNome(db.sql, "mare")), &id)
	uguali(t, deve[*int64](t)(conNome(db.sql, "Mare")), (*int64)(nil))
	era := deve[map[string]any](t)(db.apri(id))

	uguali(t, deve[*int64](t)(db.solaConNome("mare")), &id)
	uguali(t, deve[*int64](t)(db.solaConNome("Mare")), (*int64)(nil))

	due := dentro(t, db, file, miniature)
	uguali(t, due != id, true)
	omonima := nuovaParete(t, db).ID
	ok(t, db.rinomina(omonima, "mare"))
	uguali(t, deve[*int64](t)(db.solaConNome("mare")), (*int64)(nil))
	ok(t, db.elimina(omonima))
	uguali(t, deve[string](t)(db.nome(due)), "mare 2")
	tre := dentro(t, db, file, miniature)
	uguali(t, deve[string](t)(db.nome(tre)), "mare 3")
	// Stesse foto, stessi numeri.
	uguali(t, deve[map[string]any](t)(db.apri(due)), era)

	salvaStampe(t, db, id, "")
	fatta, _, err := entraFile(t, db, file, miniature, quella(id), false)
	ok(t, err)
	uguali(t, fatta, id)
	uguali(t, deve[map[string]any](t)(db.apri(id)), era)
	uguali(t, len(pareti(t, db)), 3)
	// Nessuna foto in più.
	uguali(t, deve[*Foto](t)(db.foto(3)), (*Foto)(nil))
	_, _, err = entraFile(t, db, file, miniature, quella(99), false)
	uguali(t, err, error(nonCe))
}

func TestLeFotoGiaNoteNonCambiano(t *testing.T) {
	c := t.TempDir()
	db, id := pareteMare(t, c)
	file := esportata(t, db, id, c)
	diLa := dbInMemoria(t)
	// Stessa identità in un altro posto, e stesso posto con un'altra identità.
	a, b := lettaScambio("a"), lettaScambio("b-riesportata")
	a.Percorso, b.Percorso = "/Users/x/a.jpg", "/Volumes/Foto/b.jpg"
	registraDb(t, diLa, a, b)
	nuovo := dentro(t, diLa, file, filepath.Join(c, "m"))
	uguali(t, diQualiFoto(t, diLa, nuovo), []int64{2, 1, 2})
	prima := fotoDi(t, diLa, 1)
	uguali(t, []any{*prima.Percorso, prima.Parole}, []any{"/Users/x/a.jpg", []string{}})
	uguali(t, deve[*Foto](t)(diLa.foto(3)), (*Foto)(nil))
}

func TestAlloStessoPercorsoDueFotoRestanoDue(t *testing.T) {
	c := t.TempDir()
	// Due scatti diversi con lo stesso nome sulla stessa scheda, in due momenti.
	scheda := func(identita string, dimensione int64, giorno string) Letta {
		l := lettaScambio(identita)
		l.Percorso, l.Dimensione, l.Scatto = "/Volumes/CARD/DSC_0001.jpg", dimensione, &giorno
		return l
	}
	db := dbInMemoria(t)
	registraDb(t, db, scheda("i:U:1", 10, "lunedì"), scheda("i:U:2", 99, "martedì"))
	id := nuovaParete(t, db).ID
	salvaStampe(t, db, id, `{"id":1,"foto":1},{"id":2,"foto":2}`)
	file := filepath.Join(c, "due.parete")
	deve[int](t)(scrivi(raccoltaDi(t, db, id), filepath.Join(c, "miniature"), file))
	entrataIn := func(diLa *Db) []int64 {
		return diQualiFoto(t, diLa, dentro(t, diLa, file, filepath.Join(c, "m")))
	}
	// In un database vuoto, e di nuovo in quello di partenza.
	uguali(t, entrataIn(dbInMemoria(t)), []int64{1, 2})
	uguali(t, entrataIn(db), []int64{1, 2})
	// Qui c'è una terza foto allo stesso percorso: non è nessuna delle due.
	altra := dbInMemoria(t)
	registraDb(t, altra, scheda("i:V:1", 55, "giovedì"))
	uguali(t, entrataIn(altra), []int64{2, 3})
	// La seconda con un'altra identità si riconosce dalla dimensione, o dalla data di scatto; la
	// prima, per identità, non si fa prendere da un'altra voce.
	for _, caso := range []struct {
		dimensione int64
		giorno     string
	}{{99, "mercoledì"}, {100, "martedì"}} {
		nota := dbInMemoria(t)
		registraDb(t, nota, scheda("i:U:1", 99, "martedì"), scheda("i:V:9", caso.dimensione, caso.giorno))
		uguali(t, entrataIn(nota), []int64{1, 2})
	}
}

func TestLaSecondaImportazioneAggiornaLeFotoCheQuiNonCiSono(t *testing.T) {
	c := t.TempDir()
	mini, id := pareteMare(t, c)
	file := esportata(t, mini, id, c)
	air := dbInMemoria(t)
	m := filepath.Join(c, "air")
	entra := func(file string, manca bool) {
		t.Helper()
		_, _, err := entraFile(t, air, file, m, nil, manca)
		ok(t, err)
	}
	entra(file, false)
	// Sull'altro Mac le righe sono b=1, a=2. Il sidecar di a è già stato letto.
	quinto, nono := int64(5), int64(9)
	deve[Foto](t)(air.segnaParole(2, &quinto, []string{"mare"}))
	prima := fotoDi(t, air, 2)
	copia := func(chiave string) []byte { return leggiCopia(m, chiave, TagliaMiniatura) }
	nuoveCopie := func(dati []byte) {
		t.Helper()
		scriviCopie(t, filepath.Join(c, "miniature"), fotoDi(t, mini, 1).chiave(), dati)
	}

	// Sul mini cambiano parole e copia di a.
	deve[Foto](t)(mini.segnaParole(1, &nono, []string{"estate"}))
	nuoveCopie(jpegDi(200, 133))
	file = esportata(t, mini, id, c)
	// La foto di qui c'è: vale quella.
	entra(file, false)
	ora := fotoDi(t, air, 2)
	uguali(t, []any{ora.Parole, *ora.Xmp}, []any{[]string{"mare"}, int64(5)})
	uguali(t, copia(prima.chiave()), jpegDi(400, 267))
	// Qui non c'è: vale il file.
	entra(file, true)
	dopo := fotoDi(t, air, 2)
	uguali(t, []any{dopo.Parole, dopo.Xmp}, []any{[]string{"estate"}, (*int64)(nil)})
	uguali(t, dopo.Percorso, prima.Percorso)
	uguali(t, copia(dopo.chiave()), jpegDi(200, 133))

	// Una versione nuova dell'originale: la chiave cambia e le copie di prima se ne vanno.
	nuova := lettaScambio("a")
	nuova.Modificata = 2000
	registraDb(t, mini, nuova)
	nuoveCopie(jpegDi(300, 200))
	file = esportata(t, mini, id, c)
	entra(file, true)
	nuovaQui := fotoDi(t, air, 2)
	uguali(t, nuovaQui.Modificata, int64(2000))
	chiave := nuovaQui.chiave()
	uguali(t, copia(chiave), jpegDi(300, 200))
	uguali(t, copia(dopo.chiave()), []byte(nil))
	// Un file senza copie non cambia la versione, o resterebbe un buco al posto della miniatura.
	nuova.Modificata = 3000
	registraDb(t, mini, nuova)
	file = filepath.Join(c, "senza.parete")
	deve[int](t)(scrivi(raccoltaDi(t, mini, id), filepath.Join(c, "niente"), file))
	entra(file, true)
	finale := fotoDi(t, air, 2)
	uguali(t, finale.chiave(), chiave)
	uguali(t, copia(chiave), jpegDi(300, 200))
}

// scritta è una voce di un `.parete` fatto a mano; `cambia` tocca l'intestazione.
type scritta struct {
	nome   string
	dati   []byte
	cambia func(*zip.FileHeader)
}

func aMano(t *testing.T, c string, voci ...scritta) string {
	t.Helper()
	file := filepath.Join(c, "a-mano.parete")
	f := deve[*os.File](t)(os.Create(file))
	defer f.Close()
	z := zip.NewWriter(f)
	for _, v := range voci {
		h := &zip.FileHeader{Name: v.nome, Method: zip.Store, CRC32: crc32.ChecksumIEEE(v.dati),
			CompressedSize64: uint64(len(v.dati)), UncompressedSize64: uint64(len(v.dati))}
		if v.cambia != nil {
			v.cambia(h)
		}
		w := deve[io.Writer](t)(z.CreateRaw(h))
		deve[int](t)(w.Write(v.dati))
	}
	ok(t, z.Close())
	return file
}

const testataAMano = `{"formato":1,"nome":"di fuori","parete":{"versione":2,"riquadri":[],"stampe":[{"id":1,"foto":5},{"id":2,"foto":1},{"id":3,"foto":"1"}]},"foto":[{"id":5,"identita":"x","percorso":"/Volumes/Foto/x.jpg","larghezza":60,"altezza":40,"modificata":1,"dimensione":2,"scatto":null,"fotocamera":null}]}`

// nelJson è la voce parete.json.
func nelJson(testo string) scritta { return scritta{nome: "parete.json", dati: []byte(testo)} }

// cambiata è testataAMano con un valore al posto di quello in `dove` («/parete/stampe/0/foto»).
func cambiata(t *testing.T, dove string, con any) string {
	t.Helper()
	radice := valoreJSON(t, testataAMano)
	passi := strings.Split(dove, "/")[1:]
	qui := radice
	for _, p := range passi[:len(passi)-1] {
		if lista, è := qui.([]any); è {
			qui = lista[deve[int](t)(strconv.Atoi(p))]
		} else {
			qui = qui.(map[string]any)[p]
		}
	}
	ultimo := passi[len(passi)-1]
	if lista, è := qui.([]any); è {
		lista[deve[int](t)(strconv.Atoi(ultimo))] = con
	} else {
		qui.(map[string]any)[ultimo] = con
	}
	return testoJSON(t, radice)
}

func laVoce(t *testing.T) map[string]any {
	t.Helper()
	return valoreJSON(t, testataAMano).(map[string]any)["foto"].([]any)[0].(map[string]any)
}

func rifiutato(t *testing.T, file, caso string) {
	t.Helper()
	if _, err := leggi(file); err != error(nonSiApre) {
		t.Errorf("accettato o errore diverso (%v): %.200s", err, caso)
	}
}

func accettato(t *testing.T, file, caso string) *pacco {
	t.Helper()
	p, err := leggi(file)
	if err != nil {
		t.Errorf("rifiutato (%v): %.200s", err, caso)
	}
	return p
}

func TestUnNumeroDiFotoCheIlFileNonPortaNonIndicaUnaFotoDiQui(t *testing.T) {
	c := t.TempDir()
	db := dbInMemoria(t)
	registraDb(t, db, lettaScambio("mia"))
	id := dentro(t, db, aMano(t, c, nelJson(testataAMano)), filepath.Join(c, "m"))
	uguali(t, fotoDi(t, db, 2).Identita, "x")
	var foto []string
	for _, s := range valoreJSON(t, jsonGrezzo(t, db, id)).(map[string]any)["stampe"].([]any) {
		foto = append(foto, testoJSON(t, s.(map[string]any)["foto"]))
	}
	uguali(t, foto, []string{"2", "0", "0"})
}

func TestCioCheNonTornaSiRifiuta(t *testing.T) {
	c := t.TempDir()
	voce := laVoce(t)
	altra := laVoce(t)
	altra["id"] = 6
	cattivi := []string{
		"non è JSON",
		"[]",
		"{}",
		cambiata(t, "/parete", []any{}),
		cambiata(t, "/parete/versione", 0),
		cambiata(t, "/parete/versione", "1"),
		cambiata(t, "/parete/stampe", map[string]any{}),
		cambiata(t, "/parete/stampe", []any{1}),
		cambiata(t, "/parete/riquadri", nil),
		cambiata(t, "/parete/stampe/0/foto", 1e300),
		cambiata(t, "/parete/stampe/0/id", strings.Repeat("x", testoMassimo+1)),
		cambiata(t, "/foto/0/percorso", "x.jpg"),
		cambiata(t, "/foto/0/percorso", "/Volumes/Foto/../../etc/x.jpg"),
		cambiata(t, "/foto/0/percorso", "/Users/x/.ssh/id_rsa"),
		cambiata(t, "/foto/0/percorso", "/Users/x/a.pdf"),
		cambiata(t, "/foto/0/identita", ""),
		cambiata(t, "/foto/0/larghezza", 0),
		cambiata(t, "/foto/0/altezza", 4_000_000_000),
		cambiata(t, "/foto/0/dimensione", uint64(math.MaxUint64)),
		cambiata(t, "/foto", []any{voce, voce}),
		// Due voci con la stessa identità.
		cambiata(t, "/foto", []any{voce, altra}),
	}
	// Ciò che va rifiutato e che Go, lasciato fare, accetterebbe.
	storto := func(prima, dopo string) string {
		t.Helper()
		if !strings.Contains(testataAMano, prima) {
			t.Fatalf("%s non c'è", prima)
		}
		return strings.Replace(testataAMano, prima, dopo, 1)
	}
	for _, campo := range []string{`"formato":1`, `"nome":"di fuori"`, `"id":5`, `"identita":"x"`, `"larghezza":60`,
		`"altezza":40`, `"modificata":1`, `"dimensione":2`} {
		nome, _, _ := strings.Cut(campo, ":")
		cattivi = append(cattivi, storto(campo, nome+":null"), storto(campo, `"altro":0`),
			storto(campo, strings.ToUpper(nome[:2])+nome[2:]+campo[len(nome):]), storto(campo, nome+":true"))
	}
	cattivi = append(cattivi,
		storto(`"formato":1`, `"formato":1.0`),
		storto(`"id":5`, `"id":5.0`),
		storto(`"id":5`, `"id":-0`),
		storto(`"id":5`, `"id":9223372036854775808`),
		storto(`"larghezza":60`, `"larghezza":60.5`),
		storto(`"larghezza":60`, `"larghezza":4294967356`),
		storto(`"altezza":40`, `"altezza":-40`),
		storto(`"modificata":1`, `"modificata":1e2`),
		storto(`"dimensione":2`, `"dimensione":-1`),
		storto(`"dimensione":2`, `"dimensione":9223372036854775808`),
		storto(`"percorso":"/Volumes/Foto/x.jpg"`, `"percorso":7`),
		storto(`"percorso":"/Volumes/Foto/x.jpg"`, `"percorso":"/Volumes/Foto/x\u0000.jpg"`),
		storto(`"percorso":"/Volumes/Foto/x.jpg"`, `"percorso":"/Volumes/Foto/.jpg"`),
		storto(`"percorso":"/Volumes/Foto/x.jpg"`, `"percorso":"/.."`),
		storto(`"scatto":null`, `"scatto":1`),
		storto(`"fotocamera":null`, `"fotocamera":{}`),
		storto(`"fotocamera":null`, `"parole":null`),
		storto(`"fotocamera":null`, `"parole":"mare"`),
		storto(`"fotocamera":null`, `"parole":[null]`),
		storto(`"fotocamera":null`, `"parole":[1]`),
		storto(`"nome":"di fuori"`, `"nome":"\ud800"`),
		storto(`"nome":"di fuori"`, "\"nome\":\"\xff\""),
		storto(`"riquadri":[]`, `"riquadri":[{"x":1e400}]`),
		storto(`"riquadri":[]`, `"riquadri":[{"x":-1000000001}]`),
		storto(`"riquadri":[]`, `"riquadri":[`+strings.Repeat("[", 200)+strings.Repeat("]", 200)+`]`),
		storto(`"riquadri":[]`, `"riquadri":[],"a":`+strings.Repeat("[", 200)+strings.Repeat("]", 200)),
		"\ufeff"+testataAMano,
		testataAMano+"{}",
	)
	for _, cattivo := range cattivi {
		rifiutato(t, aMano(t, c, nelJson(cattivo)), cattivo)
	}
	for _, più := range []string{
		cambiata(t, "/parete/versione", versione+1),
		cambiata(t, "/formato", 2),
		// Prima degli altri controlli, anche se il resto ha un'altra forma.
		`{"formato":2}`,
		`{"parete":{"versione":3}}`,
	} {
		_, err := leggi(aMano(t, c, nelJson(più)))
		if err == nil || !strings.Contains(err.Error(), "più nuova") {
			t.Errorf("%s: %v", più, err)
		}
	}
	for _, buono := range []string{
		testataAMano,
		storto(`"percorso":"/Volumes/Foto/x.jpg",`, ``),
		storto(`"percorso":"/Volumes/Foto/x.jpg"`, `"percorso":null`),
		storto(`,"scatto":null,"fotocamera":null`, ``),
		storto(`"fotocamera":null`, `"parole":[],"sconosciuto":{"a":1}`),
		// Di un nome ripetuto vale l'ultimo.
		storto(`"id":5,`, `"id":"no","id":5,`),
		storto(`"id":5`, `"id":-5`),
	} {
		accettato(t, aMano(t, c, nelJson(buono)), buono)
	}

	rifiutato(t, aMano(t, c, scritta{nome: "altro.json", dati: []byte("{}")}), "senza parete.json")
	rifiutato(t, filepath.Join(c, "non c'è"), "non c'è")
	rifiutato(t, c, "una cartella")
	scriviCatalogo(t, filepath.Join(c, "rotto.parete"), "PK\x03\x04 e poi niente")
	rifiutato(t, filepath.Join(c, "rotto.parete"), "rotto")
}

// Ogni limite: appena sotto passa, appena sopra no.
func TestILimiti(t *testing.T) {
	c := t.TempDir()
	lista := func(n int, voce any) []any {
		l := make([]any, n)
		for i := range l {
			l[i] = voce
		}
		return l
	}
	tante := func(n int) []any {
		var voci []any
		una := laVoce(t)
		for i := range n {
			v := maps.Clone(una)
			v["id"], v["identita"] = i, strconv.Itoa(i)
			voci = append(voci, v)
		}
		return voci
	}
	percorso := func(n int) string { return "/" + strings.Repeat("a", n-5) + ".jpg" }
	testo := func(n int) string { return strings.Repeat("a", n) }
	for _, caso := range []struct {
		dove    string
		massimo int
		con     func(int) any
	}{
		{"/parete/stampe", stampeMassime, func(n int) any { return lista(n, map[string]any{}) }},
		{"/parete/riquadri", riquadriMassimi, func(n int) any { return lista(n, map[string]any{}) }},
		{"/parete/stampe/0/id", numeroMassimo, func(n int) any { return n }},
		{"/parete/stampe/0/id", testoMassimo, func(n int) any { return testo(n) }},
		{"/parete/stampe/0", testoMassimo, func(n int) any { return map[string]any{testo(n): 1} }},
		{"/foto", fotoMassime, func(n int) any { return tante(n) }},
		{"/foto/0/percorso", 4096, func(n int) any { return percorso(n) }},
		{"/foto/0/identita", 8192, func(n int) any { return testo(n) }},
		{"/foto/0/larghezza", latoFoto, func(n int) any { return n }},
		{"/foto/0/altezza", latoFoto, func(n int) any { return n }},
		{"/foto/0/scatto", 200, func(n int) any { return testo(n) }},
		{"/foto/0/fotocamera", 200, func(n int) any { return testo(n) }},
		{"/foto/0/parole", 500, func(n int) any { return lista(n, "a") }},
		{"/foto/0/parole", 800, func(n int) any { return []any{testo(n)} }},
	} {
		accettato(t, aMano(t, c, nelJson(cambiata(t, caso.dove, caso.con(caso.massimo)))), "al limite "+caso.dove)
		rifiutato(t, aMano(t, c, nelJson(cambiata(t, caso.dove, caso.con(caso.massimo+1)))), "oltre il limite "+caso.dove)
	}
	// Il peso delle voci è quello vero. Il JSON resta buono: lo ferma solo la misura.
	gonfio := func(n int) scritta { return nelJson(testataAMano + strings.Repeat(" ", n-len(testataAMano))) }
	accettato(t, aMano(t, c, gonfio(jsonMassimo)), "JSON al limite")
	rifiutato(t, aMano(t, c, gonfio(jsonMassimo+1)), "JSON oltre il limite")
	segnalibro := func(n int) scritta { return scritta{nome: "segnalibri/5", dati: make([]byte, n)} }
	p := accettato(t, aMano(t, c, nelJson(testataAMano), segnalibro(segnalibroMassimo)), "segnalibro al limite")
	uguali(t, len(p.foto[0].Segnalibro), segnalibroMassimo)
	rifiutato(t, aMano(t, c, nelJson(testataAMano), segnalibro(segnalibroMassimo+1)), "segnalibro oltre il limite")
	copia := func(n int) scritta {
		return scritta{nome: "miniature/5-piccola.jpg", dati: append(jpegDi(10, 10), make([]byte, n-len(jpegDi(10, 10)))...)}
	}
	accettato(t, aMano(t, c, nelJson(testataAMano), copia(copiaMassima)), "copia al limite")
	rifiutato(t, aMano(t, c, nelJson(testataAMano), copia(copiaMassima+1)), "copia oltre il limite")

	// Il file intero: uno zip buono con davanti più del peso massimo.
	buono := deve[[]byte](t)(os.ReadFile(aMano(t, c, nelJson(testataAMano))))
	pesante := deve[*os.File](t)(os.Create(filepath.Join(c, "pesante.parete")))
	deve[int](t)(pesante.WriteAt(buono, pesoMassimo))
	ok(t, pesante.Close())
	rifiutato(t, pesante.Name(), "file oltre il limite")
}

// La zip di Go saprebbe scompattare: qui invece una voce compressa o cifrata che serve fa
// rifiutare il file.
func TestSoloVociComeSonoScritte(t *testing.T) {
	c := t.TempDir()
	compressa := func(h *zip.FileHeader) { h.Method = zip.Deflate }
	cifrata := func(h *zip.FileHeader) { h.Flags |= 1 }
	crc := func(h *zip.FileHeader) { h.CRC32++ }
	senzaCrc := func(h *zip.FileHeader) { h.CRC32 = 0 }
	dichiaraMeno := func(h *zip.FileHeader) { h.UncompressedSize64 = 1 }
	for i, cambia := range []func(*zip.FileHeader){compressa, cifrata, crc, senzaCrc, dichiaraMeno} {
		for _, v := range []scritta{
			nelJson(testataAMano),
			{nome: "segnalibri/5", dati: []byte("segno")},
			{nome: "miniature/5-miniatura.jpg", dati: jpegDi(10, 10)},
		} {
			v.cambia = cambia
			voci := []scritta{v}
			if v.nome != "parete.json" {
				voci = append(voci, nelJson(testataAMano))
			}
			rifiutato(t, aMano(t, c, voci...), v.nome+" cambiamento "+strconv.Itoa(i))
		}
	}
	// Una voce compressa davvero, come la scrive un altro programma.
	file := filepath.Join(c, "compressa.parete")
	f := deve[*os.File](t)(os.Create(file))
	z := zip.NewWriter(f)
	w := deve[io.Writer](t)(z.Create("parete.json"))
	deve[int](t)(w.Write([]byte(testataAMano)))
	ok(t, z.Close())
	ok(t, f.Close())
	rifiutato(t, file, "Deflate")
	// Ciò che non si legge può essere com'è.
	accettato(t, aMano(t, c, nelJson(testataAMano), scritta{nome: "altro", dati: []byte("x"), cambia: compressa}), "altro compresso")

	// Di un nome ripetuto vale l'ultimo.
	accettato(t, aMano(t, c, nelJson("rotto"), nelJson(testataAMano)), "ultimo buono")
	rifiutato(t, aMano(t, c, nelJson(testataAMano), nelJson("rotto")), "ultimo rotto")
}

func TestUnaCopiaGonfiataOFintaFaRifiutareIlFile(t *testing.T) {
	c := t.TempDir()
	miniatura := func(dati []byte) scritta { return scritta{nome: "miniature/5-miniatura.jpg", dati: dati} }
	buona := jpegDi(100, 67)
	for _, cattiva := range [][]byte{
		jpegDi(60_000, 60_000),
		jpegDi(latoCopia+1, 10),
		jpegDi(10, latoCopia+1),
		jpegDi(0, 10),
		jpegDi(10, 0),
		[]byte("GIF89a"),
		{0xff, 0xd8},
		{},
		{0xff, 0xd8, 0xff, 0xff},
		{0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, 0, 1},
		{0xff, 0xd8, 0xff, 0xda, 0, 2},
		{0xff, 0xd8, 0xff, 0xe0, 0, 1, 0xff, 0xc0, 0, 11, 8, 0, 1, 0, 1},
		make([]byte, copiaMassima+1),
	} {
		// Si ferma alla lettura: il database non si è ancora toccato.
		rifiutato(t, aMano(t, c, nelJson(testataAMano), miniatura(buona),
			scritta{nome: "miniature/5-piccola.jpg", dati: cattiva}), string(cattiva))
	}
	// Riempitivi e segni senza lunghezza prima delle misure.
	accettato(t, aMano(t, c, nelJson(testataAMano), miniatura([]byte{0xff, 0xd8, 0xff, 0xff, 0x01, 0xff, 0xd0, 0xff, 0xc2, 0, 11, 8, 0, 1, 0, 1})), "riempitivi")
	// Al limite passa, e le voci che non si conoscono non escono dallo zip.
	file := aMano(t, c, nelJson(testataAMano), miniatura(jpegDi(latoCopia, 1)),
		scritta{nome: "../fuori.jpg", dati: buona}, scritta{nome: "miniature/../../fuori2.jpg", dati: buona})
	miniature := filepath.Join(c, "m")
	dentro(t, dbInMemoria(t), file, miniature)
	uguali(t, quantiFile(t, miniature), 1)
	for _, fuori := range []string{"fuori.jpg", "fuori2.jpg"} {
		_, err := os.Stat(filepath.Join(c, fuori))
		uguali(t, errors.Is(err, fs.ErrNotExist), true)
	}
}

func TestUnaCopiaCheNonSiScriveSiContaENonAnnulla(t *testing.T) {
	c := t.TempDir()
	db, id := pareteMare(t, c)
	file := esportata(t, db, id, c)
	diLa := dbInMemoria(t)
	mia := nuovaParete(t, diLa).ID
	// Al posto della cartella delle copie c'è un file.
	tappo := filepath.Join(c, "tappo")
	scriviCatalogo(t, tappo, "")
	_, mancate, err := entraFile(t, diLa, file, tappo, quella(mia), false)
	ok(t, err)
	uguali(t, mancate, 2)
	uguali(t, diQualiFoto(t, diLa, mia), []int64{1, 2, 1})
}

func TestDiSyncSiSaltaSoloIlNonSupportato(t *testing.T) {
	for _, err := range []error{errors.ErrUnsupported, syscall.ENOTSUP, &fs.PathError{Err: syscall.EOPNOTSUPP}} {
		uguali(t, nonSupportato(err), true)
	}
	// Disco pieno.
	uguali(t, nonSupportato(&fs.PathError{Err: syscall.ENOSPC}), false)
}

func TestIlFileSiScriveInteroONiente(t *testing.T) {
	c := t.TempDir()
	db, id := pareteMare(t, c)
	r := raccoltaDi(t, db, id)
	// Una cartella al posto del file: la rinomina non riesce.
	ok(t, os.MkdirAll(filepath.Join(c, "occupato.parete", "dentro"), 0o755))
	for _, dove := range []string{"occupato.parete", "non c'è/x.parete"} {
		_, err := scrivi(r, filepath.Join(c, "miniature"), filepath.Join(c, dove))
		if err == nil || strings.Contains(err.Error(), c) || !strings.HasPrefix(err.Error(), "Il file .parete non si scrive: ") {
			t.Fatalf("%s: %v", dove, err)
		}
	}
	nascosti := 0
	for _, v := range deve[[]fs.DirEntry](t)(os.ReadDir(c)) {
		if strings.HasPrefix(v.Name(), ".") {
			nascosti++
		}
	}
	uguali(t, nascosti, 0)
	// Senza miniature si contano le foto. Un parziale rimasto da prima non si tocca.
	rimasto := filepath.Join(c, ".parete-"+strconv.Itoa(os.Getpid())+"-0.parziale")
	scriviCatalogo(t, rimasto, "di prima")
	uguali(t, deve[int](t)(scrivi(r, filepath.Join(c, "vuota"), filepath.Join(c, "senza.parete"))), 2)
	uguali(t, string(deve[[]byte](t)(os.ReadFile(rimasto))), "di prima")
	_, err := raccogli(db, id+1)
	uguali(t, err, error(nonCe))
}

func TestIlNomeDelFileELEstensione(t *testing.T) {
	uguali(t, nomeFile("mare: 1/2"), "mare- 1-2.parete")
	uguali(t, nomeFile("..."), "parete.parete")
	uguali(t, nomeFile(strings.Repeat("è", 150)), strings.Repeat("è", 100)+".parete")
	c := t.TempDir()
	scriviCatalogo(t, filepath.Join(c, "c'è.parete"), "")
	scriviCatalogo(t, filepath.Join(c, "foto.jpg"), "")
	for scelto, atteso := range map[string]string{
		// Il nome con l'estensione l'ha confermato il pannello.
		"c'è.parete": "c'è.parete",
		"x.PaReTe":   "x.PaReTe",
		"foto.jpg":   "foto.jpg.parete",
		".parete":    ".parete.parete",
	} {
		uguali(t, deve[string](t)(conEstensione(filepath.Join(c, scelto))), filepath.Join(c, atteso))
	}
	_, err := conEstensione(filepath.Join(c, "c'è"))
	uguali(t, err, error(Errore("«c'è.parete» c'è già: scegli un altro nome.")))
}

func TestLaVersioneDiQuiEFraQuelleDelFile(t *testing.T) {
	c := t.TempDir()
	for _, v := range []int{1, versione} {
		accettato(t, aMano(t, c, nelJson(cambiata(t, "/parete/versione", v))), strconv.Itoa(v))
	}
}

// Compatibilità coi dati della 0.2.1: test/parete/0.2-rust.parete, scritto da lei, si importa qui; e
// test/parete/0.2-go.parete, scritto da qui con lo stesso contenuto, dice le stesse cose.

const (
	nomeInDue = "Citta\u0300 d'estate <&> ☀️ — Zoë"
	jsonInDue = `{"versione":2,"riquadri":[{"id":1,"nome":"Più 🌊","colore":"blu","misura":"medie","x":40,"y":60,"w":480,"h":312.5,"serie":[2,1]}],"stampe":[{"id":1,"foto":3,"x":10.5,"y":20,"w":142,"h":98,"angolo":-1.5,"etichetta":1},{"id":2,"foto":1,"x":200,"y":120.25,"w":71,"h":98,"angolo":2},{"id":3,"foto":2,"x":0,"y":0,"w":142,"h":98,"angolo":0,"etichetta":6},{"id":4,"foto":1,"x":0.1,"y":-3.75,"w":71,"h":98,"angolo":0}]}`
)

// fotoInDue: ciò che si registra, nell'ordine dei numeri 1, 2, 3. La terza non ha un percorso.
func fotoInDue() []Foto {
	return []Foto{
		{Identita: "i:AAAA-1111:101", Percorso: testoDi("/Volumes/Foto/Citta\u0300 d'estate/DSC_0412.jpg"),
			Segnalibro: []byte{0, 1, 2, 255}, Larghezza: 6000, Altezza: 4000, Modificata: 1757865900000,
			Dimensione: 12345678, Scatto: testoDi("2026-09-14T16:05:00.12"), Fotocamera: testoDi("FUJIFILM X-T5"),
			Parole: []string{"mare", "persone 👫", "citta\u0300", "<&>\u2028"}},
		{Identita: "p:/Volumes/Scheda:é 📷.heic:99:1000", Percorso: testoDi("/Users/zoë/Pictures/é 📷.heic"),
			Larghezza: 4000, Altezza: 6000, Modificata: 1000, Dimensione: 99, Parole: []string{}},
		{Identita: "i:AAAA-1111:103", Segnalibro: []byte{9}, Larghezza: 100, Altezza: 50, Modificata: 2000,
			Dimensione: 5000000000, Scatto: testoDi("2026-01-01T00:00:00"), Parole: []string{}},
	}
}

// copieInDue: miniatura e piccola delle prime due foto; la terza parte senza.
var copieInDue = [][2][2]uint16{{{400, 267}, {100, 67}}, {{267, 400}, {67, 100}}}

// Si genera una volta sola, e non si rigenera:
// PARETE_GENERA=1 go test -run TestGeneraLaPareteDiGo ./motore
func TestGeneraLaPareteDiGo(t *testing.T) {
	const file = "../test/parete/0.2-go.parete"
	if os.Getenv("PARETE_GENERA") == "" {
		t.Skip("solo per scrivere " + file)
	}
	if _, err := os.Stat(file); err == nil {
		t.Fatal(file + " c'è già")
	}
	db, miniature := dbInMemoria(t), t.TempDir()
	for i, f := range fotoInDue() {
		// Un percorso non UTF-8 resta vuoto.
		if f.Percorso == nil {
			f.Percorso = testoDi("/\xff.jpg")
		}
		r := registraDb(t, db, lettaDa(f))[0].foto
		if len(f.Parole) > 0 {
			deve[Foto](t)(db.segnaParole(r.ID, new(int64), f.Parole))
		}
		if i < len(copieInDue) {
			for n, taglia := range GenerePiccole.taglie() {
				m := copieInDue[i][n]
				scriviCatalogo(t, filepath.Join(miniature, nomeCopia(r.chiave(), taglia)), string(jpegDi(m[0], m[1])))
			}
		}
	}
	id := nuovaParete(t, db).ID
	ok(t, db.rinomina(id, nomeInDue))
	ok(t, db.salva(id, jsonInDue))
	ok(t, os.MkdirAll(filepath.Dir(file), 0o755))
	uguali(t, deve[int](t)(scrivi(raccoltaDi(t, db, id), miniature, file)), 1)
}

func TestSiImportaLaPareteScrittaDalla021(t *testing.T) {
	db, miniature := dbInMemoria(t), t.TempDir()
	id, mancate, err := entraFile(t, db, "../test/parete/0.2-rust.parete", miniature, nil, false)
	ok(t, err)
	uguali(t, mancate, 0)
	uguali(t, deve[string](t)(db.nome(id)), nomeInDue)
	// Nel file in ordine di stampa: la terza, la prima, la seconda.
	attesa := jsonInDue
	for i, foto := range []string{`"foto":1,`, `"foto":2,`, `"foto":3,`, `"foto":2,`} {
		prima := []string{`"foto":3,`, `"foto":1,`, `"foto":2,`, `"foto":1,`}[i]
		attesa = strings.Replace(attesa, `"id":`+strconv.Itoa(i+1)+","+prima, `"id":`+strconv.Itoa(i+1)+","+foto, 1)
	}
	// Si confrontano i valori: l'ordine dei campi e la forma dei numeri non contano.
	come := func(testo string) any {
		v, _ := comparabile(valoreJSON(t, testo), 0)
		return v
	}
	uguali(t, come(jsonGrezzo(t, db, id)), come(attesa))

	foto := fotoInDue()
	for i, da := range []int{2, 0, 1} {
		atteso := foto[da]
		atteso.ID = int64(i + 1)
		uguali(t, fotoDi(t, db, atteso.ID), atteso)
		if da < len(copieInDue) {
			for n, taglia := range GenerePiccole.taglie() {
				m := copieInDue[da][n]
				uguali(t, leggiCopia(miniature, atteso.chiave(), taglia), jpegDi(m[0], m[1]))
			}
		}
	}
	uguali(t, quantiFile(t, miniature), 4)
}

// I due file dicono le stesse cose: stesse voci, stessi byte, e in parete.json gli stessi valori.
func TestIDueFileDiconoLeStesseCose(t *testing.T) {
	voci := func(file string) map[string]any {
		z := deve[*zip.ReadCloser](t)(zip.OpenReader(file))
		defer z.Close()
		tutte := map[string]any{}
		for _, f := range z.File {
			uguali(t, []any{f.Method, f.Flags & 0x9}, []any{zip.Store, uint16(0)})
			r := deve[io.ReadCloser](t)(f.Open())
			dati := deve[[]byte](t)(io.ReadAll(r))
			ok(t, r.Close())
			tutte[f.Name] = string(dati)
			if f.Name == "parete.json" {
				tutte[f.Name], _ = comparabile(valoreJSON(t, string(dati)), 0)
			}
		}
		return tutte
	}
	vecchio, mio := voci("../test/parete/0.2-rust.parete"), voci("../test/parete/0.2-go.parete")
	nomi := func(m map[string]any) []string {
		var n []string
		for k := range m {
			n = append(n, k)
		}
		slices.Sort(n)
		return n
	}
	uguali(t, nomi(mio), nomi(vecchio))
	uguali(t, mio, vecchio)
}
