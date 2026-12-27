package motore

import (
	"os"
	"path/filepath"
	"slices"
	"testing"
)

const fotoDiProva = "../test/foto"

func TestLeFotoDiProvaSonoIntere(t *testing.T) {
	voci, err := os.ReadDir(fotoDiProva)
	if err != nil {
		t.Fatal(err)
	}
	for _, v := range voci {
		if v.Type().IsRegular() {
			if err := Controlla(filepath.Join(fotoDiProva, v.Name())); err != nil {
				t.Errorf("%s: %v", v.Name(), err)
			}
		}
	}
}

func TestUnFileTagliatoSiRiconosceELaCodaInPiuNo(t *testing.T) {
	for nome, intero := range map[string]func([]byte) bool{
		"orientamento-6.jpg": jpegIntero,
		"adobe-rgb.jpg":      jpegIntero,
		"chiara.heic":        heifIntero,
		"fujifilm.HIF":       heifIntero,
	} {
		byte, err := os.ReadFile(filepath.Join(fotoDiProva, nome))
		if err != nil {
			t.Fatal(err)
		}
		if !intero(byte) {
			t.Error(nome)
		}
		if intero(byte[:len(byte)-1]) {
			t.Error(nome, "senza l'ultimo byte")
		}
		if intero(byte[:len(byte)/2]) {
			t.Error(nome, "a metà")
		}
		if !intero(append(slices.Clone(byte), make([]uint8, 1000)...)) {
			t.Error(nome, "coda")
		}
	}
}

func TestLaFineDellaMiniaturaExifNonBasta(t *testing.T) {
	// Un segmento APP1 con dentro una fine, poi i dati compressi senza la loro.
	tagliato := []byte{0xff, 0xd8, 0xff, 0xe1, 0, 4, 0xff, 0xd9, 0xff, 0xda, 0, 2, 7, 0xff, 0, 7}
	if jpegIntero(tagliato) {
		t.Error("tagliato")
	}
	if !jpegIntero(append(slices.Clone(tagliato), 0xff, 0xd9)) {
		t.Error("intero")
	}
	// Coda del file riempita di zeri: succede con un disco guasto.
	if jpegIntero(append(slices.Clone(tagliato), make([]byte, 500)...)) {
		t.Error("zeri in coda")
	}
}
