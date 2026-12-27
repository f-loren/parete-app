// Ciò che al database serve per «Importa parete…»: le omonime, le foto già note e l'ingresso di un
// file `.parete`, tutto in una transazione.

package motore

import (
	"database/sql"
	"encoding/json"
	"errors"
	"strconv"
)

// entrata è dove è finita una foto di un file `.parete`.
type entrata struct {
	// Il numero che aveva nel file.
	da int64
	// La riga di qui, com'è ora.
	foto Foto
	// La chiave di prima, se le copie sono di un'altra versione dell'originale.
	prima string
	// Era già nota ma qui non si trova: le copie del file sostituiscono le sue.
	quiManca bool
}

// unId rende nil se non c'è nessuna riga.
func unId(q interroga, domanda string, argomento any) (*int64, error) {
	var id int64
	err := q.QueryRow(domanda, argomento).Scan(&id)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &id, nil
}

// conNome è la parete con quel nome, la più recente se sono più d'una.
func conNome(q interroga, nome string) (*int64, error) {
	nome, err := pulisci(nome)
	if err != nil {
		return nil, err
	}
	return unId(q, "SELECT id FROM pareti WHERE nome = ?1 ORDER BY modificata DESC, id DESC LIMIT 1", nome)
}

// solaConNome è la sola parete con quel nome: «Sostituisci» non si annulla, fra due omonime non
// sceglie.
func solaConNome(q interroga, nome string) (*int64, error) {
	nome, err := pulisci(nome)
	if err != nil {
		return nil, err
	}
	return unId(q, "SELECT min(id) FROM pareti WHERE nome = ?1 HAVING count(*) = 1", nome)
}

func (d *Db) solaConNome(nome string) (*int64, error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	id, err := solaConNome(d.sql, nome)
	return id, erroreDb(err)
}

// nomeLibero è il nome, oppure «nome 2», «nome 3»… se è già di un'altra parete.
func nomeLibero(q interroga, nome string) (string, error) {
	nome, err := pulisci(nome)
	if err != nil {
		return "", err
	}
	candidato := nome
	for n := 2; ; n++ {
		id, err := conNome(q, candidato)
		if err != nil || id == nil {
			return candidato, err
		}
		coda := " " + strconv.Itoa(n)
		candidato = tronca(nome, nomeMax-len(coda)) + coda
	}
}

// corrispondenti: le righe di qui che corrispondono alle foto di un file `.parete`, per numero di là.
// Prima per identità; per percorso solo una riga che non è di un'altra voce del file e che ha la
// stessa dimensione o la stessa data di scatto (allo stesso percorso ci possono stare foto diverse).
func corrispondenti(q interroga, foto []Foto) (map[int64]Foto, error) {
	loro := map[string]bool{}
	for _, f := range foto {
		loro[f.Identita] = true
	}
	mappa := map[int64]Foto{}
	prese := map[int64]bool{}
	for _, f := range foto {
		qui, err := unaFoto(q, "WHERE identita = ?1", f.Identita)
		if err != nil {
			return nil, err
		}
		if qui != nil {
			mappa[f.ID] = *qui
			prese[qui.ID] = true
		}
	}
	for _, f := range foto {
		if _, presa := mappa[f.ID]; presa || f.Percorso == nil {
			continue
		}
		righe, err := leggiFoto(q, "WHERE percorso = ?1 ORDER BY id", *f.Percorso)
		if err != nil {
			return nil, err
		}
		for _, qui := range righe {
			stessa := qui.Dimensione == f.Dimensione || f.Scatto != nil && qui.Scatto != nil && *qui.Scatto == *f.Scatto
			if stessa && !loro[qui.Identita] && !prese[qui.ID] {
				prese[qui.ID] = true
				mappa[f.ID] = qui
				break
			}
		}
	}
	return mappa, nil
}

// giaNote: le righe di qui in cui entrerebbero quelle foto. Chi importa guarda quali ci sono ancora,
// senza tenere fermo il database.
func (d *Db) giaNote(foto []Foto) ([]Foto, error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	mappa, err := corrispondenti(d.sql, foto)
	var note []Foto
	for _, f := range mappa {
		note = append(note, f)
	}
	return note, erroreDb(err)
}

// importata è ciò che resta da fare dopo che la parete è entrata: le copie.
type importata struct {
	// La parete, e il nome con cui è entrata.
	id      int64
	nome    string
	entrate []entrata
}

