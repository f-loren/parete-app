// Ogni comando con la forma esatta della risposta, gli errori, e ciò che succede se il file delle
// pareti non si apre.

package motore

import (
	"fmt"
	"net/http"
	"os"
	"regexp"
	"strings"
	"testing"
)

var modificata = regexp.MustCompile(`"modificata":\d{13}`)

func TestOgniComandoConLaSuaRisposta(t *testing.T) {
	p := nuovaProva(t)
	senzaData := func(s string) string { return modificata.ReplaceAllString(s, `"modificata":0`) }
	risposta := func(nome, corpo, attesa string) {
		t.Helper()
		uguali(t, senzaData(p.va(nome, corpo)), attesa)
	}
	vuotaParete := func(id int, nome string) string {
		return fmt.Sprintf(`{"id":%d,"nome":%q,"modificata":0,"foto":0,"stampe":[],"riquadri":[]}`, id, nome)
	}
	for _, corpo := range []string{"", "{}", "null"} {
		risposta("elenco", corpo, "[]")
	}
	risposta("nuova", "", vuotaParete(1, "Parete senza nome"))
	risposta("rinomina", `{"id":1,"nome":" mare "}`, "null")
	risposta("duplica", `{"id":1}`, vuotaParete(2, "mare (copia)"))
	risposta("elimina", `{"id":2}`, "null")
	risposta("apri", `{"id":1}`, `{"riquadri":[],"stampe":[],"versione":2}`)

	f := p.registra("foto/a.jpg")[0]
	scheda := `{"id":1,"w":6000,"h":4000,"nome":"a.jpg","chiave":"` + f.chiave() + `","parole":[],"scatto":null}`
	risposta("foto", `{"ids":[1,99]}`, "["+scheda+"]")
	risposta("foto", `{"ids":[]}`, "[]")
	parete := `{"versione":2,"stampe":[{"id":1,"foto":1,"x":10,"y":20.5,"w":142,"h":98}],"riquadri":[{"id":1,"h":3}]}`
	risposta("salva", fmt.Sprintf(`{"id":1,"json":%q}`, parete), "null")
	risposta("elenco", "", `[{"id":1,"nome":"mare","modificata":0,"foto":1,"stampe":[{"id":1,"foto":1,"chiave":"`+
		f.chiave()+`","x":10,"y":20.5,"w":142,"h":98,"angolo":0}],"riquadri":[{"h":3,"id":1}]}]`)

	dettagli := p.va("dettagli", `{"id":1}`)
	uguali(t, strings.HasPrefix(dettagli, `{"nome":"a.jpg","cartella":"`), true)
	uguali(t, strings.HasSuffix(dettagli, ` › foto","formato":"JPEG","w":6000,"h":4000,"scatto":null,"camera":null}`), true)
	risposta("dettagli", `{"id":9}`, "null")

	risposta("etichette", "", `[{"colore":1,"nome":"rosso"},{"colore":2,"nome":"arancione"},{"colore":3,"nome":"giallo"},`+
		`{"colore":4,"nome":"verde"},{"colore":5,"nome":"blu"},{"colore":6,"nome":"viola"}]`)
	risposta("rinomina_etichetta", `{"colore":2,"nome":"tenere"}`, "null")
	uguali(t, strings.Contains(p.va("etichette", ""), `{"colore":2,"nome":"tenere"}`), true)

	risposta("menu_stato", `{"spente":["togli"],"etichette":["a & b"]}`, "null")
	uguali(t, p.s.menu, [2][]string{{"togli"}, {"a & b"}})

	risposta("scelte", "", `{"modo":"jpeg","lato":2048,"provini":true,"cartella":null}`)
	risposta("ricorda_scelte", `{"modo":"identica","lato":99999,"provini":false}`, "null")
	risposta("scelte", "", `{"modo":"identica","lato":8000,"provini":false,"cartella":null}`)
	risposta("ricorda_scelte", `{"modo":"jpeg","lato":-5,"provini":true}`, "null")
	risposta("scelte", "", `{"modo":"jpeg","lato":320,"provini":true,"cartella":null}`)

	p.s.cartella = p.radice + "/Serie finite"
	risposta("scegli_cartella", "", "null")
	uguali(t, p.s.aspetta(t, "cartellaScelta"), `"Serie finite"`)
	risposta("scelte", "", `{"modo":"jpeg","lato":320,"provini":true,"cartella":"Serie finite"}`)

	p.s.scegli = []string{p.radice + "/foto/a.jpg"}
	risposta("aggiungi_foto", "", "null")
	uguali(t, p.s.aspetta(t, "rilascio"), `{"giro":1,"x":null,"y":null}`)
	risposta("cataloga", `{"giro":1}`, "null")
	risposta("cataloga", `{"giro":77}`, "null")
	risposta("verifica_foto", `{"ids":[1]}`, "null")
	risposta("in_vista", `{"ids":[1]}`, "null")
	risposta("uscita_pronta", `{"ok":true}`, "null")
	p.attendiCatalogo()
	p.attendiCopie()

	uguali(t, p.errore("mostra_nel_finder", ""), "Non c'è ancora niente di esportato.")
	p.s.ritrova = p.radice
	risposta("ritrova_cartella", "", "null")
	uguali(t, p.s.aspetta(t, "ritrovate"), `{"mancanti":0,"trovate":0}`)

	p.s.salva = p.radice + "/mare.parete"
	p.s.parete = p.s.salva
	risposta("esporta_parete", `{"id":1}`, "null")
	risposta("importa_parete", "", "null")
	risposta("importa_conferma", `{"scelta":"tieni"}`, "null")
	uguali(t, p.errore("importa_conferma", `{"scelta":"tieni"}`), "Non c'è niente da importare.")
	uguali(t, p.errore("esporta_parete", `{"id":9}`), "La parete non c'è più.")
}

