// Il foglio provini: PDF A4 verticale, 4 × 5 miniature, numero e nome d'origine sotto ognuna. I JPEG
// entrano così come sono; il testo è in Helvetica di base, che copre solo i
// caratteri occidentali (WinAnsi).
//
// Il PDF si scrive a mano: gli stessi dati danno gli stessi byte, quelli di test/foglio-provini.pdf,
// che è il foglio della 0.2.1.

package motore

import (
	"bytes"
	"encoding/binary"
	"fmt"
	"slices"
	"strconv"
	"strings"
)

type provino struct {
	numero string
	// Il nome del file d'origine.
	nome string
	jpeg []byte
}

// Il foglio, in punti PDF.
const (
	foglioLargo   float32 = 595.28
	foglioAlto    float32 = 841.89
	foglioMargine float32 = 36
	foglioTesta   float32 = 34
	foglioPiede   float32 = 22
	foglioColonne         = 4
	foglioRighe           = 5
	foglioCellaL          = (foglioLargo - 2*foglioMargine) / foglioColonne
	foglioCellaA          = (foglioAlto - 2*foglioMargine - foglioTesta - foglioPiede) / foglioRighe
	// Lo spazio sotto la miniatura per numero e nome.
	foglioDidascalia float32 = 18
	foglioAria       float32 = 10
)

// Le larghezze di Helvetica (metriche Adobe) per i codici WinAnsi da 32 a 255, in millesimi.
var larghezze = [224]uint16{
	278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
	556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
	1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
	667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
	333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
	556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584, 350,
	556, 350, 222, 556, 333, 1000, 556, 556, 333, 1000, 667, 333, 1000, 350, 611, 350,
	350, 222, 222, 333, 333, 350, 556, 1000, 333, 1000, 500, 333, 944, 350, 500, 667,
	278, 333, 556, 556, 556, 556, 260, 556, 333, 737, 370, 556, 584, 333, 737, 333,
	400, 584, 333, 333, 333, 556, 537, 278, 333, 333, 365, 556, 834, 834, 834, 611,
	667, 667, 667, 667, 667, 667, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278,
	722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611,
	556, 556, 556, 556, 556, 556, 889, 500, 556, 556, 556, 556, 278, 278, 278, 278,
	556, 556, 556, 556, 556, 556, 556, 584, 611, 556, 556, 556, 556, 500, 556, 500,
}

// I caratteri WinAnsi che in Unicode stanno altrove.
var winansiAlti = map[rune]byte{
	'€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87, 'ˆ': 0x88,
	'‰': 0x89, 'Š': 0x8a, '‹': 0x8b, 'Œ': 0x8c, 'Ž': 0x8e, '‘': 0x91, '’': 0x92, '“': 0x93,
	'”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '˜': 0x98, '™': 0x99, 'š': 0x9a, '›': 0x9b,
	'œ': 0x9c, 'ž': 0x9e, 'Ÿ': 0x9f,
}

// winansi porta un testo in byte WinAnsi, dopo la forma composta (il Mac tiene gli accenti
// scomposti). Ciò che il carattere non ha diventa «?».
func winansi(testo string) []byte {
	var b []byte
	for _, c := range nfc(testo) {
		switch {
		case c >= ' ' && c <= '~' || c >= 0xa0 && c <= 0xff:
			b = append(b, byte(c))
		case winansiAlti[c] != 0:
			b = append(b, winansiAlti[c])
		default:
			b = append(b, '?')
		}
	}
	return b
}

// Le conversioni float32(…) intorno a prodotti e quozienti non sono superflue: senza, su arm64 il
// compilatore può fonderli con la somma vicina e il foglio non sarebbe più quello di riferimento.

func larghezza(testo []byte, corpo float32) float32 {
	var millesimi uint32
	for _, b := range testo {
		millesimi += uint32(larghezze[max(b, 32)-32])
	}
	return float32(float32(millesimi) * corpo / 1000)
}

// accorcia fa stare prima e nome entro largo: si accorcia il nome con «…», tenendo l'estensione.
func accorcia(prima, nome []byte, largo, corpo float32) []byte {
	intero := slices.Concat(prima, nome)
	if larghezza(intero, corpo) <= largo {
		return intero
	}
	punto := bytes.LastIndexByte(nome, '.')
	if punto <= 0 || len(nome)-punto > 6 {
		punto = len(nome)
	}
	radice, estensione := nome[:punto], nome[punto:]
	tagliato := func(n int) []byte { return slices.Concat(prima, radice[:n], []byte{0x85}, estensione) }
	for n := len(radice) - 1; n >= 0; n-- {
		if t := tagliato(n); larghezza(t, corpo) <= largo {
			return t
		}
	}
	return tagliato(0)
}

