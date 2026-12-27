// Ciò che il motore chiede a chi lo ospita: l'app Mac (app/), le prove, domani il server.

package motore

// Sistema è ciò che cambia fra il Mac, le prove e il server.
//
// Chiama non deve mai aspettare il thread principale: Ferma può girare lì e aspettare
// l'esportazione, che intanto chiama Chiama, e si bloccherebbero a vicenda. Vale anche per gli altri
// metodi usati mentre si esporta (Dischi, Leggi, Segni, Risolvi, Copie, Ridotto, Identica).
//
// I metodi arrivano da goroutine qualsiasi: ciò che il Mac vuole sul thread principale ce lo porta
// chi li scrive, senza aspettare. Il testo di un errore può finire nella pagina: senza percorsi, o
// un *fs.PathError (e simili), che il motore ripulisce.
type Sistema interface {
	Lettore
	// Copie rende un JPEG della foto per ogni lato lungo chiesto, dal più grande.
	Copie(percorso string, lati []int) ([][]byte, error)
	// Ridotto scrive in a il JPEG di da col lato lungo lato, mai ingrandito.
	Ridotto(da, a string, lato int, togliGPS bool) error
	// Identica scrive in a lo stesso file di da, mai sopra uno che c'è: sul Mac clona, altrove Copia.
	Identica(da, a string) error
	Dischi() []Disco
	Mostra(cartella string) error
	// Chiama esegue window.parete?.<funzione>(<dato>) nella pagina: dato è il JSON già pronto, o nil se
	// la funzione non ha argomenti.
	Chiama(funzione string, dato []byte)
	// I pannelli si aprono e ritornano subito; poi riceve la scelta fuori dal thread principale, e può
	// metterci quanto serve. Chi annulla non la chiama.
	ScegliFoto(poi func(percorsi []string)) error
	ScegliCartella(poi func(cartella string)) error
	// ScegliRitrova: una foto o una cartella.
	ScegliRitrova(poi func(indicata string)) error
	// ScegliParete: un file da importare.
	ScegliParete(poi func(file string)) error
	// SalvaParete propone nome; se il file c'è già è il pannello a chiedere se sostituirlo.
	SalvaParete(nome string, poi func(file string)) error
	// MenuStato: gli id delle voci da spegnere e i sei nomi delle etichette.
	MenuStato(spente, etichette []string)
	Esci()
	// Rispondi a macOS, che aspetta dopo terminate:.
	Rispondi(esci bool)
	// Versione dell'app in esecuzione.
	Versione() string
	// CercaVersione rende la versione nuova, o "" se l'app è aggiornata. Aspetta la rete.
	CercaVersione() (string, error)
	// ScaricaVersione scarica e verifica quella trovata da CercaVersione; blocca. avanza riceve la
	// percentuale. Se ciò che è arrivato non si può installare, l'errore contiene VersioneNonValida.
	ScaricaVersione(avanza func(percentuale int)) error
	// EsciPerAggiornare esce come Esci; la versione scaricata prende il posto dell'app e si riapre.
	EsciPerAggiornare()
}
