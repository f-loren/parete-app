package motore

import (
	"bytes"
	"fmt"
	"os"
	"regexp"
	"slices"
	"strconv"
	"testing"
)

// jpegFinto è solo l'intestazione di un JPEG: basta a chi legge le misure, non a chi lo disegna.
func jpegFinto(l, a uint16, canali byte) []byte {
	return []byte{0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc2, 0, 11, 8,
		byte(a >> 8), byte(a), byte(l >> 8), byte(l), canali, 1, 0x11, 0, 0xff, 0xd9}
}

func proviniFinti(quanti int) []provino {
	var p []provino
	for n := 1; n <= quanti; n++ {
		p = append(p, provino{fmt.Sprintf("%02d", n), fmt.Sprintf("DSC_%d.jpg", n), jpegFinto(40, 30, 3)})
	}
	return p
}

// Il file di riferimento è il foglio della 0.2.1: si confronta byte per byte.
func TestIlFoglioEUgualeAlRiferimento(t *testing.T) {
	atteso := deve[[]byte](t)(os.ReadFile("../test/foglio-provini.pdf"))
	avuto := deve[[]byte](t)(foglio("Mare d’inverno, perché", "22/12/2026", proviniFinti(21)))
	if !bytes.Equal(avuto, atteso) {
		t.Fatal("il foglio provini non è più quello di riferimento")
	}
}

func TestVentiPerPagina(t *testing.T) {
	for quanti, pagine := range map[int]int{1: 1, 20: 1, 21: 2, 41: 3} {
		pdf, err := foglio("mare", "22/12/2026", proviniFinti(quanti))
		if err != nil {
			t.Fatal(err)
		}
		if !bytes.Contains(pdf, fmt.Appendf(nil, "/Count %d", pagine)) ||
			!bytes.Contains(pdf, fmt.Appendf(nil, "(%d / %d)", pagine, pagine)) {
			t.Error(quanti)
		}
	}
}

func TestIGrigiRestanoGrigiECiòCheNonÈUnJpegSiRifiuta(t *testing.T) {
	uno := func(jpeg []byte) ([]byte, error) {
		p := proviniFinti(1)
		p[0].jpeg = jpeg
		return foglio("x", "d", p)
	}
	for canali, spazio := range map[byte]string{1: "/DeviceGray", 3: "/DeviceRGB"} {
		pdf, err := uno(jpegFinto(4, 3, canali))
		if err != nil || !bytes.Contains(pdf, []byte(spazio)) {
			t.Error(canali, err)
		}
	}
	l, a, c, ok := misure(jpegFinto(640, 480, 3))
	if !ok || l != 640 || a != 480 || c != 3 {
		t.Error(l, a, c, ok)
	}
	for _, no := range [][]byte{
		{},
		[]byte("PNG"),
		{0xff, 0xd8},
		jpegFinto(4, 3, 4),
		jpegFinto(0, 3, 3),
		jpegFinto(4, 3, 3)[:14],
	} {
		if _, err := uno(no); err == nil {
			t.Errorf("%x è passato", no)
		}
	}
}

func TestAccentiCompostiEScompostiECaratteriCheMancano(t *testing.T) {
	for testo, attesa := range map[string]string{
		"Città è":                "Citt\xe0 \xe8",
		"Citta\u0300 e\u0300":    "Citt\xe0 \xe8",
		"€ “a” – 海\n🌊":           "\x80 \x93a\x94 \x96 ???",
		"a\x7f\u0085b\ufffd.jpg": "a??b?.jpg",
	} {
		if b := winansi(testo); string(b) != attesa {
			t.Errorf("%q: %x", testo, b)
		}
	}
}

func TestIlNomeSiAccorciaTenendoLEstensione(t *testing.T) {
	// «a» è 556 millesimi: a corpo 10 sono 5,56 punti.
	atteso(t, larghezza([]byte("aa"), 10), float32(11.12))
	atteso(t, string(accorcia([]byte("1 "), []byte("a.jpg"), 200, 8)), "1 a.jpg")
	for _, nome := range [][]byte{[]byte("una_foto_dal_nome_lunghissimo_0412.jpeg"), bytes.Repeat([]byte("W"), 90)} {
		corto := accorcia([]byte("01 \xb7 "), nome, 120, 8)
		if larghezza(corto, 8) > 120 {
			t.Error("largo", corto)
		}
		if !bytes.HasPrefix(corto, []byte("01 \xb7 ")) || !slices.Contains(corto, 0x85) {
			t.Errorf("%q", corto)
		}
		// Il taglio è il più lungo che ci sta.
		if larghezza(corto, 8) <= 100 {
			t.Error("corto", corto)
		}
	}
	if c := accorcia(nil, []byte("abcdefghijklmnopqrstuvwxyz.jpg"), 60, 8); !bytes.HasSuffix(c, []byte("\x85.jpg")) {
		t.Errorf("%q", c)
	}
}

// Solo Go, perché lo scrittore di PDF è nostro: stringhe protette, JPEG interi, tabella xref giusta.
func TestIlPdfÈBenFormato(t *testing.T) {
	for testo, attesa := range map[string]string{
		"a (b) c":   "(a (b) c)",
		"1) a":      `(1\) a)`,
		"((a)":      `(\(\(a\))`,
		`a\b`:       `(a\\b)`,
		"a\nb\rc":   `(a\012b\015c)`,
		"\xe0 (\\)": "<E020285C29>",
	} {
		atteso(t, stringaPdf([]byte(testo)), attesa)
	}

	jpeg, err := os.ReadFile(fotoDiProva + "/orientamento-6.jpg")
	if err != nil {
		t.Fatal(err)
	}
	p := proviniFinti(21)
	p[0].jpeg, p[20].jpeg = jpeg, jpeg
	pdf, err := foglio("mare", "d", p)
	if err != nil {
		t.Fatal(err)
	}
	atteso(t, bytes.Count(pdf, slices.Concat([]byte("\nstream\n"), jpeg, []byte("\nendstream"))), 2)

	inizio := regexp.MustCompile(`startxref\n(\d+)\n%%EOF$`).FindSubmatch(pdf)
	tabella, _ := strconv.Atoi(string(inizio[1]))
	if !bytes.HasPrefix(pdf[tabella:], []byte("xref\n")) {
		t.Fatal("startxref non porta alla tabella")
	}
	voci := regexp.MustCompile(`(\d{10}) 00000 n\r\n`).FindAllSubmatch(pdf[tabella:], -1)
	atteso(t, len(voci), 3+21+2*2)
	for i, v := range voci {
		dove, _ := strconv.Atoi(string(v[1]))
		if !bytes.HasPrefix(pdf[dove:], fmt.Appendf(nil, "%d 0 obj\n", i+1)) {
			t.Fatalf("l'oggetto %d non è a %d", i+1, dove)
		}
	}
}
