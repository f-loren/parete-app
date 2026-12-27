# Parete: come si lavora qui

App per Mac (Go con Wails 3, pagina HTML/CSS/JS semplice) che dispone le foto come stampe su una parete e ne esporta le serie numerate. La stessa pagina andrà poi su un server. Licenza AGPL-3.0.

## Repository pubblico: niente dati personali
- In codice, documenti, nomi dei rami, commit, richieste, commenti, immagini e note delle versioni: niente nomi di persone o di gruppi, luoghi, macchine, indirizzi, foto vere né collegamenti a conversazioni (76).
- Il proprietario si chiama «il proprietario». Commit e richieste senza link alla sessione e senza riga «Requested by».
- Le foto di prova sono quadrati di colore o immagini libere, con coordinate finte.
- Segreti mai nel repository, mai stampati.

## Regole
- Risposte in italiano, brevi e senza gergo, un comando per blocco. Domande come scelte, una alla volta, con l'opzione consigliata.
- Un lavoro alla volta: un ramo, una richiesta, unita in `main` dal proprietario prima della successiva. Prima, una revisione in contesto pulito.
- Scritte dentro l'app: asciutte e standard, sostantivo e stato («copia già presente»), mai parlate; una cosa ha un nome solo in tutte le schermate.
- Il codice lo scrive Sonnet a sforzo alto; impostazione e controllo al modello che guida il lavoro. Parti indipendenti in parallelo.

## Fonti (in quest'ordine)
1. `docs/SPEC.md`: cosa fa l'app. Le decisioni si citano per numero da `docs/INTENZIONI.md`.
2. `DESIGN.md`: come appare e come si muove.
3. `docs/PERCORSO.md`: il flusso passo per passo.
- Una decisione nuova va in `docs/INTENZIONI.md` (numero successivo, data) e, se cambia il comportamento, in `docs/SPEC.md` nella stessa richiesta.
- Stato e consegna: `STATO.md`, riscritto a ogni chiusura di lavoro.

## Skill (esterne al repository)
- Ogni compito di codice: programmare e ponytail. Tappe con interfaccia: anche design (valori.md, verifica.md), impeccable, frontend-design, apple-hig (senza la sua «Phase 0»); con movimento: animate e apple-design.

## Prove
- `npm run prova`, `go test ./...`. La parte Mac si prova con `app/costruisci.sh` su un Mac o con `app.yml`.
- L'app costruita si prova su un Mac prima di proporre l'unione; si dice che cosa non si è potuto provare.
- Dati sempre separati: app di prova da una cartella temporanea nuova, avviata dal binario con `HOME` e `CFFIXED_USER_HOME` su una sua sottocartella. L'app installata, le pareti e le foto vere non si aprono e non si toccano: solo `test/foto/`.
- Prima di installare a mano una versione nuova si copiano l'app e i dati di prima e si chiede il sì al proprietario.

## Pubblicare una versione
1. Numero nuovo in `app/Info.plist`, `package.json` e `package-lock.json`, unito in `main`.
2. `app.yml` da `main` con la tappa vuota: produce `Parete.zip` e `parete.json` firmato (segreto `PARETE_CHIAVE`).
3. Controllare che ci siano tutti e due (senza segreto manca `parete.json`), poi una Release `v<numero>` con quei due file, segnata come ultima. Da lì le app installate la trovano.
- La chiave pubblica sta in `app/pubblica/pubblica.go`: se cambia, le app già installate non si aggiornano più da sole.
