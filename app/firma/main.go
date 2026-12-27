// Firma una versione: dal suo zip scrive parete.json, il file che l'app legge per aggiornarsi (formato di
// pkg/updater/providers/endpoint di Wails). Solo libreria standard, su qualunque sistema.
//
//	go run ./app/firma -genera <file>     una coppia nuova: la privata nel file, la pubblica a schermo
//	PARETE_CHIAVE=… go run ./app/firma -zip <zip> -versione <v> -base <indirizzo> -uscita <parete.json>
package main

import (
	"cmp"
	"crypto/ed25519"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"os"
	"strings"

	"github.com/f-loren/parete/app/pubblica"
)

func main() {
	genera := flag.String("genera", "", "file nuovo in cui scrivere la chiave privata")
	zip := flag.String("zip", "", "lo zip dell'app")
	versione := flag.String("versione", "", "la sua versione, per esempio 0.2.6")
	base := flag.String("base", "", "da dove si scaricano le versioni, fino a …/releases/download")
	uscita := flag.String("uscita", "", "il parete.json da scrivere")
	flag.Parse()
	var err error
	switch {
	case *genera != "":
		err = coppia(*genera)
	case *zip == "" || *versione == "" || *base == "" || *uscita == "":
		err = errors.New("servono -zip, -versione, -base e -uscita")
	default:
		err = firma(*zip, *versione, *base, *uscita)
	}
	if err != nil {
		fmt.Fprintln(os.Stderr, "firma:", err)
		os.Exit(1)
	}
}

// coppia: la privata (il seme in base64) solo nel file, mai sopra uno che c'è; la pubblica a schermo.
func coppia(file string) error {
	pub, privata, err := ed25519.GenerateKey(nil)
	if err != nil {
		return err
	}
	f, err := os.OpenFile(file, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o600)
	if err != nil {
		return err
	}
	_, err = fmt.Fprintln(f, base64.StdEncoding.EncodeToString(privata.Seed()))
	if err = errors.Join(err, f.Close()); err != nil {
		return err
	}
	fmt.Println(base64.StdEncoding.EncodeToString(pub))
	return nil
}

func firma(zip, versione, base, uscita string) error {
	seme, err := base64.StdEncoding.DecodeString(strings.TrimSpace(os.Getenv("PARETE_CHIAVE")))
	if err != nil || len(seme) != ed25519.SeedSize {
		return errors.New("PARETE_CHIAVE mancante o non valida")
	}
	// La stessa che costruisci.sh mette nell'app.
	pub, err := base64.StdEncoding.DecodeString(cmp.Or(os.Getenv("PARETE_CHIAVE_PUBBLICA"), pubblica.Chiave))
	if err != nil || len(pub) != ed25519.PublicKeySize {
		return errors.New("chiave pubblica dell'app mancante o non valida (app/pubblica/pubblica.go)")
	}
	dati, err := os.ReadFile(zip)
	if err != nil {
		return err
	}
	digest := sha256.Sum256(dati)
	segno := ed25519.Sign(ed25519.NewKeyFromSeed(seme), digest[:])
	// Con un'altra chiave nessuna app installata accetterebbe la versione.
	if !ed25519.Verify(pub, digest[:], segno) {
		return errors.New("la chiave privata non è quella della chiave pubblica dell'app")
	}
	testo, err := json.MarshalIndent(map[string]any{
		"schemaVersion": 1,
		"version":       versione,
		"artifacts": []any{map[string]any{
			// Della versione precisa e non di «latest»: firma e file restano insieme.
			"url":           strings.TrimSuffix(base, "/") + "/v" + versione + "/Parete.zip",
			"size":          len(dati),
			"platform":      "darwin",
			"arch":          "arm64",
			"digestAlgo":    "sha256",
			"digest":        base64.StdEncoding.EncodeToString(digest[:]),
			"signatureAlgo": "ed25519",
			"signature":     base64.StdEncoding.EncodeToString(segno),
		}},
	}, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(uscita, append(testo, '\n'), 0o644)
}
