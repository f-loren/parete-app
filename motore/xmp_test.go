package motore

import (
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"
)

// diArchivista: la sua forma: liste, famiglie, rifiutate, firma.
func diArchivista(soggetto, gerarchia, rifiutate []string) string {
	lista := func(voci []string) string {
		var s strings.Builder
		for _, v := range voci {
			s.WriteString("<rdf:li>" + v + "</rdf:li>\n")
		}
		return s.String()
	}
	return `<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/" x:xmptk="Archivista">
 <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
  <rdf:Description rdf:about=""
    xmlns:dc="http://purl.org/dc/elements/1.1/"
    xmlns:lr="http://ns.adobe.com/lightroom/1.0/"
    xmlns:archivista="urn:di-prova:archivista">
   <dc:subject><rdf:Bag>` + lista(soggetto) + `</rdf:Bag></dc:subject>
   <lr:hierarchicalSubject><rdf:Bag>` + lista(gerarchia) + `</rdf:Bag></lr:hierarchicalSubject>
   <archivista:rifiutate><rdf:Bag>` + lista(rifiutate) + `</rdf:Bag></archivista:rifiutate>
  </rdf:Description>
 </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`
}

func paroleDi(t *testing.T, testo string) []string {
	t.Helper()
	p, letto := parole(testo)
	if !letto {
		t.Fatalf("rotto: %s", testo)
	}
	return p
}

func TestListeEFamiglieSenzaRipetizioni(t *testing.T) {
	x := diArchivista(
		[]string{"mare", "persone", "albero", "Città &amp; porto", "caff&#232;"},
		[]string{"natura|pianta|albero", "Mie|Mare", "Mie|porto"},
		nil,
	)
	uguali(t, paroleDi(t, x), []string{"mare", "persone", "albero", "Città & porto", "caffè", "natura", "pianta", "porto"})
}

func TestLeRifiutateSeNeVannoConLeLoroFamiglie(t *testing.T) {
	x := diArchivista(
		[]string{"mare", "cane", "Gatto"},
		[]string{"animale|cane", "animale|gatto", "luogo|mare"},
		[]string{"Cane", "animale|gatto"},
	)
	uguali(t, paroleDi(t, x), []string{"mare", "luogo"})
}

// Prefissi diversi da quelli soliti, e gli stessi prefissi per altri spazi.
func TestContaLoSpazioDeiNomiNonIlPrefisso(t *testing.T) {
	x := `<r:RDF xmlns:r="http://www.w3.org/1999/02/22-rdf-syntax-ns#"
            xmlns:a="http://purl.org/dc/elements/1.1/" xmlns:b="http://ns.adobe.com/lightroom/1.0/">
          <r:Description b:hierarchicalSubject="luogo|lago">
            <a:subject><r:Seq><r:li>mare</r:li><r:li><![CDATA[porto]]></r:li></r:Seq></a:subject>
            <dc:subject xmlns:dc="urn:altro"><r:Seq><r:li>no</r:li></r:Seq></dc:subject>
          </r:Description></r:RDF>`
	uguali(t, paroleDi(t, x), []string{"mare", "porto", "luogo", "lago"})
}

// «rifiutate» vale in qualunque spazio tranne DC e LR, ma uno spazio ci vuole.
func TestSenzaSpazioNonÈNessunCampo(t *testing.T) {
	di := func(dentro string) []string {
		return paroleDi(t, `<d xmlns:dc="http://purl.org/dc/elements/1.1/" `+dentro+`</d>`)
	}
	for _, niente := range []string{
		`dc:subject="mare"><rifiutate>mare</rifiutate>`,
		`dc:subject="mare"><mio:rifiutate>mare</mio:rifiutate>`,
		`dc:subject="mare"><e rifiutate="mare"/>`,
		`dc:subject="mare"><e mio:rifiutate="mare"/>`,
		`dc:subject="mare"><dc:rifiutate>mare</dc:rifiutate>`,
	} {
		uguali(t, di(niente), []string{"mare"})
	}
	uguali(t, di(`dc:subject="mare"><e xmlns="urn:x"><rifiutate>mare</rifiutate></e>`), []string{})
	uguali(t, di(`xmlns:a="urn:a" dc:subject="mare" a:rifiutate="mare">`), []string{})
	// Nemmeno gli altri due campi.
	uguali(t, di(`><subject>no</subject><altro:subject>no</altro:subject>`), []string{})
}

