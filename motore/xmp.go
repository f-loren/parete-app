// Le parole che Archivista scrive nel sidecar `.xmp` accanto a una foto (SPEC §6). Si legge per
// spazio dei nomi, non per prefisso. Qui non si scrive mai: i sidecar hanno un solo scrittore.

package motore

import (
	"encoding/xml"
	"errors"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"unicode/utf8"
)

const (
	spazioDC = "http://purl.org/dc/elements/1.1/"
	spazioLR = "http://ns.adobe.com/lightroom/1.0/"
	// Un sidecar di parole sta in pochi KB: oltre non è roba nostra.
	sidecarMassimo   = 4 << 20
	paroleMassime    = 500
	lunghezzaMassima = 200
)

// I tre campi che si leggono.
const (
	nessunCampo = iota - 1
	campoSoggetto
	campoGerarchia
	campoRifiutate
)

// campoDi: `dichiarati` sono gli spazi dei nomi visti finora. Il decoder lascia in Space anche un
// prefisso mai dichiarato, che non è di nessuno spazio.
func campoDi(n xml.Name, dichiarati map[string]bool) int {
	switch {
	case n.Space == spazioDC && n.Local == "subject":
		return campoSoggetto
	case n.Space == spazioLR && n.Local == "hierarchicalSubject":
		return campoGerarchia
	// L'indirizzo dello spazio di Archivista qui non si conosce: basta il nome del campo.
	case n.Local == "rifiutate" && dichiarati[n.Space] && n.Space != spazioDC && n.Space != spazioLR:
		return campoRifiutate
	}
	return nessunCampo
}

// leggiCampi: le voci dei tre campi così come sono scritte; falso se l'XML è rotto o a metà.
func leggiCampi(testo string) (liste [3][]string, ok bool) {
	if !utf8.ValidString(testo) {
		return liste, false
	}
	d := xml.NewDecoder(strings.NewReader(strings.TrimLeft(testo, "\ufeff")))
	// La codifica dichiarata non conta: il testo è già UTF-8.
	d.CharsetReader = func(_ string, r io.Reader) (io.Reader, error) { return r, nil }
	// Negli attributi gli a capo scritti così come sono valgono spazi.
	spazi := strings.NewReplacer("\t", " ", "\n", " ")
	dichiarati := map[string]bool{}
	// Il campo in cui si è, e a che profondità è cominciato.
	dentro, da := nessunCampo, 0
	var voce strings.Builder
	aperti, elementi := 0, 0
	for {
		pezzo, err := d.Token()
		if err == io.EOF {
			break
		}
		if err != nil {
			return liste, false
		}
		switch e := pezzo.(type) {
		case xml.StartElement:
			aperti++
			elementi++
			for _, a := range e.Attr {
				if (a.Name.Space == "xmlns" || a.Name == xml.Name{Local: "xmlns"}) && a.Value != "" {
					dichiarati[a.Value] = true
				}
			}
			if dentro == nessunCampo {
				dentro, da = campoDi(e.Name, dichiarati), aperti
			}
			voce.Reset()
			// I campi scritti come attributo (`dc:subject="mare"`).
			for _, a := range e.Attr {
				if c := campoDi(a.Name, dichiarati); c != nessunCampo {
					liste[c] = append(liste[c], spazi.Replace(a.Value))
				}
			}
		// Una voce finisce dove si chiude un elemento dentro il campo (`rdf:li`, o il campo).
		case xml.EndElement:
			if dentro != nessunCampo {
				if strings.TrimSpace(voce.String()) != "" {
					liste[dentro] = append(liste[dentro], voce.String())
				}
				if aperti == da {
					dentro = nessunCampo
				}
			}
			voce.Reset()
			aperti--
		// Testo, CDATA ed entità, già risolte.
		case xml.CharData:
			if dentro != nessunCampo {
				voce.Write(e)
			}
		}
	}
	return liste, aperti == 0 && elementi > 0
}

// parole di un sidecar: `dc:subject` e `lr:hierarchicalSubject` con le famiglie
// (`natura|pianta|albero` ne dà tre), tranne le rifiutate; ognuna una volta, mai nil. Falso se è
// rotto.
func parole(testo string) ([]string, bool) {
	liste, ok := leggiCampi(testo)
	if !ok {
		return nil, false
	}
	ultima := func(v string) string { return v[strings.LastIndexByte(v, '|')+1:] }
	chiave := func(p string) string { return uguale(strings.TrimSpace(p)) }
	// Di un percorso rifiutato (`animale|gatto`) è rifiutata anche la parola in fondo.
	rifiutate := map[string]bool{}
	for _, r := range liste[campoRifiutate] {
		rifiutate[chiave(r)] = true
		rifiutate[chiave(ultima(r))] = true
	}
	voci := liste[campoSoggetto]
	// «Mie|parola» sono le parole scritte a mano in Archivista: «Mie» è un cassetto, non una parola.
	for _, v := range liste[campoGerarchia] {
		voci = append(voci, strings.TrimPrefix(v, "Mie|"))
	}
	viste, tutte := map[string]bool{}, []string{}
	for _, voce := range voci {
		// Rifiutata la voce (o la sua ultima parola), se ne vanno anche le famiglie che porta.
		if rifiutate[chiave(voce)] || rifiutate[chiave(ultima(voce))] {
			continue
		}
		for _, p := range strings.Split(voce, "|") {
			p = strings.TrimSpace(p)
			k := uguale(p)
			lunga := utf8.RuneCountInString(p) > lunghezzaMassima
			if p == "" || lunga || rifiutate[k] || viste[k] || len(tutte) == paroleMassime {
				continue
			}
			viste[k] = true
			tutte = append(tutte, p)
		}
	}
	return tutte, true
}

// sidecar di una foto e la sua data: prima `DSC_0412.jpg.xmp`, poi `DSC_0412.xmp`. Vuoto se non ce
// n'è; errore se non si sa (permesso, disco).
func sidecar(foto string) (string, int64, error) {
	for _, file := range []string{foto + ".xmp", strings.TrimSuffix(foto, filepath.Ext(foto)) + ".xmp"} {
		m, err := os.Stat(file)
		switch {
		case err == nil && m.Mode().IsRegular():
			return file, max(m.ModTime().UnixMilli(), 0), nil
		case err != nil && !errors.Is(err, fs.ErrNotExist):
			return "", 0, err
		}
	}
	return "", 0, nil
}

// rileggi: che cosa cambia rispetto all'ultima lettura, fatta sul sidecar con data `letta`: la data
// nuova e le parole. `cambia` è falso se resta tutto com'è, anche quando il file c'è ma non si legge
// o è rotto. Si chiama solo con la foto al suo posto: a disco staccato le parole restano.
func rileggi(foto string, letta *int64) (data *int64, nuove []string, cambia bool) {
	file, quando, err := sidecar(foto)
	switch {
	case err != nil:
		return nil, nil, false
	case file == "" && letta != nil:
		return nil, []string{}, true
	case file == "" || letta != nil && *letta == quando:
		return nil, nil, false
	}
	f, err := os.Open(file) // solo lettura
	if err != nil {
		return nil, nil, false
	}
	defer f.Close()
	testo, err := io.ReadAll(io.LimitReader(f, sidecarMassimo+1))
	if err != nil || len(testo) > sidecarMassimo {
		return nil, nil, false
	}
	nuove, ok := parole(string(testo))
	if !ok {
		return nil, nil, false
	}
	return &quando, nuove, true
}
