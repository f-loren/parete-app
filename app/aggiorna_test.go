// La strada intera di una versione nuova, senza Mac: firma (app/firma), server, updater di Wails.

package main

import (
	"archive/zip"
	"bytes"
	"crypto/ed25519"
	"encoding/base64"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/wailsapp/wails/v3/pkg/updater"

	"github.com/f-loren/parete/motore"
)

// ospite è il minimo che l'updater chiede all'app.
type ospite struct{ suEvento func(string, any) }

func (o ospite) Emit(nome string, dati ...any) bool {
	if o.suEvento != nil && len(dati) > 0 {
		o.suEvento(nome, dati[0])
	}
	return false
}
func (ospite) OnEvent(string, func(any)) func()                      { return func() {} }
func (ospite) OpenWindow(updater.WindowOptions) updater.WindowHandle { return nil }
func (ospite) Quit()                                                 {}

// pubblicata è una versione firmata in un server di prova.
type pubblicata struct {
	server        *httptest.Server
	chiave        string // la pubblica
	manifesto     []byte
	richieste     int
	zip           []byte
	fermaAMeta    chan struct{} // se non nil, lo zip si ferma a metà e lo dice
	indirizzoFeed string
}

func esegui(t *testing.T, ambiente []string, nome string, argomenti ...string) string {
	t.Helper()
	c := exec.Command(nome, argomenti...)
	c.Env = append(os.Environ(), ambiente...)
	var fuori, errori bytes.Buffer
	c.Stdout, c.Stderr = &fuori, &errori
	if err := c.Run(); err != nil {
		t.Fatalf("%s: %v %s", nome, err, errori.String())
	}
	return strings.TrimSpace(fuori.String())
}

func inRete(t *testing.T, versione string) *pubblicata {
	t.Helper()
	dir := t.TempDir()
	firma := filepath.Join(dir, "firma")
	esegui(t, nil, "go", "build", "-o", firma, "./firma")
	p := &pubblicata{}
	privata := filepath.Join(dir, "privata")
	p.chiave = esegui(t, nil, firma, "-genera", privata)
	info, err := os.Stat(privata)
	if err != nil || info.Mode().Perm() != 0o600 {
		t.Fatal("la privata va in un file 0600: ", info.Mode(), err)
	}
	seme, _ := os.ReadFile(privata)

	var pacco bytes.Buffer
	z := zip.NewWriter(&pacco)
	f, _ := z.Create("Parete.app/Contents/MacOS/parete")
	f.Write(bytes.Repeat([]byte("parete "), 100_000))
	f, _ = z.Create("Parete.app/Contents/Info.plist")
	fmt.Fprintf(f, "<key>CFBundleShortVersionString</key>\n  <string>%s</string>", versione)
	z.Close()
	p.zip = pacco.Bytes()

	p.server = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		p.richieste++
		switch r.URL.Path {
		case "/parete.json":
			w.Write(p.manifesto)
		case "/releases/download/v" + versione + "/Parete.zip":
			if p.fermaAMeta != nil {
				w.Write(p.zip[:100])
				w.(http.Flusher).Flush()
				p.fermaAMeta <- struct{}{}
				<-r.Context().Done()
				return
			}
			w.Write(p.zip)
		default:
			http.NotFound(w, r)
		}
	}))
	t.Cleanup(p.server.Close)
	p.indirizzoFeed = p.server.URL + "/parete.json"

	nelDisco := filepath.Join(dir, "Parete.zip")
	os.WriteFile(nelDisco, p.zip, 0o644)
	uscita := filepath.Join(dir, "parete.json")
	ambiente := []string{"PARETE_CHIAVE=" + strings.TrimSpace(string(seme)), "PARETE_CHIAVE_PUBBLICA=" + p.chiave}
	esegui(t, ambiente, firma, "-zip", nelDisco, "-versione", versione, "-base", p.server.URL+"/releases/download", "-uscita", uscita)
	p.manifesto, _ = os.ReadFile(uscita)

	// Con la chiave pubblica di un'altra coppia la firma si rifiuta e non scrive niente.
	altra, _, _ := ed25519.GenerateKey(nil)
	c := exec.Command(firma, "-zip", nelDisco, "-versione", versione, "-base", "https://esempio", "-uscita", uscita+".no")
	c.Env = append(os.Environ(), ambiente[0], "PARETE_CHIAVE_PUBBLICA="+base64.StdEncoding.EncodeToString(altra))
	if detto, err := c.CombinedOutput(); err == nil || bytes.Contains(detto, bytes.TrimSpace(seme)) {
		t.Fatalf("chiave sbagliata accettata, o privata a schermo: %s", detto)
	}
	if _, err := os.Stat(uscita + ".no"); err == nil {
		t.Fatal("ha scritto il manifesto con la chiave sbagliata")
	}
	return p
}

