// La pagina: l'elenco «Le tue pareti» e la parete, dove le foto entrano.
// I nomi entrano nella pagina solo come testo (textContent, value): mai come HTML.
import * as ponte from "./ponte.js";
import { salvataggio } from "./salvataggio.js";
import { visibili, quando, quante, numero } from "./elenco.js";
import { mostraFotogrammi } from "./fotogrammi.js";
import { accogli, colonne, sotto, testoEsito, valida } from "./stampe.js";
import { disposte, duplica, faiSpazio, inParete, inserisci, riordinata, spostaIn, togliStampe } from "./riquadri.js";
import { creaAvvisi } from "./avvisi.js";
import { creaStoria } from "./storia.js";
import { creaTela, SCRIVE } from "./tela.js";
import { creaMenu, dentro } from "./menu.js";
import { creaPannello } from "./pannello.js";
import { creaFotoGrande } from "./foto-grande.js";
import { creaEsporta } from "./esporta.js";
import { miniatura } from "./miniatura.js";
import { COLORI as ETICHETTE, creaEtichette, nodo } from "./etichette.js";
import { creaSposta } from "./sposta.js";
import { creaFiltro } from "./filtro.js";
import { creaMancanti } from "./mancanti.js";
import { creaScambio } from "./scambio.js";
import { creaInformazioni } from "./informazioni.js";
import { inCima } from "./finestre.js";

const SENZA_NOME = "Parete senza nome";
const IN_ARRIVO = "Le foto stanno ancora entrando.";
const RIORDINATO = { data: "Riordinato per data di scatto", nome: "Riordinato per nome del file" };
const $ = (id) => document.getElementById(id);
const finestra = $("finestra"), lista = $("lista"), griglia = $("griglia"), menu = $("menu");
const conferma = $("conferma"), campoNome = $("nome"), campoCerca = $("cerca"), cambiaParete = $("cambia");

let pareti = [];
let guasto = null; // perché le pareti non si aprono
let aperta = null; // {id, dati, storia} della parete aperta; `dati` resta sempre lo stesso oggetto
let scelta = { stampe: new Set(), riquadro: null };
let cerca = "";
let bersaglio = null; // id della parete col menu aperto
let puntoMenu = null;
let rinomina = null; // {id, bozza} del nome che si sta scrivendo nell'elenco
const nonSalvati = new Map(); // id → nome e data scritti ma non ancora nel file
let premuto = null; // ciò che si tiene premuto col puntatore
let daRifare = false; // un ridisegno che aspetta il puntatore libero
let uscitaRifiutata = false;
const schede = new Map(); // id della foto → {id, w, h, nome, chiave}
const giri = new Map(); // rilascio che si sta catalogando: la sua parete, i posti, i conti
const daScrivere = new Map(); // id della parete → {dati} non ancora nel file
const tela = creaTela($("parete"), {
  scheda: (id) => schede.get(id),
  suScelta: (stampe, riquadro) => { scelta = { stampe, riquadro }; diciConti(); diciPannello(); },
  suSposta: spostaStampe,
  suMisura: misuraStampa,
  suDuplica: duplicaStampe,
  suTogli: togli,
  suApri: (id) => fotoGrande.apri(id),
  suSfoglia: (riquadro) => sfoglia(riquadro),
  suCambia: cambia,
  suRiordina: riordina,
  suModo: (si) => {
    $("nuovo-riquadro").setAttribute("aria-pressed", si);
    annuncia(si ? "Trascina per disegnare il riquadro, o premi Invio per metterlo al centro. Esc per uscire." : "");
  },
  annuncia: (testo) => annuncia(testo),
  segni: (el, s) => etichette.segna(el, s) + mancanti.segna(el, s) + filtro.segna(el, s),
});
const pannello = creaPannello($("pannello"), {
  scheda: (id) => schede.get(id),
  suCambia: cambia,
  suScegli: (riquadro) => tela.scegli(new Set(), riquadro),
  suEsporta: (riquadro) => (riquadro === null ? esportaTutti() : esportaRiquadro(riquadro)),
  suGrande: (id) => fotoGrande.apri(id),
  suSfoglia: (riquadro) => sfoglia(riquadro),
  suStampe: (dove, stampe) => {
    mancanti.nelPannello(dove, stampe);
    etichette.nelPannello(dove, stampe);
    if (!disposte(aperta.dati).riquadri.length) return;
    const ic = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    ic.setAttribute("class", "ic ic-piccola");
    ic.setAttribute("aria-hidden", "true");
    const uso = document.createElementNS("http://www.w3.org/2000/svg", "use");
    uso.setAttribute("href", "pindot/icone.svg#folder-input");
    ic.append(uso);
    const b = nodo("button", "btn nudo");
    b.type = "button";
    b.dataset.chiave = "sposta";
    b.append(ic, "Sposta in riquadro…");
    b.addEventListener("click", () => apriSposta());
    dove.querySelector("[data-innesto]").append(b);
  },
  annuncia: (testo) => annuncia(testo),
});
const sposta = creaSposta($("sposta"), (ids, dest) => spostaInRiquadro(ids, dest));
const esporta = creaEsporta($("esporta"), {
  serie(id) {
    if (!aperta) return null;
    const d = disposte(aperta.dati);
    const diStampa = new Map(d.stampe.map((s) => [s.id, s.foto]));
    const come = (q) => ({
      nome: q.nome, colore: q.colore,
      foto: q.serie.map((s) => ({ id: diStampa.get(s), scheda: schede.get(diStampa.get(s)) })),
    });
    if (id === null) return { nome: trova(aperta.id)?.nome ?? "", riquadri: d.riquadri.map(come) };
    const q = d.riquadri.find((r) => r.id === id);
    return q ? come(q) : null;
  },
  salva: () => coda.salvaOra(),
});
const avvisi = creaAvvisi($("avviso-basso"));
const fotoGrande = creaFotoGrande($("foto-grande"), {
  disposta: () => disposte(aperta.dati),
  scheda: (id) => schede.get(id),
  suChiusa: (id) => tela.mostraStampa(id),
  manca: (foto) => mancanti.manca(foto),
  suDati: (dove, stampa, f) => etichette.nellaGrande(dove, stampa, f),
});
/** La foto grande, la conferma ed Esporta sono modali: i comandi della parete aspettano. */
const modale = () => Boolean(document.querySelector("dialog[open]"));
let turno = 0; // l'ultima parete chiesta vince

