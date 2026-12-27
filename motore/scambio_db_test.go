// Compatibilità coi dati della 0.2.1: test/db/0.2-rust.sqlite, scritto da lei, si apre qui; e
// test/db/0.2-go.sqlite, scritto da qui con lo stesso contenuto, ha lo stesso schema.

package motore

import (
	"os"
	"testing"
)

const (
	dueNome1 = "Città d'estate ☀️ — Zoë"
	dueNome2 = "Notturni: perché no?"
	dueJSON1 = `{"versione":2,"riquadri":[{"id":1,"nome":"Più 🌊","colore":"blu","misura":"medie","x":40,"y":60,"w":480,"h":312.5,"serie":[2,1]}],"stampe":[{"id":1,"foto":1,"x":10.5,"y":20,"w":142,"h":98,"angolo":-1.5,"etichetta":1},{"id":2,"foto":2,"x":200,"y":120.25,"w":71,"h":98,"angolo":2},{"id":3,"foto":3,"x":0,"y":0,"w":142,"h":98,"angolo":0,"etichetta":6}]}`
	dueJSON2 = `{"riquadri":[],"stampe":[],"versione":2}`
)

func testoDi(s string) *string { return &s }

func dueFoto() []Foto {
	xmp1, xmp3 := int64(1757900000000), int64(5)
	return []Foto{
		{ID: 1, Identita: "i:AAAA-1111:101", Percorso: testoDi("/Volumes/Foto/Città d'estate/DSC_0412.jpg"),
			Segnalibro: []byte{0, 1, 2, 255}, Larghezza: 6000, Altezza: 4000, Modificata: 1757865900000,
			Dimensione: 12345678, Scatto: testoDi("2026-09-14T16:05:00.12"), Fotocamera: testoDi("FUJIFILM X-T5"),
			Parole: []string{"mare", "persone 👫", "città"}, Xmp: &xmp1},
		{ID: 2, Identita: "p:/Volumes/Scheda:é 📷.heic:99:1000", Percorso: testoDi("/Users/zoë/Pictures/é 📷.heic"),
			Larghezza: 4000, Altezza: 6000, Modificata: 1000, Dimensione: 99, Parole: []string{}},
		{ID: 3, Identita: "i:AAAA-1111:103", Percorso: testoDi("/Volumes/Foto/senza.tif"), Segnalibro: []byte{9},
			Larghezza: 100, Altezza: 50, Modificata: 2000, Dimensione: 5000000000,
			Scatto: testoDi("2026-01-01T00:00:00"), Parole: []string{}, Xmp: &xmp3},
	}
}

func lettaDa(f Foto) Letta {
	return Letta{Identita: f.Identita, Percorso: *f.Percorso, Segnalibro: f.Segnalibro, Larghezza: f.Larghezza,
		Altezza: f.Altezza, Modificata: f.Modificata, Dimensione: f.Dimensione, Scatto: f.Scatto, Fotocamera: f.Fotocamera}
}

// Si genera una volta sola, e non si rigenera:
// PARETE_GENERA_DB=1 go test -run TestGeneraIlDatabaseDiGo ./motore
func TestGeneraIlDatabaseDiGo(t *testing.T) {
	const file = "../test/db/0.2-go.sqlite"
	if os.Getenv("PARETE_GENERA_DB") == "" {
		t.Skip("solo per scrivere " + file)
	}
	if _, err := os.Stat(file); err == nil {
		t.Fatal(file + " c'è già")
	}
	db := apriDb(t, file)
	for _, f := range dueFoto() {
		registraDb(t, db, lettaDa(f))
		if f.Xmp != nil {
			deve[Foto](t)(db.segnaParole(f.ID, f.Xmp, f.Parole))
		}
	}
	for i, p := range [][2]string{{dueNome1, dueJSON1}, {dueNome2, dueJSON2}} {
		id := nuovaParete(t, db).ID
		ok(t, db.rinomina(id, p[0]))
		ok(t, db.salva(id, p[1]))
		esegui(t, db.sql, "UPDATE pareti SET modificata = ?1 WHERE id = ?2", 1766000000123+int64(i)*333, id)
	}
	ok(t, db.rinominaEtichetta(1, "da tenere 📌"))
	ok(t, db.ricordaScelte(true, 1600, false))
	ok(t, db.ricordaCartella("/Volumes/Foto/Serie finite è"))
}

