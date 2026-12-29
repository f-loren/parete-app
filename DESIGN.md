---
name: Parete
description: Una tela calda dove le foto stanno come stampe, raccolte in riquadri colorati che diventano serie numerate. Barra, pannello e stato staccati e traslucidi, con le stampe che passano sotto.
colors:
  label: "#1c1b19"
  secondary: "#575652"
  separator: "#dedad0"
  canvas: "#f7f5f0"
  puntino: "#ddd9ce"
  window: "#ffffff"
  barra: "#fbfaf7"
  tasto: "#ece9e1"
  velo: "#efede7"
  accent: "#1c1b19"
  focus: "rgba(28, 27, 25, .55)"
  giallo: "#ffd60a"
  giallo-sopra: "#ffdf3d"
  danger: "#b3261e"
  avviso: "#9a5b00"
  bordo: "#8c8a82"
  blue: "#0a60c8"
  blue-ink: "#0a4fa3"
  blue-wash: "rgba(31, 111, 214, .1)"
  amber: "#b06a00"
  amber-ink: "#7a4600"
  amber-wash: "rgba(221, 122, 0, .13)"
  tenere: "#2e9e4f"
  forse: "#e2b100"
  buio: "#161617"
  puntino-buio: "#2c2c2e"
  buio-pannello: "#1c1c1e"
  buio-tasto: "#2c2c2e"
  buio-linea: "#3a3a3c"
  buio-testo: "#f5f5f7"
  buio-grigio: "#aeaeb2"
typography:
  sheet-title:
    fontFamily: "Jost, -apple-system, system-ui, sans-serif"
    fontSize: "22px"
    fontWeight: 500
  frame-name:
    fontFamily: "Jost, -apple-system, system-ui, sans-serif"
    fontSize: "19px"
    fontWeight: 500
  window-title:
    fontFamily: "Jost, -apple-system, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 500
  body:
    fontFamily: "Jost, -apple-system, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 350
    lineHeight: "20px"
  caption:
    fontFamily: "Jost, -apple-system, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 350
rounded:
  handle: "2px"
  item: "6px"
  card: "6px"
  menu: "8px"
  sheet: "10px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  canvas-dot: "24px"
  slot-gap-x: "24px"
  slot-gap-y: "30px"
components:
  button:
    backgroundColor: "{colors.tasto}"
    textColor: "{colors.label}"
    rounded: "{rounded.item}"
    height: "32px"
    padding: "4px 12px"
  button-primary:
    backgroundColor: "{colors.giallo}"
    textColor: "{colors.label}"
    rounded: "{rounded.item}"
    height: "32px"
    padding: "4px 12px"
  panel:
    backgroundColor: "rgba(255, 255, 255, .76)"
    rounded: "20px"
  card:
    backgroundColor: "{colors.window}"
    rounded: "{rounded.card}"
    padding: "8px 8px 12px"
  print:
    backgroundColor: "{colors.window}"
    padding: "5px"
    width: "142px"
  frame-blue:
    backgroundColor: "{colors.blue-wash}"
    rounded: "{rounded.card}"
  frame-amber:
    backgroundColor: "{colors.amber-wash}"
    rounded: "{rounded.card}"
---

# Design System: Parete

<!-- Decisioni 60-63 (23/12), «Tela ferma», e 79 (29/12), «Vetro». Colori e carattere restano della decisione 49. -->

## PindotUI

Pezzi, colori, carattere, angoli, ombre e misure dei comandi vengono dalla libreria PindotUI (`ui/pindot/`, versione in `ui/pindot/VERSIONE`, classe `compatta`): non si ritoccano qui, si aggiornano ricopiandola. Dove questo file (testo o intestazione) dà per un pezzo un colore, un angolo, un'ombra o un'altezza diversi, vale la libreria. Restano di Parete, nei fogli di `ui/css/`: tela, stampe, riquadri, scelta azzurra, barra (52px), pannello, i pannelli di «Vetro», finestra Esporta (720px). Rifiniture della 0.2.4 (decisione 74): miniature con cornice sottile `linea`, sezioni separate da fili in Filtro/Esporta/ispettore, finestre sotto la barra dei semafori nell'app Mac.

## Overview

**Creative North Star: "Il tavolo delle stampe"**