const stampeAperte = () => aperta?.dati.stampe.filter(valida) ?? [];
const etichette = creaEtichette({
  dati: () => aperta?.dati,
  scelte: () => (aperta && !premuto && !modale() ? scelta.stampe : null),
  scheda: (id) => schede.get(id),
  cambia: (modifica) => cambia(modifica),
  annuncia: (testo) => annuncia(testo),
  errore: (testo) => mostraErrore(testo),
  suNomi: () => { if (aperta) rivesti(); },
  suPannello: () => diciPannello(),
});
const filtro = creaFiltro({
  parete: $("parete"),
  barra: $("filtro"),
  foglio: $("filtro-foglio"),
  stampe: stampeAperte,
  paroleDi: (foto) => schede.get(foto)?.parole ?? [],
  etichette,
  suCambia: () => tela.rinfresca(),
  suSimili: (ids) => {
    tela.scegli(ids);
    $("parete").focus();
    annuncia(ids.size === 1 ? "1 stampa selezionata" : `${numero.format(ids.size)} stampe selezionate`);
  },
});
const mancanti = creaMancanti({
  barra: $("mancanti"),
  stampe: stampeAperte,
  avvisa: (testo, ritrova) => avvisa(testo, ritrova),
  errore: (testo) => mostraErrore(testo),
  suCambia: () => { if (aperta) rivesti(); },
});
const scambio = creaScambio($("importa"), {
  salva: () => salvaTutto(),
  chiudiParete: () => (aperta ? tornaElenco() : undefined),
  apri: (id) => apriParete(id),
  ricarica: () => ricarica(),
  avvisa: (testo) => avvisa(testo),
  errore: (testo) => mostraErrore(testo),
  occupata: () => giri.size > 0,
});

const informazioni = creaInformazioni($("informazioni"), {
  salva: () => salvaTutto(),
  impedita: () => (giri.size > 0 ? "aggiunta di foto in corso" : esporta.inCorso ? "esportazione in corso" : null),
});

/** Parole, nomi o mancanti sono cambiati, le stampe no: ciò che le mostra si riguarda. */
function rivesti() {
  tela.rinfresca();
  fotoGrande.rinfresca();
  esporta.rinfresca();
  filtro.disegna();
  mancanti.disegna();
  diciPannello();
}

const trova = (id) => pareti.find((p) => p.id === id);
const clona = (id) => $(id).content.firstElementChild.cloneNode(true);
const scheda = (id) => griglia.querySelector(`.card[data-id="${id}"]`);
const annuncia = (testo) => { $("annuncio").textContent = testo; };

// ---------- errori e scritture ----------

function mostraErrore(testo, salvataggio = false) {
  const barra = $("errore");
  if (testo) {
    // Riscriverlo uguale lo farebbe rileggere a VoiceOver a ogni nuovo tentativo.
    if ($("errore-testo").textContent !== testo) $("errore-testo").textContent = testo;
    barra.dataset.salvataggio = salvataggio;
    barra.hidden = false;
  } else if (barra.dataset.salvataggio === String(salvataggio)) {
    // Si toglie solo un errore dello stesso tipo: un duplica riuscito non nasconde un «Non salvato».
    barra.hidden = true;
  }
}

const coda = salvataggio({
  esito(errore) {
    if (!errore) uscitaRifiutata = false;
    const come = uscitaRifiutata ? " Esci di nuovo per chiudere comunque." : "";
    mostraErrore(errore && `Non salvato. ${errore}${come}`, true);
  },
});

/**
 * La parete è cambiata. Di norma va nel file subito, così un giro lungo non resta solo in memoria;
 * spostamenti e annulla aspettano mezzo secondo (SPEC §3).
 */
function scriviParete(id, dati, subito = true) {
  const voce = { dati };
  daScrivere.set(id, voce);
  coda.cambiato(`json:${id}`, async () => {
    await ponte.salva(id, dati);
    if (daScrivere.get(id) === voce) daScrivere.delete(id);
    if (!aperta) ricarica(); // nell'elenco: conto e miniatura
  });
  if (subito) coda.salvaOra();
}

/** Il nome va subito all'app, senza il mezzo secondo; in pagina si vede prima della risposta. */
function scriviNome(id, nome) {
  const p = trova(id);
  if (!p || p.nome === nome) return;
  const scritto = { nome, modificata: Date.now() };
  Object.assign(p, scritto);
  nonSalvati.set(id, scritto);
  coda.cambiato(`nome:${id}`, async () => {
    await ponte.rinomina(id, nome);
    if (nonSalvati.get(id) === scritto) nonSalvati.delete(id);
  });
  coda.salvaOra();
}

/** Chiude la Rinomina dell'elenco salvando ciò che è scritto. Un nome vuoto non vale. */
function confermaRinomina() {
  if (!rinomina) return;
  const { id, bozza } = rinomina;
  rinomina = null;
  bersaglio = null;
  if (bozza.trim()) scriviNome(id, bozza.trim());
}

/** Il nome scritto in cima alla parete aperta. */
function confermaTitolo() {
  if (!aperta) return;
  // Il nome di un riquadro o il lato lungo che si sta scrivendo si conferma uscendo dal campo.
  const campo = document.activeElement;
  if (campo?.matches(SCRIVE) && campo.closest("#pannello, .riquadro, .nome-sopra, #esporta")) campo.blur();
  campoNome.value = campoNome.value.trim() || SENZA_NOME;
  scriviNome(aperta.id, campoNome.value);
}

/** L'app la chiama prima di uscire. Falso: si resta, con l'errore o l'esportazione in vista (una volta sola). */
async function salvaPerUscire() {
  confermaRinomina();
  confermaTitolo();
  disegna();
  const rifiutata = uscitaRifiutata;
  uscitaRifiutata = true; // così l'errore, se arriva, dice come uscire
  const ok = await coda.salvaOra();
  if (ok) uscitaRifiutata = false;
  else { // l'errore è nella barra, sotto la foto grande o la finestra Esporta
    fotoGrande.chiudi();
    esporta.chiudi();
  }
  if (!ok && !rifiutata) {
    informazioni.rifiutata("salvataggio non riuscito");
    return false;
  }
  if (!esporta.inCorso) return true;
  fotoGrande.chiudi();
  if (!esporta.trattieni()) return true;
  informazioni.rifiutata("esportazione in corso");
  return false;
}

// ---------- disegno ----------

