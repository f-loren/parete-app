# Stato di Parete

Aggiornato il 29/12/2026.

## Consegna 2026-12-29, 0.2.8
- Stato: «Vetro» nella schermata della parete (79), numero 0.2.8. La 0.2.7 è pubblicata e l'aggiornamento dalla 0.2.6 è provato.
- Cambia: barra in due pillole, pannello alto quanto il contenuto, stato a pillola, tutti traslucidi con le stampe che passano sotto; «Posizione» con slider e campo al posto di ‹ ›; «Dettagli» e «Scorciatoie» chiuse all'avvio. Elenco, foto grande, menu e fogli come prima.
- Annulla in un campo (`storicoTesto` in `pareti.js`): l'annulla del testo di WebKit vale per tutta la pagina, quindi si chiama solo se in quel campo si è scritto qualcosa.
- «Riduci trasparenza» del Mac: WebKit non ha la media query, lo dice l'app alla pagina (`goTrasparenza`, classe `senza-trasparenza`).
- Provata su un Mac, app costruita: circa 60 fotogrammi al secondo con 64 e 256 stampe (foto di prova piccole), Annulla nei campi, trascinamento sotto i pannelli, «Posizione», 720×480, chiusura e riapertura. Non provati: «Riduci trasparenza» accesa, foto grandi, VoiceOver, pizzico.
- Proposte aperte (difetti lasciati):
  - la pagina cade se uno strumento di automazione scrive nel nome di un riquadro attraverso l'accessibilità (2 su 2, mai coi tasti veri); torna all'elenco, dati uguali. Viene da WebKit. Non si sa se succede con VoiceOver
  - nell'elenco delle pareti l'avviso in alto copre la parte alta delle prime schede finché non si chiude; lo stesso sulla parete
  - scrivendo il nome della parete, l'anello del fuoco tocca il pulsante verde della finestra
  - se VoiceOver muove lo slider senza mandare tasti, più spostamenti potrebbero diventare un passo solo di Annulla (non provato)
- Prossimo passo: pubblicare la 0.2.8 (`CLAUDE.md`, «Pubblicare una versione»); più avanti la 0.3 (server)

