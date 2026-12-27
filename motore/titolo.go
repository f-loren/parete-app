package motore

import "strings"

// Titolo della finestra: «Parete · tappa N» se la build è stata lanciata con un numero di tappa
// (app.yml), altrimenti «Parete». Così si vede quale versione ha aperto.
func Titolo(tappa string) string {
	if t := strings.TrimSpace(tappa); t != "" {
		return "Parete · tappa " + t
	}
	return "Parete"
}