/** Il menu delle pareti (decisione 61): l'ordine dell'elenco, senza la ricerca; quella aperta segnata. */
function disegnaMenuPareti() {
  const elenco = $("menu-lista"), scorso = elenco.scrollTop;
  elenco.replaceChildren(...visibili(pareti, "").map((p) => {
    const li = clona("t-voce-parete");
    const voce = li.firstElementChild;
    voce.dataset.id = p.id;
    voce.title = p.nome;
    voce.setAttribute("aria-label", `${p.nome}, ${quante(p.foto)}`);
    if (aperta?.id === p.id) voce.setAttribute("aria-current", "page");
    voce.querySelector(".name").textContent = p.nome;
    voce.querySelector(".count").textContent = numero.format(p.foto);
    return li;
  }));
  elenco.scrollTop = scorso; // un ridisegno a menu aperto non lo riporta in cima
}

function disegnaMeta(li, p) {
  const data = li.querySelector(".quando");
  data.dataset.ms = p.modificata;
  data.textContent = quando(p.modificata);
  li.querySelector(".quante").textContent = quante(p.foto);
}

function disegnaScheda(p) {
  const inModifica = rinomina?.id === p.id;
  const li = clona(inModifica ? "t-rinomina" : "t-scheda");
  li.dataset.id = p.id;
  disegnaMeta(li, p);
  if (p.stampe) miniatura(li.querySelector(".thumb"), p);
  if (inModifica) {
    li.querySelector("input").value = rinomina.bozza;
  } else {
    const nome = li.querySelector(".c-name");
    nome.textContent = nome.title = p.nome;
    li.querySelector(".more").setAttribute("aria-label", `Azioni per ${p.nome}`);
  }
  return li;
}

function disegnaVuoto(titolo, testo, pulsante, azione, classe) {
  const li = clona("t-vuoto");
  li.querySelector("h2").textContent = titolo;
  li.querySelector("p").textContent = testo;
  const b = li.querySelector("button");
  if (pulsante) {
    b.textContent = pulsante;
    b.className = classe;
    b.addEventListener("click", azione);
  } else b.remove();
  return li;
}

function disegnaGriglia() {
  const v = visibili(pareti, cerca);
  if (guasto) return [disegnaVuoto("Le pareti non si aprono", guasto)];
  if (!pareti.length) {
    return [disegnaVuoto("Ancora nessuna parete", "Una parete richiama le foto da dove stanno, senza copiarle.", "Nuova parete", nuovaParete, "btn pri btn-primary")];
  }
  if (!v.length) {
    return [disegnaVuoto(`Nessuna parete si chiama «${cerca.trim()}»`, "La ricerca guarda solo i nomi delle pareti.", "Cancella la ricerca", azzeraCerca, "btn")];
  }
  return v.map(disegnaScheda);
}

/** Ridisegna tutto dallo stato, tenendo il fuoco e la selezione dov'erano. */
function disegna() {
  const attivo = document.activeElement;
  const zona = attivo?.closest("#griglia, #menu-pareti");
  const id = attivo?.closest("[data-id]")?.dataset.id;
  const classe = attivo?.matches(".more") ? ".more" : "button, input";
  const selezione = attivo?.id === "nuovo-nome" ? [attivo.selectionStart, attivo.selectionEnd] : null;

  finestra.dataset.vista = aperta ? "parete" : "elenco";
  disegnaMenuPareti();
  if (!aperta) menuPareti.chiudi();
  for (const b of document.querySelectorAll("[data-nuova], [data-importa]")) b.disabled = Boolean(guasto);
  campoCerca.disabled = Boolean(guasto);

  if (aperta) {
    const p = trova(aperta.id);
    const { stampe } = aperta.dati;
    if (document.activeElement !== campoNome) campoNome.value = p?.nome ?? "";
    $("conta").textContent = `${numero.format(stampe.length)} foto`;
    diciConti();
    filtro.disegna();
    mancanti.disegna();
    $("invito").hidden = stampe.length > 0 || disposte(aperta.dati).riquadri.length > 0;
    $("aggiungi").hidden = !$("invito").hidden;
    $("sfoglia").hidden = !stampe.some(valida);
  } else {
    griglia.replaceChildren(...disegnaGriglia());
    const totale = pareti.length === 1 ? "1 parete" : `${numero.format(pareti.length)} pareti`;
    $("conti").textContent = guasto ? "" : cerca.trim() ? `${visibili(pareti, cerca).length} di ${totale}` : totale;
  }

  if (zona && id) {
    const dopo = zona.querySelector(`[data-id="${id}"]`);
    const bersaglioFuoco = dopo?.matches("button") ? dopo : dopo?.querySelector(classe);
    bersaglioFuoco?.focus({ preventScroll: zona.id === "menu-pareti" });
    if (selezione) bersaglioFuoco?.setSelectionRange?.(...selezione);
  }
  segna();
  diciPannello();
}

/**
 * Il pannello a destra stringe la tela: compare e sparisce solo a puntatore alzato, per non
 * spostare il bordo sotto un gesto.
 */
function diciPannello() {
  if (premuto) return void (daRifare = true);
  pannello.mostra(aperta && { dati: aperta.dati, ...scelta });
  diciMenu();
}

let menuInCoda = false, menuDetto = "";
/** Le voci del menu del Mac che ora non servono si spengono: una chiamata, solo se cambia qualcosa. */
function diciMenu() {
  if (menuInCoda) return;
  menuInCoda = true;
  queueMicrotask(() => {
    menuInCoda = false;
    const libera = !modale(), parete = libera && Boolean(aperta);
    const stampe = parete && scelta.stampe.size > 0;
    const piena = parete && Boolean(disposte(aperta.dati).riquadri.find((q) => q.id === riquadroScelto())?.serie.length);
    const zoom = parete || (Boolean(aperta) && fotoGrande.aperta); // sulla foto aperta valgono lì
    const voci = {
      nuova: libera, importa: libera, informazioni: libera,
      aggiungi: parete, "esporta-parete": parete, "nuovo-riquadro": parete, ingrandisci: zoom, riduci: zoom, vista: zoom,
      sfoglia: parete && stampeAperte().length > 0, "sfoglia-serie": piena,
      "foto-grande": stampe, duplica: stampe, sposta: stampe, togli: stampe,
      ...Object.fromEntries([0, ...ETICHETTE].map((n) => [`etichetta-${n}`, stampe])),
      "riordina-data": piena, "riordina-nome": piena, esporta: piena,
      "esporta-tutti": parete && qualcheFoto(),
      "elimina-riquadro": parete && scelta.riquadro !== null,
    };
    const spente = Object.keys(voci).filter((id) => !voci[id]), nomi = ETICHETTE.map((n) => etichette.nome(n));
    const testo = JSON.stringify([spente, nomi]);
    if (testo === menuDetto) return;
    menuDetto = testo;
    ponte.menuStato(spente, nomi).catch(() => {}); // senza, le voci restano accese e non fanno danni
  });
}