func installata(versione, indirizzo, chiave string) *aggiornamenti {
	var g *aggiornamenti
	g = nuoviAggiornamenti(updater.New(ospite{func(nome string, dato any) {
		if nome == updater.EventDownloadProgress {
			g.avanzamento(dato)
		}
	}}), indirizzo, versione, chiave)
	return g
}

// accanto sono le cartelle che lo scaricamento lascia accanto al programma in esecuzione.
func accanto(t *testing.T) []string {
	t.Helper()
	me, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	trovate, _ := filepath.Glob(filepath.Join(filepath.Dir(me), "wails-update-*"))
	return trovate
}

func TestUnaVersioneFirmataSiScaricaEChiudendoNonResta(t *testing.T) {
	p := inRete(t, "0.2.7")
	g := installata("0.2.6", p.indirizzoFeed, p.chiave)
	if nuova, err := g.cerca(); nuova != "0.2.7" || err != nil {
		t.Fatal(nuova, err)
	}
	var percentuali []int
	if err := g.scarica(func(n int) { percentuali = append(percentuali, n) }); err != nil {
		t.Fatal(err)
	}
	if len(percentuali) == 0 || percentuali[len(percentuali)-1] != 100 || !slices.IsSorted(percentuali) ||
		len(slices.Compact(slices.Clone(percentuali))) != len(percentuali) {
		t.Fatal("percentuali: ", percentuali)
	}
	if _, err := os.Stat(filepath.Join(g.u.DownloadedPath(), "Contents/MacOS/parete")); err != nil {
		t.Fatal(err)
	}
	g.chiudi()
	if resta := accanto(t); len(resta) != 0 {
		t.Fatal("resta ", resta)
	}
}

func TestPassataAllAiutanteLaCartellaResta(t *testing.T) {
	p := inRete(t, "0.2.7")
	g := installata("0.2.6", p.indirizzoFeed, p.chiave)
	g.cerca()
	if err := g.scarica(func(int) {}); err != nil {
		t.Fatal(err)
	}
	if err := g.riavvia(); err != nil {
		t.Fatal(err)
	}
	g.chiudi()
	cartelle := accanto(t)
	if len(cartelle) != 1 {
		t.Fatal(cartelle)
	}
	os.RemoveAll(cartelle[0])
}

func TestAggiornataEFeedCheNonCe(t *testing.T) {
	p := inRete(t, "0.2.7")
	for _, versione := range []string{"0.2.7", "0.3.0"} {
		if nuova, err := installata(versione, p.indirizzoFeed, p.chiave).cerca(); nuova != "" || err != nil {
			t.Fatal(versione, nuova, err)
		}
	}
	if _, err := installata("0.2.6", p.server.URL+"/altro.json", p.chiave).cerca(); err == nil {
		t.Fatal("un 404 non è «aggiornata»")
	}
}

func TestSenzaChiaveValidaNonSiCercaNemmeno(t *testing.T) {
	p := inRete(t, "0.2.7")
	for _, chiave := range []string{"", "non base64!", base64.StdEncoding.EncodeToString([]byte("corta"))} {
		g := installata("0.2.6", p.indirizzoFeed, chiave)
		if _, err := g.cerca(); err == nil {
			t.Fatalf("chiave %q accettata", chiave)
		}
		if g.scarica(func(int) {}) == nil {
			t.Fatalf("chiave %q: scarica", chiave)
		}
	}
	if p.richieste != 0 {
		t.Fatal("richieste senza chiave: ", p.richieste)
	}
}

