# Parete: specifica (Mac)

Le sezioni 1-15 descrivono la v0.1, finita il 22/12. La v0.2 è nella sezione 16, confermata il 23/12; la 0.2.1 nelle sezioni 17 (foto grande e carosello) e 18 (aspetto); la 0.2.6 nella 19; l'aspetto della 0.2.8 nella 18. Le versioni dopo sono elencate nella 12.

Versione del 21/12/2026. Le decisioni si citano per numero (`INTENZIONI.md`); il flusso passo per passo sta in `PERCORSO.md`.

## 1. Obiettivo e perimetro

**Che cos'è.** Un'app per Mac dove le foto si spargono come stampe su una parete, si raccolgono in riquadri colorati e da ogni riquadro esce una serie numerata (decisioni 1-4). L'ordine della serie è quello che si vede: da sinistra a destra, dall'alto in basso.

**Chi la usa.** Un fotografo sul suo Mac, con le foto anche su un disco esterno APFS (21). Poi un gruppo di fotografi su un server proprio. App libera, AGPL-3.0 (5, 13).

**Carico.** Qualche centinaio di foto per parete (10). JPEG, TIFF (anche scansioni a 16 bit da centinaia di MB) e HEIC; niente RAW (11).

**Fuori perimetro.** Ritocco e sviluppo delle foto; RAW; telefono; tavolo condiviso in tempo reale; il server (v0.3); passaggi automatici ad altri programmi oltre la cartella esportata (14).

**Confini con le app vicine.**
- *Archivista* cataloga e trova; la sua «Tavola della raccolta» serve a guardare una raccolta. Parete compone serie da più fonti, con riquadri, numeri ed esportazione (19). Parete legge le parole che Archivista scrive nei `.xmp` e non scrive mai nei `.xmp` (20): un solo scrittore dei sidecar, Archivista.
- I programmi che impaginano aprono la cartella esportata come qualsiasi cartella (14). A chi accetta solo JPG si dà «JPEG per i post».

## 2. Flusso

Sta in `PERCORSO.md`. In breve: Le tue pareti → Nuova parete → trascini foto o cartelle dal Finder → guardi e scarti → etichetti → disegni riquadri → metti in ordine → Esporta (file numerati e, se vuoi, foglio provini) → apri la cartella nel programma che vuoi.

## 3. Le pareti

- Si apre sull'elenco **Le tue pareti** (9, 23): nome, data dell'ultima modifica, miniatura; la più recente in alto. Comandi: Nuova parete, Rinomina, Duplica, Elimina (con conferma, perché non si annulla). In alto un campo **Cerca per nome** filtra l'elenco mentre scrivi.
- Una parete non contiene le foto: le richiama dal posto dove stanno (9).
- Si salva da sola mezzo secondo dopo ogni modifica; non c'è un comando Salva.
- **Esporta parete…** e **Importa parete…** in un file `.parete` per spostarla su un altro Mac (45): uno zip con la parete, i riferimenti alle foto e le loro copie piccole (circa 20 MB ogni 500 foto). Sull'altro Mac si apre con Importa parete… e funziona tutto tranne l'esportazione; la foto grande mostra la copia piccola ingrandita. Se una parete con lo stesso nome c'è già, l'app chiede «Sostituisci» o «Tieni tutte e due»; se con quel nome ce n'è più d'una le tiene tutte, senza chiedere. Reimportando, parole e copie delle foto già note si aggiornano solo per quelle che su questo Mac non si trovano.

## 4. Le stampe