/** La barra in basso sulla parete aperta: cambia anche con la sola selezione. */
function diciConti() {
  if (!aperta) return;
  const quanteScelte = scelta.stampe.size, quanti = disposte(aperta.dati).riquadri.length;
  const scelte = quanteScelte ? ` · ${numero.format(quanteScelte)} ${quanteScelte === 1 ? "selezionata" : "selezionate"}` : "";
  $("conti").textContent = `${numero.format(aperta.dati.stampe.length)} foto · ${quanti} ${quanti === 1 ? "riquadro" : "riquadri"}${scelte}`;
}

/** Ciò che arriva dall'app non sposta l'elemento fra la pressione e il rilascio del mouse. */
const ridisegna = () => (premuto ? disegnaDopoIlClic() : disegna());

/** Ridisegna senza togliere di sotto al puntatore ciò che si sta cliccando. */
function disegnaDopoIlClic() {
  if (premuto) daRifare = true;
  else setTimeout(disegna);
}

// ---------- menu ----------

/** Contorno e menu della parete scelta, senza ridisegnare: il clic che chiude deve arrivare. */
function segna() {
  for (const c of griglia.querySelectorAll(".card[data-id]")) {
    const si = Number(c.dataset.id) === (rinomina?.id ?? bersaglio);
    c.classList.toggle("target", si);
    c.querySelector(".more")?.setAttribute("aria-expanded", si);
  }
  mostraMenu();
}

function mostraMenu() {
  const c = !aperta && !rinomina && bersaglio !== null && scheda(bersaglio);
  menu.hidden = !c || conferma.open;
  if (menu.hidden) return;
  const L = lista.getBoundingClientRect();
  let x, y;
  if (puntoMenu) [x, y] = puntoMenu;
  else {
    const b = c.querySelector(".more").getBoundingClientRect();
    [x, y] = [b.right - menu.offsetWidth, b.bottom + 4];
  }
  menu.style.left = `${dentro(x - L.left, menu.offsetWidth, L.width)}px`;
  menu.style.top = `${dentro(y - L.top, menu.offsetHeight, L.height) + lista.scrollTop}px`;
}

function apriMenu(id, punto) {
  bersaglio = id;
  puntoMenu = punto;
  segna();
  menu.querySelector("button").focus();
}

function chiudiMenu(ridaiFuoco = false) {
  const id = bersaglio;
  bersaglio = puntoMenu = null;
  segna();
  if (ridaiFuoco && id !== null) scheda(id)?.querySelector(".more")?.focus();
}

// ---------- il menu delle pareti ----------

// «Nuova parete» e «Importa parete» hanno già il loro comando (data-nuova, data-importa).
const menuPareti = creaMenu($("menu-pareti"), (voce, _, conPuntatore) => {
  if (voce.dataset.id) apriParete(Number(voce.dataset.id));
  else if (voce.matches("[data-tutte]")) {
    const prima = aperta.id;
    // Da tastiera il fuoco va sulla scheda della parete da cui si viene.
    tornaElenco().then(() => conPuntatore || scheda(prima)?.querySelector(".apri").focus());
  }
});
function apriMenuPareti() {
  disegnaMenuPareti(); // conti e ordine di adesso
  menuPareti.apri(cambiaParete, campoNome);
}
cambiaParete.addEventListener("click", apriMenuPareti);
cambiaParete.addEventListener("keydown", (e) => {
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  e.preventDefault();
  if (cambiaParete.getAttribute("aria-expanded") === "false") apriMenuPareti();
});

// ---------- sfogliare ----------

/** La serie di un riquadro dalla prima foto, o (null) tutta la parete dalla stampa scelta. */
function sfoglia(riquadro = null) {
  if (!primaDiUnaFinestra()) return;
  const d = disposte(aperta.dati);
  if (riquadro !== null) {
    const prima = d.riquadri.find((q) => q.id === riquadro)?.serie[0];
    if (prima !== undefined) fotoGrande.apri(prima);
    return;
  }
  const id = tela.primaScelta() ?? inParete(d)[0]?.id;
  if (id !== undefined) fotoGrande.apri(id, "parete");
}
$("sfoglia").addEventListener("click", () => sfoglia());

// ---------- esportare ----------

/** ⌘E: il riquadro scelto, o quello in cui stanno le stampe scelte. */
function riquadroScelto() {
  if (scelta.riquadro !== null) return scelta.riquadro;
  const dentro = new Set(disposte(aperta.dati).stampe.filter((s) => scelta.stampe.has(s.id)).map((s) => s.riquadro));
  return dentro.size === 1 ? [...dentro][0] : undefined;
}

/** Falso se ora non si esporta né si sfoglia: senza parete o con una finestra aperta. */
function primaDiUnaFinestra() {
  if (!aperta || modale()) return false;
  menuPareti.chiudi(true); // dal menu del Mac non c'è il clic altrove che lo chiude
  tela.annullaGesto(); // ⌘E con una stampa in mano: torna dov'era
  confermaTitolo(); // il nome che si sta scrivendo vale già
  return true;
}

function esportaRiquadro(id) {
  if (!primaDiUnaFinestra()) return;
  const q = disposte(aperta.dati).riquadri.find((r) => r.id === (id ?? riquadroScelto()));
  if (!q) return annuncia("Scegli un riquadro");
  if (!q.serie.length) return annuncia(`Il riquadro ${q.nome} è vuoto`);
  esporta.apri(q.id);
}

const qualcheFoto = () => disposte(aperta.dati).riquadri.some((q) => q.serie.length);

/** ⇧⌘E: tutti i riquadri insieme. */
function esportaTutti() {
  if (!primaDiUnaFinestra()) return;
  if (!qualcheFoto()) return annuncia("Nessun riquadro ha foto");
  esporta.apri(null);
}

// ---------- spostare e annullare ----------

/** Le stampe di una parete sono cambiate: conto e data nell'elenco. */
function toccata(id, dati) {
  const p = trova(id);
  if (p) Object.assign(p, { foto: dati.stampe.length, modificata: Date.now() });
}

/** La parete aperta è cambiata sotto le mani: tela, file ed elenco. */
function cambiata(scivola, dopo) {
  avvisi.chiudi(); // il suo «Annulla» vale per l'ultima modifica, e questa è un'altra
  tela.aggiorna(aperta.dati, { scivola });
  scriviParete(aperta.id, aperta.dati, false);
  toccata(aperta.id, aperta.dati);
  if (dopo) disegnaDopoIlClic();
  else ridisegna();
}

const cento = (v) => Math.round(v * 100) / 100;

