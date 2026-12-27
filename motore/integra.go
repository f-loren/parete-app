// Un file tagliato (copia interrotta, disco guasto) si apre lo stesso: ImageIO riempie di grigio o
// di nero ciò che manca e non dà errori. Qui si guarda se il file arriva fino in fondo.
// shortcut: vede solo ciò che manca in coda ai JPEG e agli HEIC, non i byte guasti in mezzo; per
// quelli servirebbe un decodificatore che segnali gli errori.

package motore

import (
	"bytes"
	"encoding/binary"
	"io"
	"os"
)

// Controlla dà errore se il JPEG o l'HEIC finisce prima del dovuto. Gli altri formati passano.
func Controlla(percorso string) error {
	file, err := os.Open(percorso)
	if err != nil {
		return err
	}
	defer file.Close()
	testa, err := io.ReadAll(io.LimitReader(file, 12))
	if err != nil {
		return err
	}
	var intero func([]byte) bool
	switch {
	case bytes.HasPrefix(testa, []byte{0xff, 0xd8}):
		intero = jpegIntero
	case len(testa) >= 8 && string(testa[4:8]) == "ftyp":
		intero = heifIntero
	default:
		return nil
	}
	resto, err := io.ReadAll(file)
	if err != nil {
		return err
	}
	if !intero(append(testa, resto...)) {
		return Errore("il file è incompleto")
	}
	return nil
}

// jpegIntero percorre i segmenti fino al marcatore di fine: quello della miniatura EXIF sta dentro un
// segmento e non conta, e ciò che segue la fine non importa.
func jpegIntero(b []byte) bool {
	for qui := 2; qui+2 <= len(b); {
		a, marcatore := b[qui], b[qui+1]
		switch {
		// Dati compressi e riempimento.
		case a != 0xff, marcatore == 0xff:
			qui++
		case marcatore == 0xd9:
			return true
		// Marcatori senza lunghezza.
		case marcatore <= 0x01, marcatore >= 0xd0 && marcatore <= 0xd8:
			qui += 2
		default:
			if qui+4 > len(b) {
				return false
			}
			qui += 2 + int(binary.BigEndian.Uint16(b[qui+2:]))
		}
	}
	return false
}

// heifIntero: ogni blocco dichiara la sua lunghezza, devono stare tutti nel file.
func heifIntero(b []byte) bool {
	for len(b) >= 8 {
		lungo := uint64(binary.BigEndian.Uint32(b))
		if lungo == 1 {
			if len(b) < 16 {
				return false
			}
			lungo = binary.BigEndian.Uint64(b[8:])
		}
		// 0 vuol dire «fino in fondo»; sotto 8 non è un blocco, ma roba in coda.
		if lungo < 8 {
			return true
		}
		if lungo > uint64(len(b)) {
			return false
		}
		b = b[lungo:]
	}
	return true
}