Una tela calda a puntini che prende tutta la finestra; sopra, stampe con la cornice bianca, appena storte, raccolte in riquadri colorati. Sulla parete la barra in alto, il pannello a destra e la barra di stato galleggiano staccati dai bordi, traslucidi: le stampe passano sotto e si vedono sfocate. Un carattere (Jost), un inchiostro quasi nero, grigi caldi, un solo giallo: il colore vivo sta nelle foto e nei riquadri.

L'ordine della serie si vede sulla stampa stessa: un'etichetta quadrata col numero, nel colore del riquadro, nell'angolo in alto a sinistra; da lontano si nasconde (62). Dentro un riquadro le stampe stanno in posti fissi e invisibili; fuori sono sparse e senza numero.

Rifiutati: il cartellino con numero grande e nomi sotto la foto (aspetto A), qualsiasi scritta sotto le stampe oltre al nome d'uscita della selezionata, i semafori disegnati.

**Key Characteristics:**
- Tela `#f7f5f0` con puntini da 1px ogni 24px.
- Barra (due pillole), pannello e stato di vetro: la sfocatura sta solo lì, mai su ciò che si muove con la tela. Ombra forte sotto le stampe e sotto ciò che si apre sopra (menu, avvisi, fogli), lieve attorno al vetro.
- Riquadri a fondo colorato, senza bordo; stampe con cornice di 5px, ombra, leggera rotazione.
- Scelta, maniglie e guide in azzurro chiaro, fuoco in grigio; un solo comando giallo per schermata.
- Movimento solo dove spiega l'ordine.

## Colors

Neutri caldi, un giallo, due tinte per riquadro.