- **Entrano** trascinando dal Finder file o cartelle (anche annidate), o con Aggiungi foto… (15). Fuori dai riquadri cadono in una griglia a partire dal punto del rilascio. Lasciate cadere dentro un riquadro, entrano dal posto sotto il puntatore, nell'ordine del Finder, e le altre scalano (40). I file non supportati e i file nascosti `._*` si saltano; un avviso dice quanti. Una foto già sulla parete non si aggiunge una seconda volta da sola: l'avviso lo dice e la mostra.
- **Si muovono** trascinando, con le guide di allineamento ai bordi e ai centri delle vicine (tenendo ⌘ durante il trascinamento non si aggancia). Le stampe sparse si spostano anche con le frecce (1 punto, con ⇧ 10 punti); dentro un riquadro le frecce cambiano posto (§10).
- **Si ridimensionano** dagli angoli, mantenendo le proporzioni, solo le stampe sparse; dentro un riquadro gli angoli non si prendono, perché la misura è quella del riquadro (§5). Niente rotazione a mano e niente pile nella v0.1 (30, *proposta*). Da tastiera, con una sola stampa scelta, ⌥↑ o ⌥→ la ingrandisce del 5% e ⌥↓ o ⌥← la riduce. Il lato lungo sta fra 60 e 1000 punti; la cornice bianca resta di 5.
- **Inclinazione**: le stampe sparse sono appena storte, ognuna con un'inclinazione a caso fra −3° e +3° che non si cambia; dentro un riquadro stanno dritte (39). Da lontano (zoom sotto il 35%) sono tutte dritte e senza ombra, con la foto piccola e lo sfondo senza puntini (48).
- **Selezione come nel Finder**: clic, ⌘-clic, ⇧-clic, rettangolo, ⌘A; Esc toglie la selezione. Trascinando con ⌘ (senza ⇧) una stampa non scelta si muove solo lei, e resta la sola scelta.
- **Duplica** (⌘D) crea una seconda stampa della stessa foto, indipendente, da mettere in un altro riquadro (18). Il file resta uno. La copia compare sparsa, subito a destra del riquadro (o della stampa, se è sparsa), già selezionata per trascinarla. Due copie della stessa foto nello stesso riquadro sono permesse ed escono due volte (40).
- **Togli dalla parete** (⌫): la stampa sparisce dalla parete, il file non si tocca.
- **Foto grande** (Spazio, sulla stampa col fuoco, altrimenti sulla prima delle scelte): la foto a tutto schermo dall'anteprima grande, con nome del file, data di scatto, fotocamera, parole ed etichette; le frecce passano alla vicina nell'ordine della serie, o in ordine di lettura fuori dai riquadri; Spazio o Esc chiude (30). Dalla 0.2.1: §17.
- **Ordine di lettura** fuori dai riquadri: dall'alto in basso e, a parità di altezza (centri a meno di metà altezza di stampa), da sinistra a destra. Lo seguono le frecce della foto grande e il tasto Tab (35).
- **Zoom e spostamento della vista**: pizzico e due dita sul trackpad, ⌘+ e ⌘−, ⌘0 adatta tutto; la vista si allarga quando si trascina al bordo. Il numero e le etichette restano della stessa grandezza sullo schermo a ogni zoom (42). Sotto il 35% di zoom i numeri si nascondono, tranne sulle stampe che si trascinano; sotto il 50% il nome del riquadro e quante foto ha stanno sopra il riquadro, a misura fissa (62).

## 5. Riquadri e ordine

- **Nuovo riquadro**: R e poi si trascina sulla parete, oppure si trascina con ⌥ su uno spazio vuoto. Prende un nome («Serie 1» finché non lo cambi) e un colore da una tavolozza di otto (3).
- **Dimensioni del riquadro** (70): larghezza e altezza libere, disegnandolo o tirando la maniglia in basso a destra. Le stampe restano della loro misura e si ridispongono; può restare spazio vuoto. L'altezza non scende mai sotto le righe delle stampe: se arrivano stampe riempiono prima lo spazio vuoto, poi il riquadro cresce. Portato all'altezza minima, torna a seguire le righe (cala dopo l'animazione quando le stampe escono); vuoto è alto almeno una riga. La larghezza minima basta a tenere su una riga nome, numero di foto e Riordina; un massimo non c'è. I vicini si scansano già mentre si tira.
- **Riquadro sopra stampe sparse**: disegnando un riquadro sopra stampe sparse, entrano quelle che hanno il centro dentro. Prendono i posti in ordine di lettura (§4) e si sistemano con l'animazione (35).
- **Comandi del riquadro** (36): il riquadro si sposta trascinandone l'intestazione, e le sue stampe lo seguono. Doppio clic sul nome per rinominarlo; il colore si cambia dal pannello a destra. Due riquadri della stessa parete non hanno lo stesso nome: il secondo diventa «mare 2». **Elimina riquadro** (⌫ con il riquadro scelto) lascia le stampe dove sono, sparse e senza numero; si annulla con ⌘Z.
- **Appartenenza** (24): una stampa entra nel riquadro che contiene il suo centro. I riquadri non si sovrappongono e non si annidano: un riquadro trascinato sopra un altro si ferma accanto. Una stampa sparsa portata con le frecce sopra un riquadro non ci entra: per quello c'è «Sposta in riquadro…».
- **Posti fissi** (32, 33): dentro un riquadro le stampe non stanno dove capita ma in posti invisibili disposti a griglia. Le colonne dipendono dalla larghezza del riquadro; se il riquadro si allarga o si stringe, le stampe passano nei posti nuovi con un'animazione.
- **Misura delle stampe** (33): ogni riquadro ha una misura, Piccole, Medie o Grandi (75, 100 e 130% della stampa media), che si sceglie nel pannello a destra quando non c'è nulla di selezionato. Tutte le stampe del riquadro e tutti i suoi posti hanno quella misura. Una stampa che entra prende la misura del riquadro; una che esce torna alla misura che aveva fuori.
- **Foto intere** (37): ogni foto sta intera nel suo posto, senza ritagli. Una verticale prende l'altezza del posto ed è più stretta, centrata; il posto resta della stessa misura per tutte, così la griglia non cambia.
- **Regola dell'ordine** (32): il numero di una stampa è il suo posto, contando le righe dall'alto e in ogni riga da sinistra. Niente buchi: le stampe occupano i primi posti.
- **Trascinare dentro un riquadro** (32): mentre trascini, la stampa segue il puntatore e le altre scivolano (circa 200 ms) per farle spazio nel posto sotto il puntatore; lasciandola, si posa in quel posto. Una stampa che entra da fuori prende il posto sotto il puntatore; una che esce lascia il posto e le seguenti scalano. Più stampe trascinate insieme prendono posti di seguito a partire da quello sotto il puntatore, nell'ordine che avevano (prima quelle già in serie, per numero). In quale riquadro entrano lo decide il centro della stampa presa; il posto lo decide il puntatore. Con «Riduci movimento» attivo le stampe cambiano posto senza scivolare.
- **Il numero** (4, 31) si vede su ogni stampa dentro un riquadro, su un'etichetta del colore del riquadro nell'angolo in alto a sinistra (da lontano no: 62), e cambia mentre trascini: quello che vedi è quello che esporti. Le stampe sparse non hanno numero e sotto le foto non ci sono cartellini. Solo la stampa selezionata mostra sotto la cornice una targhetta con il nome con cui uscirà (`mare-03.jpg`), o con il nome del file se è sparsa; mentre la trascini, la targhetta sparisce.
- **Riordina** (34): pulsante nell'intestazione del riquadro, apre un menu «Per data di scatto» / «Per nome del file»; le stampe scivolano nei posti nuovi e un avviso offre Annulla (anche ⌘Z). («In fila» non c'è: con i posti fissi non ci sono mai buchi.) Per data di scatto va dalla più vecchia alla più recente, e le foto senza data vanno in fondo nell'ordine di prima. Per nome del file va dalla A alla Z, con i numeri in ordine naturale (DSC_9 prima di DSC_10). A pari merito resta l'ordine di prima. Se non cambia nulla, l'avviso dice «Già in quest'ordine». L'avviso con Annulla resta 6 secondi; ⌘Z vale sempre.
- **Spazio intorno**: quando un riquadro cresce (più stampe, misura più grande, maniglia) o viene lasciato sopra una stampa sparsa, i riquadri e le stampe sparse che tocca si spostano con la stessa animazione, sotto o a destra, dove basta meno, fino a 20 punti di distanza. Chi viene spinto e tocca a sua volta qualcosa spinge anche quello. Quando il riquadro torna a stringersi gli altri restano dove sono, e si sistemano a mano o con ⌘Z (38).
- **Fuori da ogni riquadro** una stampa non è in nessuna serie; è lo spazio degli scarti e dei forse.
- Il riquadro mostra nome, colore e numero di foto; vuoto, Riordina ed Esporta sono spenti. Riordina sta nell'intestazione del riquadro; Esporta nel pannello a destra, nel menu Riquadro e con ⌘E.