// misure dà larghezza, altezza e canali di un JPEG a 8 bit, dal segmento SOF.
func misure(jpeg []byte) (largo, alto uint16, canali byte, ok bool) {
	resto, ok := bytes.CutPrefix(jpeg, []byte{0xff, 0xd8})
	if !ok {
		return 0, 0, 0, false
	}
	for len(resto) >= 2 && resto[0] == 0xff {
		marca := resto[1]
		switch {
		// Byte di riempimento prima di un segmento.
		case marca == 0xff:
			resto = resto[1:]
		case marca >= 0xc0 && marca <= 0xcf && marca != 0xc4 && marca != 0xc8 && marca != 0xcc:
			if len(resto) < 10 || resto[4] != 8 {
				return 0, 0, 0, false
			}
			alto, largo = binary.BigEndian.Uint16(resto[5:]), binary.BigEndian.Uint16(resto[7:])
			return largo, alto, resto[9], largo > 0 && alto > 0
		default:
			if len(resto) < 4 {
				return 0, 0, 0, false
			}
			salto := 2 + int(binary.BigEndian.Uint16(resto[2:]))
			if salto > len(resto) {
				return 0, 0, 0, false
			}
			resto = resto[salto:]
		}
	}
	return 0, 0, 0, false
}

// numeroPdf scrive un numero senza virgola se è intero.
func numeroPdf(v float32) string {
	if float32(int32(v)) == v {
		return strconv.Itoa(int(int32(v)))
	}
	return strconv.FormatFloat(float64(v), 'f', -1, 32)
}

// stringaPdf: in chiaro se è tutta ASCII, coi caratteri speciali protetti; altrimenti esadecimale.
// Le parentesi si proteggono solo se non sono appaiate.
func stringaPdf(testo []byte) string {
	if slices.ContainsFunc(testo, func(b byte) bool { return b >= 0x80 }) {
		return fmt.Sprintf("<%X>", testo)
	}
	aperte := 0
	for _, b := range testo {
		if b == '(' {
			aperte++
		} else if b == ')' {
			if aperte--; aperte < 0 {
				break
			}
		}
	}
	var s strings.Builder
	s.WriteByte('(')
	for _, b := range testo {
		switch {
		case b == '\\', aperte != 0 && (b == '(' || b == ')'):
			s.WriteByte('\\')
			s.WriteByte(b)
		case b < ' ' || b > '~':
			fmt.Fprintf(&s, "\\%03o", b)
		default:
			s.WriteByte(b)
		}
	}
	s.WriteByte(')')
	return s.String()
}

func scriviTesto(disegno *bytes.Buffer, x, y, corpo float32, testo []byte) {
	fmt.Fprintf(disegno, "BT\n/H %s Tf\n%s %s Td\n%s Tj\nET\n",
		numeroPdf(corpo), numeroPdf(x), numeroPdf(y), stringaPdf(testo))
}

// scritturaPdf tiene il file e dove comincia ogni oggetto, per la tabella xref.
type scritturaPdf struct {
	bytes.Buffer
	inizi map[int]int
}

func (p *scritturaPdf) oggetto(id int, formato string, a ...any) {
	p.inizi[id] = p.Len()
	fmt.Fprintf(p, "%d 0 obj\n"+formato+"\nendobj\n\n", append([]any{id}, a...)...)
}

// flusso scrive un oggetto con dati; voci sono quelle del dizionario dopo /Length.
func (p *scritturaPdf) flusso(id int, voci string, dati []byte) {
	p.inizi[id] = p.Len()
	fmt.Fprintf(p, "%d 0 obj\n<<\n  /Length %d%s\n>>\nstream\n", id, len(dati), voci)
	p.Write(dati)
	p.WriteString("\nendstream\nendobj\n\n")
}

