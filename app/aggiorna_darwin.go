// Le versioni nuove sul Mac: l'updater di Wails e l'uscita che installa.

package main

import (
	"log"
	"os"
	"os/exec"
	"path/filepath"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/updater"
)

// aggiornamento è quello in uso: goFine (finestra_darwin.go) lo chiude prima di uscire.
var aggiornamento *aggiornamenti

func preparaAggiornamenti(app *application.App) {
	aggiornamento = nuoviAggiornamenti(app.Updater, indirizzo, versione, chiave)
	if questa := pacchetto(aggiornamento.binario); questa != "" {
		pulisci(filepath.Dir(questa), filepath.Base(questa))
	}
	app.Event.On(updater.EventDownloadProgress, func(e *application.CustomEvent) { aggiornamento.avanzamento(e.Data) })
}

func (*mac) Versione() string { return versione }

func (*mac) CercaVersione() (string, error) { return aggiornamento.cerca() }

func (*mac) ScaricaVersione(avanza func(int)) error { return aggiornamento.scarica(avanza) }

// EsciPerAggiornare esce come Esci; la versione scaricata prende il posto dell'app e si riapre.
func (m *mac) EsciPerAggiornare() {
	application.InvokeSync(chiudiFogli)
	// Restart chiede da sé di uscire.
	if err := aggiornamento.riavvia(); err != nil {
		log.Print("La versione nuova non si installa: ", err)
		// L'uscita è già decisa: si riapre l'app com'è, quando questa è uscita.
		if questa := pacchetto(aggiornamento.binario); questa != "" {
			exec.Command("/bin/sh", "-c", `sleep 2; exec open "$0"`, questa).Start()
		}
		m.wails.Quit()
		aggiornamento.chiudi()
	}
	os.Exit(0)
}

// pacchetto è il .app di un binario, o "" se è fuori da un .app.
func pacchetto(binario string) string {
	if app := filepath.Dir(filepath.Dir(filepath.Dir(binario))); filepath.Ext(app) == ".app" {
		return app
	}
	return ""
}