// importa: una parete che arriva da un file `.parete`. Le foto nuove entrano. Di quelle già note
// restano come sono quelle che qui ci sono; per le `mancanti` (id di qui) vale il file, e il sidecar
// si rileggerà quando torneranno. La versione dell'originale cambia solo se il file porta le sue copie
// (`conCopie`, numeri di là). `alPostoDi` dice quale parete sostituire: se è nil, o non ne rende, la
// parete è nuova. `componi` riceve a quale id di qui va ogni numero di là e rende il JSON. Una
// transazione sola: tutto o niente.
func (d *Db) importa(nome string, alPostoDi func(interroga, string) (*int64, error), foto []Foto,
	mancanti, conCopie map[int64]bool, componi func(map[int64]int64) (string, error)) (importata, error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	fatta, err := importaIn(d.sql, nome, alPostoDi, foto, mancanti, conCopie, componi)
	return fatta, erroreDb(err)
}

func importaIn(c *sql.DB, nome string, alPostoDi func(interroga, string) (*int64, error), foto []Foto,
	mancanti, conCopie map[int64]bool, componi func(map[int64]int64) (string, error)) (importata, error) {
	var niente importata
	t, err := c.Begin()
	if err != nil {
		return niente, err
	}
	defer t.Rollback()
	var sostituita *int64
	if alPostoDi != nil {
		if sostituita, err = alPostoDi(t, nome); err != nil {
			return niente, err
		}
	}
	note, err := corrispondenti(t, foto)
	if err != nil {
		return niente, err
	}
	fatta := importata{entrate: make([]entrata, 0, len(foto))}
	mappa := make(map[int64]int64, len(foto))
	for _, f := range foto {
		parole, err := json.Marshal(f.Parole)
		if err != nil {
			return niente, err
		}
		e := entrata{da: f.ID}
		var id int64
		qui, nota := note[f.ID]
		switch {
		case !nota:
			r, err := t.Exec(`INSERT INTO foto (identita, percorso, segnalibro, larghezza, altezza,
                    modificata, dimensione, scatto, fotocamera, parole)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)`,
				f.Identita, f.Percorso, f.Segnalibro, f.Larghezza, f.Altezza, f.Modificata,
				f.Dimensione, f.Scatto, f.Fotocamera, string(parole))
			if err != nil {
				return niente, err
			}
			if id, err = r.LastInsertId(); err != nil {
				return niente, err
			}
		case mancanti[qui.ID]:
			id, e.prima, e.quiManca = qui.ID, qui.chiave(), true
			stessa := qui.Modificata == f.Modificata && qui.Dimensione == f.Dimensione
			if stessa || conCopie[f.ID] {
				if _, err := t.Exec(`UPDATE foto SET larghezza = ?1, altezza = ?2, modificata = ?3,
                        dimensione = ?4, scatto = ?5, fotocamera = ?6 WHERE id = ?7`,
					f.Larghezza, f.Altezza, f.Modificata, f.Dimensione, f.Scatto, f.Fotocamera, id); err != nil {
					return niente, err
				}
			}
			if _, err := t.Exec("UPDATE foto SET parole = ?1, xmp = NULL WHERE id = ?2", string(parole), id); err != nil {
				return niente, err
			}
		default:
			id = qui.ID
		}
		if e.foto, err = laFoto(t, id); err != nil {
			return niente, err
		}
		if e.prima == e.foto.chiave() {
			e.prima = ""
		}
		fatta.entrate = append(fatta.entrate, e)
		mappa[f.ID] = id
	}
	testo, err := componi(mappa)
	if err != nil {
		return niente, err
	}
	if sostituita != nil {
		fatta.id = *sostituita
		err = toccaUna(t, nonCe, "UPDATE pareti SET json = ?1, modificata = ?2 WHERE id = ?3",
			testo, adesso(), fatta.id)
	} else {
		var libero string
		if libero, err = nomeLibero(t, nome); err == nil {
			var p Parete
			p, err = inserisci(t, libero, testo)
			fatta.id = p.ID
		}
	}
	if err != nil {
		return niente, err
	}
	if fatta.nome, _, err = rigaSalvata(t, fatta.id); err != nil {
		return niente, err
	}
	return fatta, t.Commit()
}
