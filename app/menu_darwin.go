// Il menu del Mac, tutto in italiano. Le voci le fa la pagina
// (window.parete.comando(<id>)), che dice anche quali spegnere (MenuStato).

package main

import (
	"log"
	"slices"
	"strconv"
	"strings"

	"github.com/wailsapp/wails/v3/pkg/application"

	"github.com/f-loren/parete/motore"
)

const etichetta = "etichetta-"

// MenuStato: gli id delle voci che ora non si possono usare e i sei nomi dei colori.
func (m *mac) MenuStato(spente, etichette []string) {
	application.InvokeAsync(func() {
		for id, voce := range m.voci {
			voce.SetEnabled(!slices.Contains(spente, id))
			if n, ok := strings.CutPrefix(id, etichetta); ok {
				if i, err := strconv.Atoi(n); err == nil && i >= 1 && i <= len(etichette) {
					voce.SetLabel(etichette[i-1])
				}
			}
		}
	})
}

func menu(m *mac, a *motore.App) *application.Menu {
	barra := m.wails.NewMenu()
	m.voci = map[string]*application.MenuItem{}
	// Un tasto qui ruba il tasto alla pagina: solo quelli con ⌘ (Spazio, ⌫, 1-6 e 0 sono suoi).
	voce := func(dove *application.Menu, id, testo, tasto string) {
		v := dove.Add(testo).OnClick(func(*application.Context) {
			// Con un pannello del Mac aperto i comandi sono suoi, non della parete dietro. I clic
			// arrivano in una goroutine; nelPannello vuole il thread principale.
			application.InvokeAsync(func() {
				switch {
				case nelPannello(id):
				case id == "aggiungi":
					if err := a.AggiungiFoto(); err != nil {
						log.Print(err)
					}
				default:
					chiamaPagina("comando", strconv.Quote(id))
				}
			})
		})
		if tasto != "" {
			v.SetAccelerator(tasto)
		}
		m.voci[id] = v
	}
	// Le voci di sistema sono quelle di macOS col testo nostro: nei campi ⌘X, ⌘C e ⌘V restano quelli.
	diSistema := func(dove *application.Menu, ruolo application.Role, testo string) {
		dove.Append(application.NewMenuFromItems(application.NewRole(ruolo).SetLabel(testo)))
	}

	parete := barra.AddSubmenu("Parete")
	// Nostra al posto del pannello di sistema: la finestra della pagina cerca anche le versioni nuove.
	voce(parete, "informazioni", "Informazioni su Parete", "")
	parete.AddSeparator()
	diSistema(parete, application.ServicesMenu, "Servizi")
	parete.AddSeparator()
	diSistema(parete, application.Hide, "Nascondi Parete")
	diSistema(parete, application.HideOthers, "Nascondi altre")
	diSistema(parete, application.ShowAll, "Mostra tutte")
	parete.AddSeparator()
	// La voce di serie chiama terminate:: al suo posto la nostra, che non fa aspettare AppKit (il
	// Dock e lo spegnimento passano da terminate:, finestra_darwin.m).
	parete.Add("Esci da Parete").SetAccelerator("CmdOrCtrl+q").
		OnClick(func(*application.Context) { a.ChiediUscita() })

	file := barra.AddSubmenu("File")
	voce(file, "nuova", "Nuova parete", "CmdOrCtrl+n")
	voce(file, "aggiungi", "Aggiungi foto…", "")
	file.AddSeparator()
	voce(file, "importa", "Importa parete…", "")
	voce(file, "esporta-parete", "Esporta parete…", "")
	file.AddSeparator()
	diSistema(file, application.CloseWindow, "Chiudi")

	// Annulla, Ripeti e Seleziona tutto sono nostri: quelli di serie non sanno della parete.
	composizione := barra.AddSubmenu("Composizione")
	voce(composizione, "annulla", "Annulla", "CmdOrCtrl+z")
	voce(composizione, "ripeti", "Ripeti", "CmdOrCtrl+Shift+z")
	composizione.AddSeparator()
	diSistema(composizione, application.Cut, "Taglia")
	diSistema(composizione, application.Copy, "Copia")
	diSistema(composizione, application.Paste, "Incolla")
	voce(composizione, "tutto", "Seleziona tutto", "CmdOrCtrl+a")

	stampa := barra.AddSubmenu("Stampa")
	voce(stampa, "foto-grande", "Foto grande", "")
	voce(stampa, "duplica", "Duplica", "CmdOrCtrl+d")
	voce(stampa, "sposta", "Sposta in riquadro…", "")
	colori := stampa.AddSubmenu("Etichetta")
	for i, nome := range []string{"rosso", "arancione", "giallo", "verde", "blu", "viola"} {
		voce(colori, etichetta+strconv.Itoa(i+1), nome, "")
	}
	colori.AddSeparator()
	voce(colori, etichetta+"0", "Nessuna", "")
	stampa.AddSeparator()
	voce(stampa, "togli", "Togli dalla parete", "")

	riquadro := barra.AddSubmenu("Riquadro")
	voce(riquadro, "nuovo-riquadro", "Nuovo riquadro", "")
	riquadro.AddSeparator()
	voce(riquadro, "sfoglia-serie", "Sfoglia serie", "")
	voce(riquadro, "riordina-data", "Riordina per data di scatto", "")
	voce(riquadro, "riordina-nome", "Riordina per nome del file", "")
	riquadro.AddSeparator()
	voce(riquadro, "esporta", "Esporta…", "CmdOrCtrl+e")
	voce(riquadro, "esporta-tutti", "Esporta tutti…", "CmdOrCtrl+Shift+e")
	voce(riquadro, "elimina-riquadro", "Elimina riquadro", "")

	vista := barra.AddSubmenu("Vista")
	voce(vista, "ingrandisci", "Ingrandisci", "CmdOrCtrl+plus")
	voce(vista, "riduci", "Riduci", "CmdOrCtrl+-")
	voce(vista, "vista", "Tutto in vista", "CmdOrCtrl+0")
	vista.AddSeparator()
	voce(vista, "sfoglia", "Sfoglia parete", "")
	vista.AddCheckbox("Mostra fotogrammi", false).OnClick(func(c *application.Context) {
		chiamaPagina("mostraFotogrammi", strconv.FormatBool(c.ClickedMenuItem().Checked()))
	})
	diSistema(vista, application.ToggleFullscreen, "Schermo intero")

	finestre := barra.AddSubmenu("Finestra")
	diSistema(finestre, application.Minimise, "Contrai")
	diSistema(finestre, application.Zoom, "Ridimensiona")
	finestre.AddSeparator()
	diSistema(finestre, application.BringAllToFront, "Porta tutto in primo piano")
	return barra
}
