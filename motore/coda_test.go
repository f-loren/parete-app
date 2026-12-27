package motore

import (
	"fmt"
	"math"
	"slices"
	"testing"
	"time"
)

const mb uint64 = 1024 * 1024

func piccole(foto int64) Lavoro { return Lavoro{foto, GenerePiccole} }

func interaDi(foto int64) Lavoro { return Lavoro{foto, GenereIntera} }

// prossimo è prendi in una forma confrontabile: foto 0 quando non c'è niente.
func prossimo(c *Coda[int]) Lavoro {
	l, _ := c.prendi()
	return l
}

func prendiTutti(c *Coda[int]) []Lavoro {
	var presi []Lavoro
	for l, ok := c.prendi(); ok; l, ok = c.prendi() {
		presi = append(presi, l)
	}
	return presi
}

func TestSoloIdDiCifreETaglieNote(t *testing.T) {
	for percorso, attesa := range map[string]struct {
		id     int64
		taglia Taglia
	}{
		"/foto/12/miniatura": {12, TagliaMiniatura},
		"/foto/1/piccola":    {1, TagliaPiccola},
		"/foto/1/grande":     {1, TagliaGrande},
		"/foto/1/intera":     {1, TagliaIntera},
	} {
		id, taglia, ok := richiesta(percorso)
		if !ok || id != attesa.id || taglia != attesa.taglia {
			t.Errorf("%s: %d %v %v", percorso, id, taglia, ok)
		}
	}
	for _, no := range []string{
		"",
		"/",
		"/foto/",
		"/foto/1",
		"/foto//miniatura",
		"/foto/-1/miniatura",
		"/foto/+1/miniatura",
		"/foto/1x/miniatura",
		"/foto/99999999999999999999/miniatura",
		"/foto/1/enorme",
		"/foto/1/miniatura/",
		"/foto/1/miniatura/../../x",
		"/foto/../1/miniatura",
		"/altro/1/miniatura",
	} {
		if _, _, ok := richiesta(no); ok {
			t.Errorf("%q è passata", no)
		}
	}
}

func TestCon300InCodaLaNuovaInVistaPassaAvanti(t *testing.T) {
	var c Coda[int]
	for i := int64(1); i <= 100; i++ {
		c.sottofondo(piccole(i), mb)
	}
	for i := int64(101); i <= 400; i++ {
		c.richiedi(piccole(i), mb, 0)
	}
	c.richiedi(piccole(401), mb, 1)
	if l := prossimo(&c); l != piccole(401) {
		t.Fatal(l)
	}
	// Una già in coda richiesta di nuovo torna davanti, anche se era in sottofondo.
	c.richiedi(piccole(50), mb, 2)
	if l := prossimo(&c); l != piccole(50) {
		t.Fatal(l)
	}
}

func TestPrimaLeRichiestePoiIlSottofondoNellOrdine(t *testing.T) {
	var c Coda[int]
	c.sottofondo(piccole(1), mb)
	c.sottofondo(piccole(2), mb)
	c.richiedi(piccole(3), mb, 0)
	presi := []Lavoro{prossimo(&c), prossimo(&c), prossimo(&c), prossimo(&c)}
	if !slices.Equal(presi, []Lavoro{piccole(3), piccole(1), piccole(2), {}}) {
		t.Fatal(presi)
	}
}

func TestChiÈUscitoDallaVistaSiSalta(t *testing.T) {
	var c Coda[int]
	c.richiedi(piccole(1), mb, 10)
	c.richiedi(piccole(2), mb, 20)
	c.sottofondo(piccole(3), mb)
	c.richiedi(piccole(3), mb, 30)
	saltate := c.inVista(map[int64]bool{2: true})
	slices.Sort(saltate)
	if !slices.Equal(saltate, []int{10, 30}) {
		t.Fatal(saltate)
	}
	// La 1 non si fa più; la 3 resta da preparare in sottofondo, senza nessuno che aspetta.
	presi := []Lavoro{prossimo(&c), prossimo(&c), prossimo(&c)}
	if !slices.Equal(presi, []Lavoro{piccole(2), piccole(3), {}}) {
		t.Fatal(presi)
	}
	if chi := c.finito(piccole(3)); len(chi) != 0 {
		t.Fatal(chi)
	}
}

