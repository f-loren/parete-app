package motore

import (
	"context"
	"database/sql"
	"encoding/json"
	"os"
	"path/filepath"
	"reflect"
	"slices"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"
	"unicode/utf8"
)

const (
	pareteVuota = `{"versione":2,"stampe":[],"riquadri":[]}`
	pareteUna   = `{"versione":2,"stampe":[{"id":1}],"riquadri":[]}`
)

// deve ferma la prova al primo errore.
func deve[T any](t *testing.T) func(T, error) T {
	return func(v T, err error) T {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
		return v
	}
}

func ok(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
}

func uguali(t *testing.T, avuto, atteso any) {
	t.Helper()
	if !reflect.DeepEqual(avuto, atteso) {
		t.Fatalf("avuto %#v, atteso %#v", avuto, atteso)
	}
}

func apriDb(t *testing.T, percorso string) *Db {
	t.Helper()
	db := deve[*Db](t)(caricaDb(percorso))
	t.Cleanup(func() { db.chiudi() })
	return db
}

func dbInMemoria(t *testing.T) *Db {
	t.Helper()
	return apriDb(t, ":memory:")
}

// fileDb: un file nuovo in una cartella temporanea tutta sua.
func fileDb(t *testing.T) string {
	return filepath.Join(t.TempDir(), "pareti.sqlite")
}

// copiaDb mette in una cartella temporanea un database salvato in test/db.
func copiaDb(t *testing.T, nome string) string {
	t.Helper()
	f := fileDb(t)
	ok(t, os.WriteFile(f, deve[[]byte](t)(os.ReadFile("../test/db/"+nome)), 0o644))
	return f
}

func grezzo(t *testing.T, f string) *sql.DB {
	t.Helper()
	c := deve[*sql.DB](t)(sql.Open("sqlite", f))
	c.SetMaxOpenConns(1)
	t.Cleanup(func() { c.Close() })
	return c
}

func unValore[T any](t *testing.T, c *sql.DB, domanda string) T {
	t.Helper()
	var v T
	ok(t, c.QueryRow(domanda).Scan(&v))
	return v
}

func esegui(t *testing.T, c *sql.DB, comando string, argomenti ...any) {
	t.Helper()
	_, err := c.Exec(comando, argomenti...)
	ok(t, err)
}

func valoreJSON(t *testing.T, testo string) any {
	t.Helper()
	v, buono := leggiJSON(testo)
	if !buono {
		t.Fatalf("non è JSON: %s", testo)
	}
	return v
}

func testoJSON(t *testing.T, v any) string {
	t.Helper()
	return string(deve[[]byte](t)(json.Marshal(v)))
}

func pareti(t *testing.T, db *Db) []Parete {
	t.Helper()
	return deve[[]Parete](t)(db.elenco())
}

func nomiPareti(t *testing.T, db *Db) []string {
	t.Helper()
	var n []string
	for _, p := range pareti(t, db) {
		n = append(n, p.Nome)
	}
	return n
}

func nuovaParete(t *testing.T, db *Db) Parete {
	t.Helper()
	return deve[Parete](t)(db.nuova())
}

func fotoDi(t *testing.T, db *Db, id int64) Foto {
	t.Helper()
	f := deve[*Foto](t)(db.foto(id))
	if f == nil {
		t.Fatalf("la foto %d non c'è", id)
	}
	return *f
}

func registraDb(t *testing.T, db *Db, lette ...Letta) []registrata {
	t.Helper()
	return deve[[]registrata](t)(db.registra(lette))
}

// azzeraDate riporta la data a zero, per vedere chi la cambia.
func azzeraDate(t *testing.T, db *Db) {
	t.Helper()
	esegui(t, db.sql, "UPDATE pareti SET modificata = 0")
}

func dataDi(t *testing.T, db *Db, id int64) int64 {
	t.Helper()
	for _, p := range pareti(t, db) {
		if p.ID == id {
			return p.Modificata
		}
	}
	t.Fatalf("la parete %d non c'è", id)
	return 0
}

func jsonGrezzo(t *testing.T, db *Db, id int64) string {
	t.Helper()
	_, testo, err := rigaSalvata(db.sql, id)
	ok(t, err)
	return testo
}

func lettaDi(identita string, dimensione int64) Letta {
	scatto, camera := "2026-09-14T16:05:00.12", "X-T5"
	return Letta{
		Identita:   identita,
		Percorso:   "/foto/" + identita + ".jpg",
		Segnalibro: []byte{1, 2, 3},
		Larghezza:  6000,
		Altezza:    4000,
		Modificata: 1_000,
		Dimensione: dimensione,
		Scatto:     &scatto,
		Fotocamera: &camera,
	}
}