// foglio è il PDF, con titolo e data in testa a ogni pagina e il numero di pagina in fondo.
func foglio(titolo, data string, provini []provino) ([]byte, error) {
	const illeggibile = Errore("la miniatura non si legge")
	const catalogo, albero, carattere = 1, 2, 3
	pdf := &scritturaPdf{inizi: map[int]int{}}
	pdf.WriteString("%PDF-1.7\n%\x80\x80\x80\x80\n\n")
	pdf.oggetto(catalogo, "<<\n  /Type /Catalog\n  /Pages %d 0 R\n>>", albero)
	pdf.oggetto(carattere, "<<\n  /Type /Font\n  /Subtype /Type1\n  /BaseFont /Helvetica\n  /Encoding /WinAnsiEncoding\n>>")
	ultimo := carattere
	nuovo := func() int { ultimo++; return ultimo }

	quante := (len(provini) + foglioColonne*foglioRighe - 1) / (foglioColonne * foglioRighe)
	dataScritta := winansi(data)
	xData := foglioLargo - foglioMargine - larghezza(dataScritta, 10)
	intestazione := accorcia(nil, winansi(titolo), xData-foglioMargine-16, 14)
	var pagine []string
	p := 0
	for di := range slices.Chunk(provini, foglioColonne*foglioRighe) {
		p++
		var disegno bytes.Buffer
		var immagini strings.Builder
		yTesta := foglioAlto - foglioMargine - 14
		scriviTesto(&disegno, foglioMargine, yTesta, 14, intestazione)
		scriviTesto(&disegno, xData, yTesta, 10, dataScritta)
		for i, pr := range di {
			l, a, canali, ok := misure(pr.jpeg)
			if !ok || canali != 1 && canali != 3 {
				return nil, illeggibile
			}
			spazio := "DeviceRGB"
			if canali == 1 {
				spazio = "DeviceGray"
			}
			id := nuovo()
			pdf.flusso(id, fmt.Sprintf("\n  /Type /XObject\n  /Subtype /Image\n  /Filter /DCTDecode\n  /Width %d\n  /Height %d\n  /ColorSpace /%s\n  /BitsPerComponent 8", l, a, spazio), pr.jpeg)

			x := foglioMargine + float32(float32(i%foglioColonne)*foglioCellaL)
			fondo := foglioAlto - foglioMargine - foglioTesta - float32(float32(i/foglioColonne+1)*foglioCellaA)
			largo, alto := foglioCellaL-foglioAria, foglioCellaA-foglioDidascalia-float32(foglioAria/2)
			scala := min(largo/float32(l), alto/float32(a))
			disegnata, altezza := float32(float32(l)*scala), float32(float32(a)*scala)
			fmt.Fprintf(&disegno, "q\n%s 0 0 %s %s %s cm\n/I%d Do\nQ\n",
				numeroPdf(disegnata), numeroPdf(altezza),
				numeroPdf(x+float32((foglioCellaL-disegnata)/2)),
				numeroPdf(fondo+foglioDidascalia+float32((alto-altezza)/2)), i)
			fmt.Fprintf(&immagini, "\n      /I%d %d 0 R", i, id)

			sotto := accorcia(winansi(pr.numero+" · "), winansi(pr.nome), largo, 8)
			scriviTesto(&disegno, x+float32((foglioCellaL-larghezza(sotto, 8))/2), fondo+7, 8, sotto)
		}
		inFondo := winansi(fmt.Sprintf("%d / %d", p, quante))
		scriviTesto(&disegno, float32((foglioLargo-larghezza(inFondo, 9))/2), foglioMargine, 9, inFondo)

		pagina, contenuto := nuovo(), nuovo()
		pdf.flusso(contenuto, "", bytes.TrimSuffix(disegno.Bytes(), []byte("\n")))
		pdf.oggetto(pagina, "<<\n  /Type /Page\n  /MediaBox [0 0 %s %s]\n  /Parent %d 0 R\n  /Contents %d 0 R\n"+
			"  /Resources <<\n    /Font <<\n      /H %d 0 R\n    >>\n    /XObject <<%s\n    >>\n  >>\n>>",
			numeroPdf(foglioLargo), numeroPdf(foglioAlto), albero, contenuto, carattere, immagini.String())
		pagine = append(pagine, fmt.Sprintf("%d 0 R", pagina))
	}
	pdf.oggetto(albero, "<<\n  /Type /Pages\n  /Kids [%s]\n  /Count %d\n>>", strings.Join(pagine, " "), len(pagine))

	tabella := pdf.Len()
	fmt.Fprintf(pdf, "xref\n0 %d\n0000000000 65535 f\r\n", ultimo+1)
	for id := 1; id <= ultimo; id++ {
		fmt.Fprintf(pdf, "%010d 00000 n\r\n", pdf.inizi[id])
	}
	fmt.Fprintf(pdf, "trailer\n<<\n  /Size %d\n  /Root %d 0 R\n>>\nstartxref\n%d\n%%%%EOF", ultimo+1, catalogo, tabella)
	return pdf.Bytes(), nil
}
