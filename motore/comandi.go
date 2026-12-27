// I comandi della pagina (ui/js/ponte.js): POST /comando/<nome> con gli argomenti in JSON.

package motore

import (
	"encoding/json"
	"encoding/json/jsontext"
	jsonv2 "encoding/json/v2"
	"io"
	"log"
	"net/http"
	"slices"
)

const richiestaStorta = Errore("Richiesta non valida.")

// argomentiDi: i comandi, e per ognuno gli argomenti che non possono mancare (né essere null).
var argomentiDi = map[string][]string{
	"elenco":             nil,
	"nuova":              nil,
	"rinomina":           {"id", "nome"},
	"duplica":            {"id"},
	"elimina":            {"id"},
	"apri":               {"id"},
	"salva":              {"id", "json"},
	"foto":               {"ids"},
	"dettagli":           {"id"},
	"verifica_foto":      {"ids"},
	"in_vista":           {"ids"},
	"cataloga":           {"giro"},
	"aggiungi_foto":      nil,
	"etichette":          nil,
	"rinomina_etichetta": {"colore", "nome"},
	"menu_stato":         {"spente", "etichette"},
	"esporta":            {"nome", "modo", "lato", "togliGps", "provini"},
	"scelte":             nil,
	"ricorda_scelte":     {"modo", "lato", "provini"},
	"scegli_cartella":    nil,
	"mostra_nel_finder":  nil,
	"uscita_pronta":      {"ok"},
	"ritrova_cartella":   nil,
	"esporta_parete":     {"id"},
	"importa_parete":     nil,
	"importa_conferma":   {"scelta"},
	"versione":           nil,
	"cerca_versione":     nil,
	"installa_versione":  nil,
}

type argomenti struct {
	ID        int64      `json:"id"`
	Nome      string     `json:"nome"`
	JSON      string     `json:"json"`
	IDs       []int64    `json:"ids"`
	Giro      uint64     `json:"giro"`
	Colore    int64      `json:"colore"`
	Spente    []string   `json:"spente"`
	Etichette []string   `json:"etichette"`
	Foto      []int64    `json:"foto"`
	Riquadri  []riquadro `json:"riquadri"`
	Modo      string     `json:"modo"`
	Lato      int64      `json:"lato"`
	TogliGps  bool       `json:"togliGps"`
	Provini   bool       `json:"provini"`
	Ok        bool       `json:"ok"`
	Scelta    string     `json:"scelta"`
}

// leggiArgomenti: nomi esatti, UTF-8 e surrogati controllati. Un corpo vuoto vale {}.
func leggiArgomenti(corpo []byte, vuole []string) (argomenti, error) {
	var x argomenti
	if len(corpo) == 0 {
		corpo = []byte("{}")
	}
	var campi map[string]jsontext.Value
	if jsonv2.Unmarshal(corpo, &campi) != nil || jsonv2.Unmarshal(corpo, &x) != nil {
		return x, richiestaStorta
	}
	for _, nome := range vuole {
		if v, ok := campi[nome]; !ok || v.Kind() == 'n' {
			return x, richiestaStorta
		}
	}
	if slices.Contains(vuole, "modo") && x.Modo != "identica" && x.Modo != "jpeg" {
		return x, richiestaStorta
	}
	if slices.Contains(vuole, "scelta") && !slices.Contains([]string{"sostituisci", "tieni", "annulla"}, x.Scelta) {
		return x, richiestaStorta
	}
	return x, nil
}