func rifiuta(t *testing.T, err error, cosa string) {
	t.Helper()
	if err == nil {
		t.Fatalf("accettato: %s", cosa)
	}
}

func TestFileOccupatoLErroreArrivaPrimaCheLUscitaSmettaDiAspettare(t *testing.T) {
	percorso := fileDb(t)
	db := apriDb(t, percorso)
	id := nuovaParete(t, db).ID
	altro := deve[*sql.Conn](t)(grezzo(t, percorso).Conn(context.Background()))
	defer altro.Close()
	_, err := altro.ExecContext(context.Background(), "BEGIN EXCLUSIVE")
	ok(t, err)
	inizio := time.Now()
	uguali(t, db.rinomina(id, "mare"), Errore("Il file delle pareti è occupato da un altro programma."))
	// L'uscita aspetta la pagina 1 secondo.
	if passato := time.Since(inizio); passato >= 900*time.Millisecond {
		t.Fatal(passato)
	}
	// Anche dentro una transazione.
	_, err = db.registra([]Letta{lettaDi("a", 1)})
	uguali(t, err, Errore("Il file delle pareti è occupato da un altro programma."))
}

func TestUnFileOccupatoPerPocoSiAspetta(t *testing.T) {
	percorso := fileDb(t)
	db := apriDb(t, percorso)
	id := nuovaParete(t, db).ID
	altro := deve[*sql.Conn](t)(grezzo(t, percorso).Conn(context.Background()))
	defer altro.Close()
	_, err := altro.ExecContext(context.Background(), "BEGIN EXCLUSIVE")
	ok(t, err)
	libero := make(chan error, 1)
	time.AfterFunc(50*time.Millisecond, func() {
		_, err := altro.ExecContext(context.Background(), "ROLLBACK")
		libero <- err
	})
	ok(t, db.rinomina(id, "mare"))
	ok(t, <-libero)
}

func TestCreaRinominaDuplicaElimina(t *testing.T) {
	db := dbInMemoria(t)
	a := nuovaParete(t, db)
	uguali(t, []any{a.Nome, a.Foto}, []any{"Parete senza nome", 0})
	if a.Modificata <= 1_700_000_000_000 {
		t.Fatal(a.Modificata)
	}
	uguali(t, any(deve[map[string]any](t)(db.apri(a.ID))), valoreJSON(t, pareteVuota))
	ok(t, db.rinomina(a.ID, "  mare  "))
	ok(t, db.salva(a.ID, pareteUna))

	copia := deve[Parete](t)(db.duplica(a.ID))
	uguali(t, []any{copia.Nome, copia.Foto}, []any{"mare (copia)", 1})
	if copia.ID == a.ID {
		t.Fatal(copia.ID)
	}
	// La copia è indipendente.
	ok(t, db.salva(copia.ID, pareteVuota))
	uguali(t, jsonGrezzo(t, db, a.ID), pareteUna)

	ok(t, db.elimina(copia.ID))
	uguali(t, nomiPareti(t, db), []string{"mare"})
	uguali(t, db.elimina(copia.ID), nonCe)
	_, err := db.apri(copia.ID)
	uguali(t, err, nonCe)
	uguali(t, db.rinomina(copia.ID, "x"), nonCe)
	_, err = db.duplica(copia.ID)
	uguali(t, err, nonCe)
	// L'id di una parete eliminata non torna: un salvataggio in ritardo fallisce.
	if id := nuovaParete(t, db).ID; id <= copia.ID {
		t.Fatal(id)
	}
	uguali(t, db.salva(copia.ID, pareteVuota), nonCe)
}

func TestElencoDallaPiuRecente(t *testing.T) {
	db := dbInMemoria(t)
	a, b := nuovaParete(t, db), nuovaParete(t, db)
	ok(t, db.rinomina(a.ID, "a"))
	ok(t, db.rinomina(b.ID, "b"))
	azzeraDate(t, db)
	esegui(t, db.sql, "UPDATE pareti SET modificata = 5 WHERE id = ?1", a.ID)
	uguali(t, nomiPareti(t, db), []string{"a", "b"})
}

