// «Ritrova cartella…» (SPEC §8): le foto che non si trovano, cercate accanto a ciò che si indica.

package motore

import (
	"cmp"
	"os"
	"path/filepath"
	"slices"
	"strings"
)

// inComune: quante cartelle finali hanno in comune i due file. Conta anche la radice: la stessa
// identica cartella batte una che finisce allo stesso modo.
func inComune(a string, b *string) int {
	if b == nil {
		return 0
	}
	cartelle := func(file string) []string {
		d := filepath.Dir(file)
		if filepath.IsAbs(d) {
			return append([]string{"/"}, parti(d)...)
		}
		return parti(d)
	}
	x, y := cartelle(a), cartelle(*b)
	n := 0
	for n < min(len(x), len(y)) && x[len(x)-1-n] == y[len(y)-1-n] {
		n++
	}
	return n
}

type candidato struct {
	nome, percorso string
	segni          Segni
}

// migliore: fra i file che potrebbero essere `foto`, chi ha la sua data di modifica, poi chi sta in
// cartelle più simili a quella di prima. Alla pari senza la data non si sceglie (nil): meglio
// mancante che un'altra.
func migliore(foto Foto, file []candidato) *candidato {
	var primo *candidato
	conData, comune, pari := false, 0, 0
	for i, f := range file {
		data, n := f.segni.Modificata == foto.Modificata, inComune(f.percorso, foto.Percorso)
		switch {
		case primo == nil || data && !conData || data == conData && n > comune:
			primo, conData, comune, pari = &file[i], data, n, 1
		case data == conData && n == comune:
			pari++
		}
	}
	if !conData && pari > 1 {
		return nil
	}
	return primo
}

func solo(file []candidato, vale func(candidato) bool) []candidato {
	return slices.DeleteFunc(slices.Clone(file), func(c candidato) bool { return !vale(c) })
}

// ritrova: le mancanti che stanno nella cartella indicata, o accanto alla foto indicata
// (sottocartelle comprese): per ognuna ciò che si è letto. Prima per identità, che non sbaglia anche
// se il nome è cambiato; poi per nome, ma solo con la stessa dimensione o la stessa data di scatto,
// perché «DSC_0001.jpg» ce n'è tanti. La foto indicata a mano vale per la sua omonima.
func ritrova(indicata string, mancanti []Foto, lettore Lettore, diUnAltra func(identita string, id int64) bool) []ripresa {
	scelta, cartella := "", indicata
	if m, err := os.Stat(indicata); err == nil && m.Mode().IsRegular() {
		scelta = filepath.Clean(indicata)
		cartella = filepath.Dir(scelta)
	}
	// shortcut: si guarda ogni foto della cartella indicata, senza avanzamento; con un disco intero
	// dura, e intanto il catalogo non fa altro. Serve un filtro per nome se capita.
	file, _ := visita([]string{cartella})
	var candidati []candidato
	for _, p := range file {
		if s, err := lettore.Segni(p); err == nil {
			candidati = append(candidati, candidato{uguale(nome(p)), p, s})
		}
	}
	// A pari merito vince la meno annidata.
	slices.SortStableFunc(candidati, func(a, b candidato) int {
		return cmp.Compare(strings.Count(a.percorso, "/"), strings.Count(b.percorso, "/"))
	})
	suoi, quante := make([]string, len(mancanti)), map[string]int{}
	for i, f := range mancanti {
		suoi[i] = uguale(f.scheda().Nome)
		quante[suoi[i]]++
	}

	prese, fatte := map[string]bool{}, map[int64]bool{}
	var trovate []ripresa
	// Per nome, prima chi ha anche la stessa data: un file solo non va alla prima omonima se è di un'altra.
	for _, giro := range []struct{ perNome, conData bool }{{false, false}, {true, true}, {true, false}} {
		for i, foto := range mancanti {
			if fatte[foto.ID] {
				continue
			}
			libera := func(c candidato) bool {
				return !prese[c.segni.Identita] && !diUnAltra(c.segni.Identita, foto.ID)
			}
			var suo *candidato
			if !giro.perNome {
				j := slices.IndexFunc(candidati, func(c candidato) bool {
					return c.segni.Identita == foto.Identita && libera(c)
				})
				if j >= 0 {
					suo = &candidati[j]
				}
			} else {
				omonimi := solo(candidati, func(c candidato) bool { return c.nome == suoi[i] && libera(c) })
				j := slices.IndexFunc(omonimi, func(c candidato) bool {
					return quante[suoi[i]] == 1 && c.percorso == scelta
				})
				if j >= 0 {
					suo = &omonimi[j]
				} else {
					simili := solo(omonimi, func(c candidato) bool {
						return !giro.conData || c.segni.Modificata == foto.Modificata
					})
					suo = migliore(foto, solo(simili, func(c candidato) bool {
						return c.segni.Dimensione == foto.Dimensione
					}))
					if suo == nil && foto.Scatto != nil {
						suo = migliore(foto, solo(simili, func(c candidato) bool {
							l, err := lettore.Leggi(c.percorso)
							return err == nil && l.Scatto != nil && *l.Scatto == *foto.Scatto
						}))
					}
				}
			}
			if suo == nil {
				continue
			}
			letta, err := lettore.Leggi(suo.percorso)
			if err != nil {
				continue
			}
			prese[letta.Identita], fatte[foto.ID] = true, true
			trovate = append(trovate, ripresa{foto, letta})
		}
	}
	return trovate
}

// ritrovaCartella apre il pannello; poi, in fila nel catalogo, si cerca e si ricontrolla la parete.
func (a *App) ritrovaCartella() error {
	err := a.sistema.ScegliRitrova(func(indicata string) {
		a.inFila(func() {
			a.ritrovaIn(a.catalogo.aperte, indicata)
			a.apertura(a.catalogo.aperte)
		})
	})
	return senzaPercorso(err)
}

// ritrovaIn cerca le mancanti della parete aperta accanto a ciò che si è indicato.
func (a *App) ritrovaIn(ids []int64, indicata string) {
	dischi := a.sistema.Dischi()
	var mancanti []Foto
	for _, id := range ids {
		nota := a.nota(id)
		if nota == nil {
			continue
		}
		_, _, trovata := verifica(*nota, a.sistema, dischi, func(i string) bool { return a.diUnAltra(i, id) })
		if !trovata {
			mancanti = append(mancanti, *nota)
		}
	}
	var cambiate []Scheda
	for _, r := range ritrova(indicata, mancanti, a.sistema, a.diUnAltra) {
		if a.aggiorna(&r.nota, r.letta) {
			cambiate = append(cambiate, r.nota.scheda())
		}
	}
	if len(cambiate) > 0 {
		a.chiama("fotoCambiate", cambiate)
	}
	a.chiama("ritrovate", map[string]int{"trovate": len(cambiate), "mancanti": len(mancanti) - len(cambiate)})
}