## 6. Etichette e filtro

- **Parole di Archivista** (20): per ogni foto si legge il sidecar accanto, `DSC_0412.jpg.xmp` o `DSC_0412.xmp`; si prendono `dc:subject` e le voci di `lr:hierarchicalSubject` (anche le famiglie, `natura|pianta|albero`; non `Mie`, il cassetto delle parole scritte a mano), tranne quelle in `archivista:rifiutate`. Si rileggono quando la data di modifica del sidecar cambia, all'apertura della parete e quando l'app torna in primo piano. Sono grigie e non si cambiano da Parete.
- **Etichette tue** (27): sei colori, ognuno con un nome che scegli (rosso «tenere», verde «apertura»…); si danno coi tasti 1-6 sulle stampe scelte, 0 la toglie. Una stampa ha al massimo un'etichetta tua: un tasto nuovo la sostituisce (41). I nomi dei sei colori valgono per tutte le pareti, come i tag del Finder (46); le etichette date alle stampe stanno nella parete, non nei file.
- **Filtro**: in alto, una parola o un colore alla volta. I sei colori sono pulsanti; le parole si scrivono in un campo che suggerisce mentre scrivi (41). Le stampe che non corrispondono si attenuano, non spariscono, così la parete non perde la forma (27).
- **Seleziona simili**: tutte le stampe con quella parola o quel colore, per spostarle insieme.

## 7. Esportazione e foglio provini

- Dal riquadro, **Esporta…** (12, 16, 17, 29):
  - **File**: *Copia identica* (byte per byte) o *JPEG per i post* (lato lungo da 320 a 8000 px, 2048 di partenza; qualità 90; sRGB; dati di scatto tenuti). Una foto più piccola del lato scelto non si ingrandisce ed esce alla sua misura. La spunta **Togli la posizione GPS** è attiva di partenza; con la copia identica è spenta, perché il file resta uguale all'originale.
  - **Nomi** (29): `<nome del riquadro>-01.jpg`; il nome del riquadro in minuscolo, spazi come trattino, senza `/` e `:`. Se il nome pulito resta vuoto si usa «serie». Due cifre fino a 99 foto, tre da 100 a 999, quattro oltre. Con la copia identica l'estensione resta quella dell'originale (`.tif`, `.heic`).
  - **Cartella** (29): una cartella nuova col nome del riquadro dentro quella scelta (di partenza Immagini/Parete); se c'è già, `mare 2`. Mai sovrascrivere.
  - **Foglio provini** (spunta): un PDF A4 verticale nella stessa cartella, `mare-provini.pdf`: titolo del riquadro e data in testa, griglia 4 × 5, sotto ogni miniatura il numero e il nome del file d'origine, numero di pagina in fondo.