func TestFirmaSbagliataOMancanteNonPassa(t *testing.T) {
	p := inRete(t, "0.2.7")
	altra, _, _ := ed25519.GenerateKey(nil)
	rifiutata := func(caso, chiave string) {
		t.Helper()
		g := installata("0.2.6", p.indirizzoFeed, chiave)
		if _, err := g.cerca(); err != nil {
			t.Fatal(caso, err)
		}
		if err := g.scarica(func(int) {}); !errors.Is(err, motore.VersioneNonValida) {
			t.Fatal(caso, ": ", err)
		}
		if g.u.DownloadedPath() != "" || len(accanto(t)) != 0 {
			t.Fatal(caso, ": resta qualcosa di scaricato")
		}
	}
	rifiutata("firma di un'altra chiave", base64.StdEncoding.EncodeToString(altra))
	buono := p.manifesto
	p.manifesto = bytes.Replace(buono, []byte(`"signature":`), []byte(`"senza":`), 1)
	p.manifesto = bytes.Replace(p.manifesto, []byte(`"signatureAlgo":`), []byte(`"nemmeno":`), 1)
	rifiutata("senza firma", p.chiave)
	p.manifesto = buono
	p.zip = append(slices.Clone(p.zip), 0)
	rifiutata("zip cambiato", p.chiave)
}

func TestUscendoAMetaScaricamentoNonRestaNiente(t *testing.T) {
	p := inRete(t, "0.2.7")
	p.fermaAMeta = make(chan struct{}, 1)
	g := installata("0.2.6", p.indirizzoFeed, p.chiave)
	g.cerca()
	finito := make(chan error)
	go func() { finito <- g.scarica(func(int) {}) }()
	<-p.fermaAMeta
	g.chiudi()
	err := <-finito
	if err == nil || errors.Is(err, motore.VersioneNonValida) {
		t.Fatal("interrotto: ", err)
	}
	if resta := accanto(t); len(resta) != 0 {
		t.Fatal("resta ", resta)
	}
}

func TestUnaVersioneVecchiaFirmataNonPassaPerNuova(t *testing.T) {
	p := inRete(t, "0.2.5")
	p.manifesto = bytes.Replace(p.manifesto, []byte(`"version": "0.2.5"`), []byte(`"version": "0.2.7"`), 1)
	g := installata("0.2.6", p.indirizzoFeed, p.chiave)
	defer g.chiudi()
	if nuova, err := g.cerca(); nuova != "0.2.7" || err != nil {
		t.Fatal(nuova, err)
	}
	if err := g.scarica(func(int) {}); !errors.Is(err, motore.VersioneNonValida) {
		t.Fatal(err)
	}
}

// L'aiutante delle prove è questo binario: dice di essere pronto ed esce, senza scambiare niente.
func init() {
	if os.Getenv("WAILS_UPDATER_HELPER") == "1" {
		os.WriteFile(os.Getenv("WAILS_UPDATER_HELPER_READY"), []byte("ready"), 0o600)
		os.Exit(0)
	}
}

func TestIRestiVecchiSiTolgonoINuoviNo(t *testing.T) {
	dir := t.TempDir()
	vecchio := time.Now().Add(-61 * time.Minute)
	for nome, quando := range map[string]time.Time{
		"wails-update-1/Parete.app": vecchio, "wails-update-2/Parete.app": time.Now().Add(-59 * time.Minute),
		"wails-update-3/Altra.app": vecchio, "Parete.app.bak": vecchio, "Parete.app": vecchio,
	} {
		os.MkdirAll(filepath.Join(dir, nome), 0o755)
		nome, _, _ = strings.Cut(nome, "/")
		os.Chtimes(filepath.Join(dir, nome), quando, quando)
	}
	pulisci(dir, "Parete.app")
	restano, _ := filepath.Glob(filepath.Join(dir, "*"))
	for i := range restano {
		restano[i] = filepath.Base(restano[i])
	}
	if !slices.Equal(restano, []string{"Parete.app", "Parete.app.bak", "wails-update-2", "wails-update-3"}) {
		t.Fatal(restano)
	}
}

func TestAppSpostataMentreEAperta(t *testing.T) {
	p := inRete(t, "0.2.7")
	g := installata("0.2.6", p.indirizzoFeed, p.chiave)
	g.cerca()
	g.binario = filepath.Join(t.TempDir(), "non", "piu", "qui")
	if err := g.scarica(func(int) {}); err == nil || g.u.DownloadedPath() != "" {
		t.Fatal(err)
	}
}

func TestLaChiaveDellAppEValida(t *testing.T) {
	if g := installata("0.2.6", indirizzo, chiave); g.guasto != nil {
		t.Fatal(g.guasto)
	}
}