/**
 * Una modifica della parete aperta: un passo di Annulla (lo stesso se il `gruppo` è quello di prima).
 * Un riquadro cresciuto fa spazio attorno, nello stesso passo.
 * Con `scivola` chi cambia posto ci arriva scivolando: solo per i gesti del puntatore.
 * Con `dopo` il ridisegno aspetta che il fuoco sia arrivato (un campo che si conferma uscendone).
 */
function cambia(modifica, { gruppo, scivola, dopo } = {}) {
  const { riquadri } = disposte(aperta.dati);
  const esito = modifica(aperta.dati);
  faiSpazio(riquadri, aperta.dati);
  aperta.storia.segna(aperta.dati, gruppo);
  cambiata(scivola, dopo);
  return esito;
}

function riordina(id, modo, conPuntatore) {
  const serie = riordinata(aperta.dati, id, modo, (f) => schede.get(f));
  if (!serie) return avvisi.mostra("Già in quest'ordine");
  cambia((dati) => inserisci(dati, id, serie, 0), { scivola: conPuntatore });
  avvisi.mostra(RIORDINATO[modo], { nome: "Annulla", fai: () => storico("annulla") });
}

/** Stampe sparse mosse con le frecce. */
function spostaStampe(ids, dx, dy, gruppo) {
  cambia((dati) => {
    for (const s of dati.stampe.filter((q) => ids.has(q.id))) Object.assign(s, { x: cento(s.x + dx), y: cento(s.y + dy) });
  }, { gruppo });
}

/** Ridimensionata, da un angolo o da tastiera (stesso `gruppo`: stesso passo). */
function misuraStampa(id, misura, gruppo) {
  cambia((dati) => Object.assign(dati.stampe.find((q) => q.id === id), misura), { gruppo });
}

/** ⌘D: le copie stanno sopra le altre e diventano la scelta. */
function duplicaStampe(ids) {
  const copie = cambia((dati) => duplica(dati, ids));
  tela.scegli(new Set(copie));
}

/** ⌫: via dalla parete, i file restano dove sono. */
function togli(ids) {
  cambia((dati) => togliStampe(dati, ids));
  $("parete").focus(); // la stampa col fuoco può essere fra quelle tolte
}

/** ⌘Z e ⇧⌘Z. `azione` è "annulla" o "ripeti". */
function storico(azione) {
  if ([...giri.values()].some((g) => g.parete === aperta.id)) return annuncia(IN_ARRIVO);
  const stato = aperta.storia[azione]();
  if (!stato) return;
  Object.assign(aperta.dati, stato);
  cambiata();
  annuncia(azione === "annulla" ? "Annullato" : "Ripetuto");
}

// L'annulla del testo di WebKit vale per tutta la pagina: dove non si è scritto nulla cambierebbe un altro campo.
// `base` è il testo da cui si è partiti, `ultimo` quello dell'ultimo tasto: se il campo dice altro, l'ha scritto il codice.
const scritto = { campo: null, base: "", ultimo: "", annullato: false };
const riparti = (campo) => Object.assign(scritto, { campo, base: campo.value, ultimo: campo.value, annullato: false });
addEventListener("focusin", ({ target }) => { if (target !== scritto.campo && target.matches?.(SCRIVE)) riparti(target); });
addEventListener("focusout", ({ target }) => { if (document.activeElement !== target) scritto.campo = null; }); // non quando si cambia app
addEventListener("beforeinput", ({ target }) => { if (target === scritto.campo && target.value !== scritto.ultimo) riparti(target); });
addEventListener("input", ({ target }) => { if (target === scritto.campo) scritto.ultimo = target.value; });
// «Posizione» tiene il fuoco anche dopo Invio: da lì il numero è confermato.
addEventListener("change", ({ target }) => { if (target === scritto.campo && target.id === "posto-campo") riparti(target); });

/** Annulla o Ripeti del testo, se nel campo col fuoco c'è qualcosa da annullare o ripetere. */
function storicoTesto(nome) {
  const { campo, base, ultimo, annullato } = scritto;
  if (!campo || campo !== document.activeElement || campo.value !== ultimo) return false;
  if (!(nome === "annulla" ? campo.value !== base : annullato)) return false;
  document.execCommand(nome === "annulla" ? "undo" : "redo");
  if (nome === "annulla") scritto.annullato = true;
  return true;
}

/** Le voci del menu (app/menu_darwin.go). In un campo Annulla, Ripeti e Seleziona tutto valgono prima per il suo testo. */
function comando(nome) {
  const scrive = document.activeElement?.matches(SCRIVE);
  if (nome === "annulla" || nome === "ripeti" || nome === "tutto") {
    if (scrive && nome === "tutto") document.execCommand("selectAll");
    else if (scrive && nome !== "tutto" && storicoTesto(nome)) return;
    // Un nome fermo non annulla nulla; «Posizione» tiene il fuoco dopo aver spostato la stampa, e lì vale la parete.
    else if (scrive && document.activeElement.id !== "posto-campo") return;
    else if (modale() || !aperta) return;
    else if (nome === "tutto") tela.scegliTutte();
    else if (!tela.annullaGesto()) storico(nome);
    return;
  }
  if (fotoGrande.aperta) return fotoGrande.comando(nome); // lo zoom del menu vale sulla foto
  if (modale()) return;
  if (nome === "sfoglia") return sfoglia();
  if (nome === "sfoglia-serie") {
    const id = riquadroScelto();
    return id === undefined ? annuncia("Scegli un riquadro") : sfoglia(id);
  }
  if (nome === "esporta") return esportaRiquadro();
  if (nome === "esporta-tutti") return esportaTutti();
  tela.annullaGesto();
  menuPareti.chiudi(true); // dal menu del Mac non c'è il clic altrove che lo chiude
  if (nome === "nuova") return nuovaParete();
  if (nome === "importa") return scambio.importa();
  if (nome === "informazioni") return informazioni.apri();
  // ⌘D mentre si scrive un nome non duplica le stampe scelte.
  if (!aperta || (scrive && nome === "duplica")) return;
  const { stampe } = scelta;
  if (nome === "esporta-parete") return azioni.esporta(aperta.id);
  if (nome === "nuovo-riquadro") return tela.nuovoRiquadro();
  if (nome === "ingrandisci") return tela.zoom(1.25);
  if (nome === "riduci") return tela.zoom(0.8);
  if (nome === "vista") return tela.tutto();
  if (nome === "elimina-riquadro") return scelta.riquadro === null ? undefined : tela.elimina();
  if (nome.startsWith("riordina-")) {
    const id = riquadroScelto();
    return id === undefined ? annuncia("Scegli un riquadro") : riordina(id, nome.slice("riordina-".length), false);
  }
  if (!stampe.size) return;
  if (nome === "foto-grande") fotoGrande.apri(tela.primaScelta());
  else if (nome === "duplica") duplicaStampe(stampe);
  else if (nome === "togli") togli(stampe);
  else if (nome === "sposta") apriSposta();
  else if (nome.startsWith("etichetta-")) etichette.dai(stampe, Number(nome.slice("etichetta-".length)));
}

