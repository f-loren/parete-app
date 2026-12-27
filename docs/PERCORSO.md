# Parete

> Spargere le foto come stampe, raccoglierle in riquadri e farne uscire serie numerate.

Su Freeform le foto si dispongono, ma non si possono dare etichette, fare gruppi né numerare: alla fine si rifà tutto a mano. La parete tiene la libertà della lavagna e aggiunge ciò che serve a un fotografo: riquadri colorati che danno l'ordine dalla posizione, etichette per ritrovare, e una serie numerata che esce come copia per post, pubblicazioni e fotolibri. I numeri delle decisioni sono quelli del registro (INTENZIONI.md).

## Passi

### Apri le tue pareti
- posto: Mac
- fa: L'app si apre sull'elenco delle pareti, come le lavagne di Freeform: ognuna con nome, data e una miniatura. Nuova parete è il primo comando.
- vincolo: Le foto restano dove sono: la parete le richiama, non le copia
- dietro: Tiene le pareti in un database dell'app
- schermata: Pareti
- decisioni: N5, N9, N13, N22, N23

### Porta le foto sulla parete
- posto: Mac
- fa: Trascini dal Finder foto o cartelle intere (o usi Aggiungi foto). Cadono in griglia dove le lasci; quelle già sulla parete non si raddoppiano da sole.
- vincolo: Solo JPEG, TIFF e HEIC; gli altri file si saltano e si contano
- vincolo: Gli originali non si toccano mai
- dietro: Prepara due copie piccole di ogni foto in una cache (miniatura e anteprima grande), prima quelle in vista
- schermata: Parete vuota; Parete
- decisioni: N10, N11, N15, N40

### Guarda e scarta
- posto: Mac
- fa: Sposti, ingrandisci o rimpicciolisci le stampe; Spazio apre la foto grande, le frecce passano alla vicina. Ciò che non ti serve lo lasci fuori dai riquadri o lo togli dalla parete.
- schermata: Parete; Foto grande
- decisioni: N1, N30, N39, N42

### Etichetta per ritrovare
- posto: Mac
- fa: Le parole che Archivista ha scritto accanto alle foto compaiono da sole. In più dai etichette colorate tue, con un nome, anche da tastiera. Un filtro attenua le stampe che non corrispondono.
- vincolo: La parete legge le parole di Archivista ma non scrive mai nei file .xmp
- dietro: Rilegge i .xmp quando cambiano
- schermata: Parete
- decisioni: N3, N19, N20, N27, N41