func TestLeRichiesteStorteSiRifiutano(t *testing.T) {
	p := nuovaProva(t)
	p.va("nuova", "")
	const storta = "Richiesta non valida."
	for _, caso := range [][2]string{
		{"rinomina", `{"id":1}`},
		{"rinomina", `{"Id":1,"nome":"x"}`},
		{"rinomina", `{"id":1,"nome":null}`},
		{"rinomina", `{"id":"1","nome":"x"}`},
		{"rinomina", `{"id":1,"nome":"\ud800"}`},
		{"rinomina", "{\"id\":1,\"nome\":\"\xff\"}"},
		{"rinomina", `{"id":1,"nome":"x","nome":"y"}`},
		{"elimina", `{"id":1.5}`},
		{"elimina", `[1]`},
		{"elimina", `{`},
		{"cataloga", `{"giro":-1}`},
		{"importa_conferma", `{"scelta":"boh"}`},
		{"ricorda_scelte", `{"modo":"tiff","lato":2048,"provini":true}`},
		{"esporta", `{"nome":"a","foto":[1],"modo":"tiff","lato":2048,"togliGps":true,"provini":false}`},
		// Senza dire se togliere la posizione non si esporta.
		{"esporta", `{"nome":"a","foto":[1],"modo":"jpeg","lato":2048,"provini":false}`},
	} {
		if testo := p.errore(caso[0], caso[1]); testo != storta {
			t.Errorf("%v: %s", caso, testo)
		}
	}
	for _, chi := range []string{`"foto":[1],"riquadri":[],`, ``, `"foto":null,`} {
		uguali(t, p.errore("esporta", `{`+chi+`"nome":"a","modo":"jpeg","lato":2048,"togliGps":true,"provini":false}`),
			"Non si capisce che cosa esportare.")
	}
	uguali(t, p.errore("elimina", `{"id":9}`), "La parete non c'è più.")
	uguali(t, p.errore("salva", `{"id":1,"json":"rotto"}`), "Salvataggio rifiutato: la parete non è leggibile.")

	w := p.manda("GET", "/comando/elenco", "")
	uguali(t, []any{w.Code, w.Header().Get("Allow"), w.Body.String()},
		[]any{http.StatusMethodNotAllowed, "POST", `"Metodo non ammesso."`})
	uguali(t, p.comando("boh", "", http.StatusNotFound), `"Comando sconosciuto."`)
}

func TestColFileDellePareteRovinatoLAppParteELoDice(t *testing.T) {
	radice := t.TempDir()
	scriviCatalogo(t, radice+"/dati/pareti.sqlite", strings.Repeat("non è un database ", 100))
	p := provaIn(t, radice)
	const rovinato = "Il file delle pareti è rovinato."
	for _, caso := range [][2]string{
		{"elenco", ""}, {"nuova", ""}, {"apri", `{"id":1}`}, {"foto", `{"ids":[1]}`}, {"etichette", ""},
		{"scelte", ""}, {"dettagli", `{"id":1}`}, {"salva", `{"id":1,"json":"{}"}`},
	} {
		uguali(t, p.errore(caso[0], caso[1]), rovinato)
	}
	vuota(t, p.manda("GET", "/foto/1/miniatura", ""), http.StatusNotFound)
	p.va("in_vista", `{"ids":[1]}`)
	p.app.Rilascia([]string{p.file("a.jpg", "a")}, nil, nil)
	p.va("cataloga", `{"giro":1}`)
	uguali(t, p.s.aspetta(t, "entrate"),
		`{"fine":{"saltati":0,"illeggibili":[],"negate":[],"errore":"`+rovinato+`"},"foto":[],"giro":1,"totale":1}`)
}

func TestSenzaLaCartellaDelleParetiLoSiDiceSenzaPercorso(t *testing.T) {
	radice := t.TempDir()
	scriviCatalogo(t, radice+"/dati", "un file al posto della cartella")
	ok(t, os.MkdirAll(radice+"/cache", 0o755))
	p := provaIn(t, radice)
	uguali(t, p.errore("elenco", ""), "La cartella delle pareti non si può creare: not a directory")
}