func TestNomiPulitiMaiVuotiAlMassimo120(t *testing.T) {
	db := dbInMemoria(t)
	id := nuovaParete(t, db).ID
	rifiuta(t, db.rinomina(id, "   "), "spazi")
	rifiuta(t, db.rinomina(id, "\n\t"), "controlli")
	uguali(t, nomiPareti(t, db), []string{"Parete senza nome"})
	for _, caso := range [][2]int{{119, 119}, {120, 120}, {121, 120}} {
		ok(t, db.rinomina(id, strings.Repeat("è", caso[0])))
		uguali(t, utf8.RuneCountInString(nomiPareti(t, db)[0]), caso[1])
	}
	copia := deve[Parete](t)(db.duplica(id))
	uguali(t, utf8.RuneCountInString(copia.Nome), 120)
	if !strings.HasSuffix(copia.Nome, " (copia)") {
		t.Fatal(copia.Nome)
	}
	// Nomi uguali ammessi.
	ok(t, db.rinomina(copia.ID, strings.Repeat("è", 120)))
	n := nomiPareti(t, db)
	uguali(t, n[0], n[1])
}

func TestLaDataCambiaSoloSeCambiaQualcosa(t *testing.T) {
	db := dbInMemoria(t)
	id := nuovaParete(t, db).ID
	ok(t, db.rinomina(id, "mare"))
	azzeraDate(t, db)
	ok(t, db.rinomina(id, " mare "))
	ok(t, db.salva(id, pareteVuota))
	ok(t, db.salva(id, `{ "riquadri": [], "stampe": [], "versione": 2 }`))
	_, err := db.apri(id)
	ok(t, err)
	uguali(t, dataDi(t, db, id), int64(0))
	ok(t, db.salva(id, pareteUna))
	if dataDi(t, db, id) <= 0 {
		t.Fatal("la data non è cambiata")
	}
	uguali(t, pareti(t, db)[0].Foto, 1)
}

func TestUnJsonNonValidoNonCancellaQuelloSalvato(t *testing.T) {
	db := dbInMemoria(t)
	id := nuovaParete(t, db).ID
	ok(t, db.salva(id, pareteUna))
	for _, cattivo := range []string{
		"",
		"{",
		"null",
		"[]",
		`"testo"`,
		`{"stampe":[],"riquadri":[]}`,
		`{"versione":1,"stampe":[],"riquadri":[]}`,
		`{"versione":3,"stampe":[],"riquadri":[]}`,
		`{"versione":"2","stampe":[],"riquadri":[]}`,
		`{"versione":2,"riquadri":[]}`,
		`{"versione":2,"stampe":{},"riquadri":[]}`,
		`{"versione":2,"stampe":[]}`,
	} {
		rifiuta(t, db.salva(id, cattivo), cattivo)
	}
	uguali(t, jsonGrezzo(t, db, id), pareteUna)
	rifiuta(t, db.salva(id+1, pareteVuota), "parete che non c'è")
}

// Ciò che si accetta o si rifiuta, e come si confrontano i numeri: la 0.2.1 riapre questi file.
func TestIlJsonSiLeggeComeNella021(t *testing.T) {
	db := dbInMemoria(t)
	id := nuovaParete(t, db).ID
	con := func(extra string) string { return `{"versione":2,"stampe":[],"riquadri":[],"x":` + extra + `}` }
	for _, cattivo := range []string{
		pareteVuota + " {}",
		pareteVuota + "x",
		con(`"\ud800"`),
		con("\"\xff\""),
		con("1e400"),
		con(strings.Repeat("[", 127) + strings.Repeat("]", 127)),
		`{"versione":2.0,"stampe":[],"riquadri":[]}`,
		`{"Versione":2,"Stampe":[],"Riquadri":[]}`,
	} {
		rifiuta(t, db.salva(id, cattivo), cattivo)
	}
	ok(t, db.salva(id, con(strings.Repeat("[", 126)+strings.Repeat("]", 126))))
	// Nomi ripetuti: vale l'ultimo.
	ok(t, db.salva(id, `{"versione":1,"versione":2,"stampe":[],"riquadri":[]}`))
	ok(t, db.salva(id, con("1.5")))
	azzeraDate(t, db)
	ok(t, db.salva(id, con("15e-1")))
	uguali(t, []any{dataDi(t, db, id), jsonGrezzo(t, db, id)}, []any{int64(0), con("1.5")})
	ok(t, db.salva(id, con("1")))
	azzeraDate(t, db)
	ok(t, db.salva(id, con("1.0")))
	if dataDi(t, db, id) == 0 {
		t.Fatal("1 e 1.0 sono diversi")
	}
	// I numeri escono come sono entrati.
	ok(t, db.salva(id, con("1.50")))
	uguali(t, testoJSON(t, deve[map[string]any](t)(db.apri(id))["x"]), "1.50")

	ok(t, db.salva(id, `{"versione":2,"riquadri":[],"stampe":[
		{"id":2.0,"foto":"1","x":1,"y":1,"w":1,"h":1},{"x":"1","y":1,"w":1,"h":1},7]}`))
	p := pareti(t, db)[0]
	uguali(t, []any{p.Foto, len(p.Stampe), p.Stampe[0].ID, p.Stampe[0].Foto}, []any{3, 1, (*int64)(nil), (*int64)(nil)})
}

