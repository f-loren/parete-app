//go:build darwin && prove

// Sul Mac: immagini, identità, segnalibri e dischi coi file di test/foto/, più l'uscita e la copia identica.

package main

import (
	"bytes"
	"encoding/binary"
	"errors"
	"image"
	_ "image/jpeg"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"testing"

	"github.com/wailsapp/wails/v3/pkg/application"

	"github.com/f-loren/parete/motore"
)

// L'applicazione di Wails nasce sul thread principale, come nell'app.
func init() { runtime.LockOSThread() }

var chiestoAWails bool

func TestMain(m *testing.M) {
	application.New(application.Options{Name: "Prove", ShouldQuit: func() bool {
		chiestoAWails = true
		return true
	}})
	os.Exit(m.Run())
}

var m = &mac{}

func diProva(nome string) string {
	p, _ := filepath.Abs(filepath.Join("../test/foto", nome))
	return p
}

func leggiByte(t *testing.T, file string) []byte {
	t.Helper()
	dati, err := os.ReadFile(file)
	if err != nil {
		t.Fatal(err)
	}
	return dati
}

func scrivi(t *testing.T, dati []byte) string {
	t.Helper()
	f := filepath.Join(t.TempDir(), "a.jpg")
	if err := os.WriteFile(f, dati, 0o644); err != nil {
		t.Fatal(err)
	}
	return f
}

func leggi(t *testing.T, percorso string) motore.Letta {
	t.Helper()
	l, err := m.Leggi(percorso)
	if err != nil {
		t.Fatal(percorso, err)
	}
	return l
}

func TestSiLeggonoTuttiIFormati(t *testing.T) {
	for nome, misure := range map[string][2]int{
		"orientamento-6.jpg": {48, 64}, "raffica-1.jpg": {64, 48}, "rgb-16.tif": {64, 48}, "grigio-16.tif": {64, 48},
		"adobe-rgb.jpg": {64, 48}, "chiara.heic": {64, 64}, "fujifilm.HIF": {64, 64},
	} {
		l := leggi(t, diProva(nome))
		if [2]int{l.Larghezza, l.Altezza} != misure || !strings.HasPrefix(l.Identita, "i:") || l.Segnalibro == nil {
			t.Error(nome, l.Larghezza, l.Altezza, l.Identita, len(l.Segnalibro))
		}
	}
	if _, err := m.Leggi(diProva("DSC_0415.NEF")); err == nil {
		t.Error("il NEF si legge")
	}
}

func TestDataDiScattoEFotocamera(t *testing.T) {
	l := leggi(t, diProva("orientamento-6.jpg"))
	if l.Scatto == nil || *l.Scatto != "2026-09-14T16:05:00.12" || l.Fotocamera == nil || *l.Fotocamera != "FUJIFILM X-T5" {
		t.Error(l.Scatto, l.Fotocamera)
	}
	uno, due := leggi(t, diProva("raffica-1.jpg")).Scatto, leggi(t, diProva("raffica-2.jpg")).Scatto
	if uno == nil || due == nil || *uno >= *due {
		t.Error("raffica", uno, due)
	}
}

// Il file a.jpg sta in da, poi si sposta spostando da in a (file o cartella): il segnalibro lo trova.
func ritrova(t *testing.T, file, da, a, finale string) {
	t.Helper()
	c := t.TempDir()
	for _, d := range []string{"dentro", filepath.Dir(file)} {
		if err := os.MkdirAll(filepath.Join(c, d), 0o755); err != nil {
			t.Fatal(err)
		}
	}
	if err := os.WriteFile(filepath.Join(c, file), leggiByte(t, diProva("raffica-1.jpg")), 0o644); err != nil {
		t.Fatal(err)
	}
	prima := leggi(t, filepath.Join(c, file))
	if err := os.Rename(filepath.Join(c, da), filepath.Join(c, a)); err != nil {
		t.Fatal(err)
	}
	ora, _, ok := m.Risolvi(prima.Segnalibro)
	if !ok || !strings.HasSuffix(ora, "/"+finale) {
		t.Fatal(ora, ok)
	}
	if s, err := m.Segni(ora); err != nil || s.Identita != prima.Identita {
		t.Error(s.Identita, prima.Identita, err)
	}
}

func TestIlSegnalibroRitrovaIlFileSpostato(t *testing.T) {
	ritrova(t, "a.jpg", "a.jpg", "dentro/b.jpg", "dentro/b.jpg")
}

func TestIlSegnalibroRitrovaLaCartellaSpostata(t *testing.T) {
	ritrova(t, "mare/a.jpg", "mare", "dentro/mare", "dentro/mare/a.jpg")
}

func TestSenzaPermessoLErroreLoDice(t *testing.T) {
	f := scrivi(t, leggiByte(t, diProva("raffica-1.jpg")))
	if err := os.Chmod(f, 0); err != nil {
		t.Fatal(err)
	}
	if _, err := m.Leggi(f); !errors.Is(err, fs.ErrPermission) {
		t.Error(err)
	}
}

