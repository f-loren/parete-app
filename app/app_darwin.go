// Parete, app per Mac: finestra, pannelli e uscita con Wails. Il lavoro vero sta in motore/ e nella
// pagina ui/.

package main

import (
	"log"
	"log/slog"
	"os"
	"path/filepath"
	"strconv"
	"sync"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
	"github.com/wailsapp/wails/v3/pkg/updater"

	"github.com/f-loren/parete/motore"
	"github.com/f-loren/parete/ui"
)

// Quello della 0.2.1 e precedenti: da lui vengono le cartelle dei dati, e le pareti restano le stesse.
const identificativo = "io.github.f-loren.parete"

const (
	larghezza, altezza             = 1280, 800
	minimaLarghezza, minimaAltezza = 720, 480
)

// tappa la mette costruisci.sh (-ldflags), per il titolo delle build di prova.
var tappa string

// mac è il motore.Sistema del Mac.
type mac struct {
	wails    *application.App
	finestra *application.WebviewWindow
	voci     map[string]*application.MenuItem // quelle che la pagina spegne o rinomina
}

func main() {
	// Per prima cosa: l'aiutante che installa una versione nuova è questo stesso binario, e non deve
	// aprire il database.
	updater.HandleHelperMode()
	casa, err := os.UserHomeDir()
	if err != nil {
		log.Fatal(err)
	}
	m := &mac{}
	a := motore.Nuova(motore.Cartelle{
		Dati:     filepath.Join(casa, "Library/Application Support", identificativo),
		Cache:    filepath.Join(casa, "Library/Caches", identificativo),
		Immagini: filepath.Join(casa, "Pictures"),
	}, m)
	questa, dovreiUscire = a, a.DaMacos

	// A schermo intero la barra dei menu resta com'è di suo in macOS: Wails aggiungerebbe «nascondi la barra».
	barra := application.MacTitleBarHidden
	barra.ShowToolbarWhenFullscreen = true
	m.wails = application.New(application.Options{
		Name:     "Parete",
		LogLevel: slog.LevelWarn,
		Assets:   application.AssetOptions{Handler: pagina(a, ui.File), DisableLogging: true},
		// La barra della pagina (ui/js/ponte.js): coi messaggi di Wails il doppio clic seguirebbe altre
		// regole e toglierebbe la misura minima.
		RawMessageHandler: func(_ application.Window, messaggio string, _ *application.OriginInfo) {
			switch messaggio {
			case "sposta":
				application.InvokeAsync(spostaFinestra)
			case "ingrandisci":
				application.InvokeAsync(ingrandisciFinestra)
			}
		},
	})
	preparaAggiornamenti(m.wails)
	m.finestra = m.wails.Window.NewWithOptions(application.WebviewWindowOptions{
		Name:             "main",
		Title:            motore.Titolo(tappa),
		Width:            larghezza,
		Height:           altezza,
		MinWidth:         minimaLarghezza,
		MinHeight:        minimaAltezza,
		BackgroundColour: application.NewRGB(247, 245, 240),
		// I rilasci dal Finder li prende la vista nostra: di Wails passerebbero i percorsi alla pagina.
		EnableFileDrop: false,
		URL:            "/",
		Mac: application.MacWindow{
			TitleBar: barra,
			// Tab passa anche dai pulsanti, non solo dai campi di testo.
			WebviewPreferences: application.MacWebviewPreferences{TabFocusesLinks: application.Enabled},
		},
	})

	// La finestra di macOS e la pagina ci sono quando la pagina comincia a caricarsi.
	var una sync.Once
	m.finestra.OnWindowEvent(events.Mac.WebViewDidStartProvisionalNavigation, func(*application.WindowEvent) {
		una.Do(func() {
			application.InvokeSync(func() { preparaFinestra(m.finestra.NativeWindow(), larghezza, altezza) })
		})
	})
	schermoIntero := func(evento events.WindowEventType, intero bool) {
		m.finestra.OnWindowEvent(evento, func(*application.WindowEvent) {
			chiamaPagina("schermoIntero", strconv.FormatBool(intero))
			fuocoPagina()
		})
	}
	schermoIntero(events.Mac.WindowDidEnterFullScreen, true)
	schermoIntero(events.Mac.WindowDidExitFullScreen, false)
	// Se macOS chiude il processo della pagina, Wails la ricarica: lo stato va ridetto.
	m.finestra.OnWindowEvent(events.Common.WindowRuntimeReady, func(*application.WindowEvent) {
		chiamaPagina("schermoIntero", strconv.FormatBool(m.finestra.IsFullscreen()))
		goTrasparenza()
	})
	// Tornati dal Finder o da Archivista: file e sidecar possono essere cambiati.
	m.finestra.OnWindowEvent(events.Common.WindowFocus, func(*application.WindowEvent) { a.Ritorno() })
	// Chiudere l'unica finestra (⌘W, pallino rosso) vuol dire uscire, salvando.
	m.finestra.RegisterHook(events.Common.WindowClosing, func(e *application.WindowEvent) {
		e.Cancel()
		a.ChiediUscita()
	})

	m.wails.Menu.SetApplicationMenu(menu(m, a))
	// Prima di Run: da lì in poi un'uscita può già arrivare.
	if !sostituisciUscita() {
		log.Fatal("Wails non ha più il suo delegato: l'uscita non salverebbe")
	}
	err = m.wails.Run()
	a.Ferma()
	if err != nil {
		log.Fatal(err)
	}
}