func TestUnJsonDiVersioneVecchiaSiAggiornaUnoNuovoNo(t *testing.T) {
	db := dbInMemoria(t)
	id := nuovaParete(t, db).ID
	metti := func(testo string) { esegui(t, db.sql, "UPDATE pareti SET json = ?1", testo) }
	apri := func() map[string]any { return deve[map[string]any](t)(db.apri(id)) }
	metti(`{"stampe":[{"id":7}]}`)
	uguali(t, any(apri()), valoreJSON(t, `{"versione":2,"stampe":[{"id":7}],"riquadri":[]}`))
	uguali(t, jsonGrezzo(t, db, id), `{"stampe":[{"id":7}]}`)

	metti(`{"versione":1,"stampe":[],"riquadri":[]}`)
	uguali(t, apri()["versione"], json.Number("2"))

	futura := `{"versione":3,"cose":true}`
	metti(futura)
	_, err := db.apri(id)
	uguali(t, err, piuNuova)
	uguali(t, db.salva(id, pareteVuota), piuNuova)
	uguali(t, jsonGrezzo(t, db, id), futura)

	for _, testo := range []string{"{", "[]", `{"versione":2}`} {
		metti(testo)
		_, err := db.apri(id)
		uguali(t, err, rovinata)
		uguali(t, pareti(t, db)[0].Foto, 0)
	}
}

func TestLaSecondaAperturaNonRifaLeMigrazioni(t *testing.T) {
	f := fileDb(t)
	db := apriDb(t, f)
	nuovaParete(t, db)
	ok(t, db.chiudi())
	// Rifare CREATE TABLE fallirebbe.
	db = apriDb(t, f)
	uguali(t, len(pareti(t, db)), 1)
	uguali(t, unValore[int](t, db.sql, "PRAGMA user_version"), len(migrazioni))
}

func TestUnaMigrazioneFallitaLasciaIlFileComEra(t *testing.T) {
	c := grezzo(t, fileDb(t))
	rifiuta(t, migra(c, []string{"CREATE TABLE a (x)", "questo non è SQL"}), "migrazione rotta")
	uguali(t, unValore[int](t, c, "SELECT count(*) FROM sqlite_master"), 0)
	uguali(t, unValore[int](t, c, "PRAGMA user_version"), 0)
}

func TestUnFileDiUnaVersionePiuNuovaORovinatoNonSiTocca(t *testing.T) {
	nuovo := fileDb(t)
	c := grezzo(t, nuovo)
	esegui(t, c, "CREATE TABLE altro (x); PRAGMA user_version = 99;")
	ok(t, c.Close())
	rotto := fileDb(t)
	ok(t, os.WriteFile(rotto, []byte(strings.Repeat("non sono un database, ma non vado cancellato", 20)), 0o644))

	for f, parola := range map[string]string{nuovo: "più nuova", rotto: "rovinato"} {
		prima := deve[[]byte](t)(os.ReadFile(f))
		db, err := caricaDb(f)
		if db != nil || err == nil || !strings.Contains(err.Error(), parola) {
			t.Fatal(f, err)
		}
		uguali(t, deve[[]byte](t)(os.ReadFile(f)), prima)
	}
}

func TestUnFileCheNonSiApreLoDice(t *testing.T) {
	_, err := caricaDb(t.TempDir())
	uguali(t, err, Errore("Il file delle pareti non si può aprire o scrivere."))
}

func TestPercorsiConSpaziESegni(t *testing.T) {
	cartella := filepath.Join(t.TempDir(), "a b?c#d%20e")
	ok(t, os.Mkdir(cartella, 0o755))
	f := filepath.Join(cartella, "pareti ?mode=memory#%.sqlite")
	db := apriDb(t, f)
	nuovaParete(t, db)
	ok(t, db.chiudi())
	_, err := os.Stat(f)
	ok(t, err)
	uguali(t, len(pareti(t, apriDb(t, f))), 1)
	// «:memory:» non lascia file.
	dbInMemoria(t)
	if _, err := os.Stat(":memory:"); err == nil {
		t.Fatal("è nato un file :memory:")
	}
}

