// Package ui è la pagina, messa dentro l'app.
package ui

import "embed"

//go:embed index.html css img js pindot
var File embed.FS
