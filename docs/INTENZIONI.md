# Parete: intenzioni (prima «tavolo delle foto»)

Registro delle decisioni, cominciato il 21/12/2026. Le decisioni qui sotto sono approvate dal proprietario, tranne quelle segnate «scelta di Claude»; una nuova prende il numero successivo; i numeri mancanti non sono usati.

## Idea di partenza
Mettere in ordine gli scatti in uno spazio fisico simulato, come una parete di stampe, e usarli poi per post, pubblicazioni e fotolibri. Come Freeform, ma pensato per un fotografo.
A Freeform manca: elencare ed esportare le foto in ordine; raggrupparle in modo visibile, con un richiamo grafico, anche con le etichette.

## Destinazione
Alla fine dell'analisi: SPEC della v0.1 per il Mac (tavolo, riquadri, etichette, serie numerata esportata) e mockup veri. Fuori: versione sul server, tavolo condiviso, passaggi ad altri programmi (versioni successive).

## Decisioni
| n | data | tema | decisione | nota |
|---|---|---|---|---|
| 1 | 21/12 | spazio | tavolo libero con le foto sparse come stampe, da raggruppare | |
| 2 | 21/12 | uscita | per prima la serie numerata da esportare (copie, gli originali non si toccano) | |
| 3 | 21/12 | gruppi | riquadri colorati per fare le serie, etichette colorate per ritrovare (anche le parole di Archivista) | |
| 4 | 21/12 | ordine | dentro un riquadro l'ordine viene dalla posizione: da sinistra a destra, dall'alto in basso; fuori dal riquadro la foto non è nella serie | mockup A |
| 5 | 21/12 | progetto | app a sé, libera | |
| 6 | 21/12 | tappe | prima la versione per il Mac, poi quella sul server | |
| 7 | 21/12 | server | foto da un archivio comune, tavoli personali e condivisi | |
| 8 | 21/12 | Mac | finestra Tauri come Archivista: interfaccia scritta come pagina web, la stessa che poi gira sul server | |
| 9 | 21/12 | salvataggio | elenco di tavoli dentro l'app, come Freeform; le foto restano dove sono e il tavolo le richiama | carta; oggi: parete, 23 |
| 10 | 21/12 | carico | qualche centinaio di foto per tavolo (un'uscita o un rullino da scartare e ordinare); miniature preparate prima | carta |
| 11 | 21/12 | formati | solo JPEG, TIFF e HEIC; niente RAW (si esportano prima da un altro programma) | carta |
| 12 | 21/12 | nomi esportati | `<riquadro>-01.jpg` (nome del riquadro e numero), es. `mare-01.jpg` | carta |
| 13 | 21/12 | licenza | AGPL-3.0 | carta |
| 14 | 21/12 | rapporto con i programmi di impaginazione | il tavolo esporta la serie in una cartella che qualsiasi programma sa aprire | carta |
| 15 | 21/12 | ingresso delle foto | nella v0.1 si trascinano dal Finder (file e cartelle) e si cercano per parole in Archivista | carta; precisata da 20 (Cerca in Archivista non esiste ancora) |
| 16 | 21/12 | esportazione | si sceglie al momento: copia identica, oppure JPEG ridotto per i post (lato lungo a scelta, es. 2048 px) | carta |
| 17 | 21/12 | foglio provini | nella v0.1, semplice: PDF A4 con le miniature della serie in ordine, numero e nome sotto | carta |
| 18 | 21/12 | foto in più serie | si duplica la stampa: una seconda copia sul tavolo, indipendente, da mettere nell'altro riquadro | carta |
| 19 | 21/12 | rapporto con la Tavola di Archivista | restano tutte e due: in Archivista la Tavola guarda una raccolta (posizioni nei .xmp); il tavolo compone le serie da più fonti, con riquadri, etichette ed esportazione. La SPEC tiene il confine | carta |
| 20 | 21/12 | Archivista nella v0.1 | il tavolo legge (mai scrive) le parole che Archivista ha messo nei .xmp accanto alle foto: diventano etichette, con un filtro per parola. La ricerca vera arriva trascinando dai risultati di Archivista, quando ci saranno | carta; precisa 15 |
| 21 | 21/12 | disco delle foto | il disco esterno è APFS (o Mac OS esteso): il tavolo ritrova le foto spostate o rinominate col segnalibro di macOS, poi per cartella e nome | carta |
| 22 | 21/12 | nome | **Parete**: la parete dove i fotografi appendono le stampe per trovare la sequenza. Marchi da controllare prima di pubblicare | carta; scartati Stendino, Opalina, Contafili, FotoSerie, Menabò |
| 23 | 21/12 | parole | dentro l'app ogni tavolo si chiama parete: «Le tue pareti», «Nuova parete» |  |
| 24 | 21/12 | decisione | Una stampa sta nel riquadro che contiene il suo centro; i riquadri non si sovrappongono | proposta di Claude, approvata; resta: decide in quale riquadro entra la stampa (centro); 21/12 scheda |
| 25 | 21/12 | proposta | Righe con tolleranza: stessa riga se i centri distano meno di metà dell'altezza media delle stampe; numero sempre visibile e vivo | proposta di Claude, approvata; superata da 32 |
| 26 | 21/12 | proposta | Metti in fila: allinea il riquadro senza cambiare l'ordine | proposta di Claude, approvata; superata da 34 |
| 27 | 21/12 | decisione | Etichette tue con colore e nome, anche da tastiera; il filtro attenua invece di nascondere | proposta di Claude, approvata 21/12, scheda |
| 28 | 21/12 | decisione | Foto mancanti visibili dalla cache, ricollegate per cartella; l'esportazione le chiede | proposta di Claude, approvata 21/12, scheda |
| 29 | 21/12 | decisione | Esportazione in una cartella nuova, mai sovrascrivere; zeri secondo il totale (01, 001) | proposta di Claude, approvata 21/12, scheda |
| 30 | 21/12 | decisione | Stampe ridimensionabili, senza rotazione né pile nella prima versione; Spazio apre la foto grande | proposta di Claude, approvata 21/12, scheda |
| 31 | 21/12 | aspetto | Aspetto C «il solito»: tela chiara a puntini, riquadri pastello, numero in un pallino nell'angolo della stampa, pannello a destra. Niente cartellini sotto le foto. Mockup approvato |  |
| 32 | 21/12 | ordine | Dentro un riquadro le stampe stanno in posti fissi invisibili; il numero è il posto (righe dall'alto, poi da sinistra). Trascinando una stampa le altre scivolano con un'animazione nei posti nuovi. Supera 24-25 dentro i riquadri; fuori dai riquadri la parete resta libera | supera 25 dentro i riquadri, tiene 24 per l'appartenenza |
| 33 | 21/12 | ordine | I posti si adattano alla grandezza: colonne secondo la larghezza del riquadro, misura del posto secondo la misura delle stampe | lettura di Claude; nel mockup approvato la misura è una per riquadro: Piccole, Medie, Grandi (SPEC §5) |
| 34 | 21/12 | ordine | Pulsante Riordina nel riquadro (supera 26 «Metti in fila»); menu «Per data di scatto» / «Per nome del file»; «In fila» tolto perché con i posti fissi non ci sono buchi | mockup approvato |
| 35 | 21/12 | decisione | Ordine di lettura fuori dai riquadri: dall'alto in basso e, a parità di altezza (centri a meno di metà altezza di stampa), da sinistra a destra; lo seguono Tab e le frecce della foto grande. Un riquadro disegnato sopra stampe sparse fa entrare quelle col centro dentro, in ordine di lettura | 21/12, scheda |
| 36 | 21/12 | decisione | Comandi del riquadro: si sposta dall'intestazione con le sue stampe; doppio clic sul nome per rinominarlo; colore dal pannello; due riquadri della stessa parete non hanno lo stesso nome («mare 2»); Elimina riquadro lascia le stampe sparse e senza numero, e si annulla | proposta di Claude, approvata 21/12, scheda |
| 37 | 21/12 | decisione | Ogni foto sta intera nel suo posto, senza ritagli: una verticale è più stretta e centrata, il posto resta uguale per tutte | proposta di Claude, approvata; il mockup ritaglia in 3:2; 21/12 scheda |
| 38 | 21/12 | decisione | Spazio intorno: chi viene spinto va sotto o a destra fino a 20 punti e spinge a sua volta (a cascata); quando il riquadro si stringe gli altri restano dove sono | proposta di Claude, approvata 21/12, scheda |
| 39 | 21/12 | decisione | Stampe sparse appena storte, a caso fra −3° e +3°, senza poterle girare; dritte dentro i riquadri | 21/12, scheda |
| 40 | 21/12 | decisione | Foto dal Finder lasciate in un riquadro entrano dal posto sotto il puntatore; la copia di Duplica compare sparsa accanto, già selezionata; due copie della stessa foto nello stesso riquadro sono permesse ed escono due volte | proposta di Claude, approvata; alternativa: la seconda copia si ferma fuori; 21/12 scheda |
| 41 | 21/12 | decisione | Una sola etichetta tua per stampa (un tasto nuovo la sostituisce); filtro con i colori a pulsanti e le parole in un campo che suggerisce, uno alla volta | proposta di Claude, approvata; precisa 27; 21/12 scheda |
| 42 | 21/12 | decisione | Il pallino del numero e le etichette restano della stessa grandezza sullo schermo a ogni zoom | proposta di Claude, approvata; alternativa: uno zoom minimo; 21/12 scheda |
| 43 | 21/12 | decisione | Su un altro Mac, senza il disco delle foto, la parete si apre dalle copie piccole: si guarda e si ordina; per esportare serve il disco | 21/12, scheda |
| 44 | 21/12 | decisione | Repository privato; se i minuti gratuiti di GitHub per le build sul Mac finiscono, si rende pubblico (la licenza è già AGPL) | 21/12, scheda |
| 45 | 21/12 | decisione | File `.parete`: zip con la parete, i riferimenti alle foto e le copie piccole (circa 20 MB ogni 500 foto); sull'altro Mac si importa e funziona tutto tranne l'esportazione; al ritorno l'app chiede se sostituire o tenere tutte e due | 21/12, scheda; precisa 43 |
| 46 | 21/12 | decisione | I nomi delle sei etichette colorate valgono per tutte le pareti, come i tag del Finder | 21/12, scheda; precisa 27 |
| 47 | 21/12 | decisione | ⌘E esporta il riquadro scelto o quello della stampa scelta; nella finestra Esporta Invio preme Esporta | 21/12, scheda |
| 48 | 22/12 | decisione | Da lontano (zoom sotto il 35%) le stampe si disegnano dritte, senza ombra, con la foto piccola e senza puntini sullo sfondo; avvicinandosi tornano come prima | 22/12, scheda, dopo la prova di velocità; precisa 39 |
| 49 | 22/12 | decisione | L'aspetto segue la linea «Tela» (carattere Jost, tela calda, barre a pillola che galleggiano, un solo comando giallo, scelta in inchiostro invece che in blu), ma restano le stampe con la cornice bianca, storte fuori dai riquadri, e i riquadri a fondo colorato, senza bordo. | 22/12, scheda fra due schermate; supera l'aspetto C del 21/12 per tutto il resto |
| 50 | 22/12 | decisione | Le tappe che restano della 0.1 si scrivono di fila, con le prove sul Mac alla fine; l'unione in `main` resta del proprietario | 22/12, scheda |
| 51 | 22/12 | decisione | Scelta, maniglie e guide in azzurro chiaro opaco all'80%, non in inchiostro; etichetta del nome bianca; nei pulsanti il + davanti e niente puntini («+ Aggiungi foto»), nei menu del Mac i puntini restano | 22/12; letto come opacità 80% |
| 52 | 22/12 | decisione | Icona dell'app: un riquadro con quattro stampe, la prima col numero 1; nelle misure fino a 64 una versione senza numero (`docs/mockup/icona/`) | 22/12, scheda |
| 53 | 23/12 | versioni | La 0.2 migliora l'app sul Mac: esportare tutti i riquadri insieme, correzioni e ciò che manca usandola. Il server passa alla versione dopo (0.3) | 23/12, scheda; precisa 6 e SPEC §12 |
| 54 | 23/12 | decisione | «Esporta tutti»: una cartella col nome della parete e dentro una per riquadro; stesse scelte per tutti, riquadri vuoti esclusi, tutto o niente; pannello, menu Riquadro e ⇧⌘E | proposta di Claude; 23/12, scheda |
| 55 | 23/12 | decisione | Correzioni della 0.2: uscita dal Dock e spegnimento che salvano, scelte di Esporta ricordate, numero di versione vero | proposta di Claude; 23/12, scheda |
| 56 | 23/12 | scelta | «Togli la posizione GPS» non si ricorda: torna attiva a ogni avvio, così non si pubblica una posizione per dimenticanza | scelta di Claude scrivendo la 0.2, da cambiare se serve; precisa 55 |
| 58 | 23/12 | decisione | Una foto si apre con un doppio clic (oltre che con Spazio, dal menu e dal pannello) e si vede fino alla piena risoluzione: 100%, pizzico, trascinamento. «Sfoglia» apre il carosello nell'ordine della parete, di un riquadro o di tutta la parete, con la striscia delle miniature | 23/12; la forma è proposta di Claude; precisa 30 e SPEC §4, §11 |
| 59 | 23/12 | provvisoria | Sfogliando tutta la parete, le foto fuori dai riquadri vengono in fondo, dopo l'ultimo riquadro | scelta di Claude, da confermare; precisa 58 |
| 60 | 23/12 | aspetto | «Tela ferma»: restano i colori e il carattere della Tela; barra in alto e pannello a destra sono attaccati alla finestra, angoli quasi vivi, ombra solo sotto le stampe (e sotto menu, avvisi e fogli). | 23/12; scheda fra tre proposte; supera 49 per pillole e pannelli che galleggiano |
| 61 | 23/12 | aspetto | Niente barra a sinistra: le pareti stanno in un menu accanto al nome, con Tutte le pareti, Nuova parete e Importa parete | 23/12; parte della proposta scelta (60) |
| 62 | 23/12 | aspetto | Da lontano (zoom sotto il 35%) i numeri si nascondono, tranne sulle stampe che si trascinano; sotto il 50% nome e numero di foto del riquadro stanno sopra il riquadro, a misura fissa | parte della proposta scelta (60); precisa 42 e 4 |
| 63 | 23/12 | aspetto | Senza scelta il pannello ha una riga per riquadro: colore, nome, foto e misura delle stampe | parte della proposta scelta (60); precisa 33 |
| 70 | 23/12 | decisione | I riquadri si ridimensionano liberamente in larghezza e altezza, senza il massimo di 6 posti per riga; le stampe restano della misura scelta dal pannello, si ridispongono e può restare spazio vuoto; i vicini si scansano | 23/12; scheda; precisa 33 |
| 71 | 24/12 | decisione | L'app passa da Rust (Tauri) a Go (Wails 3), per avere lo stesso linguaggio delle altre app. La pagina resta; l'app in Rust resta in uso finché quella in Go non fa tutto. | 24/12, schede; supera 8 per lo strumento |
| 72 | 25/12 | aspetto | L'interfaccia passa ai pezzi di PindotUI in misura compatta, barra e pannello fissi, nella versione «snella»: peso del testo 400, pulsanti e righe bassi come oggi, comandi di riga senza fondo, nessuna cornice nera, niente spazi vuoti né scritte distanti. | 25/12; precisa 60 |
| 73 | 25/12 | aspetto | Il testo ha il peso della libreria PindotUI (350 in misura compatta), non il 400 della bozza approvata | 25/12, scheda con le due schermate a confronto; precisa 72 |
| 74 | 26/12 | aspetto | Restyling 0.2.4 su PindotUI 2026.12.10: anteprima incorniciata, «Foto grande» e «Sposta in riquadro…» con icona (e «Sposta» prima dei suggerimenti), etichette chiare con bordo sottile, colonna Foto più ampia in Riquadri, sezioni separate nel Filtro, cornici e divisori puliti in Esporta/Elenco/Foto grande, e tre correzioni (virgola `Formato`, giro Tab errore Esporta, finestra sotto i semafori a `720×480`). | 26/12 sull'anteprima della bozza |
| 75 | 27/12 | versioni | Nelle «Informazioni» dell'app si cercano e si installano le versioni nuove. La ricerca parte da sola quando si apre la finestra; scaricare e installare è sempre un gesto. Le versioni sono firmate: l'app rifiuta un file con una firma diversa | 27/12 |
| 76 | 27/12 | repository | Il codice sta in un repository pubblico, senza storia precedente. Commit, richieste, note e decisioni non contengono nomi di persone, luoghi, macchine né collegamenti a conversazioni | 27/12, schede; supera 44 |
| 77 | 29/12 | aspetto | L'interfaccia passa a PindotUI 2026.12.14 con le scelte di prima (72-74) invariate. Le tinte di stato hanno il significato della libreria: «Non trovato», di una foto mancante, è in rosa | 29/12 |
| 78 | 29/12 | aspetto | Nel pannello a destra i comandi («Foto grande», «Ritrova cartella», «Sposta in riquadro…», «Sfoglia», «Esporta») sono «comandi in riga» della libreria: senza fondo, con l'icona, uno per riga | 29/12, scheda con le due schermate a confronto; precisa 74 |
| 79 | 29/12 | aspetto | «Vetro», nella schermata della parete: la barra diventa due pillole, il pannello è alto quanto il contenuto e lo stato è una pillola; tutti staccati dai bordi, ad angoli tondi, con fondo bianco al 24% di trasparenza e la sfocatura di ciò che sta sotto. Le stampe passano sotto. La posizione nella serie si sceglie con uno slider e un campo al posto di ‹ ›; «Dettagli» e «Scorciatoie» sono sezioni chiuse. Elenco, foto grande, menu e fogli restano come prima | 29/12, scheda con tre proposte («Vetro», «Luce», «Colore»); supera 60 per barra e pannello pieni e attaccati; precisa 74 e 78 |

## Alternative scartate
| alternativa | perché no | decisione |
|---|---|---|
| Storyboard Imagesorter come base | mette le foto in fila, non in uno spazio; una persona sola, niente Mac | 1, 5 |
| numeri messi a mano, filo fra le foto | l'ordine dalla posizione è più diretto | 4 |
| solo sul server | app libera per altri fotografi | 5 |
| un file per tavolo salvato dove si vuole | sul server andrebbe ripensato | 9 |
| RAW con anteprima incorporata | più lavoro; per ordinare bastano i file esportati | 11 |
| `01_DSC1234.jpg`, `01.jpg` | il proprietario preferisce un nome pulito per chi riceve | 12 |
| solo dal Finder | il proprietario vuole anche la ricerca in Archivista dalla v0.1 | 15 |
| sempre copia identica | per i post servirebbe un altro programma | 16 |
| una foto, un posto | una foto d'apertura serve a più serie | 18 |
| una tavola sola (solo app nuova, o solo in Archivista) | il proprietario tiene tutte e due | 19 |
| aspettare Archivista per tutto | si usa subito ciò che Archivista scrive già | 20 |
| leggere il database di Archivista | oggi non esiste, poi fragile | 20 |
| GPL-3.0, MIT | AGPL protegge anche l'uso su un server | 13 |
| righe con tolleranza (25) | con i posti fissi non servono | 32 |
| Metti in fila (26) | con i posti fissi non ci sono buchi | 34 |
| un'app sola col tavolo e l'impaginazione | il tavolo serve più programmi che impaginano | 14 |

## Aperte
Le cose da verificare stanno in SPEC §14 e in `STATO.md`, «Aperte».

## Nebbia
- Tavolo condiviso in tempo reale (prima «mostra agli altri»).
- Passaggio diretto della serie a un programma di impaginazione.

## Fuori perimetro
Ritocco o sviluppo delle foto; uso dal telefono.