func TestPiuGoroutineInsieme(t *testing.T) {
	db := apriDb(t, fileDb(t))
	id := nuovaParete(t, db).ID
	var w sync.WaitGroup
	for i := range 8 {
		w.Go(func() {
			_, e1 := db.registra([]Letta{lettaDi(strconv.Itoa(i), 1)})
			_, e2 := db.duplica(id)
			_, e3 := db.elenco()
			e4 := db.salva(id, pareteUna)
			if e1 != nil || e2 != nil || e3 != nil || e4 != nil {
				t.Error(e1, e2, e3, e4)
			}
		})
	}
	w.Wait()
	uguali(t, len(pareti(t, db)), 9)
}

// `test/db/tappa-1.sqlite` è il file salvato con il codice della tappa 1: tre pareti finte. Le tappe
// seguenti devono aprirlo: non si rigenera.
func TestSiApreIlDatabaseDellaTappa1(t *testing.T) {
	db := apriDb(t, copiaDb(t, "tappa-1.sqlite"))
	uguali(t, nomiPareti(t, db), []string{"Uscita al mare, settembre", "Notturni in città", "Parete senza nome"})
	for _, p := range pareti(t, db) {
		aperta := deve[map[string]any](t)(db.apri(p.ID))
		uguali(t, aperta["versione"], json.Number("2"))
		uguali(t, haLeListe(aperta), true)
	}
	// La migrazione ha aggiunto le foto.
	uguali(t, registraDb(t, db, lettaDi("a", 10))[0].foto.ID, int64(1))
}

// `test/db/tappa-2.sqlite`: due foto e una parete con le loro stampe. Non si rigenera.
func TestSiApreIlDatabaseDellaTappa2(t *testing.T) {
	db := apriDb(t, copiaDb(t, "tappa-2.sqlite"))
	p := pareti(t, db)[0]
	uguali(t, []any{p.Nome, p.Foto, len(p.Stampe)}, []any{"Con le foto", 2, 2})
	for _, s := range p.Stampe {
		uguali(t, *s.Chiave, fotoDi(t, db, *s.Foto).chiave())
	}
	scheda := fotoDi(t, db, 1).scheda()
	uguali(t, []any{scheda.Nome, *scheda.Scatto}, []any{"DSC_0412.jpg", "2026-09-14T16:05:00.12"})
	// I dati di scatto erano già nel file: la foto grande li mostra senza migrazioni.
	scatto, camera := "2026-09-14T16:05:00.12", "FUJIFILM X-T5"
	uguali(t, fotoDi(t, db, 1).dettagli("Macintosh HD"), Dettagli{
		Nome:     "DSC_0412.jpg",
		Cartella: "Foto › mare",
		Formato:  "JPEG",
		W:        6000,
		H:        4000,
		Scatto:   &scatto,
		Camera:   &camera,
	})
	senza := fotoDi(t, db, 2).dettagli("")
	uguali(t, []*string{senza.Scatto, senza.Camera}, []*string{nil, nil})
	aperta := deve[map[string]any](t)(db.apri(p.ID))
	uguali(t, aperta["stampe"].([]any)[1].(map[string]any)["foto"], json.Number("2"))
	// Il JSON di prima (versione 1) si apre com'era, col numero nuovo.
	uguali(t, strings.Contains(jsonGrezzo(t, db, p.ID), `"versione":1`), true)
	uguali(t, []any{aperta["versione"], aperta["riquadri"]}, []any{json.Number("2"), []any{}})
	ok(t, db.salva(p.ID, testoJSON(t, aperta)))
}

// `test/db/tappa-4.sqlite`: la parete della tappa 2 con un riquadro e una stampa in serie, salvata
// col codice della tappa 4a. Non si rigenera.
func TestSiApreIlDatabaseDellaTappa4(t *testing.T) {
	db := apriDb(t, copiaDb(t, "tappa-4.sqlite"))
	p := pareti(t, db)[0]
	uguali(t, []any{p.Foto, p.Riquadri.([]any)[0].(map[string]any)["nome"]}, []any{2, "mare"})
	uguali(t, []int64{*p.Stampe[0].ID, *p.Stampe[1].ID}, []int64{1, 2})
	aperta := deve[map[string]any](t)(db.apri(p.ID))
	uguali(t, aperta["versione"], json.Number("2"))
	uguali(t, aperta["riquadri"].([]any)[0].(map[string]any)["serie"], []any{json.Number("2")})
}