func TestAttributiElementiVuotiETestoSenzaLista(t *testing.T) {
	x := `<d xmlns:dc="http://purl.org/dc/elements/1.1/" dc:subject="faro">
            <dc:subject>molo</dc:subject><e dc:subject="boa"/></d>`
	uguali(t, paroleDi(t, x), []string{"faro", "molo", "boa"})
	uguali(t, paroleDi(t, "<niente/>"), []string{})
}

func TestUnXmpRottoNonDiceNiente(t *testing.T) {
	intero := diArchivista([]string{"mare"}, nil, nil)
	for _, rotto := range []string{
		"",
		"non sono xml",
		"<a><b></a>",
		"</a>",
		intero[:len(intero)/2],
		`<d xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:subject>&ignota;</dc:subject></d>`,
		"<d><!-- \xff --></d>",
	} {
		if p, letto := parole(rotto); letto {
			t.Errorf("%q: %v", rotto, p)
		}
	}
}

func TestBomCodificaDichiarataELimiti(t *testing.T) {
	testa := `<d xmlns:dc="http://purl.org/dc/elements/1.1/">`
	x := "\ufeff<?xml version=\"1.0\" encoding=\"ISO-8859-1\"?>" + testa + "<dc:subject>città</dc:subject></d>"
	uguali(t, paroleDi(t, x), []string{"città"})

	voci := []string{strings.Repeat("è", lunghezzaMassima+1), strings.Repeat("è", lunghezzaMassima)}
	for i := range paroleMassime {
		voci = append(voci, strconv.Itoa(i))
	}
	p := paroleDi(t, diArchivista(voci, nil, nil))
	uguali(t, []any{len(p), p[0]}, []any{paroleMassime, voci[1]})
}

func dataAl(t *testing.T, file string, secondi int64) {
	t.Helper()
	ok(t, os.Chtimes(file, time.Unix(secondi, 0), time.Unix(secondi, 0)))
}

func TestLeDueFormeDelNomeESiRileggeSoloSeCambiaLaData(t *testing.T) {
	c := t.TempDir()
	foto := filepath.Join(c, "DSC_0412.jpg")
	legge := func(letta *int64) []any {
		data, nuove, cambia := rileggi(foto, letta)
		return []any{data, nuove, cambia}
	}
	al := func(ms int64) *int64 { return &ms }
	niente := []any{(*int64)(nil), []string(nil), false}
	uguali(t, legge(nil), niente) // nessun sidecar

	corto := filepath.Join(c, "DSC_0412.xmp")
	scriviCatalogo(t, corto, diArchivista([]string{"mare"}, nil, nil))
	dataAl(t, corto, 100)
	uguali(t, legge(nil), []any{al(100_000), []string{"mare"}, true})
	uguali(t, legge(al(100_000)), niente) // stessa data

	// `foto.jpg.xmp` viene prima.
	intero := filepath.Join(c, "DSC_0412.jpg.xmp")
	scriviCatalogo(t, intero, diArchivista([]string{"persone"}, nil, nil))
	dataAl(t, intero, 200)
	uguali(t, legge(al(100_000)), []any{al(200_000), []string{"persone"}, true})

	// Rotto o enorme: resta ciò che c'era.
	scriviCatalogo(t, intero, "<a>")
	dataAl(t, intero, 300)
	uguali(t, legge(al(200_000)), niente)
	scriviCatalogo(t, intero, "<a>"+strings.Repeat(" ", sidecarMassimo)+"</a>")
	dataAl(t, intero, 400)
	uguali(t, legge(al(200_000)), niente)

	// Sparito: le parole se ne vanno.
	ok(t, os.Remove(intero))
	ok(t, os.Remove(corto))
	uguali(t, legge(al(200_000)), []any{(*int64)(nil), []string{}, true})
}

// intatto: il sidecar ha ancora quei byte e quella data.
func intatto(t *testing.T, file, testo string, secondi int64) {
	t.Helper()
	uguali(t, string(deve[[]byte](t)(os.ReadFile(file))), testo)
	uguali(t, deve[os.FileInfo](t)(os.Stat(file)).ModTime().UnixMilli(), secondi*1000)
}

func TestLeggereNonToccaIlSidecar(t *testing.T) {
	c := t.TempDir()
	file := filepath.Join(c, "a.jpg.xmp")
	testo := diArchivista([]string{"mare"}, nil, nil)
	scriviCatalogo(t, file, testo)
	dataAl(t, file, 1_000)
	_, _, cambia := rileggi(filepath.Join(c, "a.jpg"), nil)
	uguali(t, cambia, true)
	intatto(t, file, testo, 1_000)
}