func TestLaGrandeELInteraNonSiSaltanoAncheSeLaFotoNonÈInVista(t *testing.T) {
	for _, genere := range []Genere{GenereGrande, GenereIntera} {
		var c Coda[int]
		lavoro := Lavoro{1, genere}
		c.richiedi(lavoro, mb, 10)
		if chi := c.inVista(map[int64]bool{}); len(chi) != 0 {
			t.Fatal(chi)
		}
		if l := prossimo(&c); l != lavoro {
			t.Fatal(l)
		}
	}
}

func TestLInteraNonSuperaLAreaCheIlMacDisegna(t *testing.T) {
	intera := TagliaIntera
	for _, m := range [][2]int{{6000, 4000}, {9504, 6336}, {8000, 8000}, {16384, 3000}} {
		if intera.latoPer(m[0], m[1]) < max(m[0], m[1]) {
			t.Errorf("%v resta com'è", m)
		}
	}
	for _, m := range [][2]int{
		{8001, 8000}, {12000, 9000}, {9000, 12000}, {16384, 11000}, {40000, 30000}, {40000, 2000},
	} {
		lato := float64(intera.latoPer(m[0], m[1]))
		lungo, breve := float64(max(m[0], m[1])), float64(min(m[0], m[1]))
		corto := math.Ceil(lato * breve / lungo)
		if !(lato < lungo && lato <= 16384) || lato*corto > float64(1<<26) {
			t.Errorf("%v: lato %v", m, lato)
		}
	}
	if l := TagliaGrande.latoPer(12000, 9000); l != 2048 {
		t.Error(l)
	}
}

func TestRestanoSoloLeInterePiùRecenti(t *testing.T) {
	var tutti []copiaDatata
	for _, n := range []int64{3, 1, 4, 2} {
		tutti = append(tutti, copiaDatata{time.Unix(n, 0), fmt.Sprintf("%d.jpg", n)})
	}
	for tieni, attesa := range map[int][]string{2: {"2.jpg", "1.jpg"}, 3: {"1.jpg"}, 4: nil, 5: nil} {
		if via := daTogliere(tutti, tieni); !slices.Equal(via, attesa) {
			t.Errorf("tieni %d: %v", tieni, via)
		}
	}
}

func TestLoStessoLavoroUnaVoltaSolaELeRichiesteDoppieHannoLoStessoEsito(t *testing.T) {
	var c Coda[int]
	c.richiedi(piccole(1), mb, 1)
	c.richiedi(piccole(1), mb, 2)
	if l := prossimo(&c); l != piccole(1) {
		t.Fatal(l)
	}
	c.richiedi(piccole(1), mb, 3)
	c.sottofondo(piccole(1), mb)
	if l, ok := c.prendi(); ok {
		t.Fatal(l)
	}
	// In corso: uscire dalla vista non la toglie più.
	if chi := c.inVista(map[int64]bool{}); len(chi) != 0 {
		t.Fatal(chi)
	}
	if chi := c.finito(piccole(1)); !slices.Equal(chi, []int{1, 2, 3}) {
		t.Fatal(chi)
	}
	if fatte, totale := c.conto(); fatte != 1 || totale != 1 {
		t.Fatal(fatte, totale)
	}
	// La grande e l'intera sono altri lavori.
	c.richiedi(piccole(1), mb, 0)
	for _, genere := range []Genere{GenereGrande, GenereIntera} {
		c.richiedi(Lavoro{1, genere}, mb, 0)
	}
	if n := len(prendiTutti(&c)); n != 3 {
		t.Fatal(n)
	}
}