func nomiEtichette(t *testing.T, db *Db) []string {
	t.Helper()
	var n []string
	for _, e := range deve[[]Etichetta](t)(db.etichette()) {
		n = append(n, e.Nome)
	}
	return n
}

func TestLaMigrazioneAggiungeParoleEdEtichetteAlDatabaseDellaTappa2(t *testing.T) {
	db := apriDb(t, copiaDb(t, "tappa-2.sqlite"))
	foto := fotoDi(t, db, 1)
	uguali(t, []any{len(foto.Parole), foto.Xmp}, []any{0, (*int64)(nil)})
	uguali(t, nomiEtichette(t, db), []string{"rosso", "arancione", "giallo", "verde", "blu", "viola"})
}

func TestLeEtichetteHannoIlNomeCheScegli(t *testing.T) {
	db := dbInMemoria(t)
	ok(t, db.rinominaEtichetta(1, "  tenere "))
	rifiuta(t, db.rinominaEtichetta(0, "x"), "colore 0")
	rifiuta(t, db.rinominaEtichetta(7, "x"), "colore 7")
	rifiuta(t, db.rinominaEtichetta(2, "  "), "nome vuoto")
	e := deve[[]Etichetta](t)(db.etichette())
	uguali(t, []any{len(e), e[0], e[1].Nome}, []any{6, Etichetta{1, "tenere"}, "arancione"})
}

func TestLeParoleStannoNellaSchedaERestanoSeLaFotoSiRilegge(t *testing.T) {
	db := dbInMemoria(t)
	registraDb(t, db, lettaDi("a", 10))
	cinque := int64(5)
	foto := deve[Foto](t)(db.segnaParole(1, &cinque, []string{"mare", "persone"}))
	uguali(t, foto.scheda().Parole, []string{"mare", "persone"})
	foto = registraDb(t, db, lettaDi("a", 11))[0].foto
	uguali(t, []any{len(foto.Parole), *foto.Xmp}, []any{2, int64(5)})
	_, err := db.segnaParole(9, nil, nil)
	uguali(t, err, nonCe)
	// Senza parole resta una lista.
	uguali(t, deve[Foto](t)(db.segnaParole(1, nil, nil)).Parole, []string{})
	uguali(t, unValore[string](t, db.sql, "SELECT parole FROM foto"), "[]")
}

// `test/db/tappa-6.sqlite`: la parete della tappa 2 con un'etichetta su una stampa, parole su una foto
// e il rosso rinominato. Non si rigenera.
func TestSiApreIlDatabaseDellaTappa6(t *testing.T) {
	db := apriDb(t, copiaDb(t, "tappa-6.sqlite"))
	uguali(t, nomiEtichette(t, db)[0], "tenere")
	uguali(t, fotoDi(t, db, 1).Parole, []string{"mare", "persone"})
	aperta := deve[map[string]any](t)(db.apri(pareti(t, db)[0].ID))
	uguali(t, aperta["versione"], json.Number("2"))
	uguali(t, aperta["stampe"].([]any)[0].(map[string]any)["etichetta"], json.Number("1"))
}

func scelteDi(t *testing.T, db *Db) Scelte {
	t.Helper()
	return deve[Scelte](t)(db.scelte())
}

func TestLeScelteDiEsportaRestanoAllaRiapertura(t *testing.T) {
	f := fileDb(t)
	db := apriDb(t, f)
	uguali(t, scelteDi(t, db), sceltePartenza())
	ok(t, db.ricordaScelte(true, 1600, false))
	ok(t, db.ricordaCartella("/Volumes/staccato/Serie"))
	ok(t, db.chiudi())
	db = apriDb(t, f)
	attese := Scelte{identica: true, lato: 1600, provini: false, cartella: "/Volumes/staccato/Serie"}
	uguali(t, scelteDi(t, db), attese)
	// Si cambiano una alla volta: la cartella resta.
	ok(t, db.ricordaScelte(false, 320, true))
	s := scelteDi(t, db)
	uguali(t, []any{s.identica, s.lato, s.cartella}, []any{false, 320, attese.cartella})
}

