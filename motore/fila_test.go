// Il catalogo nell'app intera: le parole dei sidecar e «Ritrova cartella…».

package motore

import (
	"os"
	"strings"
	"testing"
)

// sidecarAl scrive un sidecar di Archivista con quella data; rende percorso e testo.
func (p *prova) sidecarAl(nome string, secondi int64, parole ...string) (string, string) {
	p.t.Helper()
	testo := diArchivista(parole, nil, nil)
	file := p.file(nome, testo)
	dataAl(p.t, file, secondi)
	return file, testo
}

func contiene(t *testing.T, testo, parte string) {
	t.Helper()
	if !strings.Contains(testo, parte) {
		t.Fatalf("%s non contiene %s", testo, parte)
	}
}

func TestLeParoleDelSidecarSeguonoLaFoto(t *testing.T) {
	p := nuovaProva(t)
	foto := p.file("a.jpg", "la foto")
	sidecar, testo := p.sidecarAl("a.jpg.xmp", 100, "mare")
	p.app.Rilascia([]string{foto}, nil, nil)
	p.s.aspetta(t, "rilascio")
	p.va("cataloga", `{"giro":1}`)
	contiene(t, p.s.aspetta(t, "entrate"), `"parole":["mare"]`)
	intatto(t, sidecar, testo, 100)

	// ricontrolla rende ciò che è cambiato, vuoto se niente.
	ricontrolla := func() string {
		t.Helper()
		p.attendiCatalogo()
		p.s.scarta("")
		p.app.Ritorno()
		p.attendiCatalogo()
		cambiate := ""
		for {
			select {
			case e := <-p.s.eventi:
				if e.funzione == "fotoCambiate" {
					cambiate += e.dato
				}
			default:
				return cambiate
			}
		}
	}
	uguali(t, ricontrolla(), "")

	// Cambia il sidecar, non la foto.
	sidecar, testo = p.sidecarAl("a.jpg.xmp", 200, "persone")
	contiene(t, ricontrolla(), `"parole":["persone"]`)
	intatto(t, sidecar, testo, 200)

	// Cambiano tutti e due insieme.
	p.file("a.jpg", "la foto, ritoccata")
	sidecar, testo = p.sidecarAl("a.jpg.xmp", 300, "porto")
	contiene(t, ricontrolla(), `"parole":["porto"]`)
	intatto(t, sidecar, testo, 300)

	ok(t, os.Remove(sidecar))
	contiene(t, ricontrolla(), `"parole":[]`)
	uguali(t, p.app.nota(1).Xmp, (*int64)(nil))
}

func TestConIlDiscoStaccatoLeParoleRestano(t *testing.T) {
	p := nuovaProva(t)
	letta := leggiFinta(t, p.file("disco/b.jpg", "sul disco"))
	letta.Percorso = "/Volumes/Foto/b.jpg"
	registraDb(t, p.app.db, letta)
	data := int64(100_000)
	deve[Foto](t)(p.app.db.segnaParole(1, &data, []string{"mare"}))
	p.va("verifica_foto", `{"ids":[1]}`)
	uguali(t, p.s.aspetta(t, "mancanti"), `{"foto":[1],"mancanti":[1]}`)
	p.attendiCatalogo()
	uguali(t, p.app.nota(1).Parole, []string{"mare"})
}

func TestRitrovaCartella(t *testing.T) {
	p := nuovaProva(t)
	foto := p.registra("vecchia/a.jpg", "vecchia/b.jpg")
	p.va("verifica_foto", `{"ids":[1,2]}`)
	uguali(t, p.s.aspetta(t, "mancanti"), `{"foto":[1,2],"mancanti":[]}`)

	// «a» va in un'altra cartella col suo sidecar, «b» sparisce.
	sidecar, testo := p.sidecarAl("nuova/a.jpg.xmp", 100, "mare")
	ok(t, os.Rename(p.radice+"/vecchia/a.jpg", p.radice+"/nuova/a.jpg"))
	ok(t, os.Remove(p.radice+"/vecchia/b.jpg"))
	p.s.ritrova = p.radice + "/nuova"
	uguali(t, p.va("ritrova_cartella", ""), "null")
	contiene(t, p.s.aspetta(t, "fotoCambiate"), `[{"id":1,`)
	uguali(t, p.s.aspetta(t, "ritrovate"), `{"mancanti":1,"trovate":1}`)
	// Al suo nuovo posto si leggono anche le parole.
	contiene(t, p.s.aspetta(t, "fotoCambiate"), `"parole":["mare"]`)
	uguali(t, p.s.aspetta(t, "mancanti"), `{"foto":[1,2],"mancanti":[2]}`)
	p.attendiCatalogo()
	uguali(t, *p.app.nota(1).Percorso, p.radice+"/nuova/a.jpg")
	uguali(t, *p.app.nota(2).Percorso, *foto[1].Percorso)
	intatto(t, sidecar, testo, 100)

	// Senza mancanti il conto arriva lo stesso, e niente foto cambiate.
	p.va("verifica_foto", `{"ids":[1]}`)
	p.attendiCatalogo()
	p.s.scarta("")
	p.va("ritrova_cartella", "")
	p.attendiCatalogo()
	evento := <-p.s.eventi
	uguali(t, []string{evento.funzione, evento.dato}, []string{"ritrovate", `{"mancanti":0,"trovate":0}`})
}