func TestIlDiscoDiAvvioHaUnUuid(t *testing.T) {
	for _, d := range m.Dischi() {
		if d.UUID != "" {
			return
		}
	}
	t.Error(m.Dischi())
}

func copie(t *testing.T, nome string, lati ...int) [][]byte {
	t.Helper()
	uscite, err := m.Copie(diProva(nome), lati)
	if err != nil || len(uscite) != len(lati) {
		t.Fatal(nome, len(uscite), err)
	}
	return uscite
}

func riletta(t *testing.T, dati []byte) image.Image {
	t.Helper()
	img, formato, err := image.Decode(bytes.NewReader(dati))
	if err != nil || formato != "jpeg" {
		t.Fatal(formato, err)
	}
	return img
}

func pixel(t *testing.T, dati []byte, x, y int) [3]int {
	t.Helper()
	r, g, b, _ := riletta(t, dati).At(x, y).RGBA()
	return [3]int{int(r >> 8), int(g >> 8), int(b >> 8)}
}

func vicino(a, b [3]int, quanto int) bool {
	for i := range a {
		if max(a[i]-b[i], b[i]-a[i]) > quanto {
			return false
		}
	}
	return true
}

// vale cerca `<key>nome</key><integer>n</integer>` nel pezzo di XML dato.
func vale(xml, nome, n string) bool {
	return regexp.MustCompile(`<key>` + nome + `</key>\s*<integer>` + n + `</integer>`).MatchString(xml)
}

// sezione è il dizionario «{Nome}» (senza altri dizionari dentro).
func sezione(xml, nome string) string {
	_, dopo, ok := strings.Cut(xml, "<key>{"+nome+"}</key>")
	if !ok {
		return ""
	}
	dentro, _, _ := strings.Cut(dopo, "</dict>")
	return dentro
}

func TestOgniFotoDiventaUnJpegSrgbA8Bit(t *testing.T) {
	for _, nome := range []string{"orientamento-6.jpg", "raffica-1.jpg", "raffica-2.jpg", "rgb-16.tif",
		"grigio-16.tif", "adobe-rgb.jpg", "chiara.heic", "fujifilm.HIF"} {
		uscite := copie(t, nome, 400, 32)
		// 400 non ingrandisce una foto da 64.
		for i, lato := range []int{64, 32} {
			b := riletta(t, uscite[i]).Bounds()
			x := proprietaXML(scrivi(t, uscite[i]))
			if max(b.Dx(), b.Dy()) != lato || !strings.Contains(x, "sRGB") || !vale(x, "Depth", "8") {
				t.Error(nome, b, x)
			}
		}
	}
}

func TestLOrientamentoExifRaddrizza(t *testing.T) {
	uscita := copie(t, "orientamento-6.jpg", 400)[0]
	// Un lato più grande della foto (la copia intera) rende la misura vera, raddrizzata.
	for _, dati := range [][]byte{uscita, copie(t, "orientamento-6.jpg", 16384)[0]} {
		if b := riletta(t, dati).Bounds(); b.Dx() != 48 || b.Dy() != 64 {
			t.Fatal(b)
		}
	}
	// Il quadrato rosso in alto a sinistra del file, raddrizzato, è in alto a destra.
	d, s := pixel(t, uscita, 40, 6), pixel(t, uscita, 6, 6)
	if !vicino(d, [3]int{208, 32, 32}, 8) || !vicino(s, [3]int{32, 96, 192}, 8) {
		t.Error(d, s)
	}
}

func TestAdobeRgbSiConverte(t *testing.T) {
	// Senza conversione si leggerebbe circa (106, 179, 72).
	if p := pixel(t, copie(t, "adobe-rgb.jpg", 400)[0], 30, 20); !vicino(p, [3]int{40, 180, 60}, 8) {
		t.Error(p)
	}
}

func TestIlGrigioA16BitRestaGrigio(t *testing.T) {
	p := pixel(t, copie(t, "grigio-16.tif", 400)[0], 32, 24)
	if !vicino(p, [3]int{p[1], p[1], p[1]}, 2) || p[0] < 60 || p[0] >= 200 {
		t.Error(p)
	}
}

// ridotto rende il file uscito, i suoi byte e le sue proprietà.
func ridotto(t *testing.T, da string, lato int, togliGPS bool) ([]byte, string) {
	t.Helper()
	a := filepath.Join(t.TempDir(), "a.jpg")
	if err := m.Ridotto(da, a, lato, togliGPS); err != nil {
		t.Fatal(err)
	}
	return leggiByte(t, a), proprietaXML(a)
}

func senzaCoordinate(t *testing.T, dati []byte, xml string) {
	t.Helper()
	if strings.Contains(xml, "<key>{GPS}</key>") || bytes.Contains(dati, []byte("GPSLatitude")) {
		t.Error("coordinate uscite")
	}
}