- Si scrive prima in una cartella temporanea accanto e la si rinomina alla fine: un errore non lascia mezze serie né buchi nella numerazione. Gli errori si elencano per nome; a disco pieno ci si ferma alla prima foto.
- Se una foto del riquadro manca (disco staccato), l'esportazione non parte e chiede di ricollegare (28).
- Alla fine: «6 foto esportate in Immagini/Parete/mare» con **Mostra nel Finder**.
- Esportare tutti i riquadri insieme: v0.2, §16.

## 8. Foto mancanti

- Ogni foto si ritrova col segnalibro di macOS (il disco è APFS: regge spostamenti e nomi cambiati, 21), poi col percorso (disco + cartella + nome). Un file diverso allo stesso percorso vale come la foto riesportata solo se sta sullo stesso disco.
- Disco staccato o foto sparita (28): la stampa resta visibile dalla miniatura in cache, con un segno; si può spostare, ordinare, etichettare (28).
- **Ritrova cartella…** (28): indicata una foto o una cartella, Parete ritrova da sola le altre mancanti della stessa cartella. Fra file con lo stesso nome vale quello con la stessa data, poi quello con la cartella più simile; nel dubbio la foto resta mancante.
- **Su un altro Mac, senza il disco delle foto,** la parete si apre dalle copie piccole: si guarda e si ordina, ma per esportare serve il disco (43).

## 9. Annulla e salvataggio