func TestUnInteraPerVoltaEQuelleInAttesaNonFermanoIlResto(t *testing.T) {
	var c Coda[int]
	c.richiedi(interaDi(1), mb, 1)
	if l := prossimo(&c); l != interaDi(1) {
		t.Fatal(l)
	}
	c.richiedi(piccole(3), mb, 3)
	c.sottofondo(piccole(4), mb)
	// La più nuova e tanto grande da non starci: aspetta senza tenere fermi gli altri.
	c.richiedi(interaDi(2), 900*mb, 2)
	presi := []Lavoro{prossimo(&c), prossimo(&c), prossimo(&c)}
	if !slices.Equal(presi, []Lavoro{piccole(3), piccole(4), {}}) {
		t.Fatal(presi)
	}
	for _, fatto := range []Lavoro{interaDi(1), piccole(3), piccole(4)} {
		c.finito(fatto)
	}
	if l := prossimo(&c); l != interaDi(2) {
		t.Fatal(l)
	}
}

func TestUnInteraNuovaScartaQuelleNonPartiteDelleAltreFoto(t *testing.T) {
	var c Coda[int]
	c.richiedi(interaDi(1), mb, 10)
	if l := prossimo(&c); l != interaDi(1) {
		t.Fatal(l)
	}
	c.richiedi(interaDi(2), mb, 20)
	c.richiedi(piccole(5), mb, 50)
	grande := Lavoro{6, GenereGrande}
	c.richiedi(grande, mb, 60)
	if via := c.richiedi(interaDi(3), mb, 30); !slices.Equal(via, []int{20}) {
		t.Fatal(via)
	}
	// La stessa di nuovo non scarta sé stessa, e le altre copie non scartano nessuna intera.
	if via := c.richiedi(interaDi(3), mb, 31); len(via) != 0 {
		t.Fatal(via)
	}
	if via := c.richiedi(piccole(7), mb, 70); len(via) != 0 {
		t.Fatal(via)
	}
	c.finito(piccole(9)) // uno mai preso: non cambia nulla
	if chi := c.finito(interaDi(1)); !slices.Equal(chi, []int{10}) {
		t.Fatal(chi)
	}
	fatti := prendiTutti(&c)
	slices.SortFunc(fatti, func(a, b Lavoro) int { return int(a.Foto - b.Foto) })
	if !slices.Equal(fatti, []Lavoro{interaDi(3), piccole(5), grande, piccole(7)}) {
		t.Fatal(fatti)
	}
	if chi := c.finito(interaDi(3)); !slices.Equal(chi, []int{30, 31}) {
		t.Fatal(chi)
	}
}

func TestLInteraPesaIlDoppio(t *testing.T) {
	// Con 200 MB già in corso ne restano 200: un'intera da 100 MB ci sta giusta, una di più no.
	for byte, sta := range map[uint64]bool{100 * mb: true, 100*mb + 1: false} {
		var c Coda[int]
		c.richiedi(piccole(1), 200*mb, 0)
		if l := prossimo(&c); l != piccole(1) {
			t.Fatal(l)
		}
		c.richiedi(interaDi(2), byte, 0)
		if _, ok := c.prendi(); ok != sta {
			t.Errorf("%d: %v", byte, ok)
		}
	}
}

func TestAlMassimoQuattroInsiemeE400Mb(t *testing.T) {
	var c Coda[int]
	for i := int64(1); i <= 6; i++ {
		c.sottofondo(piccole(i), mb)
	}
	if n := len(prendiTutti(&c)); n != threadCopie {
		t.Fatal(n)
	}

	c = Coda[int]{}
	for i := int64(1); i <= 5; i++ {
		c.sottofondo(piccole(i), 100*mb)
	}
	c.finito(piccole(9)) // uno mai preso: non cambia nulla
	if n := len(prendiTutti(&c)); n != 4 {
		t.Fatal(n)
	}
	// Appena sopra il limite: tre da 100 e uno da 100 MB + 1.
	c = Coda[int]{}
	for i := int64(1); i <= 3; i++ {
		c.sottofondo(piccole(i), 100*mb)
	}
	c.sottofondo(piccole(4), 100*mb+1)
	if n := len(prendiTutti(&c)); n != 3 {
		t.Fatal(n)
	}
}