// ---------- «Sposta in riquadro…» ----------

function apriSposta() {
  if (!aperta || modale() || !scelta.stampe.size) return;
  const d = disposte(aperta.dati);
  const scelte = d.stampe.filter((s) => scelta.stampe.has(s.id));
  sposta.apri(new Set(scelte.map((s) => s.id)), d.riquadri, scelte);
}

/** `dest` è l'id di un riquadro, o null per fuori. Un solo passo di Annulla. */
function spostaInRiquadro(ids, dest) {
  if (!aperta) return;
  const quante = cambia((d) => spostaIn(d, ids, dest));
  if (!quante) return;
  const d = disposte(aperta.dati);
  const q = d.riquadri.find((r) => r.id === dest);
  const chi = quante === 1 ? "1 stampa" : `${numero.format(quante)} stampe`;
  annuncia(q ? `${chi} in ${q.nome}, ${q.serie.length} foto` : `${chi} fuori dai riquadri`);
}

/** La storia di una parete che si apre. Un rilascio ancora in corso resta un passo solo: si parte da prima.
 * shortcut: chi era già stato spinto dalle foto in arrivo resta dov'è anche con ⌘Z; se capita, serve una copia dei dati al rilascio. */
function nuovaStoria(id, dati) {
  const inCorso = [...giri].find(([, g]) => g.parete === id);
  if (!inCorso) return creaStoria(dati);
  const [giro, g] = inCorso;
  const prima = structuredClone(dati);
  togliStampe(prima, g.arrivate);
  const storia = creaStoria(prima);
  storia.segna(dati, `giro-${giro}`);
  return storia;
}

// ---------- azioni ----------

async function ricarica() {
  try {
    pareti = await ponte.elenco();
    for (const p of pareti) Object.assign(p, nonSalvati.get(p.id)); // ciò che aspetta vale più del file
    guasto = null;
  } catch (e) {
    guasto = String(e);
    pareti = [];
  }
  ridisegna();
}

/** Prima di cambiare vista o di toccare il file si salva ciò che è in sospeso. */
async function salvaTutto() {
  confermaRinomina();
  confermaTitolo();
  return coda.salvaOra();
}

async function apriParete(id, { scriviIlNome = false } = {}) {
  // La parete già aperta non si ricarica (si perderebbero storia e selezione), ma vince su un'apertura in corso.
  if (aperta?.id === id) return void turno++;
  if (scambio.inCorso) return annuncia("Importazione in corso");
  // Dall'elenco e dal menu il fuoco resterebbe su ciò che sparisce: passa alla parete.
  // Un clic in WebKit non dà il fuoco al pulsante: resta sul body.
  const dallElenco = document.activeElement === document.body || document.activeElement?.closest("#griglia, #menu, #cambia");
  const mio = ++turno;
  await salvaTutto();
  try {
    // Una parete con un giro in corso, o non ancora salvata, è quella in memoria, non quella del file.
    const inMemoria = () => [...giri.values()].find((g) => g.parete === id)?.dati ?? daScrivere.get(id)?.dati;
    const letti = inMemoria() ?? (await ponte.apri(id));
    const ids = [...new Set(letti.stampe.filter(valida).map((s) => s.foto))];
    for (const f of ids.length ? await ponte.foto(ids) : []) schede.set(f.id, f);
    if (mio !== turno) return;
    const dati = inMemoria() ?? letti; // un rilascio può essere arrivato nel frattempo
    fotoGrande.chiudi(); // aperta mentre si aspettava: è della parete di prima
    esporta.chiudi();
    menuPareti.chiudi(); // aperto mentre si aspettava, o si è scelto dal menu del Mac
    campoNome.blur(); // prima di cambiare parete: ciò che è nel campo è di quella di prima
    aperta = { id, dati, storia: nuovaStoria(id, dati) };
    bersaglio = null;
    mostraErrore(null);
    $("esito").hidden = true;
    filtro.azzera();
    mancanti.azzera();
    disegna();
    avvisi.chiudi();
    annuncia(""); // parlava della parete di prima
    tela.mostra(dati);
    if (ids.length) ponte.verificaFoto(ids).catch(() => {}); // solo ora: vedi verifica_foto in motore/comandi.go
    if (scriviIlNome) campoNome.select();
    else if (dallElenco) $("parete").focus();
  } catch (e) {
    mostraErrore(String(e));
    disegna(); // una Rinomina rimasta aperta si chiude anche se la parete non si apre
  }
}

async function tornaElenco() {
  const mio = ++turno;
  await salvaTutto();
  if (mio !== turno) return; // intanto si è scelta una parete
  fotoGrande.chiudi();
  esporta.chiudi();
  aperta = null;
  avvisi.chiudi();
  annuncia("");
  filtro.azzera();
  tela.mostra({ stampe: [], riquadri: [] });
  $("esito").hidden = true;
  disegna();
  await ricarica();
}

let creando = false;
async function nuovaParete() {
  if (creando) return; // un doppio clic non fa due pareti
  creando = true;
  try {
    await salvaTutto();
    const p = await ponte.nuova();
    mostraErrore(null);
    await ricarica();
    await apriParete(p.id, { scriviIlNome: true });
  } catch (e) {
    mostraErrore(String(e));
  } finally {
    creando = false;
  }
}

async function duplicaParete(id) {
  chiudiMenu();
  if ([...giri.values()].some((g) => g.parete === id)) {
    return mostraErrore("Le foto stanno ancora entrando: la parete si duplica quando hanno finito.");
  }
  try {
    await salvaTutto();
    const copia = await ponte.duplica(id);
    mostraErrore(null);
    await ricarica();
    annuncia(`Creata «${copia.nome}»`);
    scheda(copia.id)?.querySelector(".apri").focus();
  } catch (e) {
    mostraErrore(String(e));
  }
}