- ⌘Z / ⇧⌘Z per ogni gesto: spostare, ridimensionare, duplicare, togliere, riquadri (creare, spostare, eliminare, cambiare dimensioni o misura), Riordina, etichette. Un trascinamento è un passo solo. La storia resta in memoria finché la parete è aperta. In un campo vale per il testo che si sta scrivendo e mai per un altro campo; in «Posizione», a numero confermato, annulla la mossa.
- Non si annullano: esportazione e foglio provini (sono file fuori dall'app), eliminare una parete (chiede conferma).

## 10. Tastiera e accessibilità

- Ogni trascinamento ha un'alternativa (WCAG 2.5.7). Sulle stampe sparse le frecce spostano di 1 punto (con ⇧ 10). Su una stampa in un riquadro **← →** (anche con ⌥) la portano al posto prima o dopo, **↑ ↓** alla riga sopra o sotto. Nel pannello il posto si sceglie anche con lo slider «Posizione» e col campo numerico (79). Con più stampe scelte in un riquadro le frecce non fanno nulla: si usa **Sposta in riquadro…** dal menu, che offre anche «Fuori dai riquadri». Sulla maniglia del riquadro ← → tolgono o aggiungono un posto per riga, ↑ ↓ una riga.
- Tab passa le stampe di un riquadro nell'ordine della serie, e quelle sparse in ordine di lettura; VoiceOver legge «Riquadro mare, foto 3 di 6, etichetta tenere».
- Le etichette hanno sempre un nome, non solo un colore (1.4.1). Contrasto AA per testi e numeri sulle stampe.
- Menu del Mac veri per i comandi (Composizione, Vista, Stampa, Riquadro), così ⌘Z, ⌘C, ⌘V funzionano come altrove.
- **⌘E** esporta il riquadro scelto, o quello della stampa scelta; nella finestra Esporta **Invio** preme Esporta (47).
- Riduci movimento: niente animazioni di spostamento, solo cambi immediati.

## 11. Architettura

```
Mac (Go, Wails 3)                              poi: server (v0.3)        
┌──────────────────────────────┐               ┌──────────────────────────────┐
│ Pagina web: parete, riquadri │  stessa       │ Stessa pagina nel browser    │
│ (HTML, CSS, JS senza framework)│ pagina →    │                              │
├──────────────────────────────┤               ├──────────────────────────────┤
│ Go: catalogo, segnalibri,    │               │ Go: archivio delle foto,     │
│ cache delle copie piccole,   │               │ copie piccole (libvips),     │
│ lettore .xmp, esportazione,  │               │ esportazione, PDF            │
│ foglio provini PDF, SQLite   │               │ SQLite                       │
└──────────────────────────────┘               └──────────────────────────────┘
        /foto/<id>/<taglia>   ← la pagina chiede solo questo, mai un originale
```

**La decisione che conta: una sola «fabbrica di copie» dietro un indirizzo uguale ovunque.** La pagina non carica mai gli originali (scansioni da 500 MB, HEIC che Chrome non legge): chiede `/foto/<id>/miniatura` (400 px), `/foto/<id>/piccola` (100 px, da lontano: 48) `/foto/<id>/grande` (2048 px) o, dalla 0.2.1, `/foto/<id>/intera` (la misura dell'originale, fino a 64 megapixel e 16384 px di lato, §17). Sul Mac risponde l'app stessa (`app/`, che passa la richiesta a `motore/`): miniature e piccole stanno in `~/Library/Application Support/` (restano anche col disco delle foto staccato), le grandi in `~/Library/Caches/` e si fanno solo quando servono; sul server risponderà Go via HTTP. Così la pagina è la stessa nei due posti (8) e i percorsi del disco non arrivano mai alla pagina.

- **Disegno della parete**: DOM con `transform` CSS in due dimensioni, senza `will-change`, senza librerie (prova di velocità della tappa 0); solo le stampe in vista hanno l'immagine, e la taglia cambia con lo zoom. Prima del codice, mezza giornata di prova nella WebView del Mac con 1000 miniature: se lo zoom scatta si passa a PixiJS (MIT) senza toccare il resto. tldraw è escluso: la sua licenza non è compatibile con l'AGPL.
- **Miniature sul Mac**: ImageIO di macOS (legge JPEG, TIFF a 16 bit, HEIC, tiene il profilo colore), prima le foto in vista, con avanzamento.
- **Dati**: un database SQLite nella cartella dell'app, tabelle `pareti` (la parete come JSON con numero di versione), `foto` (segnalibro, percorso, dimensioni, data di modifica, dati di scatto), `etichette`. Nel JSON della parete solo identificativi, mai percorsi del Mac, così la parete potrà passare al server.
- **Codice** (71): `motore/` in Go senza nulla di macOS, che si prova anche nel cloud e servirà al server; `app/` in Go e Objective-C per finestra, menu, pannelli, uscita, ImageIO, segnalibri e dischi. Dipendenze: Wails, `modernc.org/sqlite`, `golang.org/x/text`. Serve macOS 13 o più.
- **Esportazione e PDF**: copia dei byte; JPEG ridotto con il profilo convertito in sRGB; foglio provini scritto a mano in `motore/provini.go`, senza librerie.
- **Licenze**: tutte le dipendenze previste sono MIT, Apache, BSD o LGPL, compatibili con l'AGPL-3.0.

## 12. Versioni

- **v0.1 (Mac)**: tutto quanto sopra.
- **v0.2 (Mac)**: §16 (53).
- **v0.2.2 (Mac)**: la stessa app della 0.2.1, in Go (71); nessuna funzione nuova.
- **v0.2.3 (Mac)**: l'interfaccia sui pezzi di PindotUI (72, 73); nessuna funzione nuova.
- **v0.2.4 (Mac)**: restyling su PindotUI 2026.12.10 (74) e tre piccole correzioni (`Formato` senza virgola senza originale, giro `Tab` nella finestra di errore di Esporta, finestre sotto i semafori a `720×480`).
- **v0.2.5 (Mac)**: correzioni (`Esc` nelle finestre a schermo intero, `Invio` in Esporta dopo un clic, avvisi sopra il pannello, «Ritrova cartella» nell'esito); nessuna funzione nuova.
- **v0.2.6 (Mac)**: ricerca e installazione delle versioni nuove dalle «Informazioni» (75), §19.
- **v0.2.7 (Mac)**: PindotUI 2026.12.14 (77) e comandi in riga nel pannello (78); nessuna funzione nuova.
- **v0.2.8 (Mac)**: aspetto «Vetro» (79), §18: barra, pannello e stato staccati e traslucidi, le stampe passano sotto; posto nella serie con slider e campo.
- **v0.3 (server)**: la stessa pagina su un server; foto da un archivio comune; pareti personali e «mostra agli altri»; ricerca a parole con Archivista server.
- **Dopo**: parete condivisa in tempo reale; pile; trascinare dai risultati di Archivista (quando Archivista avrà Cerca e il trascinamento fuori); passaggio diretto a un programma di impaginazione; RAW.

## 13. Criteri di accettazione della v0.1

Ognuno si prova a mano su un Mac.

1. Trascinata una cartella di 300 JPEG da 24 MP dal disco esterno, le prime miniature compaiono entro 2 secondi e l'avanzamento arriva in fondo; alla seconda apertura la parete è tutta visibile entro 1 secondo.
2. Con 500 stampe sulla parete, zoom e spostamento col trackpad seguono le dita senza fermarsi né saltare; trascinando una stampa in un riquadro di 60, le altre scivolano senza fermarsi. Si misura con il contatore dei fotogrammi (Vista › Mostra fotogrammi): almeno 50 al secondo.
3. In un riquadro con 6 stampe su 3 posti per riga, i numeri vanno da 1 a 6 da sinistra a destra, dall'alto in basso. Trascinata la 5 sopra il posto 2, le stampe 2-4 scivolano di un posto mentre trascini e i numeri cambiano subito; lasciata, la stampa sta nel posto 2 e non resta nessun posto vuoto.
4. Una stampa con il centro fuori dal riquadro non ha numero e non esce nell'esportazione.
5. Esporta «mare» come copia identica: la cartella `mare` contiene `mare-01.jpg`…`mare-06.jpg` nell'ordine visto, con gli stessi byte degli originali; gli originali hanno data di modifica invariata.
6. Esporta «mare» come JPEG per i post a 2048: ogni file ha il lato lungo di 2048 px (o la misura dell'originale, se è più piccolo), profilo sRGB, data di scatto presente, posizione GPS assente.
7. Esportata due volte la stessa serie, esistono `mare` e `mare 2`; nessun file sovrascritto.
8. Il foglio provini ha pagine A4, 20 miniature per pagina, sotto ognuna numero e nome d'origine.
9. Su una foto con `DSC_0412.jpg.xmp` scritto da Archivista con «mare» e «persone», la foto grande mostra le due parole; il filtro «mare» attenua le stampe senza quella parola. Il `.xmp` ha la stessa data di modifica di prima.
10. Staccato il disco, la parete si apre con le stampe visibili e segnate; Esporta chiede di ricollegare. Ricollegato, il segno sparisce senza fare nulla.
11. Spostata nel Finder una cartella di foto in un'altra cartella dello stesso disco, la parete le ritrova da sola.
12. ⌘Z annulla uno spostamento intero, la creazione di un riquadro e un'etichetta; chiusa e riaperta l'app, la parete è come la si era lasciata.
13. Con la sola tastiera si sceglie una stampa, la si porta al terzo posto della serie con ⌥← e la si esporta; VoiceOver legge riquadro, posto ed etichetta.
14. Una foto duplicata sta in due riquadri ed esce in tutte e due le serie.
15. Ogni stampa in un riquadro ha il numero su un'etichetta del colore del riquadro, nell'angolo in alto a sinistra (da lontano no: 62); le stampe sparse non hanno numero; sotto le foto non ci sono cartellini, tranne la targhetta della stampa selezionata.
16. Trascinata una stampa sparsa sul posto 2 di «mare», entra lì e le seguenti scalano; trascinata fuori, lascia il posto e le seguenti risalgono.
17. Allargato «mare» con la maniglia da 3 a 4 posti per riga, le stampe scivolano nei posti nuovi senza cambiare numero; il riquadro ha la larghezza e l'altezza a cui lo si lascia, mai più basso delle sue stampe (70); scelta «Grandi», posti e stampe crescono insieme e i vicini si spostano.
18. Riordina › Per nome del file mette DSC_9 prima di DSC_10; Annulla (o ⌘Z) rimette l'ordine di prima.
19. Con «Riduci movimento» attivo, gli stessi gesti cambiano posto senza animazione.

## 14. Aperte

- Leggere anche l'XMP dentro i JPEG e i TIFF (oltre ai sidecar)? Di partenza no.
- Profilo colore delle miniature (scansioni in Adobe RGB o ProPhoto): da provare con una scansione vera.
- Marchi registrati per «Parete»: da controllare prima di pubblicare.

## 15. Fonti

Studi del 21/12/2026 su app simili, formati, segnalibri di macOS, XMP e licenze: non sono in questo repository.

## 16. Versione 0.2 (Mac)

Decisioni 53-56. Vale tutto il resto della SPEC.

### Esporta tutti (54)
- **Dove**: pulsante «Esporta tutti» accanto al titolo «Riquadri» nel pannello a destra, voce «Esporta tutti…» nel menu Riquadro, ⇧⌘E. Spento se nessun riquadro ha foto.
- **Finestra**: la stessa di Esporta, col titolo «Esporta tutti i riquadri» e sotto «3 riquadri, 15 foto». Le scelte (file, lato lungo, GPS, provini, cartella) valgono per tutti. L'anteprima elenca i file divisi per riquadro, col colore, il nome e il numero di foto.
- **Che cosa esce**: una cartella col nome della parete, pulito come quello dei riquadri (§7), e dentro una cartella per riquadro, uguale a quella dell'esportazione singola: `uscita-al-mare/mare/mare-01.jpg`, `uscita-al-mare/notte/notte-01.jpg`. Se c'è già, `uscita-al-mare 2`. Il foglio provini è uno per riquadro, nella sua cartella.
- **Ordine**: i riquadri si elencano come nel pannello. Due nomi che puliti diventano uguali escono in due cartelle, `mare` e `mare 2`; i file dentro si chiamano `mare-01.jpg` in tutte e due, e l'anteprima mostra il nome della cartella.
- **Riquadri vuoti**: non escono, e la finestra lo dice.
- **Stampe sparse**: non escono (24).
- **Tutto o niente**: come per una serie sola, se una foto manca non parte, e se un file fallisce non nasce nessuna cartella. Come oggi si provano comunque le altre foto, per elencare tutti gli errori; a disco pieno ci si ferma subito. Gli errori dicono anche il riquadro. Uscendo mentre si esporta vale l'avviso di oggi. L'avanzamento conta le foto di tutti i riquadri.
- Alla fine: «15 foto esportate», «in Immagini/Parete/uscita-al-mare», e «Mostra nel Finder».

### Correzioni (55)
- **Esci dal Dock e spegnimento del Mac**: salvano come ⌘Q. Oggi si può perdere l'ultimo mezzo secondo di modifiche.
- **Scelte di Esporta**: tipo di file, lato lungo, provini e cartella restano anche dopo aver chiuso l'app, le stesse per Esporta ed Esporta tutti. Oggi si dimenticano. **Togli la posizione GPS** invece torna attiva a ogni avvio (56). Se la cartella non c'è più (disco staccato) l'app la ricorda, dà l'errore di oggi e non ripiega da sola su Immagini/Parete.
- **Numero di versione**: «Informazioni su Parete» dice 0.2.0; ogni app consegnata dopo ha il suo numero (0.2.1, 0.2.2…). Oggi tutte dicono 0.1.0 e una vecchia non si riconosce.

### Criteri di accettazione
1. Con «mare» (6 foto), «notte» (4) e «forse» (vuoto) sulla parete «Uscita al mare», ⇧⌘E ed Esporta creano `uscita-al-mare` con dentro solo `mare` (6 foto e `mare-provini.pdf`) e `notte` (4 foto e `notte-provini.pdf`), nell'ordine visto. Gli originali restano invariati.
2. Esportato due volte, esistono `uscita-al-mare` e `uscita-al-mare 2`; nessun file sovrascritto.
3. Cancellata del tutto una foto di «notte», l'esportazione non parte e dice quale manca. Con un JPEG rovinato in «notte» l'errore dice foto e riquadro, e non resta nessuna cartella, nemmeno nascosta. Vale anche per un JPEG o un HEIC tagliato (copia interrotta), che macOS aprirebbe mezzo grigio: «il file è incompleto». «Copia identica» invece copia il file com'è, byte per byte (§7).
4. Scritto un nome nuovo nel campo di un riquadro senza premere Invio e scelto «Esci» dal Dock, alla riapertura il nome c'è. Lo stesso con la chiusura della sessione del Mac, che non si interrompe.
5. Scelti «Copia identica» e un'altra cartella, chiusa e riaperta l'app, Esporta li propone ancora.
6. «Informazioni su Parete» dice 0.2.0. Una parete fatta con la 0.1 si apre con le stesse foto, riquadri, ordine ed etichette.
7. Su un altro Mac: 5 foto trascinate dal Finder compaiono e la loro serie esce numerata; una parete importata da un file `.parete` si apre e si riordina, ed Esporta chiede il disco.

### Fuori dalla 0.2
Il server (v0.3), il collegamento ad altri programmi, i RAW, le pile. I pallini che da lontano coprono le foto: tolti con la decisione 62 (§18).

## 17. v0.2.1: foto a piena risoluzione e carosello

Decisioni 58 e 59 (la seconda provvisoria).

- **Aprire**: doppio clic su una stampa, Spazio, «Foto grande» nel pannello e nel menu Stampa.
- **Piena risoluzione**: la foto parte adattata alla finestra. «100%» (anche Z o doppio clic sulla foto) mostra un punto della foto per ogni punto dello schermo; pizzico, ⌘+ e ⌘− ingrandiscono fino al 400%, ⌘0 torna adattata, due dita o il trascinamento la spostano. Si vede prima la miniatura, poi la copia da 2048, poi quella intera quando lo schermo mostra più punti della copia. Se l'originale non si legge resta la copia ridotta, e l'avviso lo dice.
- **Limite**: oltre 64 megapixel (scansioni grandi) la copia intera è ridotta a 64, per non occupare troppa memoria (una da 108 ne prendeva 1,2 GB, ridotta 0,7); la percentuale resta riferita all'originale.
- **Copie intere**: in `~/Library/Caches/`, solo le 20 più recenti. L'originale non si tocca e non arriva mai alla pagina.
- **Sfoglia**: dalla barra in alto apre tutta la parete, dal riquadro (pannello e menu) la sua serie. Nella foto grande un comando passa dalla serie (o dalle sparse) a tutta la parete, restando sulla stessa foto.
- **Ordine di tutta la parete**: i riquadri in ordine di lettura, di ognuno la serie, poi le foto fuori dai riquadri. Una foto duplicata compare in ogni posto dove sta.
- **Striscia**: sotto la foto, le miniature nello stesso ordine, coi nomi dei riquadri quando si guarda tutta la parete; un clic porta a quella foto. Nessuna animazione.

### Criteri
1. Doppio clic su una stampa: si apre quella foto; Esc riporta alla parete, sulla stampa vista per ultima.
2. Al 100% una foto da 24 MP mostra i dettagli dell'originale, non quelli della copia da 2048. Una da 108 MP ha le proporzioni giuste.
3. Aperta la foto 3 di un riquadro, → e ← seguono i numeri della serie e si fermano ai capi.
4. In «Tutta la parete» dopo l'ultima foto di un riquadro viene la prima del seguente; le sparse sono in fondo.
5. L'originale ha gli stessi byte e la stessa data di prima.

## 18. Aspetto «Tela ferma» (dopo la 0.2) e «Vetro» (0.2.8)

Decisioni 60-63 e 79. Valori in `DESIGN.md`.

- **Finestra** (60): i semafori del Mac stanno nella barra in alto; la finestra si sposta trascinando la barra (non dal nome della parete, che è un campo di testo). Sulla parete barra, pannello e stato sono staccati dai bordi e traslucidi (79); tutta la fascia in alto, anche fra le due pillole, sposta la finestra. Nell'elenco la barra resta piena.
- **Le stampe passano sotto** (79): sotto barra, pannello e stato la parete continua e si vede sfocata. Puntatore, bordi di scorrimento, ⌘0, rilascio e «porta in vista» contano solo la zona libera. Una stampa che sta sotto, dove nulla la copre, si sceglie e si prende; la vista scorre solo se il puntatore va più in fuori di 12 punti, o se esce verso l'interno e torna al bordo. Con «Riduci trasparenza», «Aumenta contrasto» o i colori forzati il fondo è pieno.
- **Pannello** (79): alto quanto il contenuto; oltre l'altezza libera scorre. «Stampa selezionata»: anteprima; per una stampa in un riquadro «Posizione in» col colore e il nome del riquadro, lo slider e il campo «3 di 14»; parole ed etichette; «Foto grande» e «Sposta in riquadro…»; poi le sezioni «Dettagli» (file, nome d'uscita, data, formato; per una sparsa «Riquadro: Nessuno, è sparsa») e «Scorciatoie», chiuse all'avvio, che restano come le si lascia finché l'app è aperta. «Non trovato» e «Ritrova cartella» si vedono sempre. Lo slider scrive al rilascio: una scelta è un passo di Annulla, anche con la freccia tenuta. Un numero fuori dai limiti va al primo o all'ultimo posto; con una sola foto nel riquadro slider e campo sono spenti.
- **Pareti** (61): non c'è la barra a sinistra. Accanto al nome della parete un pulsante apre il menu: le pareti, la più recente per prima, col numero di foto e quella aperta segnata; poi Tutte le pareti, Nuova parete, Importa parete. Il nome si cambia ancora scrivendoci sopra. Nell'elenco «Importa parete» e «Nuova parete» stanno nella barra.
- **Da lontano** (62): vedi §4 e §5.
- **Pannello senza scelta** (63): una riga per riquadro con colore, nome (un clic lo sceglie), numero di foto, misura delle stampe e Sfoglia (§17); i posti per riga non si scrivono più.

### Criteri di accettazione
1. Con 278 foto in 7 riquadri e ⌘0, nessun numero copre le foto e i nomi dei 7 riquadri si leggono; avvicinandosi oltre il 35% i numeri tornano. Trascinando una stampa in un riquadro da lontano, il suo numero si vede.
2. Il menu delle pareti si apre col mouse e da tastiera (frecce, Esc, Invio); si passa a un'altra parete, all'elenco, se ne crea una e se ne importa una. Con molte pareti il menu scorre.
3. Nel pannello i 7 riquadri si vedono senza scorrere in una finestra da 1280×800; la misura si cambia da lì.
4. A 720×480 le due pillole della barra ci stanno, col filtro attivo e il pannello aperto.
5. Sul Mac la finestra si sposta dalla barra, il doppio clic la ingrandisce, i comandi della barra restano cliccabili, anche a schermo intero e con la foto grande aperta.
6. La fluidità resta quella misurata nella 0.1 (§13, criterio 2), anche coi pannelli traslucidi.
7. Spostata una stampa sotto il pannello, si sceglie cliccandola dove il pannello non la copre; presa lì e portata verso l'interno, la vista non scorre.
8. In un riquadro di 14 foto, scritto 1 nel campo la terza diventa prima, le altre scalano e ⌘Z dallo slider rimette l'ordine di prima.
9. Sopra una foto quasi nera sotto il pannello, i testi grigi hanno contrasto almeno 4,5:1.

## 19. v0.2.6: versioni nuove dall'app

Decisione 75.

- **Dove**: menu Parete › «Informazioni su Parete», una finestra dell'app con la versione in uso.
- **Ricerca**: parte aprendo la finestra; l'esito è «Nessun aggiornamento disponibile», «Versione … disponibile» o «Ricerca non riuscita» con Riprova. Non si cerca in nessun altro momento.
- **Installa**: salva la parete, scarica con la percentuale, controlla la firma, fa una copia del database, chiude l'app e la riapre alla versione nuova. Mentre lavora la finestra non si chiude; ⌘Q esce subito e non lascia resti.
- **Quando non si installa**: durante l'aggiunta di foto o un'esportazione: la finestra dice perché. Se sta entrando o uscendo un file `.parete`, aspetta che finisca.
- **Sicurezza**: l'app legge `parete.json` dell'ultima versione pubblicata; il file scaricato deve corrispondere alla firma ed25519 fatta con la chiave privata, e il numero scritto dentro l'app a quello annunciato.
- **Rete**: verso l'indirizzo delle versioni non parte nessun dato dell'utente.

### Criteri
1. Con una versione più nuova pubblicata, Installa la mette al posto di quella in uso e la riapre; pareti, foto ed etichette sono le stesse.
2. Senza rete compare «Ricerca non riuscita»; tornata la rete, Riprova funziona.
3. Un file firmato con un'altra chiave non si installa e l'app resta com'era.
4. Con ⌘Q a metà dello scaricamento l'app si chiude e accanto non resta niente.
