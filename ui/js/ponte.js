// L'unico file che parla col motore (motore/): richieste HTTP, dentro l'app (app/, wails://) o sul
// server. Un errore arriva come stringa.

// Una richiesta alla volta, nell'ordine in cui la pagina le fa, tranne queste, che possono aspettare un
// disco o la rete.
const FUORI_FILA = ["dettagli", "mostra_nel_finder", "importa_conferma", "cerca_versione", "installa_versione"];
let ultima = Promise.resolve();

function chiedi(comando, argomenti) {
  const manda = () => richiesta(comando, argomenti);
  if (FUORI_FILA.includes(comando)) return manda();
  const risposta = ultima.then(manda);
  ultima = risposta.catch(() => {}); // un errore va a chi ha chiesto, la fila prosegue
  return risposta;
}

async function richiesta(comando, argomenti) {
  const r = await fetch(`/comando/${comando}`, { method: "POST", body: JSON.stringify(argomenti ?? {}) });
  const dato = await r.json();
  if (!r.ok) throw dato;
  return dato;
}

export const elenco = () => chiedi("elenco");
export const nuova = () => chiedi("nuova");
export const rinomina = (id, nome) => chiedi("rinomina", { id, nome });
export const duplica = (id) => chiedi("duplica", { id });
export const elimina = (id) => chiedi("elimina", { id });
export const apri = (id) => chiedi("apri", { id });
export const salva = (id, parete) => chiedi("salva", { id, json: JSON.stringify(parete) });
export const foto = (ids) => chiedi("foto", { ids });
export const dettagli = (id) => chiedi("dettagli", { id });
export const verificaFoto = (ids) => chiedi("verifica_foto", { ids });
export const inVista = (ids) => chiedi("in_vista", { ids });
export const cataloga = (giro) => chiedi("cataloga", { giro });
export const aggiungiFoto = () => chiedi("aggiungi_foto");
/** `{nome, modo: "identica"|"jpeg", lato, togliGps, provini}` con `foto: [id in ordine]` (il
 * riquadro `nome`) o con `riquadri: [{nome, foto}]` (tutti, e `nome` è della parete). */
export const esporta = (richiesta) => chiedi("esporta", richiesta);
/** Le scelte ricordate, `{modo, lato, provini, cartella}`; della cartella solo il nome, o null. */
export const scelte = () => chiedi("scelte");
export const ricordaScelte = (scelte) => chiedi("ricorda_scelte", scelte);
export const scegliCartella = () => chiedi("scegli_cartella");
export const mostraNelFinder = () => chiedi("mostra_nel_finder");
export const etichette = () => chiedi("etichette");
export const rinominaEtichetta = (colore, nome) => chiedi("rinomina_etichetta", { colore, nome });
/** Le voci del menu da spegnere e i nomi delle etichette (app/menu_darwin.go). */
export const menuStato = (spente, etichette) => chiedi("menu_stato", { spente, etichette });
export const ritrovaCartella = () => chiedi("ritrova_cartella");
export const esportaParete = (id) => chiedi("esporta_parete", { id });
export const importaParete = () => chiedi("importa_parete");
/** `scelta`: "sostituisci", "tieni" o "annulla". */
export const importaConferma = (scelta) => chiedi("importa_conferma", { scelta });

export const versione = () => chiedi("versione");
/** `{versione}` di quella nuova, o null. */
export const cercaVersione = () => chiedi("cerca_versione");
/** Scarica e installa: se riesce, l'app esce e si riapre. */
export const installaVersione = () => chiedi("installa_versione");

/** `dico(si)` quando si sa se i semafori del Mac stanno nella barra: dentro l'app, fuori dallo schermo intero. */
export function semafori(dico) {
  // Il server, in un browser, resta muto.
  if (globalThis.location?.protocol === "wails:") finestraGo(dico);
}

