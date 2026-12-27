// Che cosa preparare e in che ordine: la coda delle copie, e gli indirizzi che le chiedono. Solo la
// struttura, senza goroutine e senza disco: quelli stanno nel gestore, che la protegge con un mutex.

package motore

import (
	"cmp"
	"math"
	"slices"
	"strconv"
	"strings"
	"time"
)

const (
	threadCopie = 4
	// Quanta decodifica insieme, stimata: circa quattro JPEG da 24 MP.
	byteInsieme uint64 = 400 * 1024 * 1024
	// L'area massima della copia intera, per la memoria: una da 108 MP portava l'app a 1,2 GB,
	// ridotta a 0,7 (24/12).
	// shortcut: un originale oltre 64 MP (scansioni) si vede un po' ridotto; a tasselli se serve di più.
	areaIntera = 64e6
	// Quante copie intere restano su disco, le più recenti.
	intereTenute = 20
)

type Taglia int

const (
	TagliaMiniatura Taglia = iota
	TagliaPiccola
	TagliaGrande
	TagliaIntera
)

var taglie = []Taglia{TagliaMiniatura, TagliaPiccola, TagliaGrande, TagliaIntera}

func (t Taglia) lato() int { return [...]int{400, 100, 2048, 16384}[t] }

// latoPer è il lato lungo della copia di una foto w×h: l'intera ha anche un'area massima.
func (t Taglia) latoPer(w, h int) int {
	area := float64(w) * float64(h)
	if t != TagliaIntera || area <= areaIntera {
		return t.lato()
	}
	return min(t.lato(), int(float64(max(w, h))*math.Sqrt(areaIntera/area)))
}

func (t Taglia) nome() string { return [...]string{"miniatura", "piccola", "grande", "intera"}[t] }

// genere è il lavoro che prepara questa copia.
func (t Taglia) genere() Genere {
	return [...]Genere{GenerePiccole, GenerePiccole, GenereGrande, GenereIntera}[t]
}

// nomeCopia è il nome del file di una copia: chiave (id, data, dimensione dell'originale) e taglia.
func nomeCopia(chiave string, t Taglia) string { return chiave + "-" + t.nome() + ".jpg" }

// richiesta legge il percorso /foto/<id>/<taglia>: solo un id di cifre e una taglia che esiste.
// Tutto il resto non è una richiesta.
func richiesta(percorso string) (int64, Taglia, bool) {
	resto, ok := strings.CutPrefix(percorso, "/foto/")
	if !ok {
		return 0, 0, false
	}
	id, taglia, ok := strings.Cut(resto, "/")
	// ParseInt da solo accetterebbe anche il segno.
	if !ok || strings.Trim(id, "0123456789") != "" {
		return 0, 0, false
	}
	n, err := strconv.ParseInt(id, 10, 64)
	i := slices.IndexFunc(taglie, func(t Taglia) bool { return t.nome() == taglia })
	if err != nil || i < 0 {
		return 0, 0, false
	}
	return n, taglie[i], true
}

// byteStimati è la memoria che serve per decodificare: 4 byte per punto, 8 per i TIFF (scansioni a
// 16 bit). Il percorso può essere vuoto.
func byteStimati(larghezza, altezza int, percorso string) uint64 {
	per := uint64(4)
	if e := estensioneDi(percorso); strings.EqualFold(e, "tif") || strings.EqualFold(e, "tiff") {
		per = 8
	}
	return uint64(larghezza) * uint64(altezza) * per
}

// Genere è che cosa fa un lavoro: le due copie piccole (si scrivono insieme), quella grande o quella
// intera.
type Genere int

const (
	GenerePiccole Genere = iota
	GenereGrande
	GenereIntera
)

// taglie sono le copie che il lavoro scrive, dalla più grande.
func (g Genere) taglie() []Taglia {
	switch g {
	case GenerePiccole:
		return []Taglia{TagliaMiniatura, TagliaPiccola}
	case GenereGrande:
		return []Taglia{TagliaGrande}
	default:
		return []Taglia{TagliaIntera}
	}
}

type Lavoro struct {
	Foto   int64
	Genere Genere
}

type copiaDatata struct {
	quando   time.Time
	percorso string
}

// daTogliere dice, fra i file, quali togliere: tutti tranne i tieni più recenti.
func daTogliere(file []copiaDatata, tieni int) []string {
	file = slices.Clone(file)
	slices.SortFunc(file, func(a, b copiaDatata) int {
		return cmp.Or(b.quando.Compare(a.quando), cmp.Compare(b.percorso, a.percorso))
	})
	var via []string
	for _, f := range file[min(tieni, len(file)):] {
		via = append(via, f.percorso)
	}
	return via
}

type voceCoda[R any] struct {
	byte uint64
	// Cresce a ogni richiesta: la più nuova è quella che si vede adesso.
	turno uint64
	// Da preparare comunque: conta nell'avanzamento e non si butta.
	sottofondo bool
	inCorso    bool
	attesa     []R
}