### Fai un riquadro
- posto: Mac
- fa: Disegni un riquadro sulla parete (conta la larghezza, l'altezza segue le foto), gli dai un nome e un colore. È la serie: ciò che sta dentro conta, ciò che sta fuori no.
- schermata: Parete
- decisioni: N3, N4, N24, N31, N35, N36

### Metti in ordine
- posto: Mac
- fa: Dentro il riquadro le stampe stanno in posti fissi: trascinandone una, le altre scivolano per farle spazio e i numeri cambiano subito. Riordina mette la serie in ordine di scatto o di nome del file. Se una foto serve a due serie, duplichi la stampa e metti la copia nell'altro riquadro.
- vincolo: L'ordine che si vede è quello che si esporta
- schermata: Parete
- decisioni: N4, N18, N32, N33, N34, N37, N38

### Esporta la serie
- posto: Mac
- fa: Dal riquadro, Esporta: scegli copia identica o JPEG ridotto per i post, e la cartella. Escono mare-01.jpg, mare-02.jpg… in una cartella nuova col nome del riquadro, e se vuoi anche il foglio provini in PDF.
- vincolo: Mai sovrascrivere: se la cartella c'è già se ne fa una nuova
- vincolo: Gli errori si dicono, niente buchi nella numerazione
- dietro: Copia o riduce, tiene i dati di scatto, converte in sRGB solo il JPEG ridotto
- schermata: Esporta serie
- decisioni: N2, N12, N16, N17, N29

### Porta la serie altrove
- posto: Mac
- fa: La cartella esportata si apre in qualsiasi programma.
- decisioni: N14

### Il disco non c'è
- posto: altro Mac
- ramo: se il disco esterno è staccato o una foto è stata spostata
- fa: Le stampe restano visibili dalle copie piccole, con un segno. Puoi ancora spostarle e ordinarle; per esportare l'app chiede di ricollegare il disco o di ritrovare la cartella. Su un altro Mac, senza disco, la parete si apre dalle copie piccole: guardi e ordini, ma per esportare serve il disco.
- dietro: Ritrova le foto col segnalibro di macOS (disco APFS), poi per cartella e nome; ricollegata una, prova le altre della stessa cartella
- schermata: Foto mancanti
- decisioni: N21, N28, N43

## Schermate

### Pareti
- descrizione: L'elenco delle pareti, la più recente in alto.
- titolo: Le tue pareti
- griglia: Pareti: 3 colore
- pulsanti: →*Nuova parete

### Parete vuota
- descrizione: Il primo momento di una parete nuova: un invito a trascinare.
- titolo: Trascina qui le foto o una cartella
- testo: JPEG, TIFF e HEIC. Gli originali restano dove sono.
- pulsanti: Aggiungi foto…

### Parete
- descrizione: La tela con le stampe sparse, due riquadri colorati con i numeri, le etichette e il filtro in alto.
- titolo: Uscita al mare, settembre
- scelta: Filtro = Tutte | mare | notte | persone
- griglia: Riquadro «mare»: 6 colore
- griglia: Fuori dai riquadri: 9 colore
- pulsanti: Nuovo riquadro | →*Esporta…

### Foto grande
- descrizione: Una foto sola a schermo, con nome, data e parole; frecce per passare alla vicina nell'ordine della serie.
- titolo: mare · 3 di 6
- testo: DSC_0412.jpg · 14 set 2026 · Nikon D750
- elenco: Parole: mare | spiaggia | persone

### Esporta serie
- descrizione: La finestra di esportazione di un riquadro.
- titolo: Esportare «mare»?
- testo: 6 foto, in ordine. Escono da mare-01.jpg a mare-06.jpg in una cartella nuova.
- scelta: File = Copia identica | JPEG per i post
- campo: Lato lungo = 2048
- spunta: Anche il foglio provini in PDF
- campo: Cartella = Immagini/Parete
- pulsanti: Annulla | →*Esporta

### Foto mancanti
- descrizione: Avviso quando il disco è staccato o una foto è stata spostata.
- titolo: 12 foto non si trovano
- testo: Erano sul disco «Foto». Collegalo, oppure indica dove sono ora: le altre della stessa cartella si ritrovano da sole. Quando ricolleghi il disco le foto si ritrovano da sole.
- pulsanti: →*Ritrova cartella…
- avviso: Puoi continuare a ordinare; per esportare servono gli originali.

## Decisioni
- N1: Tavolo libero con le foto sparse come stampe, da raggruppare
- N2: Prima uscita: la serie numerata da esportare, come copia; gli originali non si toccano
- N3: Riquadri colorati per le serie, etichette colorate per ritrovare
- N4: Dentro un riquadro l'ordine viene dalla posizione; fuori dal riquadro la foto non è nella serie
- N5: App a sé, libera
- N9: Elenco di pareti dentro l'app; le foto restano dove sono
- N10: Qualche centinaio di foto per parete, miniature preparate prima
- N11: Solo JPEG, TIFF e HEIC; niente RAW
- N12: File esportati come mare-01.jpg
- N13: Licenza AGPL-3.0
- N14: La serie esportata si apre in altri programmi
- N15: Nella v0.1 foto dal Finder; da Archivista quando avrà Cerca (vedi N20)
- N16: All'esportazione si sceglie copia identica o JPEG ridotto
- N17: Foglio provini PDF A4 nella prima versione
- N18: Una foto in due serie: si duplica la stampa
- N19: La Tavola di Archivista resta: guarda una raccolta; la parete compone le serie
- N20: Le parole di Archivista si leggono dai .xmp, mai scritte
- N21: Disco esterno APFS: le foto spostate si ritrovano col segnalibro di macOS
- N22: Nome dell'app: Parete
- N23: Dentro l'app ogni tavolo si chiama parete: «Le tue pareti», «Nuova parete»
- N24: Una stampa entra nel riquadro che contiene il suo centro; i riquadri non si sovrappongono
- N27: Etichette tue con colore e nome, anche da tastiera; il filtro attenua invece di nascondere
- N28: Foto mancanti visibili dalla cache, ricollegate per cartella; l'esportazione le chiede
- N29: Esportazione in una cartella nuova, mai sovrascrivere; zeri secondo il totale (01, 001)
- N30: Stampe ridimensionabili, senza rotazione né pile nella prima versione; Spazio apre la foto grande
- N31: Aspetto C: tela chiara a puntini, riquadri pastello, numero in un pallino, nessun cartellino
- N32: Posti fissi invisibili; il numero è il posto; le altre scivolano
- N33: Posti adattati a larghezza e misura del riquadro
- N34: Riordina per data di scatto o nome del file
- N35: Ordine di lettura fuori dai riquadri; un riquadro disegnato sopra stampe sparse fa entrare quelle col centro dentro
- N36: Il riquadro si sposta, si rinomina, cambia colore e si elimina lasciando le stampe sparse
- N37: Ogni foto sta intera nel suo posto, senza ritagli
- N38: Un riquadro che cresce spinge i vicini, a cascata
- N39: Stampe storte fuori dai riquadri, fra −3° e +3°, dritte dentro
- N40: Foto dal Finder nel riquadro entrano dal posto sotto il puntatore; due copie nello stesso riquadro escono due volte
- N41: Una sola etichetta tua per stampa
- N42: Il numero si legge a ogni zoom
- N43: Su un altro Mac, senza disco, si guarda e si ordina; per esportare serve il disco