### Primary
- **Giallo** (#ffd60a, al passaggio #ffdf3d): solo il comando principale della schermata, con testo inchiostro.
- **Inchiostro** (#1c1b19): testo.
- **Azzurro della scelta** (rgba(63, 184, 214, .8)): contorno di scelta, maniglie, guide, rettangolo di selezione (fondo al 12%). Decisione 51.

### Riquadri
- **Blu**: quadratino #0a60c8, pallino #0a4fa3, fondo `rgba(31,111,214,.1)`.
- **Ambra**: quadratino #b06a00, pallino #7a4600, fondo `rgba(221,122,0,.13)`.
- Il nome del riquadro è in inchiostro.

### Etichette
- **Tenere** (#2e9e4f) e **Forse** (#e2b100): solo nel pallino colorato, sempre accanto al nome.
- **Parole di Archivista**: chip color tasto, sola lettura.

### Neutral
- **Tela** (#f7f5f0), **puntini** (#ddd9ce), **superficie** (#ffffff).
- **Barra** (#fbfaf7): barra in alto e barra di stato nell'elenco.
- **Vetro** (superficie al 76%, decisione 79): pillole della barra, pannello e stato sulla parete.
- **Velo** (#efede7): voce corrente, gruppi, fondo mentre si trascinano file. **Tasto** (#ece9e1): comando secondario, foto che manca.
- **Grigio** (#575652): testo secondario (6,7:1 sulla tela). **Linea** (#dedad0): separatori. **Bordo** (#8c8a82): tratteggio dell'invito (3,2:1).
- **Errore** (#b3261e): icona dell'avviso d'errore, «Elimina». **Avviso** (#9a5b00): icona quando la foto grande non si legge. **Mancante** (la scritta della tinta rosa di PindotUI): «Non trovato» nel pannello.

### Buio
Solo la foto grande: fondo #161617 con puntini #2c2c2e, barra e pannello #1c1c1e, testo #f5f5f7 e #aeaeb2.

### Named Rules
**The Un Solo Giallo Rule.** In una schermata c'è al massimo un comando giallo. Nell'elenco vuoto è quello in mezzo, e quello in cima torna bianco.

**The Scelta Azzurra Rule.** Scelta: filo azzurro chiaro, opaco all'80%, di 2,5px staccato di 3, con le maniglie. Fuoco da tastiera: anello largo e grigio (inchiostro al 55%, 3,7:1). Si sommano e si distinguono.

**The Mai Solo Colore Rule.** Un'etichetta ha sempre il nome; un riquadro ha sempre il nome scritto; la selezione è contorno più maniglie più targhetta.

## Typography

**Jost** (dalla libreria, licenza OFL), poi il carattere di sistema. I pesi sono quelli compatti della libreria: 350 per il testo, poco meno di 500 per ciò che va in risalto (decisione 73). Anche i nomi di file sono in Jost.

### Hierarchy
I corpi sono quelli compatti della libreria (`--corpo-*`, testo 15px). Testo 350, risalto 490, conti in cifre tabulari.

## Layout

- **Finestra:** la barra (52px, col posto per i semafori del Mac a sinistra: 84px), poi il contenuto e la barra di stato (28px). Nessuna barra laterale. Sulla parete le pillole della barra sono alte 40px, centrate a 26px dall'alto, a 8px dai lati, dove stanno i semafori.
- **La parete** sta nella sua zona della griglia: puntatore, bordi di scorrimento, ⌘0, rilascio e «porta in vista» contano solo quella. La finestra ha gli stessi puntini. La tela ha un bordo trasparente largo quanto barra, pannello e stato, con margini negativi uguali: le stampe ci passano sotto, i conti restano sulla zona libera.
- **Puntini:** un'immagine (`ui/img/puntino.png`), mai un gradiente e mai «none» sulla tela, perché Safari rallenta. Sotto il 35% di zoom spariscono, anche attorno.
- **Pannello a destra:** 288px, a 8px dal bordo, sotto la barra; alto quanto il contenuto, al massimo tutta l'altezza libera, poi scorre. Senza pannello la tela arriva al bordo.
- **Sotto i 1100px:** sottotitolo nascosto, ricerca 200px, Sfoglia e Torna alla parete con la sola icona. Tutto ci sta fino a 720×480, la finestra minima.
- **Posti fissi nel riquadro:** stampa media 142×98, spazio 24px in orizzontale e 30px in verticale, testa 48px. Tre misure: piccole 0,75, medie 1, grandi 1,3. Le colonne seguono la larghezza, senza massimo.
- **Distanza fra riquadri e sparse:** chi intralcia si sposta di quanto basta più 20px.
- **Ritmo:** 4, 8, 12, 16, 20, 24px.

## Elevation & Depth

Ombre di schede, menu, avvisi e fogli: della libreria, senza sfocature sulla tela. Solo di Parete: **stampa ferma** (`0 1px 2px rgba(0,0,0,.2), 0 5px 12px rgba(0,0,0,.08)`) e **presa** (`0 2px 4px rgba(0,0,0,.2), 0 14px 28px rgba(0,0,0,.18)`), immagini (`ombra.png`, `ombra-presa.png`). I riquadri non hanno ombra.

**Vetro** (79): superficie con 24% di trasparenza (`--vetro`, una variabile sola), `blur(24px) saturate(1.5)`, filo chiaro all'interno e ombra larga e lieve. Al passaggio e nei segmenti i fondi sono veli trasparenti dell'inchiostro. Con «Riduci trasparenza», «Aumenta contrasto» o i colori forzati: fondo pieno, senza sfocatura. Sul vetro il testo grigio è più scuro (`--vetro-grigio`, #45443f): 5,6:1 anche sopra una foto quasi nera. Fluidità: su un Mac 59-60 fotogrammi al secondo come prima (una misura sola, sul mockup nel WebKit di sistema).

## Shapes

Comandi, campi, schede, menu e fogli: angoli della libreria (pulsanti a pillola). Di Parete: riquadri 6px, miniature 3px, maniglie 2px, pannello 20px, pillole di barra e stato; stampe ad angoli vivi, fra −3° e +3°.

## Components

### Finestra
I semafori del Mac stanno nella barra, che si trascina per spostare la finestra: tutta la fascia in alto, anche dove è trasparente. Nel browser i semafori non ci sono e il loro posto nemmeno.

### Barra degli strumenti
Alta 52px. Sulla parete non ha fondo né filo: due pillole di vetro, a sinistra il nome, a destra i comandi (e in mezzo, quando serve, l'avanzamento). Nell'elenco: color barra, filo sotto. Nome della parete (scrivibile, 500) con accanto la freccina che apre il **menu delle pareti**, conto in grigio, poi i comandi della libreria senza fondo (`bar fissa`): Sfoglia (sotto i 1100px la sola icona), Filtra, Aggiungi foto, «Nuovo riquadro» giallo. Nell'elenco: titolo, ricerca, Importa parete, «Nuova parete» giallo.

### Menu delle pareti
Menu bianco (angoli 8px, largo 260px): una voce per parete con nome e numero di foto, quella aperta su velo e in 500; un filo; Tutte le pareti, Nuova parete, Importa parete. Le pareti scorrono, le tre voci in fondo no.

### Pulsanti
- `btn` della libreria: normale, `pri` (giallo), `piccolo` nelle righe, `nudo` (senza fondo) per i comandi dentro una riga. «Rinomina» è un `link`. Nel pannello i comandi stanno in `comandi`: `nudo`, con icona, uno per riga (78), dopo le etichette.
- **«Elimina»:** testo errore su tasto, mai pieno rosso.

### Elenco delle pareti
Schede bianche affiancate (colonne da almeno 380px): la parete in piccolo su tela a puntini, nome (500, al massimo due righe), data e conto insieme, in grigio («Adesso · 278 foto»). «•••» in un tondo bianco al passaggio o col fuoco. Parete col menu aperto: contorno azzurro di 2px.

### Riquadro (segnatura)
Fondo colorato, senza bordo, angoli 6px. Sotto il 50% di zoom la testa lascia il posto a nome e conto sopra il riquadro, 13px a misura fissa, nell'inchiostro del riquadro, mai più larghi del riquadro. Testa 48px: quadratino, nome (19px), conto, poi **Riordina**. **Esporta** sta nel pannello, nel menu Riquadro e con ⌘E. Riquadro vuoto: i due spenti. **Esporta tutti** sta accanto al titolo «Riquadri» del pannello, nel menu Riquadro («Esporta tutti…») e con ⇧⌘E; spento se nessun riquadro ha foto.

### Stampa
Pulsante vero (Tab, Invio, VoiceOver). Cornice bianca di 5px, ombra, rotazione leggera solo fuori dai riquadri. Filtrata: opacità 0,28. Selezionata: filo azzurro di 2,5px a 3px, quattro maniglie bianche da 8px bordate d'azzurro (quella in alto a sinistra cede il posto al pallino) e targhetta bianca (angoli 3px) col nome d'uscita (13px, 500). Fuoco: anello di 4px sulla cornice.

### Numero
Etichetta alta 20px nell'angolo in alto a sinistra della stampa, a filo, fondo nell'inchiostro del riquadro, numero bianco 13px/500, angoli vivi, senza bordo né ombra. Stessa misura a ogni zoom; sotto il 35% si nasconde, tranne sulle stampe in mano.

### Posti fissi e loro animazione
Tutto nel `transform`. Quando l'ordine cambia le stampe scivolano in 200ms `cubic-bezier(0.23, 1, 0.32, 1)`; la presa segue il puntatore; i cambi da tastiera avvengono senza scivolare; con **Riduci movimento** nessuna transizione.

### Sposta in riquadro
`foglio` della libreria, come la conferma: una riga per riquadro (quadratino, nome su due righe al massimo, numero di foto) e «Fuori dai riquadri»; la scelta su fondo velo. «Annulla» e «Sposta» (giallo).

### Riordina
Pulsante con freccina; menu bianco (angoli 8px, voci da 32px, evidenziata in inchiostro con testo bianco): «Per data di scatto», «Per nome del file».

### Maniglia del riquadro
In basso a destra, 24×24, due tratti nell'inchiostro del riquadro, cursore diagonale: cambia larghezza e altezza. ← → aggiungono o tolgono un posto per riga, ↑ ↓ una riga.

### Ispettore
Pannello di vetro a destra (288px, angoli 20px, padding 16px sopra e 20px ai lati e sotto). Senza scelta: «Riquadri» con **Esporta tutti** a destra, poi una riga da 36px per riquadro (63): quadratino, nome che lo sceglie, foto, misura delle stampe in un menu del Mac, Sfoglia (sola icona, 28×28, spento se il riquadro è vuoto). Un pulsante spento ha il testo chiaro. Titolo 17px/500.

«Stampa selezionata», dall'alto: anteprima senza cornice (angoli 8px, al massimo 166px d'altezza); «Posizione in» con quadratino e nome del riquadro, sotto, slider, campo di 48px e «di 14» sulla stessa riga (`slider-riga` della libreria); «Non trovato» e «Ritrova cartella» se serve; parole; etichette piatte, senza bordo né fondo, la scelta bianca col contorno; «Foto grande» e «Sposta in riquadro…»; due sezioni chiuse (`sezione piana`): «Dettagli» (etichetta grigia 13px larga 76px, valore 13px) e «Scorciatoie» (gli aiuti, anche negli altri stati del pannello). La tabella dei riquadri ha fondo trasparente.

### Chip etichette
- **Propria:** etichetta bianca alta 20px, angoli 3px, pallino colorato, nome 13px.
- **Parola di Archivista:** etichetta color tasto, angoli 3px, senza pallino.

### Foglio Esporta
`foglio` della libreria: con le scelte è largo 720px e alto quanto serve, con l'elenco che scorre. Scelte a sinistra, anteprima dei file a destra. Un solo comando giallo. Con tutti i riquadri è lo stesso foglio: nell'anteprima ogni riquadro ha una riga con quadratino, nome della cartella (15px/500) e quante foto; sotto la cartella si dice quali riquadri sono vuoti.

### Foto grande e carosello
Unica schermata scura. In alto: ritorno, titolo con la posizione, comando a segmenti «Serie» / «Tutta la parete», ingrandimento («100%»), frecce. Ambito e ingrandimento senza pillole né ombre: fondo tasto, angoli 6px, alti 32px come i pulsanti. Foto al centro, dati a destra, striscia delle miniature in basso, attaccata alla finestra con un filo sopra: foto intere con angoli 3px, quella a video col filo azzurro della scelta, i gruppi separati da spazio, quadratino e nome. Cambiare foto e ingrandire dai pulsanti non ha animazione.

### Avvisi
- **Avviso in basso:** riquadro bianco centrato sulla tela, «Annulla» su inchiostro; sparisce dopo 6 secondi.
- **Barra d'avviso:** fascia bianca sotto la barra, icona rossa per un errore, grigia per una notizia, «Chiudi» a destra. La notizia sta sopra la parete e non la sposta.
- **Conferma:** `foglio` della libreria, due pulsanti affiancati.
- **Parete vuota:** riquadro tratteggiato con tre stampe finte e il comando giallo.

## Do's and Don'ts

### Do:
- **Do** tenere un solo comando giallo per schermata.
- **Do** mettere il numero della serie nell'angolo in alto a sinistra.
- **Do** muovere le stampe solo con il `transform` e spegnere tutto con Riduci movimento.
- **Do** prendere colori e misure solo dalle variabili di `:root`.
- **Do** dare a ogni trascinamento un'alternativa da tastiera.

### Don't:
- **Don't** usare il blu per scegliere o premere: è solo il colore di un riquadro.
- **Don't** mettere `backdrop-filter`, gradienti o «none» sulla tela né su ciò che si muove con lei: il vetro è solo di barra, pannello e stato, che stanno fermi.
- **Don't** dare bordo o ombra ai riquadri.
- **Don't** affidare un'etichetta al solo colore.
- **Don't** animare i cambi fatti da tastiera.

## Scelte da tenere

- Nome della parete: si scrive cliccandoci sopra, il menu si apre dalla freccina accanto.
- Barra senza zoom; «+ Aggiungi foto» quando la parete ha foto.
- Parete vuota: senza la frase sulle parole nei file .xmp. Trascinando: «Rilascia per aggiungere», senza il numero dei file.
- Guide di allineamento: linee di 1 punto in azzurro.
- Esporta: l'anteprima non dice «c'è già» (la pagina non vede il disco) né ripete il numero accanto al nome; si esce con «Nascondi» mentre lavora e l'esito la riapre.
- Contorno di scelta di 2,5px, fissato dalle prove della tela.
- Maniglie: la zona che si afferra è di 24 punti e sta quasi tutta fuori dalla stampa.
- Foto grande: senza etichette, parole e barra di stato; titolo col nome del file e «3 di 40»; una riga senza valore non compare; nessun movimento.
- Miniature dell'elenco: le stampe in scala coi riquadri, senza numeri né pallini (62).
- Filtro: sempre raccolto in un pulsante (sei colori col nome e il campo parole non stanno in barra); il pulsante mostra il filtro attivo e la ×, «Seleziona simili» sta nel foglio.
- Etichette: sei colori (rosso, arancione, giallo, verde, blu, viola), più vivi delle tinte dei riquadri; sulla stampa sotto il 50% di zoom resta solo il pallino, perché il nome non ci sta.
- Foto mancante: l'avviso sta sopra la parete (non la sposta) e dice solo quante sono, senza nome del disco; «Ritrova cartella» apre il pannello del Mac, senza foglio di conferma.