// serviComando: 200 col JSON di ciò che il comando rende (null se niente), altrimenti il testo
// dell'errore come stringa JSON, che la pagina riceve com'è.
func (a *App) serviComando(w http.ResponseWriter, r *http.Request, nome string) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Type", "application/json")
	rispondi := func(stato int, dato any) {
		testo, err := json.Marshal(dato)
		if err != nil {
			log.Printf("%s: %v", nome, err)
			stato, testo = http.StatusBadRequest, []byte(`"La risposta non si può scrivere."`)
		}
		w.WriteHeader(stato)
		w.Write(testo)
	}
	if r.Method != http.MethodPost {
		w.Header().Set("Allow", http.MethodPost)
		rispondi(http.StatusMethodNotAllowed, "Metodo non ammesso.")
		return
	}
	vuole, noto := argomentiDi[nome]
	if !noto {
		rispondi(http.StatusNotFound, "Comando sconosciuto.")
		return
	}
	var esito any
	corpo, err := io.ReadAll(r.Body)
	if err != nil {
		err = richiestaStorta
	} else {
		var x argomenti
		if x, err = leggiArgomenti(corpo, vuole); err == nil {
			esito, err = a.comando(nome, x)
		}
	}
	if err != nil {
		rispondi(http.StatusBadRequest, senzaPercorso(err).Error())
		return
	}
	rispondi(http.StatusOK, esito)
}

// fai è un comando sul database che non rende niente.
func (a *App) fai(lavoro func(*Db) error) (any, error) {
	return con(a, func(d *Db) (any, error) { return nil, lavoro(d) })
}

func (a *App) comando(nome string, x argomenti) (any, error) {
	switch nome {
	case "elenco":
		return con(a, (*Db).elenco)
	case "nuova":
		return con(a, (*Db).nuova)
	case "rinomina":
		return a.fai(func(d *Db) error { return d.rinomina(x.ID, x.Nome) })
	case "duplica":
		return con(a, func(d *Db) (Parete, error) { return d.duplica(x.ID) })
	case "elimina":
		return a.fai(func(d *Db) error { return d.elimina(x.ID) })
	case "apri":
		return con(a, func(d *Db) (map[string]any, error) { return d.apri(x.ID) })
	case "salva":
		return a.fai(func(d *Db) error { return d.salva(x.ID, x.JSON) })
	case "foto":
		return con(a, func(d *Db) ([]Scheda, error) {
			trovate := []Foto{}
			for _, id := range x.IDs {
				f, err := d.foto(id)
				if err != nil {
					return nil, err
				}
				if f != nil {
					trovate = append(trovate, *f)
				}
			}
			return schede(trovate), nil
		})
	case "dettagli":
		avvio := discoDiAvvio()
		return con(a, func(d *Db) (*Dettagli, error) {
			f, err := d.foto(x.ID)
			if err != nil || f == nil {
				return nil, err
			}
			dettagli := f.dettagli(avvio)
			return &dettagli, nil
		})
	// La pagina lo chiede quando ha già le schede di `foto`: altrimenti quelle, più vecchie,
	// potrebbero arrivarle dopo `fotoCambiate`.
	case "verifica_foto":
		a.verificaFoto(x.IDs)
	case "in_vista":
		a.inVista(x.IDs)
	case "cataloga":
		a.catalogaGiro(x.Giro)
	case "aggiungi_foto":
		return nil, a.AggiungiFoto()
	case "etichette":
		return con(a, (*Db).etichette)
	case "rinomina_etichetta":
		return a.fai(func(d *Db) error { return d.rinominaEtichetta(x.Colore, x.Nome) })
	case "menu_stato":
		a.sistema.MenuStato(x.Spente, x.Etichette)
	case "esporta":
		return nil, a.esporta(x)
	case "scelte":
		return a.scelte()
	// La posizione GPS non si ricorda: torna attiva a ogni avvio (decisione 56).
	case "ricorda_scelte":
		return a.fai(func(d *Db) error { return d.ricordaScelte(x.Modo == "identica", latoValido(x.Lato), x.Provini) })
	case "scegli_cartella":
		return nil, a.sistema.ScegliCartella(a.cartellaScelta)
	case "mostra_nel_finder":
		return nil, a.mostraNelFinder()
	case "uscita_pronta":
		a.uscitaPronta(x.Ok)
	case "ritrova_cartella":
		return nil, a.ritrovaCartella()
	case "esporta_parete":
		return nil, a.esportaParete(x.ID)
	case "importa_parete":
		return nil, a.importaParete()
	case "importa_conferma":
		return nil, a.importaConferma(x.Scelta)
	case "versione":
		return a.sistema.Versione(), nil
	case "cerca_versione":
		return a.cercaVersione()
	case "installa_versione":
		return nil, a.installaVersione()
	}
	return nil, nil
}