func TestUnaSceltaSconosciutaOFuoriMisuraValeQuellaDiPartenza(t *testing.T) {
	db := dbInMemoria(t)
	metti := func(nome, valore string) {
		esegui(t, db.sql, "INSERT OR REPLACE INTO scelte VALUES (?1, ?2)", nome, valore)
	}
	for _, lato := range []string{"319", "8001", "-1", "mille", ""} {
		metti("lato", lato)
		uguali(t, scelteDi(t, db).lato, 2048)
	}
	metti("lato", "8000")
	metti("modo", "tiff")
	metti("provini", "forse")
	metti("cartella", "relativa/o/vuota")
	metti("gps", "0") // una chiave che non c'è
	attese := sceltePartenza()
	attese.lato = 8000
	uguali(t, scelteDi(t, db), attese)
}

// `test/db/tappa-6.sqlite` è la forma della 0.1 (`user_version` 3): la 0.2 aggiunge le scelte senza
// toccare il resto.
func TestIlDatabaseDella01PrendeLeScelte(t *testing.T) {
	f := copiaDb(t, "tappa-6.sqlite")
	c := grezzo(t, f)
	uguali(t, unValore[int](t, c, "PRAGMA user_version"), 3)
	prima := unValore[string](t, c, "SELECT json FROM pareti")
	ok(t, c.Close())
	db := apriDb(t, f)
	uguali(t, unValore[int](t, db.sql, "PRAGMA user_version"), 4)
	uguali(t, scelteDi(t, db), sceltePartenza())
	uguali(t, jsonGrezzo(t, db, pareti(t, db)[0].ID), prima)
	uguali(t, nomiEtichette(t, db)[0], "tenere")
	uguali(t, fotoDi(t, db, 1).Parole, []string{"mare", "persone"})
}

func TestCartellaEFormatoPerLaFotoGrande(t *testing.T) {
	uguali(t, cartellaLetta("/Volumes/Archivio/2026/mare/a.jpg", "Macintosh HD"), "Archivio › 2026 › mare")
	uguali(t, cartellaLetta("/Volumes/Archivio/a.jpg", ""), "Archivio")
	uguali(t, cartellaLetta("/Users/x/Immagini/a.jpg", "Macintosh HD"), "Macintosh HD › Users › x › Immagini")
	uguali(t, cartellaLetta("/Users/x/a.jpg", ""), "Users › x")
	for file, formato := range map[string]string{"a.JPEG": "JPEG", "a.tif": "TIFF", "a.HIF": "HEIC", "a.heic": "HEIC"} {
		db := dbInMemoria(t)
		l := lettaDi("a", 1)
		l.Percorso = file
		uguali(t, registraDb(t, db, l)[0].foto.dettagli("").Formato, formato)
	}
}

func TestLaStessaIdentitaTieneLaRigaELaChiaveSegueIlFile(t *testing.T) {
	db := dbInMemoria(t)
	prima := registraDb(t, db, lettaDi("a", 10), lettaDi("b", 10))
	uguali(t, []any{prima[0].foto.chiave(), prima[0].prima, prima[1].foto.ID}, []any{"1-1000-10", "", int64(2)})

	spostata := lettaDi("a", 10)
	spostata.Percorso = "/altrove/nuovo nome.jpg"
	spostata.Segnalibro = nil
	r := registraDb(t, db, spostata)[0]
	uguali(t, []any{r.foto.ID, r.prima, r.foto.scheda().Nome}, []any{int64(1), "", "nuovo nome.jpg"})
	// Un segnalibro mancato non toglie quello di prima.
	uguali(t, r.foto.Segnalibro, []byte{1, 2, 3})
	// Lo stesso per chi riscrive la riga.
	uguali(t, deve[Foto](t)(db.aggiornaFoto(1, spostata)).Segnalibro, []byte{1, 2, 3})

	piuTardi := lettaDi("a", 11)
	piuTardi.Modificata = 2_000
	for _, cambiata := range []Letta{lettaDi("a", 11), piuTardi} {
		r := registraDb(t, db, cambiata)[0]
		uguali(t, r.foto.ID, int64(1))
		if r.prima == "" || r.prima == r.foto.chiave() {
			t.Fatal(r.prima)
		}
	}
	altra := func(identita string) bool { return deve[bool](t)(db.identitaDiUnAltra(identita, 1)) }
	uguali(t, []bool{altra("b"), altra("a"), altra("c")}, []bool{true, false, false})
	uguali(t, deve[*Foto](t)(db.foto(3)), (*Foto)(nil))
}