func schema(t *testing.T, file string) []string {
	t.Helper()
	righe, err := grezzo(t, file).Query("SELECT type || ' ' || name || ' ' || tbl_name || ' ' || coalesce(sql, '') FROM sqlite_master ORDER BY name")
	ok(t, err)
	defer righe.Close()
	var tutte []string
	for righe.Next() {
		var r string
		ok(t, righe.Scan(&r))
		tutte = append(tutte, r)
	}
	ok(t, righe.Err())
	return tutte
}

func TestSiApreIlDatabaseScrittoDalla021(t *testing.T) {
	vecchio, mio := copiaDb(t, "0.2-rust.sqlite"), copiaDb(t, "0.2-go.sqlite")
	uguali(t, schema(t, vecchio), schema(t, mio))

	db := apriDb(t, vecchio)
	uguali(t, unValore[int](t, db.sql, "PRAGMA user_version"), 4)
	uguali(t, unValore[int](t, db.sql, "SELECT (SELECT count(*) FROM pareti) * 10 + (SELECT count(*) FROM foto)"), 23)
	for _, f := range dueFoto() {
		uguali(t, fotoDi(t, db, f.ID), f)
	}
	chiave := func(i int) *string { c := dueFoto()[i].chiave(); return &c }
	mini := func(id int64, x, y, w, h, angolo float64) Mini {
		return Mini{&id, &id, chiave(int(id - 1)), x, y, w, h, angolo}
	}
	uguali(t, pareti(t, db), []Parete{
		{ID: 2, Nome: dueNome2, Modificata: 1766000000456, Foto: 0, Stampe: []Mini{}, Riquadri: []any{}},
		{ID: 1, Nome: dueNome1, Modificata: 1766000000123, Foto: 3,
			Stampe:   []Mini{mini(1, 10.5, 20, 142, 98, -1.5), mini(2, 200, 120.25, 71, 98, 2), mini(3, 0, 0, 142, 98, 0)},
			Riquadri: valoreJSON(t, dueJSON1).(map[string]any)["riquadri"]},
	})
	uguali(t, []string{jsonGrezzo(t, db, 1), jsonGrezzo(t, db, 2)}, []string{dueJSON1, dueJSON2})
	uguali(t, deve[[]Etichetta](t)(db.etichette()), []Etichetta{{1, "da tenere 📌"}, {2, "arancione"}, {3, "giallo"},
		{4, "verde"}, {5, "blu"}, {6, "viola"}})
	uguali(t, deve[Scelte](t)(db.scelte()), Scelte{identica: true, lato: 1600, cartella: "/Volumes/Foto/Serie finite è"})

	// E ci si scrive.
	ok(t, db.rinomina(1, "Rinominata"))
	ok(t, db.salva(2, pareteUna))
	ritoccata := lettaDa(dueFoto()[0])
	ritoccata.Dimensione++
	nuova := lettaDa(dueFoto()[2])
	nuova.Identita = "i:AAAA-1111:104"
	// Il 4 se lo prende il tentativo di INSERT della riga ritoccata.
	righe := registraDb(t, db, ritoccata, nuova)
	uguali(t, []any{righe[0].foto.ID, righe[0].prima, righe[0].foto.Parole, righe[1].foto.ID},
		[]any{int64(1), *chiave(0), dueFoto()[0].Parole, int64(5)})
	uguali(t, nuovaParete(t, db).ID, int64(3))
	uguali(t, jsonGrezzo(t, db, 2), pareteUna)
}
