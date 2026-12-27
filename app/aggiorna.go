// La ricerca e lo scaricamento delle versioni nuove (pkg/updater di Wails). Senza nulla di macOS, così
// si provano nel cloud.

package main

import (
	"context"
	"crypto/ed25519"
	"encoding/base64"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"sync/atomic"
	"syscall"
	"time"

	"github.com/wailsapp/wails/v3/pkg/updater"
	"github.com/wailsapp/wails/v3/pkg/updater/providers/endpoint"

	"github.com/f-loren/parete/app/pubblica"
	"github.com/f-loren/parete/motore"
)

// Li mette costruisci.sh (-ldflags -X); nell'app non c'è modo di cambiarli.
var (
	versione  string // da Info.plist
	indirizzo = "https://github.com/f-loren/parete-app/releases/latest/download/parete.json"
	chiave    = pubblica.Chiave
)

const (
	attesaRicerca      = 15 * time.Second
	attesaScaricamento = 15 * time.Minute
)

type aggiornamenti struct {
	u      *updater.Updater
	fonte  *fonte
	guasto error // perché non si può cercare
	// annulla ferma ciò che è in rete, quando si esce.
	ctx     context.Context
	annulla context.CancelFunc

	scaricando sync.Mutex
	trovata    string // la versione da scaricare
	binario    string // quello in esecuzione
	avanza     atomic.Pointer[func(int)]
	ultima     atomic.Int64 // percentuale già detta

	riavvio    sync.Mutex
	riavviando atomic.Bool // la cartella scaricata è dell'aiutante
}

// fonte ricorda se i byte sono arrivati tutti: un errore dopo è della versione, non della rete.
type fonte struct {
	updater.Provider
	scaricata atomic.Bool
}

func (f *fonte) Download(ctx context.Context, r *updater.Release, dst io.Writer, avanza func(int64, int64)) error {
	err := f.Provider.Download(ctx, r, dst, avanza)
	f.scaricata.Store(err == nil)
	return err
}

// senza404: il provider prende il 404 per «aggiornata», e un indirizzo sbagliato non si vedrebbe mai.
type senza404 struct{ http.RoundTripper }

func (s senza404) RoundTrip(r *http.Request) (*http.Response, error) {
	risposta, err := s.RoundTripper.RoundTrip(r)
	if err == nil && risposta.StatusCode == http.StatusNotFound {
		risposta.Body.Close()
		return nil, errors.New("HTTP 404")
	}
	return risposta, err
}

func nuoviAggiornamenti(u *updater.Updater, indirizzo, versione, chiave string) *aggiornamenti {
	g := &aggiornamenti{u: u}
	g.binario, _ = os.Executable()
	g.ctx, g.annulla = context.WithCancel(context.Background())
	g.guasto = g.configura(indirizzo, versione, chiave)
	return g
}

func (g *aggiornamenti) configura(indirizzo, versione, chiave string) error {
	// Senza chiave Wails installerebbe anche ciò che non è firmato: allora non si configura proprio.
	pubblica, err := base64.StdEncoding.DecodeString(chiave)
	if err != nil || len(pubblica) != ed25519.PublicKeySize {
		return errors.New("chiave pubblica mancante o non valida")
	}
	// Senza Timeout: quello di serie (30 s) taglierebbe lo scaricamento su una rete lenta.
	provider, err := endpoint.New(endpoint.Config{
		URL:        indirizzo,
		HTTPClient: &http.Client{Transport: senza404{http.DefaultTransport}},
	})
	if err != nil {
		return err
	}
	g.fonte = &fonte{Provider: provider}
	return g.u.Init(updater.Config{
		CurrentVersion: versione,
		Providers:      []updater.Provider{g.fonte},
		PublicKey:      pubblica,
		Platform:       "darwin",
		Arch:           "arm64",
		Window:         updater.WindowNone,
	})
}

// cerca rende la versione nuova, o "".
func (g *aggiornamenti) cerca() (string, error) {
	if g.guasto != nil {
		return "", g.guasto
	}
	ctx, fine := context.WithTimeout(g.ctx, attesaRicerca)
	defer fine()
	trovata, err := g.u.Check(ctx)
	if err != nil || trovata == nil {
		return "", err
	}
	g.scaricando.Lock()
	defer g.scaricando.Unlock()
	g.trovata = trovata.Version
	return trovata.Version, nil
}