// Coda: R è chi aspetta la risposta. Prima le richieste (le stampe in vista, dalla più nuova), poi il
// sottofondo nell'ordine del catalogo; lo stesso lavoro non va mai due volte insieme. Il valore zero è
// una coda vuota; non è sicura fra goroutine.
type Coda[R any] struct {
	voci    map[Lavoro]*voceCoda[R]
	turno   uint64
	byte    uint64
	inCorso int
	fatte   int
	totale  int
}

// somma si ferma al massimo invece di ripartire da zero: una misura assurda non deve aprire la coda.
func somma(a, b uint64) uint64 {
	if a > math.MaxUint64-b {
		return math.MaxUint64
	}
	return a + b
}

func (c *Coda[R]) voce(l Lavoro, byte uint64) *voceCoda[R] {
	c.turno++
	// L'intera tiene insieme due immagini a misura piena (ImageIO e in_srgb): pesa il doppio.
	if l.Genere == GenereIntera {
		byte = somma(byte, byte)
	}
	v := c.voci[l]
	if v == nil {
		if c.voci == nil {
			c.voci = map[Lavoro]*voceCoda[R]{}
		}
		v = &voceCoda[R]{byte: byte, turno: c.turno}
		c.voci[l] = v
	}
	return v
}

// richiedi: la pagina chiede una copia che non c'è ancora. Di intere serve solo l'ultima chiesta:
// quelle di altre foto non ancora partite si scartano, e chi le aspettava viene restituito (risposta
// vuota).
func (c *Coda[R]) richiedi(l Lavoro, byte uint64, chi R) []R {
	var scartate []R
	if l.Genere == GenereIntera {
		for altro, v := range c.voci {
			if !v.inCorso && altro.Genere == GenereIntera && altro.Foto != l.Foto {
				scartate = append(scartate, v.attesa...)
				delete(c.voci, altro)
			}
		}
	}
	v := c.voce(l, byte)
	v.turno = c.turno
	v.attesa = append(v.attesa, chi)
	return scartate
}

func (c *Coda[R]) sottofondo(l Lavoro, byte uint64) {
	if v := c.voce(l, byte); !v.sottofondo {
		v.sottofondo = true
		c.totale++
	}
}

// inVista riceve le stampe in vista adesso: chi aspetta una foto che non c'è più viene restituito
// (avrà una risposta vuota) e il suo lavoro resta solo se è anche in sottofondo. La grande e l'intera
// restano: le chiede la foto grande, che passa anche a foto fuori dalla vista della parete.
func (c *Coda[R]) inVista(foto map[int64]bool) []R {
	var saltate []R
	for l, v := range c.voci {
		if v.inCorso || l.Genere != GenerePiccole || foto[l.Foto] {
			continue
		}
		saltate = append(saltate, v.attesa...)
		v.attesa = nil
		if !v.sottofondo {
			delete(c.voci, l)
		}
	}
	return saltate
}

// prendi dà il prossimo lavoro da fare, se ci sta. Uno che non ci sta blocca gli altri finché non si
// libera spazio: così anche una scansione enorme tocca, da sola.
func (c *Coda[R]) prendi() (Lavoro, bool) {
	if c.inCorso >= threadCopie {
		return Lavoro{}, false
	}
	// Un'intera per volta: le altre aspettano senza fermare il resto.
	intera := false
	for l, v := range c.voci {
		intera = intera || v.inCorso && l.Genere == GenereIntera
	}
	var scelto Lavoro
	var voce *voceCoda[R]
	var gruppo int
	var peso uint64
	// I turni sono tutti diversi: la scelta non dipende dall'ordine della mappa.
	for l, v := range c.voci {
		if v.inCorso || intera && l.Genere == GenereIntera {
			continue
		}
		// Prima chi qualcuno aspetta (turno alto), poi il sottofondo (turno basso).
		g, p := 0, math.MaxUint64-v.turno
		if len(v.attesa) > 0 {
			g, p = 1, v.turno
		}
		if voce == nil || g > gruppo || g == gruppo && p > peso {
			scelto, voce, gruppo, peso = l, v, g, p
		}
	}
	if voce == nil || c.byte > 0 && somma(c.byte, voce.byte) > byteInsieme {
		return Lavoro{}, false
	}
	voce.inCorso = true
	c.byte = somma(c.byte, voce.byte)
	c.inCorso++
	return scelto, true
}

// finito: il lavoro è finito (bene o male); restituisce chi lo aspettava. Un lavoro mai preso non
// cambia nulla.
func (c *Coda[R]) finito(l Lavoro) []R {
	v := c.voci[l]
	if v == nil || !v.inCorso {
		return nil
	}
	delete(c.voci, l)
	c.byte -= min(c.byte, v.byte)
	c.inCorso--
	if v.sottofondo {
		c.fatte++
	}
	return v.attesa
}

func (c *Coda[R]) completa() bool { return c.totale > 0 && c.fatte == c.totale }

// conto dà (fatte, totale) del sottofondo; arrivati in fondo si riparte da zero.
func (c *Coda[R]) conto() (fatte, totale int) {
	fatte, totale = c.fatte, c.totale
	if c.completa() {
		c.fatte, c.totale = 0, 0
	}
	return fatte, totale
}