// Esci: di qui terminate:, che con la risposta della pagina già avuta lascia uscire.
func (m *mac) Esci() {
	// Con un pannello aperto AppKit non chiude: prima si toglie.
	application.InvokeSync(chiudiFogli)
	m.wails.Quit()
	// Qui si arriva solo se AppKit ha rifiutato: la pagina ha già salvato, si esce comunque.
	aggiornamento.chiudi()
	os.Exit(0)
}

// ScegliFoto: file e cartelle insieme, più scelte. Il pannello è un foglio della finestra e aspetta
// la scelta: a parte.
func (m *mac) ScegliFoto(poi func([]string)) error {
	go func() {
		// ResolvesAliases: di serie macOS segue gli alias, Wails no.
		scelte, err := m.wails.Dialog.OpenFile().CanChooseFiles(true).CanChooseDirectories(true).
			CanCreateDirectories(false).SetButtonText("Aggiungi").ResolvesAliases(true).
			AttachToWindow(m.finestra).PromptForMultipleSelection()
		if err != nil {
			log.Print("La finestra per scegliere non si apre: ", err)
		} else if len(scelte) > 0 {
			poi(scelte)
		}
	}()
	return nil
}

// ScegliCartella: una sola, anche nuova.
func (m *mac) ScegliCartella(poi func(string)) error {
	return m.scegliUno(m.wails.Dialog.OpenFile().CanChooseFiles(false).CanChooseDirectories(true).
		CanCreateDirectories(true).SetButtonText("Scegli").ResolvesAliases(true).AttachToWindow(m.finestra), poi)
}

func (m *mac) ScegliRitrova(poi func(string)) error {
	return m.scegliUno(m.wails.Dialog.OpenFile().CanChooseFiles(true).CanChooseDirectories(true).
		CanCreateDirectories(false).SetButtonText("Ritrova").ResolvesAliases(true).AttachToWindow(m.finestra), poi)
}

func (m *mac) ScegliParete(poi func(string)) error {
	return m.scegliUno(m.wails.Dialog.OpenFile().CanChooseFiles(true).CanChooseDirectories(false).
		CanCreateDirectories(false).SetButtonText("Importa").ResolvesAliases(true).AttachToWindow(m.finestra), poi)
}

func (m *mac) SalvaParete(nome string, poi func(string)) error {
	return m.scegliUno(m.wails.Dialog.SaveFile().SetFilename(nome).AttachToWindow(m.finestra), poi)
}

// scegliUno apre un pannello da una scelta sola; annullato, poi non si chiama.
func (m *mac) scegliUno(pannello interface{ PromptForSingleSelection() (string, error) }, poi func(string)) error {
	go func() {
		scelta, err := pannello.PromptForSingleSelection()
		if err != nil {
			log.Print("La finestra per scegliere non si apre: ", err)
		} else if scelta != "" {
			poi(scelta)
		}
	}()
	return nil
}