async function eliminaParete(id) {
  const p = trova(id);
  try {
    await ponte.elimina(id);
    for (const [giro, g] of giri) if (g.parete === id) giri.delete(giro);
    daScrivere.delete(id);
    coda.scorda(`nome:${id}`);
    coda.scorda(`json:${id}`);
    await coda.salvaOra(); // se aspettava solo lei, l'avviso «Non salvato» se ne va
    mostraErrore(null);
    await ricarica();
    annuncia(`Eliminata «${p.nome}»`);
    (griglia.querySelector(".apri") ?? griglia.querySelector("button"))?.focus();
  } catch (e) {
    mostraErrore(String(e));
  }
}

const azioni = {
  apri: (id) => apriParete(id),
  rinomina(id) {
    bersaglio = null;
    rinomina = { id, bozza: trova(id).nome };
    disegna();
    $("nuovo-nome").focus();
    $("nuovo-nome").select();
  },
  duplica: duplicaParete,
  esporta(id) {
    chiudiMenu(true);
    if ([...giri.values()].some((g) => g.parete === id)) {
      return mostraErrore("Le foto stanno ancora entrando: la parete si esporta quando hanno finito.");
    }
    scambio.esporta(id);
  },
  elimina(id) {
    $("conferma-titolo").textContent = `Eliminare «${trova(id).nome}»?`;
    conferma.dataset.id = id;
    conferma.returnValue = "";
    conferma.showModal();
    mostraMenu();
  },
};

function azzeraCerca() {
  cerca = campoCerca.value = "";
  disegna();
  campoCerca.focus();
}

// ---------- foto che entrano ----------

function avvisa(testo, ritrova = false) {
  $("esito-ritrova").hidden = !ritrova;
  $("esito").hidden = false;
  $("esito-testo").textContent = testo;
}

function trascina(si) {
  tela.trascina(si && Boolean(aperta) && !modale());
}

/** File lasciati sulla finestra, nel punto (x, y), o scelti con «Aggiungi foto…» (senza punto). */
function rilascio({ giro, x, y }) {
  trascina(false);
  if (informazioni.occupata) return; // l'app sta per uscire: non entrano
  $("esito").hidden = true;
  if (!aperta) return avvisa("Apri una parete per aggiungere le foto.");
  fotoGrande.chiudi();
  giri.set(giro, {
    parete: aperta.id,
    dati: aperta.dati,
    origine: x == null ? null : tela.punto(x, y),
    dentro: x == null ? null : tela.sottoPunto(x, y), // il riquadro e il posto, se lasciate lì (40)
    daMostrare: x == null, // con «Aggiungi foto…» la vista va sulle stampe nuove
    colonne: 0, indice: 0, aggiunte: 0, presenti: 0, prima: null, arrivate: new Set(),
  });
  ponte.cataloga(giro).catch((e) => {
    giri.delete(giro);
    mostraErrore(String(e));
  });
}

/** Un gruppo di foto del giro, con `fine` sull'ultimo. Vanno sulla parete del rilascio. */
function entrate({ giro, totale, foto, fine }) {
  for (const f of foto) schede.set(f.id, f);
  mancanti.presenti(foto.map((f) => f.id));
  const g = giri.get(giro);
  if (!g) return;
  const qui = aperta?.id === g.parete;
  const p = trova(g.parete);
  g.colonne ||= colonne(totale);
  const vista = disposte(g.dati);
  g.origine ??= foto.length ? sotto([...vista.stampe, ...vista.riquadri]) : null;
  const nuove = accogli(g, foto);
  if (nuove.length) {
    for (const s of nuove) g.arrivate.add(s.id);
    // Un gruppo arriva a pezzi: il pezzo dopo continua dal posto dopo l'ultimo entrato.
    const { riquadri } = vista;
    if (g.dentro && inserisci(g.dati, g.dentro.id, nuove.map((s) => s.id), g.dentro.posto)) g.dentro.posto += nuove.length;
    faiSpazio(riquadri, g.dati);
    toccata(g.parete, g.dati);
    scriviParete(g.parete, g.dati);
    if (qui) {
      // shortcut: uno spostamento mentre le foto entrano, o due rilasci insieme, dividono il rilascio in più
      // passi di Annulla; se dà fastidio, la storia tiene le foto del rilascio a parte dai posti.
      aperta.storia.segna(g.dati, `giro-${giro}`);
      avvisi.chiudi();
      tela.aggiorna(g.dati, { scivola: true });
      fotoGrande.rinfresca(); // posto e pulsanti
      esporta.rinfresca();
      if (g.daMostrare) tela.vai(g.origine);
      g.daMostrare = false;
    }
    if (aperta) ridisegna();
  }
  if (!fine) return;
  giri.delete(giro);
  if ($("annuncio").textContent === IN_ARRIVO) annuncia("");
  avvisa(qui ? testoEsito(g, fine) : `«${p?.nome}»: ${testoEsito(g, fine)}`);
  if (qui && g.prima) tela.segnala(g.prima);
}

let nascondi;
function avanzamento({ fatte, totale }) {
  clearTimeout(nascondi);
  Object.assign($("copie"), { max: totale, value: fatte });
  $("copie-conto").textContent = `${numero.format(fatte)} di ${numero.format(totale)}`;
  $("avanzamento").hidden = false;
  fotoGrande.ritenta();
  if (fatte >= totale) nascondi = setTimeout(() => { $("avanzamento").hidden = true; }, 600);
}

/** Originali riesportati o spostati: nomi e copie nuove. */
function fotoCambiate(foto) {
  for (const f of foto) schede.set(f.id, f);
  if (aperta) rivesti();
  else ricarica();
}

// ---------- eventi ----------

griglia.addEventListener("click", (e) => {
  const c = e.target.closest(".card[data-id]");
  if (!c) return;
  const id = Number(c.dataset.id);
  if (e.target.closest(".more")) bersaglio === id ? chiudiMenu(true) : apriMenu(id, null);
  else if (e.target.closest(".apri")) apriParete(id);
});
griglia.addEventListener("contextmenu", (e) => {
  const c = e.target.closest(".card[data-id]");
  if (!c || rinomina?.id === Number(c.dataset.id)) return;
  e.preventDefault();
  confermaRinomina();
  disegna();
  apriMenu(Number(c.dataset.id), [e.clientX, e.clientY]);
});
// Il menu del browser (con «Ricarica») non è dell'app; resta solo nei campi di testo.
document.addEventListener("contextmenu", (e) => {
  if (!e.target.closest("input")) e.preventDefault();
});