func TestUnPercorsoNonUTF8RestaVuoto(t *testing.T) {
	db := dbInMemoria(t)
	l := lettaDi("a", 10)
	l.Percorso = "/foto/\xff.jpg"
	f := registraDb(t, db, l)[0].foto
	uguali(t, []any{f.Percorso, f.scheda().Nome}, []any{(*string)(nil), ""})
	uguali(t, len(deve[[]Foto](t)(db.alPostoDi([]Letta{l}))), 0)
}

const conStampe = `{"versione":2,"riquadri":[{"id":1,"serie":[2]}],"stampe":[
	{"id":1,"foto":1,"x":10,"y":20,"w":142,"h":98,"angolo":-1.5},
	{"id":2,"foto":99,"x":0,"y":0,"w":71,"h":98},
	{"id":3}]}`

func TestLElencoPortaLeStampePerLaMiniatura(t *testing.T) {
	db := dbInMemoria(t)
	registraDb(t, db, lettaDi("a", 10))
	id := nuovaParete(t, db).ID
	ok(t, db.salva(id, conStampe))
	p := pareti(t, db)[0]
	uguali(t, []int{p.Foto, len(p.Stampe)}, []int{3, 2})
	uguali(t, *p.Stampe[0].Chiave, "1-1000-10")
	uguali(t, []float64{p.Stampe[0].X, p.Stampe[0].Angolo}, []float64{10, -1.5})
	uguali(t, []any{p.Stampe[1].Chiave, *p.Stampe[1].ID}, []any{(*string)(nil), int64(2)})
	uguali(t, p.Riquadri, valoreJSON(t, `[{"id":1,"serie":[2]}]`))
}

// La forma che la pagina si aspetta.
func TestLaFormaDelJsonPerLaPagina(t *testing.T) {
	db := dbInMemoria(t)
	uguali(t, testoJSON(t, pareti(t, db)), `[]`)
	registraDb(t, db, lettaDi("a", 10))
	id := nuovaParete(t, db).ID
	ok(t, db.salva(id, conStampe))
	azzeraDate(t, db)
	uguali(t, testoJSON(t, pareti(t, db)[0]), `{"id":1,"nome":"Parete senza nome","modificata":0,"foto":3,`+
		`"stampe":[{"id":1,"foto":1,"chiave":"1-1000-10","x":10,"y":20,"w":142,"h":98,"angolo":-1.5},`+
		`{"id":2,"foto":99,"chiave":null,"x":0,"y":0,"w":71,"h":98,"angolo":0}],`+
		`"riquadri":[{"id":1,"serie":[2]}]}`)
	esegui(t, db.sql, "UPDATE pareti SET json = '{'")
	uguali(t, testoJSON(t, pareti(t, db)[0]),
		`{"id":1,"nome":"Parete senza nome","modificata":0,"foto":0,"stampe":[],"riquadri":null}`)

	foto := fotoDi(t, db, 1)
	uguali(t, testoJSON(t, foto.scheda()),
		`{"id":1,"w":6000,"h":4000,"nome":"a.jpg","chiave":"1-1000-10","parole":[],"scatto":"2026-09-14T16:05:00.12"}`)
	uguali(t, testoJSON(t, foto.dettagli("")),
		`{"nome":"a.jpg","cartella":"foto","formato":"JPEG","w":6000,"h":4000,"scatto":"2026-09-14T16:05:00.12","camera":"X-T5"}`)
	foto.Scatto, foto.Fotocamera, foto.Percorso = nil, nil, nil
	uguali(t, testoJSON(t, foto.dettagli("")),
		`{"nome":"","cartella":"","formato":"","w":6000,"h":4000,"scatto":null,"camera":null}`)
	uguali(t, slices.Contains([]string{testoJSON(t, Fine{}), testoJSON(t, &Fine{})},
		`{"saltati":0,"illeggibili":[],"negate":[],"errore":null}`), true)
	testo := "Il disco è pieno."
	uguali(t, testoJSON(t, &Fine{Saltati: 2, Illeggibili: []string{"a.jpg"}, Negate: []string{"mare"}, Errore: &testo}),
		`{"saltati":2,"illeggibili":["a.jpg"],"negate":["mare"],"errore":"Il disco è pieno."}`)
	uguali(t, testoJSON(t, deve[[]Etichetta](t)(db.etichette())[0]), `{"colore":1,"nome":"rosso"}`)
}

func TestLaDataDiOggi(t *testing.T) {
	if _, err := time.Parse("02/01/2006", oggi()); err != nil {
		t.Fatal(err)
	}
}