func TestUnLavoroEnormeGiraDaSoloEInTestaNonAspettaPerSempre(t *testing.T) {
	var c Coda[int]
	c.richiedi(piccole(1), mb, 0)
	if l := prossimo(&c); l != piccole(1) {
		t.Fatal(l)
	}
	c.sottofondo(piccole(2), 900*mb)
	c.sottofondo(piccole(3), mb)
	// Il piccolo dietro non lo sorpassa.
	if l, ok := c.prendi(); ok {
		t.Fatal(l)
	}
	c.finito(piccole(1))
	if l := prossimo(&c); l != piccole(2) {
		t.Fatal(l)
	}
	if l, ok := c.prendi(); ok {
		t.Fatal(l)
	}
	c.finito(piccole(2))
	if l := prossimo(&c); l != piccole(3) {
		t.Fatal(l)
	}
}

func TestLAvanzamentoContaIlSottofondoERiparte(t *testing.T) {
	var c Coda[int]
	if c.completa() {
		t.Fatal("vuota e completa")
	}
	c.richiedi(piccole(9), mb, 0)
	c.sottofondo(piccole(1), mb)
	c.sottofondo(piccole(2), mb)
	c.sottofondo(piccole(2), mb)
	conto := func(fatte, totale int) {
		t.Helper()
		if f, n := c.conto(); f != fatte || n != totale {
			t.Fatal(f, n)
		}
	}
	conto(0, 2)
	for l, ok := c.prendi(); ok; l, ok = c.prendi() {
		c.finito(l)
	}
	if !c.completa() {
		t.Fatal("non completa")
	}
	conto(2, 2)
	conto(0, 0)
}

func TestIByteStimatiDeiTiffSonoIlDoppio(t *testing.T) {
	for percorso, attesa := range map[string]uint64{"a.jpg": 96_000_000, "a.TIF": 192_000_000} {
		if b := byteStimati(6000, 4000, percorso); b != attesa {
			t.Error(percorso, b)
		}
	}
	if b := byteStimati(10, 10, ""); b != 400 {
		t.Error(b)
	}
}

// Misure assurde non fanno traboccare le somme, e un lavoro chiesto ma mai partito, se lo si dà per
// finito, non scala i conti.
func TestMisureAssurdeELavoroMaiPartitoNonRomponoIConti(t *testing.T) {
	var c Coda[int]
	c.richiedi(piccole(1), mb, 1)
	c.sottofondo(piccole(2), mb)
	if chi := c.finito(piccole(1)); chi != nil || c.finito(piccole(2)) != nil {
		t.Fatal(chi)
	}
	if fatte, totale := c.conto(); fatte != 0 || totale != 1 || c.inCorso != 0 {
		t.Fatal(fatte, totale, c.inCorso)
	}
	if n := len(prendiTutti(&c)); n != 2 {
		t.Fatal(n)
	}

	c = Coda[int]{}
	c.richiedi(piccole(1), mb, 0)
	c.prendi()
	c.richiedi(interaDi(2), math.MaxUint64, 0)
	if l, ok := c.prendi(); ok {
		t.Fatal(l)
	}
	c.finito(piccole(1))
	if l := prossimo(&c); l != interaDi(2) {
		t.Fatal(l)
	}
	c.richiedi(piccole(3), mb, 0)
	if l, ok := c.prendi(); ok {
		t.Fatal(l)
	}
	c.finito(interaDi(2))
	if c.byte != 0 || c.inCorso != 0 {
		t.Fatal(c.byte, c.inCorso)
	}
}