func TestRidottaDrittaCoiDatiDiScattoESenzaGps(t *testing.T) {
	dati, x := ridotto(t, diProva("orientamento-6.jpg"), 32, true)
	// 64 × 48 coricata: raddrizzata è 48 × 64, lato lungo 32.
	if b := riletta(t, dati).Bounds(); b.Dx() != 24 || b.Dy() != 32 {
		t.Error(b)
	}
	tiff, exif := sezione(x, "TIFF"), sezione(x, "Exif")
	if !vale(x, "Orientation", "1") || !vale(tiff, "Orientation", "1") || !strings.Contains(tiff, "<string>X-T5</string>") ||
		!strings.Contains(exif, "<string>2026:09:14 16:05:00</string>") ||
		!vale(exif, "PixelXDimension", "24") || !vale(exif, "PixelYDimension", "32") {
		t.Error(x)
	}
	senzaCoordinate(t, dati, x)
}

func TestIlGpsRestaSeNonSiChiedeDiToglierlo(t *testing.T) {
	if _, x := ridotto(t, diProva("orientamento-6.jpg"), 320, false); !strings.Contains(x, "<key>{GPS}</key>") {
		t.Error(x)
	}
}

func TestLeCoordinateDellXmpNonPassano(t *testing.T) {
	// Guarda solo i byte in uscita: non dice se ImageIO ha letto il blocco finto.
	originale := leggiByte(t, diProva("raffica-1.jpg"))
	xmp := "http://ns.adobe.com/xap/1.0/\x00<x:xmpmeta xmlns:x='adobe:ns:meta/'>" +
		"<rdf:RDF xmlns:rdf='http://www.w3.org/1999/02/22-rdf-syntax-ns#'>" +
		"<rdf:Description xmlns:exif='http://ns.adobe.com/exif/1.0/' " +
		"exif:GPSLatitude='0,30.0N' exif:GPSLongitude='0,30.0E'/></rdf:RDF></x:xmpmeta>"
	segmento := binary.BigEndian.AppendUint16([]byte{0xff, 0xe1}, uint16(len(xmp)+2))
	segmento = append(segmento, xmp...)
	dove := bytes.Index(originale, []byte{0xff, 0xdb}) // dopo JFIF ed EXIF, prima delle tabelle
	con := append(append(append([]byte{}, originale[:dove]...), segmento...), originale[dove:]...)
	dati, x := ridotto(t, scrivi(t, con), 320, true)
	senzaCoordinate(t, dati, x)
}

func TestAdobeRgbEsceSrgbELaFotoPiccolaNonSiIngrandisce(t *testing.T) {
	dati, x := ridotto(t, diProva("adobe-rgb.jpg"), 2048, true)
	if b := riletta(t, dati).Bounds(); b.Dx() != 64 || b.Dy() != 48 || !strings.Contains(x, "sRGB") {
		t.Error(b, x)
	}
}

func TestUnaFotoTagliataNonEsce(t *testing.T) {
	intera := leggiByte(t, diProva("adobe-rgb.jpg"))
	a := filepath.Join(t.TempDir(), "a.jpg")
	if err := m.Ridotto(scrivi(t, intera[:len(intera)-40]), a, 320, true); err == nil {
		t.Error("la foto tagliata passa")
	}
	if _, err := os.Stat(a); !errors.Is(err, fs.ErrNotExist) {
		t.Error("il file è nato", err)
	}
}

// La copia identica: stessi byte e stessa data, anche passando da un collegamento, e mai sopra un
// file che c'è.
func TestCopiaIdentica(t *testing.T) {
	c := t.TempDir()
	da, link, a := c+"/a.jpg", c+"/link.jpg", c+"/b.jpg"
	if err := errors.Join(os.WriteFile(da, []byte("byte"), 0o644), os.Symlink(da, link)); err != nil {
		t.Fatal(err)
	}
	if err := m.Identica(link, a); err != nil {
		t.Fatal(err)
	}
	info, err := os.Lstat(a)
	prima, _ := os.Stat(da)
	if err != nil || !info.Mode().IsRegular() || !info.ModTime().Equal(prima.ModTime()) || string(leggiByte(t, a)) != "byte" {
		t.Error(info, err)
	}
	altro := scrivi(t, []byte("altro"))
	if err := m.Identica(da, altro); !errors.Is(err, fs.ErrExist) || string(leggiByte(t, altro)) != "altro" {
		t.Error("scrive sopra", err)
	}
}

// Il metodo di Wails che si sostituisce c'è ancora, e risponde ciò che dice il motore.
func TestUscita(t *testing.T) {
	if !preparaDelegato() {
		t.Fatal("il delegato di Wails non ha applicationShouldTerminate:: l'uscita dal Dock va rivista")
	}
	// NSTerminateCancel 0, NSTerminateNow 1, NSTerminateLater 2.
	for _, c := range []struct {
		subito   motore.Subito
		risposta int
		aWails   bool
	}{{motore.TerminaOra, 1, true}, {motore.TerminaDopo, 2, false}, {motore.TerminaAnnulla, 0, false}} {
		dovreiUscire, chiestoAWails = func() motore.Subito { return c.subito }, false
		if r := chiediDiUscire(); r != c.risposta || chiestoAWails != c.aWails {
			t.Error(c.subito, r, chiestoAWails)
		}
	}
}
