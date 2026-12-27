package motore

import "testing"

func TestTitoloConESenzaTappa(t *testing.T) {
	atteso(t, Titolo(""), "Parete")
	atteso(t, Titolo(" 0 "), "Parete · tappa 0")
}