## Non provato
- VoiceOver a voce (nomi e misure sì), pizzico vero sul trackpad, ⌘+ col tasto vero, disco esterno fisico (usata un'immagine disco).
- Chiusura della sessione e spegnimento del Mac (SPEC §16, criterio 4), «Riduci movimento» acceso dal Mac, «Sostituisci» all'importazione, cambio chiaro/scuro ad app aperta.

## Scelte fatte scrivendo (da cambiare se serve)
- Uscendo mentre si esporta: avviso «Esportazione in corso. Esci di nuovo per annullarla.», ripetuto se nel frattempo si è chiusa la finestra.
- ↑ e ↓ ai capi della serie non fanno nulla (SPEC §10).
- Disco pieno: ci si ferma alla prima foto, senza lasciare la cartella.
- Due pareti con lo stesso nome all'importazione: «Sostituisci» non sceglie, le tiene tutte.
- «Ritrova cartella»: fra omonime decide prima la data del file; nel dubbio la foto resta mancante.

## Limiti noti
- I limiti accettati nel codice sono i commenti `shortcut:` (`grep -rn "shortcut:" ui motore app`).
- Un file diverso messo allo stesso percorso e disco di una foto spostata su un altro disco ne prende il posto (SPEC §8: vale come riesportata).
- Un'esportazione da un disco di rete o guasto che non risponde può trattenere l'uscita (`motore/esportazione.go`, `ferma`).
- Visti il 24/12, non riprovati: ⌘Q mentre un pannello si chiude o la parete si esporta si perde, il secondo chiude; col pannello «Salva» aperto «Esci» dal Dock non fa niente.
- «Esporta parete…» in una cartella non scrivibile dà «permission denied», in inglese (`motore/scambio.go`).

## Da sapere
- Il contatore (Vista › Mostra fotogrammi) segna la media dell'ultimo secondo. La fluidità si misura nell'app, non in Safari né nel cloud; `test/velocita/` dà numeri falsi se stampa ERRORE.
- Pagina: ogni modifica passa `python3 strumenti/misura.py . --prima docs/misure-conto.json --out /tmp/misure.html`.
- Prove della pagina senza WebKit: `PARETE_BROWSER=chromium PARETE_BROWSER_PATH=<chromium>`.
- La parte Mac (`app/*_darwin*`) da Linux non si compila: la prova `app.yml`, o `app/costruisci.sh` su un Mac.
- `app.yml` si lancia a mano da `main`; per provare un ramo: `gh api -X POST repos/f-loren/parete-app/actions/workflows/app.yml/dispatches -f ref=<ramo> -f 'inputs[tappa]=1'`.
- Aggiornando `modernc.org/sqlite` si riprova un COMMIT fallito a database occupato: i salvataggi dopo devono riuscire (oggi lo garantisce la 1.64.0).
- Una copia di riserva accanto all'app non si chiama `Parete.app.bak`: l'aggiornamento usa quel nome e poi la toglie.
- `test/pagina/comune.mjs` aspetta che la pagina riceva davvero clic e rilascio: Playwright risponde prima.
- `#parete` ha un bordo trasparente largo quanto i pannelli: le coordinate si contano da `libera()` in `tela.js`, mai da `getBoundingClientRect()`.
- `aperta.dati` resta sempre lo stesso oggetto (lo tengono i rilasci in corso e le scritture): Annulla ci riversa dentro la copia. Chi cambia la parete chiama `aperta.storia.segna(dati)` e poi `cambiata()`.
- **Dati vecchi**: la 0.1 non apre più i dati della 0.2 (database alla versione 4). Prima di installare su un altro Mac si copiano.
- Wails: dal motore mai `ExecJS` né `InvokeSync`, che aspettano il thread principale; mai `ToggleMaximise`, che toglie la misura minima. Versione fissa: se si aggiorna, si riprova l'uscita dal Dock e si rifanno le prove della parte Mac e dell'aggiornamento. L'uscita dal Dock non passa da `OnShutdown`: ciò che deve succedere alla fine sta in `goFine` (`app/finestra_darwin.go`).
- La y dei semafori si legge una volta sola: AppKit la cambia a ogni ridimensionamento.
- `ui/pindot/` si aggiorna con `strumenti/copia.sh` di f-loren/PindotUI, mai a mano. `ui/pindot/pindot.js` non si carica: cambierebbe la chiusura delle finestre. A ogni versione nuova si controllano gli scontri fra nomi di classe (nella 2026.12.9 `.parole`, ora `.foto-parole` nell'app; nella 2026.12.14 `.comandi`, ora il pezzo della libreria).
- Chi cambia la forma dei dati aggiunge una migrazione e una prova che apre un database della versione prima (`test/db/`).
- `image-rendering: -webkit-optimize-contrast` in `parete.css` non si toglie: senza, lo zoom con 500 foto rallenta.
- Foto oltre 2^26 punti: lo schiacciamento si vede solo nell'app vera, non nel WebKit di Playwright. Una prova verde lì non basta.
- `test/db/0.2-go.sqlite`, `test/db/0.2-rust.sqlite`, `test/parete/0.2-go.parete` e `0.2-rust.parete` non si rigenerano.
- L'app di prova scrive l'ultima cartella aperta nelle preferenze vere del Mac, anche con `HOME` separata.
- Se «Pagina in WebKit» viene annullata a 20 minuti, guardare quanto ha impiegato `playwright install` (il 23/12 ne ha presi 14).

## Aperte
- Marchi del nome «Parete» da controllare.
- Foto su un disco di rete o su un disco non APFS: mai provato.
- RAW: le parole di Archivista stanno in `DSC_0412.xmp`; darktable può aggiungere `DSC_0412.NEF.xmp`. Oggi si leggono `DSC_0412.jpg.xmp` e, se manca, `DSC_0412.xmp`.
- Archivista scrive solo le parole personali, in `dc:subject` e come «Mie|parola» in `lr:hierarchicalSubject`. Se cambia formato, controllare la lettura delle parole.
- 0.3 (server, Go): la stessa pagina con un altro `ui/js/ponte.js`.