// Rinomina sul posto: Invio conferma, Esc annulla, un clic altrove conferma.
// Se è la finestra a perdere il fuoco il campo resta quello attivo: non si conferma nulla.
griglia.addEventListener("input", (e) => {
  if (rinomina && e.target.id === "nuovo-nome") rinomina.bozza = e.target.value;
});
griglia.addEventListener("keydown", (e) => {
  if (e.target.id !== "nuovo-nome" || e.isComposing || !["Enter", "Escape"].includes(e.key)) return;
  e.preventDefault();
  const { id } = rinomina;
  if (e.key === "Enter") confermaRinomina();
  else rinomina = null;
  bersaglio = null;
  disegna();
  scheda(id)?.querySelector(".apri").focus();
});
griglia.addEventListener("focusout", (e) => {
  if (e.target.id !== "nuovo-nome" || !rinomina || document.activeElement === e.target) return;
  confermaRinomina();
  disegnaDopoIlClic();
});

menu.addEventListener("click", (e) => {
  const voce = e.target.closest("[data-azione]");
  if (voce) azioni[voce.dataset.azione](bersaglio);
});
menu.addEventListener("keydown", (e) => {
  const voci = [...menu.querySelectorAll("button")];
  const i = voci.indexOf(document.activeElement);
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    voci[(i + (e.key === "ArrowDown" ? 1 : voci.length - 1)) % voci.length].focus();
  } else if (e.key === "Escape" || e.key === "Tab") {
    e.preventDefault();
    chiudiMenu(true);
  }
});

conferma.addEventListener("close", () => {
  if (conferma.returnValue === "si") {
    const id = Number(conferma.dataset.id);
    bersaglio = puntoMenu = null;
    eliminaParete(id);
  } else chiudiMenu(true);
});

campoNome.addEventListener("keydown", (e) => {
  if (e.isComposing) return;
  if (e.key === "Escape") {
    e.preventDefault();
    campoNome.value = trova(aperta.id)?.nome ?? "";
  }
  if (e.key === "Enter" || e.key === "Escape") campoNome.blur();
});
campoNome.addEventListener("blur", () => {
  if (!aperta || document.activeElement === campoNome) return;
  confermaTitolo();
  disegnaDopoIlClic();
});

document.querySelector(".cerca-x").addEventListener("click", azzeraCerca);
campoCerca.addEventListener("input", () => {
  cerca = campoCerca.value;
  bersaglio = null;
  disegna();
});
for (const b of document.querySelectorAll("[data-nuova]")) b.addEventListener("click", nuovaParete);
$("errore-chiudi").addEventListener("click", () => { $("errore").hidden = true; });
$("esito-chiudi").addEventListener("click", () => { $("esito").hidden = true; });
$("esito-ritrova").addEventListener("click", mancanti.ritrova);
$("nuovo-riquadro").addEventListener("click", () => tela.nuovoRiquadro());
for (const b of document.querySelectorAll("[data-importa]")) b.addEventListener("click", () => scambio.importa());
for (const b of document.querySelectorAll("[data-aggiungi]")) {
  b.addEventListener("click", () => ponte.aggiungiFoto().catch((e) => mostraErrore(String(e))));
}

// Con una finestra aperta le voci della parete si spengono.
new MutationObserver(diciMenu).observe(document.body, { subtree: true, attributeFilter: ["open"] });
// `premuto` rimanda i ridisegni fino al rilascio, che però a volte se lo tiene macOS.
function rilascia() {
  premuto = null;
  if (daRifare) setTimeout(disegna); // dopo il clic
  daRifare = false;
}
document.addEventListener("pointerdown", (e) => {
  // Dalla barra, fuori dai comandi, la finestra la sposta macOS: quella non è una pressione della pagina.
  premuto = e.target.closest("[data-sposta]") && !e.target.closest("button, input, label") ? null : e.target;
  if (bersaglio !== null && e.button === 0 && !e.target.closest(".menu, .more, dialog")) chiudiMenu();
}, true);
for (const tipo of ["pointerup", "pointercancel"]) document.addEventListener(tipo, rilascia, true);
// Un movimento senza tasti dice che il rilascio è passato altrove.
document.addEventListener("pointermove", (e) => { if (premuto && !e.buttons) rilascia(); }, true);
// Il menu di un select è del Mac: la scelta, o un tasto che torna alla pagina, dicono che è chiuso.
for (const tipo of ["change", "keydown"]) {
  document.addEventListener(tipo, () => { if (premuto?.closest("select")) rilascia(); }, true);
}
// Esc tenuto: la ripetizione non fa niente, né nella pagina né per macOS.
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || !e.repeat) return;
  e.preventDefault();
  e.stopPropagation();
}, true);
document.addEventListener("keydown", (e) => {
  if (e.metaKey && !e.ctrlKey && e.key.toLowerCase() === "f") { // ⌃⌘F è Schermo intero
    e.preventDefault();
    if (!aperta) campoCerca.select();
  }
  // Se la finestra la chiude WebKit, Esc resta «non gestito» e macOS esce anche dallo schermo intero.
  const dialogo = e.key === "Escape" && inCima();
  if (dialogo && !e.isComposing && !e.defaultPrevented) {
    e.preventDefault();
    e.stopPropagation(); // a finestra ormai chiusa, la tela toglierebbe la scelta
    if (dialogo.dispatchEvent(new Event("cancel", { cancelable: true }))) dialogo.close();
    return;
  }
  if (e.key === "Escape" && bersaglio !== null && !conferma.open && !menu.contains(document.activeElement)) {
    e.preventDefault();
    chiudiMenu();
  }
  if (e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === "z" && aperta && !modale()) {
    e.preventDefault(); // anche senza passi: l'Annulla di macOS qui non c'entra
    comando(e.shiftKey ? "ripeti" : "annulla");
  }
  if (e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === "e") {
    e.preventDefault();
    if (!e.repeat) e.shiftKey ? esportaTutti() : esportaRiquadro();
  }
});
addEventListener("resize", mostraMenu);
// «Adesso», «Oggi»: le date invecchiano anche a pagina ferma.
setInterval(() => {
  for (const data of griglia.querySelectorAll("[data-ms]")) data.textContent = quando(Number(data.dataset.ms));
}, 30_000);

ponte.ascolta({
  salvaPerUscire, mostraFotogrammi, comando, trascina, rilascio, entrate, avanzamento, fotoCambiate,
  esportaAvanzamento: esporta.avanzamento, esportata: esporta.esito, cartellaScelta: esporta.cartellaScelta,
  mancanti: mancanti.mancanti, ritrovate: mancanti.ritrovate,
  pareteEsportata: scambio.pareteEsportata, importaScelta: scambio.importaScelta, importata: scambio.importata,
  scaricamentoVersione: informazioni.avanzamento,
});
ponte.semafori((si) => document.documentElement.classList.toggle("semafori", si));
ricarica();
etichette.carica();