// scarica e verifica la versione trovata da cerca; blocca.
func (g *aggiornamenti) scarica(avanza func(int)) error {
	if g.guasto != nil {
		return g.guasto
	}
	g.scaricando.Lock()
	defer g.scaricando.Unlock()
	if err := g.ctx.Err(); err != nil {
		return err
	}
	// L'aiutante è questo binario: se l'app è stata spostata mentre è aperta non partirebbe.
	if _, err := os.Stat(g.binario); err != nil {
		return err
	}
	ctx, fine := context.WithTimeout(g.ctx, attesaScaricamento)
	defer fine()
	g.ultima.Store(-1)
	g.avanza.Store(&avanza)
	defer g.avanza.Store(nil)
	g.fonte.scaricata.Store(false)
	err := g.u.DownloadAndInstall(ctx)
	// Col disco pieno la versione non è guasta.
	if err != nil && g.fonte.scaricata.Load() && !errors.Is(err, syscall.ENOSPC) {
		return fmt.Errorf("%w %w", motore.VersioneNonValida, err)
	}
	if err != nil {
		return err
	}
	// La firma copre lo zip, non il numero scritto in parete.json: una versione vecchia, firmata a suo
	// tempo, non deve passare per nuova.
	if dentro := versioneDi(g.u.DownloadedPath()); dentro != g.trovata {
		return fmt.Errorf("%w annunciata %q, arrivata %q", motore.VersioneNonValida, g.trovata, dentro)
	}
	// Di nuovo: lo scaricamento può durare minuti.
	_, err = os.Stat(g.binario)
	return err
}

var numeroNelPlist = regexp.MustCompile(`<key>CFBundleShortVersionString</key>\s*<string>([^<]*)</string>`)

// versioneDi è il numero scritto in un'app, o "".
func versioneDi(app string) string {
	dati, _ := os.ReadFile(filepath.Join(app, "Contents", "Info.plist"))
	if trovato := numeroNelPlist.FindSubmatch(dati); trovato != nil {
		return string(trovato[1])
	}
	return ""
}

// avanzamento riceve updater.EventDownloadProgress e ne passa uno per percentuale.
func (g *aggiornamenti) avanzamento(dato any) {
	p, ok := dato.(updater.Progress)
	avanza := g.avanza.Load()
	if !ok || avanza == nil || p.Total <= 0 {
		return
	}
	n := min(p.Written*100/p.Total, 100)
	if g.ultima.Swap(n) != n {
		(*avanza)(int(n))
	}
}

// riavvia lascia la versione scaricata all'aiutante, che la mette al posto dell'app quando questa esce:
// se non esce entro 30 s riapre quella di prima. Si chiama solo quando si esce di sicuro.
func (g *aggiornamenti) riavvia() error {
	g.riavvio.Lock()
	defer g.riavvio.Unlock()
	if g.riavviando.Load() {
		return nil
	}
	// Prima di Restart: l'uscita parte da lì dentro, e chiudi deve già saperlo.
	g.riavviando.Store(true)
	err := g.u.Restart(context.Background())
	if err != nil {
		g.riavviando.Store(false)
	}
	return err
}

// pulisci toglie da cartella la versione scaricata da un aggiornamento finito male. Solo se dentro c'è
// quest'app (le altre app fatte con Wails usano lo stesso nome) e ha più di un'ora: prima può essere di un
// aiutante al lavoro. Il «.bak» resta: può essere una copia fatta a mano, e l'aiutante lo sostituisce.
func pulisci(cartella, app string) {
	resti, _ := filepath.Glob(filepath.Join(cartella, "wails-update-*"))
	for _, resto := range resti {
		if _, err := os.Stat(filepath.Join(resto, app)); err != nil {
			continue
		}
		if info, err := os.Stat(resto); err == nil && time.Since(info.ModTime()) > time.Hour {
			os.RemoveAll(resto)
		}
	}
}

// chiudi, prima di uscire: ferma lo scaricamento e non lascia la sua cartella accanto all'app.
func (g *aggiornamenti) chiudi() {
	if g == nil {
		return
	}
	g.annulla()
	if g.riavviando.Load() {
		return
	}
	g.scaricando.Lock()
	defer g.scaricando.Unlock()
	if scaricata := g.u.DownloadedPath(); scaricata != "" {
		if cartella := filepath.Dir(scaricata); strings.HasPrefix(filepath.Base(cartella), "wails-update-") {
			os.RemoveAll(cartella)
		}
	}
}