// L'app (app/) serve la pagina da wails://: lo schermo intero lo dice lei, e la finestra si sposta
// dalla barra da qui, con regole nostre: quelle di Wails (`--wails-draggable`) non si usano.
function finestraGo(dico) {
  const manda = (messaggio) => window.webkit.messageHandlers.external.postMessage(messaggio);
  manda("wails:runtime:ready"); // senza, Wails tiene in coda per sempre ciò che vuole dire alla pagina
  dico(true);
  // Si chiama dopo `ascolta`, che rifà `window.parete`.
  window.parete.schermoIntero = (si) => dico(!si);
  window.parete.senzaTrasparenza = (si) => document.documentElement.classList.toggle("senza-trasparenza", si);
  let premuto = false, doppio = null;
  document.addEventListener("mousedown", (e) => {
    if (e.button !== 0 || (e.detail !== 1 && e.detail !== 2) || !sposta(e.composedPath())) return;
    // Il doppio clic vale al rilascio, come in macOS.
    if (e.detail === 2) {
      doppio = [e.clientX, e.clientY];
      return;
    }
    e.preventDefault(); // niente testo selezionato
    e.stopImmediatePropagation();
    premuto = true;
  });
  // Al primo movimento e non alla pressione: col tasto già su, AppKit riceverebbe un evento vuoto.
  document.addEventListener("mousemove", (e) => {
    if (premuto && e.buttons === 1) manda("sposta");
    premuto = false;
  });
  document.addEventListener("mouseup", (e) => {
    premuto = false;
    if (e.button === 0 && e.detail === 2 && doppio?.[0] === e.clientX && doppio[1] === e.clientY && sposta(e.composedPath())) {
      manda("ingrandisci");
    }
  });
}

const CLICCABILI = ["A", "BUTTON", "INPUT", "SELECT", "TEXTAREA", "LABEL", "SUMMARY"];
const RUOLI = ["button", "link", "menuitem", "tab", "checkbox", "radio", "switch", "option"];

/** Se premendo qui si sposta la finestra: `data-sposta` vale per tutto ciò che contiene, tranne ciò
 * che si clicca. */
function sposta(percorso) {
  for (const el of percorso) {
    if (!el.getAttribute) continue; // il documento e la finestra
    if (el.getAttribute("data-sposta") !== null) return true;
    const scrivibile = el.getAttribute("contenteditable"), tab = el.getAttribute("tabindex");
    if (CLICCABILI.includes(el.tagName) || RUOLI.includes(el.getAttribute("role"))
      || (scrivibile !== null && scrivibile !== "false") || (tab !== null && tab !== "-1")) return false;
  }
  return false;
}

/** Dove si prende la copia di una foto `{id, chiave}`: la chiave cambia se l'originale cambia. */
export const indirizzo = (f, taglia) => `/foto/${f.id}/${taglia}?v=${encodeURIComponent(f.chiave)}`;

/** Ciò che l'app chiede alla pagina: salvare prima di uscire, il contatore dal menu Vista, le voci del
 * menu (`comando`), ciò che succede alle foto (`trascina`, `rilascio`, `entrate`, `avanzamento`, `fotoCambiate`)
 * e all'esportazione: `cartellaScelta(nome)`, `esportaAvanzamento({fatte, totale})`,
 * `esportata({cartella, quante, errori: [{nome, motivo}], mancanti: [nome]})`;
 * `mancanti({foto, mancanti})` (id), `ritrovate({trovate, mancanti})` (conti);
 * `pareteEsportata({nome, senzaMiniatura} | {errore})`, `importaScelta({nome})`,
 * `importata({id, nome, senzaMiniatura} | {errore})`; `scaricamentoVersione(percentuale)`. */
export function ascolta({ salvaPerUscire, ...altro }) {
  window.parete = {
    ...altro,
    salvaPerUscire: () => salvaPerUscire().then((ok) => chiedi("uscita_pronta", { ok })),
  };
}
