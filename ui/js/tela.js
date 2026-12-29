// La parete: le stampe come elementi dentro un «mondo» che si sposta e si scala (DOM e transform,
// scelta della tappa 0). Solo le stampe in vista hanno l'immagine.
import { adatta, ancora, nelMondo, sposta, zoomIntorno } from "./vista.js";
import { CORNICE, rettangolo, ridimensiona, scala, valida } from "./stampe.js";
import {
  allarga, destinazione, disposte, eliminaRiquadro, faiSpazio, inMisura, nomeUscita, nuovoRiquadro, ordineTab, provvisoria, rilascia,
  rinomina, sovrapposto, spostaDi, spostaRiquadro,
} from "./riquadri.js";
import { clic, conRettangolo, rettangoloFra, toccate } from "./selezione.js";
import { indirizzo, inVista } from "./ponte.js";
import { LARGHEZZA_MIN, POSTO, altezza, colonne, larghezzaPer, righe } from "./ordine.js";
import { creaMenu } from "./menu.js";
import { aggancio, SOGLIA_GUIDA } from "./guide.js";

const TEMPO_COPIE = 5; // ms per fotogramma
const LONTANO = 0.35; // sotto: foto piccole, stampe dritte e senza ombra (decisione 48), niente numeri (62)
const NOMI_SOPRA = 0.5; // sotto: nome e conto del riquadro stanno sopra il riquadro, a misura fissa (62)
const VICINE = 380; // punti di schermo oltre la zona libera: qui le immagini si caricano (copre il pannello)
const LONTANE = 900; // oltre, si lasciano andare
const FERMO = 150; // ms dall'ultimo movimento: il gesto è finito
const MARGINE = 24;
const SOGLIA = 3; // punti di schermo prima che una pressione diventi un trascinamento
const BORDO = 40; // punti dal bordo della tela: da lì in fuori la vista scorre
const SCARTO = 12; // chi prende già nel bordo può deviare di tanto senza far scorrere: la mano non va dritta
const VELOCITA = 900; // punti di schermo al secondo, al massimo
const FRECCE = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const PASSO_MISURA = 1.05; // ⌥+freccia: del 5%
const ANGOLI = ["no", "ne", "so", "se"];
/** I campi in cui si scrive: un pallino del colore o della misura, e uno slider, non lo sono. */
export const SCRIVE = "input:not([type=radio], [type=range]), textarea";

/**
 * `scheda(foto)` dà {id, w, h, nome, chiave} di una foto, se si conosce. La tela tiene la selezione
 * (stampe, oppure un riquadro) e la dice con `suScelta(ids, riquadro)`; non cambia mai i dati della
 * parete: chiede con `suSposta(ids, dx, dy, gruppo)`, `suMisura(id, {x, y, w, h}, gruppo)`,
 * `suDuplica(ids)`, `suTogli(ids)` o `suCambia(modifica(dati), {gruppo})`, che rende ciò che rende la
 * modifica. `suApri(id)` vuole la foto grande, `suSfoglia(riquadro)` la serie del riquadro scelto o (null)
 * tutta la parete, `suModo(si)` dice se si sta disegnando un riquadro,
 * `suRiordina(id, modo, col puntatore)` viene dal menu di Riordina, `segni(elemento, stampa)` mette ciò che
 * sta sopra una stampa e rende la coda del suo nome.
 */
export function creaTela(parete, { scheda, suScelta, suSposta, suMisura, suDuplica, suTogli, suApri, suSfoglia, suCambia, suRiordina, suModo, annuncia, segni = () => "" }) {
  const mondo = parete.querySelector(".mondo");
  const selettore = parete.querySelector(".selettore");
  const guide = parete.querySelector(".guide");
  const bozza = parete.querySelector(".bozza-riquadro");
  const modelloRiquadro = document.getElementById("t-riquadro").content.firstElementChild;
  const menu = creaMenu(document.getElementById("menu-riordina"), (voce, pulsante, conPuntatore) =>
    suRiordina(Number(pulsante.closest(".riquadro").dataset.id), voce.dataset.modo, conPuntatore));
  // Sotto il 50% le intestazioni dei riquadri passano qui, sopra le stampe e sotto maniglie e targhetta (62).
  const nomi = document.createElement("div");
  nomi.className = "nomi";
  mondo.append(nomi);
  const voci = new Map(); // id della stampa → {s, el, img, errore, copia, dipinta}
  const daDipingere = new Set(); // voci che aspettano la copia su canvas
  let pennello = 0;
  const quadri = new Map(); // id del riquadro → {q, el}
  // Le maniglie stanno nel mondo, sopra tutte le stampe, e seguono l'unica scelta.
  const maniglie = document.createElement("div");
  maniglie.className = "maniglie";
  maniglie.setAttribute("aria-hidden", "true");
  maniglie.append(...ANGOLI.map((angolo) => {
    const m = document.createElement("span");
    m.className = `maniglia ${angolo}`;
    m.dataset.angolo = angolo;
    return m;
  }));
  // Il nome con cui esce la stampa scelta, o il nome del file se è sparsa: una sola, sotto di lei.
  const targhetta = document.createElement("div");
  targhetta.className = "targhetta";
  targhetta.setAttribute("aria-hidden", "true");
  targhetta.hidden = true;
  let dati = { stampe: [], riquadri: [] }; // la parete disegnata
  let perId = new Map(); // le stampe di `dati`
  let disposta = { stampe: [], riquadri: [] }; // ciò che se ne vede (riquadri.js)
  let riquadroScelto = null, disegno = false;
  let fermata = null; // id dell'unica stampa con tabindex 0
  let stampe = []; // quelle disegnate, dalla più in basso alla più in alto
  let scelte = new Set(); // id
  let vista = { x: MARGINE, y: MARGINE, z: 1 };
  let fotogramma = 0, fermo, pizzico = null;
  let gesto = null; // la pressione o il trascinamento in corso
  let trascinato = false, trascinatoPrima = false; // le ultime due pressioni: dopo un trascinamento niente doppio clic
  let cliccata = null; // {id, x, y, quando} dell'ultimo clic su una stampa
  let scorrimento = 0, pressione = 0; // la vista al bordo; le pressioni delle frecce
  let trasloco = false; // la maniglia cambia casa e si riprende il fuoco: la vista non si muove

  const misura = () => ({ w: parete.clientWidth, h: parete.clientHeight });
  /** La zona libera della parete sullo schermo: il suo bordo trasparente passa sotto barra, pannello e stato. */
  const libera = () => {
    const r = parete.getBoundingClientRect();
    return new DOMRect(r.x + parete.clientLeft, r.y + parete.clientTop, parete.clientWidth, parete.clientHeight);
  };
  const attiva = () => (voci.size > 0 || quadri.size > 0 || disegno) && parete.clientWidth > 0;
  // In mano: le scelte trascinate, o le stampe del riquadro preso dall'intestazione.
  const inMano = (id) => Boolean(gesto?.partito) && (gesto.tipo === "sposta" ? scelte.has(id)
    : gesto.tipo === "testa" && voci.get(id).s.riquadro === gesto.riquadro);
  /** Dove si vede la stampa: durante un gesto, non dove dicono i dati. */
  const mossa = (s) => {
    if (inMano(s.id)) return { ...s, ...gesto.dove?.get(s.id) };
    return gesto?.misura && gesto.id === s.id ? { ...s, ...gesto.misura } : s;
  };
  /** Al limite la misura non cambia: niente da salvare, la data resta. */
  const chiediMisura = (s, nuova, gruppo) => {
    if (["x", "y", "w", "h"].some((k) => nuova[k] !== s[k])) suMisura(s.id, nuova, gruppo);
  };
  /** Scivola solo chi cambia posto per l'ordine: ogni altro cambio di posto è secco. */
  const mettiPosto = (v, s, scivola) => {
    const t = `translate(${s.x}px, ${s.y}px)`;
    v.p = s;
    if (v.t === t) return;
    v.el.classList.toggle("scivola", scivola);
    v.el.style.transform = v.t = t;
  };
  /** Il riquadro e i posti che ha da lontano, per il nome e per la maniglia, vanno sempre insieme. */
  const posaRiquadro = (r, q, scivola) => {
    for (const v of [r, r.sopra, r.angolo]) mettiPosto(v, q, scivola);
  };
  const metti = (v, s = v.s, scivola = false) => {
    mettiPosto(v, s, scivola);
    v.el.style.width = `${s.w}px`;
    v.el.style.height = `${s.h}px`;
  };
  const dato = (id) => perId.get(id); // con la misura e l'angolo di fuori
  /** Le proporzioni della foto, non della cornice. */
  const proporzioni = (s) => {
    const f = scheda(s.foto);
    return f?.w && f?.h ? f.w / f.h : (s.w - 2 * CORNICE) / (s.h - 2 * CORNICE);
  };

  /** Con una sola stampa scelta: la targhetta sotto e, se è sparsa, le maniglie agli angoli (non da lontano: coprirebbero le vicine). */
  function posaManiglie() {
    const v = scelte.size === 1 ? voci.get([...scelte][0]) : null;
    posaTarghetta(v);
    maniglie.hidden = !v || inMano(v.s.id) || v.s.riquadro !== undefined || vista.z < LONTANO;
    if (maniglie.hidden) return;
    const s = mossa(v.s);
    if (!maniglie.isConnected) mondo.append(maniglie);
    Object.assign(maniglie.style, {
      transform: `translate(${s.x}px, ${s.y}px) rotate(${Number(s.angolo) || 0}deg)`,
      width: `${s.w}px`, height: `${s.h}px`, zIndex: 2 * stampe.length + 1, // sopra le maniglie dei riquadri
    });
  }
  function posaTarghetta(v) {
    targhetta.hidden = !v || inMano(v.s.id);
    if (targhetta.hidden) return;
    const s = mossa(v.s), q = quadri.get(s.riquadro)?.q;
    const file = scheda(s.foto)?.nome ?? "Foto";
    const testo = q ? nomeUscita(q.nome, s.posto, q.serie.length, file) : file;
    if (targhetta.textContent !== testo) targhetta.textContent = testo;
    if (!targhetta.isConnected) mondo.append(targhetta);
    Object.assign(targhetta.style, {
      transform: `translate(${s.x + s.w / 2}px, ${s.y + s.h}px) scale(${1 / vista.z}) translate(-50%, var(--targhetta-distanza))`,
      zIndex: 2 * stampe.length + 1,
    });
  }

  function dentro(stampa, margine) {
    const s = mossa(stampa);
    const { w, h } = misura();
    const x = vista.x + s.x * vista.z, y = vista.y + s.y * vista.z;
    return x + s.w * vista.z > -margine && x < w + margine && y + s.h * vista.z > -margine && y < h + margine;
  }

  /** In movimento si carica solo chi non ha nulla: cambiare taglia a tutte insieme ferma lo zoom. */
  function carica(s, v, finito) {
    if (!finito && v.img.hasAttribute("src")) return;
    const f = scheda(s.foto);
    if (!f || !dentro(s, finito ? LONTANE : VICINE)) return;
    const url = indirizzo(f, vista.z < LONTANO ? "piccola" : "miniatura");
    if (url !== v.errore && url !== v.img.getAttribute("src")) v.img.src = url;
  }

  /**
   * Sulla parete si vede una copia su canvas, larga quanto sullo schermo: con 500 <img> WebKit ridisegna le foto
   * a ogni fotogramma e scende sotto i 30 (misure sul Mac, 22/12). L'<img> resta come sorgente, nascosta.
   */
  function dipingi(v) {
    const { naturalWidth: w, naturalHeight: h } = v.img;
    if (!w || !h || !v.img.complete) return;
    const src = v.img.getAttribute("src"), serve = Math.min(w, Math.ceil(v.s.w * vista.z * devicePixelRatio));
    // Una copia un po' più grande o più piccola va ancora bene: rifarle tutte a ogni zoom costa.
    if (v.copia && v.dipinta === src && v.copia.width >= serve * 0.9 && v.copia.width <= serve * 2) return;
    const copia = document.createElement("canvas");
    copia.width = serve;
    copia.height = Math.max(1, Math.round(h * serve / w));
    const c = copia.getContext("2d");
    if (!c) { // memoria finita: si torna a vedere l'<img>
      v.copia?.remove();
      v.copia = null;
      v.img.hidden = false;
      return;
    }
    c.imageSmoothingQuality = "high";
    c.drawImage(v.img, 0, 0, copia.width, copia.height);
    if (v.copia) v.copia.replaceWith(copia);
    else v.img.after(copia);
    v.img.hidden = true;
    v.copia = copia;
    v.dipinta = src;
  }
  /** Poche per fotogramma: decodificarle tutte insieme fermerebbe lo zoom. */
  function dipingiCoda() {
    const inizio = performance.now();
    try {
      for (const v of daDipingere) {
        daDipingere.delete(v);
        dipingi(v);
        if (performance.now() - inizio > TEMPO_COPIE) break;
      }
    } finally { // un errore su una foto non ferma le altre
      pennello = daDipingere.size ? requestAnimationFrame(dipingiCoda) : 0;
    }
  }
  function chiediCopia(v) {
    daDipingere.add(v);
    pennello ||= requestAnimationFrame(dipingiCoda);
  }
  function svuota(v) {
    daDipingere.delete(v);
    v.img.removeAttribute("src");
    v.img.hidden = false;
    v.copia?.remove();
    v.copia = null;
  }

  function applica() {
    fotogramma = 0;
    mondo.style.transform = `translate(${vista.x}px, ${vista.y}px) scale(${vista.z})`;
    parete.style.backgroundPosition = `${vista.x}px ${vista.y}px`;
    const passo = `calc(var(--puntini-passo) * ${vista.z})`;
    parete.style.backgroundSize = `${passo} ${passo}`;
    parete.classList.toggle("lontano", vista.z < LONTANO);
    const sopra = vista.z < NOMI_SOPRA;
    if (parete.classList.contains("nomi-sopra") !== sopra) {
      parete.classList.toggle("nomi-sopra", sopra);
      if (sopra) menu.chiudi(); // il pulsante Riordina non c'è più
      quadri.forEach(sistemaTesta);
      alzaManiglie();
    }
    disegnaGesto(); // la vista è cambiata sotto il puntatore
    posaManiglie();
    for (const v of voci.values()) carica(v.s, v, false);
  }

  /** A gesto finito: via le immagini lontane, si ritentano quelle mancate, l'app sa cosa si vede. */
  function assesta() {
    if (!attiva()) return;
    mondo.style.setProperty("--z", vista.z); // lo spessore dell'anello di fuoco
    alzaManiglie(); // lo zoom può essere cambiato: i nomi, a misura fissa, coprono di più o di meno
    const viste = new Set();
    for (const v of voci.values()) {
      const { s } = v;
      v.errore = null;
      if (!dentro(s, LONTANE)) svuota(v);
      else {
        carica(s, v, true);
        chiediCopia(v); // lo zoom può essere cambiato
      }
      if (v.img.hasAttribute("src") && dentro(s, VICINE)) viste.add(s.foto);
    }
    inVista([...viste]).catch(() => {}); // è solo una precedenza
  }

  function muovi(nuova) {
    vista = nuova;
    fotogramma ||= requestAnimationFrame(applica);
    clearTimeout(fermo);
    fermo = setTimeout(assesta, FERMO);
  }

  function nomina(v) {
    const file = scheda(v.s.foto)?.nome ?? "Foto";
    const q = quadri.get(v.s.riquadro)?.q;
    const chi = q ? `Riquadro ${q.nome}, foto ${v.s.posto + 1} di ${q.serie.length}` : file;
    v.el.setAttribute("aria-label", chi + segni(v.el, v.s));
    // In serie il nome del file viene dopo, come descrizione.
    if (q) v.el.setAttribute("aria-description", file);
    else v.el.removeAttribute("aria-description");
  }

  function elemento(s) {
    const el = document.createElement("div");
    el.className = "stampa";
    el.dataset.id = s.id;
    el.tabIndex = -1;
    el.setAttribute("role", "button");
    el.setAttribute("aria-pressed", "false");
    const mat = document.createElement("div");
    mat.className = "mat";
    const img = new Image();
    img.alt = "";
    img.draggable = false;
    img.decoding = "async";
    mat.append(img);
    const pallino = document.createElement("span");
    pallino.className = "pallino";
    pallino.setAttribute("aria-hidden", "true");
    el.append(mat, pallino);
    const v = { s, el, img, errore: null, copia: null };
    img.addEventListener("load", () => chiediCopia(v));
    // Un errore, o la risposta vuota di una stampa saltata: si richiede al prossimo gesto.
    img.addEventListener("error", () => {
      v.errore = img.getAttribute("src");
      svuota(v);
    });
    el.addEventListener("focus", () => {
      fermaSu(v.s.id);
      if (el.matches(":focus-visible")) vedi(v.s);
    });
    voci.set(s.id, v);
    return v;
  }

  /** O stampe, o un riquadro. */
  function scegli(nuove, riquadro = null) {
    if (nuove.size) riquadro = null;
    if (riquadro === riquadroScelto && nuove.size === scelte.size && [...nuove].every((id) => scelte.has(id))) return;
    scelte = nuove;
    riquadroScelto = riquadro;
    for (const [id, v] of voci) v.el.setAttribute("aria-pressed", scelte.has(id));
    for (const [id, r] of quadri) r.el.classList.toggle("scelto", id === riquadroScelto);
    posaManiglie();
    suScelta(scelte, riquadroScelto);
  }
  const scegliTutte = () => scegli(new Set(voci.keys()));
  const soloPresenti = (ids) => new Set([...ids].filter((id) => voci.has(id)));

  /** L'intestazione sta nel riquadro o, da lontano, sopra le stampe. A nome aperto non si sposta: il campo si chiuderebbe. */
  function sistemaTesta(r) {
    const casa = parete.classList.contains("nomi-sopra") ? r.sopra.el : r.el;
    if (r.testa.parentNode !== casa && !r.testa.querySelector("input")) casa.prepend(r.testa);
  }

  /**
   * Da lontano il nome di un riquadro può coprire la maniglia di un altro: solo allora la maniglia passa sopra
   * i nomi. Altrimenti resta nel riquadro, sotto le stampe: nell'angolo vincono loro.
   */
  function alzaManiglie() {
    const nomiPosti = !parete.classList.contains("nomi-sopra") ? [] : [...quadri.values()].map(({ testa: t, p }) =>
      ({ x: p.x, y: p.y + t.offsetTop / vista.z, w: t.offsetWidth / vista.z, h: t.offsetHeight / vista.z }));
    for (const r of quadri.values()) {
      let casa = r.el;
      if (nomiPosti.length) {
        const lato = r.maniglia.offsetWidth / vista.z, destra = r.p.x + r.q.w, sotto = r.p.y + r.q.h;
        if (nomiPosti.some((n) => n.x < destra && n.x + n.w > destra - lato && n.y < sotto && n.y + n.h > sotto - lato)) casa = r.angolo.el;
      }
      if (r.maniglia.parentNode === casa) continue;
      const aFuoco = document.activeElement === r.maniglia; // spostata, lo perderebbe
      casa.append(r.maniglia);
      if (!aFuoco) continue;
      trasloco = true;
      r.maniglia.focus({ preventScroll: true });
      trasloco = false;
    }
  }

  /** L'ordine nell'array è l'altezza; chi è in mano sta sopra tutte. Il DOM non si riordina: il fuoco resta. */
  function impila() {
    stampe.forEach((s, i) => {
      const { el } = voci.get(s.id);
      el.classList.toggle("presa", inMano(s.id));
      el.style.zIndex = inMano(s.id) ? stampe.length + i : i;
    });
    mondo.style.setProperty("--strati", 2 * stampe.length); // nomi e maniglie da lontano, sopra tutte le stampe
  }

  /** `h` scritta nei dati: può stare sotto il contenuto, e allora non si vede. */
  const altezzaScritta = (id) => dati.riquadri.some((r) => r?.id === id && "h" in r);
  const perRiga = (q) => `${q.col} ${q.col === 1 ? "posto" : "posti"} per riga`;
  /** Le righe che ci stanno, piene o vuote. */
  const quanteRighe = (q) => {
    const n = Math.floor(righe(q.h, q.misura) + 1e-3);
    return `${n} ${n === 1 ? "riga" : "righe"}`;
  };

  /** I riquadri sotto le stampe: chi resta tiene il suo elemento. Con `scivola` l'altezza cala dopo. */
  function disegnaRiquadri(lista, scivola) {
    const presenti = new Set(lista.map((q) => q.id));
    for (const [id, r] of quadri) {
      if (presenti.has(id)) continue;
      r.el.remove();
      r.sopra.el.remove();
      r.angolo.el.remove();
      quadri.delete(id);
    }
    for (const q of lista) {
      let r = quadri.get(q.id);
      if (!r) {
        r = { el: modelloRiquadro.cloneNode(true) };
        r.el.dataset.id = q.id;
        r.testa = r.el.querySelector("header");
        r.sopra = { el: document.createElement("div") }; // il posto dell'intestazione nello strato dei nomi
        r.sopra.el.dataset.id = q.id;
        nomi.append(r.sopra.el);
        r.angolo = { el: document.createElement("div") }; // il posto della maniglia da lontano
        r.angolo.el.dataset.id = q.id;
        r.angolo.el.className = "angolo-sopra";
        r.maniglia = r.el.querySelector(".maniglia-r");
        r.maniglia.addEventListener("focus", () => { if (!trasloco && r.maniglia.matches(":focus-visible")) vedi(r.q); });
        r.riordina = r.el.querySelector(".riordina");
        r.riordina.addEventListener("focus", () => { if (r.riordina.matches(":focus-visible")) vedi({ ...r.q, h: POSTO.testa }); });
        quadri.set(q.id, r);
        mondo.prepend(r.el);
        mondo.append(r.angolo.el); // dopo lo strato dei nomi
      }
      // Il riquadro tirato dalla maniglia segue il puntatore, anche quando si abbassa.
      const tirato = gesto?.tipo === "larghezza" && gesto.riquadro === q.id;
      if (r.q && r.q.h !== q.h) {
        for (const { el } of [r, r.angolo]) el.classList.toggle("cala", scivola && !tirato && q.h < r.q.h);
      }
      r.q = q;
      r.sopra.el.classList.add("nome-sopra");
      for (const { el } of [r, r.sopra, r.angolo]) { // le altre classi restano: chi scivola continua
        for (const c of [...el.classList]) if (c.startsWith("c-")) el.classList.remove(c);
        el.classList.add(`c-${q.colore}`);
      }
      r.el.classList.toggle("scelto", q.id === riquadroScelto);
      r.el.setAttribute("aria-label", `Riquadro ${q.nome}, ${q.serie.length} foto`);
      r.maniglia.setAttribute("aria-label", `Dimensioni del riquadro ${q.nome}, ${perRiga(q)}, ${quanteRighe(q)}`);
      const h3 = r.testa.querySelector("h3");
      h3.textContent = h3.title = q.nome;
      r.testa.querySelector(".meta").firstChild.textContent = q.serie.length; // «foto» da lontano non si scrive
      r.riordina.setAttribute("aria-label", `Riordina il riquadro ${q.nome}`);
      r.riordina.disabled = !q.serie.length;
      posaRiquadro(r, q, scivola);
      r.el.style.width = r.sopra.el.style.width = r.angolo.el.style.width = `${q.w}px`;
      r.el.style.height = r.angolo.el.style.height = `${q.h}px`;
      sistemaTesta(r);
    }
  }

  /** Ciò che di una stampa cambia con il suo posto: misura, inclinazione, colore e numero. */
  function vesti(v, s, scivola) {
    v.s = s;
    metti(v, mossa(s), scivola && !inMano(s.id));
    v.el.firstChild.style.setProperty("--r", `${Number(s.angolo) || 0}deg`);
    const q = quadri.get(s.riquadro)?.q;
    if (v.colore) v.el.classList.remove("in-riquadro", v.colore);
    v.colore = q && `c-${q.colore}`;
    if (q) v.el.classList.add("in-riquadro", v.colore);
    v.el.lastChild.textContent = q ? s.posto + 1 : "";
  }

  /** La parete `nuova` senza toccare i dati: si rifà solo chi cambia, anche con 500 stampe. */
  function anteprima(nuova, scivola) {
    disegnaRiquadri(nuova.riquadri, scivola);
    for (const s of nuova.stampe) {
      const v = voci.get(s.id);
      if (!v) continue;
      if (["x", "y", "w", "h", "angolo", "riquadro", "posto"].every((k) => v.s[k] === s[k])) v.s = s;
      else vesti(v, s, scivola);
    }
    alzaManiglie(); // per ultimo: misura la pagina, e prima farebbe partire scivolate a metà
  }

  /** Il nome si scrive al suo posto: Invio o un clic altrove confermano, Esc lascia quello di prima. */
  function scriviNome(id) {
    const r = quadri.get(id), { q } = r;
    const h3 = r.testa.querySelector("h3");
    const campo = document.createElement("input");
    Object.assign(campo, { value: q.nome, maxLength: 120, spellcheck: false, autocomplete: "off" });
    campo.setAttribute("aria-label", "Nome del riquadro");
    let finito = false;
    const chiudi = (salva) => {
      if (finito) return;
      finito = true;
      const testo = campo.value;
      campo.remove();
      h3.hidden = false;
      sistemaTesta(r); // se lo zoom è passato per il 50% a campo aperto
      alzaManiglie();
      if (salva) suCambia((d) => rinomina(d, id, testo));
    };
    campo.addEventListener("blur", () => chiudi(true));
    campo.addEventListener("keydown", (e) => {
      if (e.isComposing || (e.key !== "Enter" && e.key !== "Escape")) return;
      e.preventDefault();
      chiudi(e.key === "Enter");
      parete.focus();
    });
    h3.hidden = true;
    h3.after(campo);
    campo.focus();
    campo.select();
  }

  /**
   * La parete com'è adesso: chi resta tiene elemento e immagine, la vista non si muove. Con
   * `scivola` chi ha cambiato posto ci arriva scivolando.
   */
  function aggiorna(nuovi, { scivola = false } = {}) {
    menu.chiudi(); // il suo riquadro può non essere più lì
    dati = nuovi;
    perId = new Map(dati.stampe.map((s) => [s.id, s]));
    disposta = disposte(dati);
    disegnaRiquadri(disposta.riquadri, scivola);
    stampe = disposta.stampe.filter(valida);
    const presenti = new Set(stampe.map((s) => s.id));
    for (const [id, v] of voci) {
      if (presenti.has(id)) continue;
      v.el.remove();
      voci.delete(id);
      daDipingere.delete(v);
    }
    const arrivate = [];
    for (const s of stampe) {
      let v = voci.get(s.id);
      if (!v) {
        v = elemento(s);
        arrivate.push(v.el);
      }
      vesti(v, s, scivola);
      nomina(v);
    }
    mondo.append(...arrivate);
    if (!voci.has(fermata) && stampe.length) fermaSu(ordineTab(disposta).find((o) => o.stampa).stampa.id);
    // Senza stampe Tab entra dalla maniglia del primo riquadro.
    [...quadri.values()].forEach((r, i) => { r.maniglia.tabIndex = !stampe.length && !i ? 0 : -1; });
    scegli(soloPresenti(scelte), quadri.has(riquadroScelto) ? riquadroScelto : null);
    impila();
    alzaManiglie(); // dopo tutte le scritture, come sopra
    if (gesto) gesto.vista = gesto.chiave = undefined; // ciò che è in corso si rifà sui dati nuovi
    disegnaGesto();
    posaManiglie();
    muovi(vista);
  }

  /** Il fuoco entra nelle stampe da una sola: l'ultima che l'ha avuto. */
  function fermaSu(id) {
    const prima = voci.get(fermata);
    if (prima) prima.el.tabIndex = -1;
    fermata = id;
    voci.get(id).el.tabIndex = 0;
  }

  function centra(s, z) {
    const { w, h } = misura();
    muovi({ z, x: w / 2 - (s.x + s.w / 2) * z, y: h / 2 - (s.y + s.h / 2) * z });
  }

  /** Se la stampa non si vede intera, la vista va su di lei. */
  function vedi(s) {
    const { w, h } = misura();
    const x = vista.x + s.x * vista.z, y = vista.y + s.y * vista.z;
    if (x < 0 || y < 0 || x + s.w * vista.z > w || y + s.h * vista.z > h) centra(s, vista.z);
  }

  /** Il fuoco su una stampa, mosso dall'app (Tab, ritorno dalla foto grande): in WebKit Tab può saltarle. */
  function fuoco(id) {
    const v = voci.get(id);
    v.el.focus({ preventScroll: true }); // la tela non scorre: si muove il mondo
    vedi(v.s);
  }

  /** ⌘0: tutte le stampe e i riquadri in vista, senza ingrandirli oltre la loro misura. */
  function tutto() {
    const r = rettangolo([...stampe, ...disposta.riquadri]);
    if (r) muovi(adatta(r, misura(), MARGINE, 1));
  }

  const primaScelta = () => ordineTab(disposta).find((o) => scelte.has(o.stampa?.id))?.stampa.id;

  /** ⌘+ e ⌘−, attorno al centro. */
  function zoom(fattore) {
    const { w, h } = misura();
    muovi(zoomIntorno(vista, fattore, w / 2, h / 2));
  }

  /** ⌫ sul riquadro scelto. */
  function elimina() {
    const id = riquadroScelto;
    suCambia((d) => eliminaRiquadro(d, id));
    parete.focus();
  }

  // ---------- riquadri ----------

  function modoDisegno(si) {
    if (disegno === si) return;
    disegno = si;
    parete.classList.toggle("da-disegnare", si);
    suModo(si);
  }

  function creaRiquadro(dove, scivola) {
    modoDisegno(false);
    const id = suCambia((d) => nuovoRiquadro(d, dove), { scivola });
    scegli(new Set(), id);
    const { q } = quadri.get(id);
    vedi(q); // può essersi fermato accanto, fuori vista
    annuncia(`Creato il riquadro ${q.nome}${q.serie.length ? `, ${q.serie.length} foto` : ""}`);
  }

  /** Il rettangolo che si sta disegnando, nel mondo: almeno largo il minimo e alto una riga, verso dove si tira. */
  function disegnato() {
    const p = sotto(gesto.ultimo), { presa } = gesto;
    const w = Math.max(LARGHEZZA_MIN, Math.abs(p.x - presa.x));
    const h = Math.max(altezza(0, 1, "medie"), Math.abs(p.y - presa.y));
    return { x: p.x < presa.x ? presa.x - w : presa.x, y: Math.min(presa.y, p.y), w, h };
  }

  const smetti = () => mondo.querySelector(".segnalata")?.classList.remove("segnalata");
  addEventListener("pointerdown", smetti, true);
  addEventListener("keydown", smetti, true);

  // Il pizzico arriva come `wheel` con ctrlKey (Chromium) o come gesture* (WebKit).
  const relativo = (e) => {
    const r = libera();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  parete.addEventListener("wheel", (e) => {
    if (!attiva()) return; // sulla parete vuota l'invito può scorrere
    e.preventDefault();
    const riga = e.deltaMode === 1 ? 16 : 1;
    if (e.ctrlKey) muovi(zoomIntorno(vista, Math.exp(-e.deltaY * riga * 0.01), ...relativo(e)));
    else muovi(sposta(vista, -e.deltaX * riga, -e.deltaY * riga));
  }, { passive: false });
  for (const tipo of ["gesturestart", "gesturechange", "gestureend"]) {
    addEventListener(tipo, (e) => {
      e.preventDefault(); // la pagina non si ingrandisce mai
      if (tipo === "gesturestart" && attiva() && !document.querySelector("dialog[open]")) pizzico = { z: vista.z, p: nelMondo(vista, ...relativo(e)) };
      else if (tipo === "gesturechange" && pizzico) muovi(ancora(pizzico.p, pizzico.z * e.scale, ...relativo(e)));
      else pizzico = null;
    }, { passive: false });
  }
  // ---------- selezione e trascinamento ----------

  const sotto = (punto) => nelMondo(vista, ...relativo(punto)); // il punto del mondo sotto il puntatore
  const idDi = (el) => {
    const stampa = el.closest(".stampa");
    return stampa ? Number(stampa.dataset.id) : null;
  };

  /**
   * Dove stanno le trascinate col puntatore in `punto`, ognuna grande `quanto(id)`: quella presa
   * resta presa nello stesso suo punto, le altre tengono il centro rispetto a lei.
   */
  function sottoMano(punto, quanto) {
    return new Map([...gesto.inizio].map(([id, a]) => {
      const { w, h } = quanto(id);
      const presa = id === gesto.id;
      return [id, {
        x: presa ? punto.x - gesto.fx * w : punto.x + a.x + a.w / 2 - gesto.presa.x - w / 2,
        y: presa ? punto.y - gesto.fy * h : punto.y + a.y + a.h / 2 - gesto.presa.y - h / 2,
        w, h,
      }];
    }));
  }

  /** Il punto preso più lo spostamento, guide comprese. */
  const portato = () => ({ x: gesto.presa.x + gesto.dx, y: gesto.presa.y + gesto.dy });

  /** Il gesto parte: da dove si vedevano le stampe quando si è premuto, anche se scivolavano. */
  function parti() {
    gesto.partito = true;
    if (gesto.tipo === "sposta") {
      gesto.inizio = new Map([...scelte].map((id) => [id, gesto.visti.get(id) ?? voci.get(id).s]));
      const a = gesto.inizio.get(gesto.id);
      gesto.fx = (gesto.presa.x - a.x) / a.w;
      gesto.fy = (gesto.presa.y - a.y) / a.h;
    } else if (gesto.tipo === "testa") {
      quadri.get(gesto.riquadro).el.classList.add("presa");
    } else if (gesto.tipo === "fondo") {
      gesto.tipo = "rettangolo"; // dal fondo di un riquadro si tira il rettangolo come dal vuoto
      scegli(new Set());
    }
  }

  /**
   * Le trascinate seguono il puntatore, alla misura del riquadro in cui stanno entrando; le altre
   * fanno posto. La serie provvisoria si rifà da quella dei dati, e solo quando cambia il posto.
   */
  function trascinate(p) {
    gesto.dx = p.x - gesto.presa.x;
    gesto.dy = p.y - gesto.presa.y;
    // Riquadro e posto si guardano sulla parete com'è nei dati, non su quella provvisoria.
    const dest = destinazione(disposta.riquadri, scelte, { s: dato(gesto.id), fx: gesto.fx, fy: gesto.fy }, p);
    if (dest) guide.replaceChildren(); // dentro un riquadro i posti fanno da guida
    else allinea();
    const taglia = dest && disposta.riquadri.find((q) => q.id === dest.id).misura;
    gesto.dove = sottoMano(portato(), dest ? (id) => inMisura(dato(id), taglia) : dato);
    gesto.dest = dest;
    const chiave = dest ? `${dest.id} ${dest.posto}` : "";
    if (chiave !== gesto.chiave) {
      gesto.chiave = chiave;
      gesto.vista = null; // le vicine delle guide si sono spostate
      anteprima(disposte(provvisoria(dati, scelte, dest)), true);
    }
    for (const id of scelte) metti(voci.get(id), mossa(voci.get(id).s));
  }

  /** Il riquadro segue il puntatore con le sue stampe. */
  function trascinaRiquadro(p) {
    gesto.dx = p.x - gesto.presa.x;
    gesto.dy = p.y - gesto.presa.y;
    const r = quadri.get(gesto.riquadro);
    const muovo = (s) => ({ ...s, x: s.x + gesto.dx, y: s.y + gesto.dy });
    gesto.dove = new Map(r.q.serie.map((id) => [id, muovo(voci.get(id).s)]));
    posaRiquadro(r, muovo(r.q), false);
    for (const id of r.q.serie) metti(voci.get(id), mossa(voci.get(id).s));
    alzaManiglie(); // il nome in mano può arrivare su una maniglia, o lasciarla
  }

  /** La maniglia: l'angolo segue il puntatore, le stampe si ridispongono e i vicini si scansano. */
  function allargaRiquadro(p) {
    const { riquadro: id, w0, h0 } = gesto;
    gesto.w = w0 + p.x - gesto.presa.x;
    gesto.h = h0 + p.y - gesto.presa.y;
    // Sempre dai dati, su copie (faiSpazio scrive nelle sparse): rimpicciolendo i vicini tornano.
    const copia = { stampe: dati.stampe.map((s) => s && { ...s }), riquadri: dati.riquadri.map((r) => r && { ...r }) };
    allarga(copia, id, gesto.w, gesto.h);
    faiSpazio(disposta.riquadri, copia);
    const nuova = disposte(copia);
    const q = nuova.riquadri.find((r) => r.id === id);
    // Verso l'alto, un'altezza superata dalle stampe non cambia ciò che si vede ma va tolta.
    gesto.cambiato = Boolean(q) && (q.w !== w0 || q.h !== h0 || (gesto.h < h0 && altezzaScritta(id)));
    anteprima(nuova, true);
  }

  /** L'anteprima: dal punto del mondo preso a quello sotto il puntatore adesso, anche se la vista si muove. */
  function disegnaGesto() {
    if (!gesto?.partito) return;
    const p = sotto(gesto.ultimo);
    if (gesto.tipo === "sposta") trascinate(p);
    else if (gesto.tipo === "testa") trascinaRiquadro(p);
    else if (gesto.tipo === "larghezza") allargaRiquadro(p);
    else if (gesto.tipo === "nuovo") {
      const r = disegnato();
      Object.assign(bozza.style, {
        left: `${vista.x + r.x * vista.z}px`, top: `${vista.y + r.y * vista.z}px`,
        width: `${r.w * vista.z}px`, height: `${r.h * vista.z}px`,
      });
      bozza.hidden = false;
    } else if (gesto.tipo === "misura") {
      const v = voci.get(gesto.id);
      gesto.misura = ridimensiona(v.s, proporzioni(v.s), gesto.angolo, p.x - gesto.presa.x, p.y - gesto.presa.y);
      metti(v, mossa(v.s));
      posaManiglie();
    } else if (gesto.tipo === "rettangolo") {
      const r = rettangoloFra(gesto.presa, p);
      Object.assign(selettore.style, {
        left: `${vista.x + r.x * vista.z}px`, top: `${vista.y + r.y * vista.z}px`,
        width: `${r.w * vista.z}px`, height: `${r.h * vista.z}px`,
      });
      selettore.hidden = false;
      scegli(conRettangolo(gesto.prima, toccate(stampe, r), gesto.modificatore));
    }
  }

  /** Le guide: corregge lo spostamento e disegna le linee. Con ⌘ tenuto niente aggancio. */
  function allinea() {
    if (gesto.vista !== vista) { // le vicine si raccolgono alla partenza, e di nuovo se la vista scorre
      gesto.vista = vista;
      gesto.insieme = rettangolo([...sottoMano(gesto.presa, dato).values()]); // alla misura di fuori
      gesto.vicine = [...voci.values()].map((v) => v.s).filter((s) => !scelte.has(s.id) && dentro(s, 0));
    }
    const r = gesto.insieme;
    const c = gesto.libero || !r
      ? { dx: 0, dy: 0, linee: [] }
      : aggancio({ ...r, x: r.x + gesto.dx, y: r.y + gesto.dy }, gesto.vicine, SOGLIA_GUIDA / vista.z);
    gesto.dx += c.dx;
    gesto.dy += c.dy;
    guide.replaceChildren(...c.linee.map((l) => {
      const el = document.createElement("div");
      el.className = "guida";
      Object.assign(el.style, {
        left: `${vista.x + l.x * vista.z}px`, top: `${vista.y + l.y * vista.z}px`,
        width: l.w ? `${l.w * vista.z}px` : "", height: l.h ? `${l.h * vista.z}px` : "",
      });
      return el;
    }));
  }

  /**
   * Quanto conta il bordo su ogni lato: chi prende una stampa già vicina al bordo, o oltre (sotto un pannello),
   * non fa scorrere nulla finché non va più in fuori di così; uscito dal bordo verso l'interno, torna intero.
   */
  function allargaBordi() {
    const [x, y] = relativo(gesto.ultimo);
    const { w, h } = misura();
    gesto.bordi = [x, w - x, y, h - y].map((d, i) => (d >= BORDO ? BORDO : gesto.bordi?.[i] ?? d - SCARTO));
  }

  /** Col puntatore al bordo, o fuori, la vista scorre: a tempo, più svelta più è vicino. */
  function scorri(t, prima) {
    if (!gesto) return;
    const secondi = Math.min(t - prima, 50) / 1000;
    const [x, y] = relativo(gesto.ultimo);
    const { w, h } = misura();
    const quanto = (dalBordo, i) => Math.max(0, Math.min(1, (gesto.bordi[i] - dalBordo) / BORDO));
    const dx = (quanto(x, 0) - quanto(w - x, 1)) * VELOCITA * secondi;
    const dy = (quanto(y, 2) - quanto(h - y, 3)) * VELOCITA * secondi;
    if (dx || dy) muovi(sposta(vista, dx, dy));
    scorrimento = requestAnimationFrame((ora) => scorri(ora, t));
  }

  /** Il gesto è finito: le stampe tornano dove dicono i dati. */
  function fineGesto() {
    if (!gesto) return;
    const { puntatore } = gesto;
    gesto = null;
    cancelAnimationFrame(scorrimento);
    selettore.hidden = bozza.hidden = true;
    guide.replaceChildren();
    delete parete.dataset.misura;
    mondo.querySelector(".riquadro.presa")?.classList.remove("presa");
    anteprima(disposta, false);
    for (const v of voci.values()) metti(v);
    impila();
    posaManiglie();
    if (parete.hasPointerCapture(puntatore)) parete.releasePointerCapture(puntatore);
  }

  /** Esc, ⌘Z o il sistema a metà gesto: tutto com'era, selezione compresa. Falso se non ce n'era uno. */
  function annullaGesto() {
    if (!gesto) return false;
    const { prima, primaRiquadro } = gesto;
    fineGesto();
    scegli(soloPresenti(prima), quadri.has(primaRiquadro) ? primaRiquadro : null);
    return true;
  }

  // Niente preventDefault: il fuoco deve passare a ciò che si preme.
  const riquadroDi = (el) => {
    const r = el.closest(".riquadro, .nome-sopra, .angolo-sopra");
    return r ? Number(r.dataset.id) : null;
  };

  parete.addEventListener("pointerdown", (e) => {
    // ctrl-clic è il clic destro del Mac; il nome e Riordina non spostano il riquadro
    if (e.button !== 0 || e.ctrlKey || gesto || !attiva() || e.target.closest("input, .riordina")) return;
    const angolo = e.target.closest(".maniglia")?.dataset.angolo;
    const larghezza = e.target.closest(".maniglia-r");
    const id = angolo ? [...scelte][0] : idDi(e.target);
    const riquadro = id === null ? riquadroDi(e.target) : null;
    const modificatore = e.metaKey || e.shiftKey;
    let tipo = "sposta";
    if (larghezza) tipo = "larghezza";
    else if (disegno || (e.altKey && id === null && riquadro === null && !angolo)) tipo = "nuovo";
    else if (angolo) tipo = "misura";
    else if (riquadro !== null && e.target.closest("header")) tipo = "testa";
    else if (riquadro !== null && !modificatore) tipo = "fondo";
    else if (id === null) tipo = "rettangolo";
    const punto = { clientX: e.clientX, clientY: e.clientY };
    gesto = {
      tipo, id, angolo, riquadro,
      puntatore: e.pointerId, da: punto, ultimo: punto,
      presa: sotto(punto), modificatore, prima: scelte, primaRiquadro: riquadroScelto, eraScelta: scelte.has(id),
      soloLei: tipo === "sposta" && e.metaKey && !e.shiftKey && !scelte.has(id), // trascinata con ⌘, va da sola
      partito: false, dx: 0, dy: 0, libero: e.metaKey, visti: new Map(),
    };
    if (larghezza) {
      const { q } = quadri.get(riquadro);
      Object.assign(gesto, { w0: q.w, h0: q.h });
    }
    if (tipo === "testa") { // ripreso mentre scivola, si tiene dov'è e non dove sta andando
      const { q, el } = quadri.get(riquadro);
      if (el.classList.contains("scivola")) {
        const m = new DOMMatrix(getComputedStyle(el).transform);
        gesto.presa = { x: gesto.presa.x + q.x - m.e, y: gesto.presa.y + q.y - m.f };
      }
    }
    allargaBordi();
    parete.setPointerCapture(e.pointerId);
    if (tipo === "misura" || tipo === "larghezza") parete.dataset.misura = angolo ?? "se"; // il cursore resta quello
    if (tipo === "testa" || tipo === "fondo" || tipo === "larghezza") scegli(new Set(), riquadro);
    else if (tipo === "nuovo" || (tipo === "rettangolo" && !modificatore)) scegli(new Set());
    else if (tipo === "sposta" && !gesto.eraScelta) scegli(clic(scelte, id, modificatore));
    if (tipo !== "sposta") return;
    for (const qui of scelte) { // chi sta scivolando si riprende da dove si vede
      const v = voci.get(qui);
      if (!v.el.classList.contains("scivola")) continue;
      const m = new DOMMatrix(getComputedStyle(v.el).transform);
      gesto.visti.set(qui, { ...v.s, x: m.e, y: m.f });
    }
  });
  // Premere una maniglia non porta il fuoco alla parete (Tab riparte dalla stampa); il nome però si conferma.
  parete.addEventListener("mousedown", (e) => {
    if (gesto?.tipo !== "misura") return;
    e.preventDefault();
    document.activeElement?.closest("input")?.blur();
  });
  parete.addEventListener("pointermove", (e) => {
    if (e.pointerId !== gesto?.puntatore) return;
    gesto.ultimo = { clientX: e.clientX, clientY: e.clientY };
    gesto.libero = e.metaKey;
    allargaBordi();
    if (!gesto.partito) {
      if (Math.hypot(e.clientX - gesto.da.clientX, e.clientY - gesto.da.clientY) < SOGLIA) return;
      if (gesto.soloLei) scegli(new Set([gesto.id]));
      parti();
      impila();
      posaManiglie();
      scorrimento = requestAnimationFrame((t) => scorri(t, t));
    }
    muovi(vista); // una volta a fotogramma, e carica le foto di chi entra in vista
  });
  parete.addEventListener("pointerup", (e) => {
    if (e.pointerId !== gesto?.puntatore) return;
    gesto.ultimo = { clientX: e.clientX, clientY: e.clientY };
    gesto.libero = e.metaKey;
    disegnaGesto();
    const { tipo, id, riquadro, partito, eraScelta, modificatore, dx, dy, dest, w, h, cambiato, misura: nuova } = gesto;
    if (tipo === "nuovo") {
      const r = partito ? disegnato() : null; // un clic senza trascinare non crea nulla
      fineGesto();
      if (r) creaRiquadro(r, true);
      return;
    }
    const posizioni = tipo === "sposta" && partito && (dx || dy) ? sottoMano(portato(), dato) : null;
    [trascinatoPrima, trascinato] = [trascinato, partito];
    cliccata = tipo === "sposta" && !partito && !modificatore ? { id, x: e.clientX, y: e.clientY, quando: e.timeStamp } : null;
    fineGesto();
    if (tipo === "misura" && nuova) chiediMisura(voci.get(id).s, nuova);
    if (tipo === "testa" && (dx || dy)) suCambia((d) => spostaRiquadro(d, riquadro, dx, dy), { scivola: true });
    if (tipo === "larghezza" && cambiato) suCambia((d) => allarga(d, riquadro, w, h), { scivola: true });
    if (tipo !== "sposta") return;
    if (!partito) {
      if (eraScelta) scegli(clic(scelte, id, modificatore));
    } else if (posizioni) lascia(dest, posizioni, id);
  });

  function lascia(dest, posizioni, id) {
    const ids = new Set(scelte);
    const usciva = [...ids].some((q) => voci.get(q).s.riquadro !== undefined);
    suCambia((d) => rilascia(d, ids, dest, posizioni), { scivola: Boolean(dest) });
    const { s } = voci.get(id), q = quadri.get(s.riquadro)?.q;
    const chi = ids.size === 1 ? scheda(s.foto)?.nome ?? "Foto" : `${ids.size} stampe`;
    if (q) annuncia(`${chi} in ${q.nome}, posto ${s.posto + 1} di ${q.serie.length}`);
    else if (usciva) annuncia(`${chi} fuori dai riquadri`);
  }
  for (const tipo of ["pointercancel", "lostpointercapture"]) {
    parete.addEventListener(tipo, (e) => { if (e.pointerId === gesto?.puntatore) annullaGesto(); });
  }
  parete.addEventListener("click", (e) => {
    const pulsante = e.target.closest(".riordina");
    if (pulsante) return menu.apri(pulsante);
    // VoiceOver «preme» senza puntatore né tasti.
    if (e.detail !== 0) return;
    const id = idDi(e.target), riquadro = riquadroDi(e.target);
    if (id !== null) scegli(clic(scelte, id, e.metaKey || e.shiftKey));
    else if (riquadro !== null) scegli(new Set(), riquadro);
  });
  // Il primo clic di un doppio clic apre il pannello, che può finire sopra la stampa appena cliccata: il
  // secondo non preme nulla, e il doppio clic si ascolta sul documento.
  const stessoPunto = (e) => cliccata !== null && e.timeStamp - cliccata.quando < 1000
    && Math.hypot(e.clientX - cliccata.x, e.clientY - cliccata.y) <= SOGLIA * 2;
  document.addEventListener("click", (e) => {
    if (e.detail === 2 && e.target.closest("#pannello") && stessoPunto(e)) e.stopPropagation(), e.preventDefault();
  }, true);
  // Col puntatore catturato il doppio clic arriva alla tela: si guarda cosa c'è sotto.
  document.addEventListener("dblclick", (e) => {
    // Sulla barra della finestra il doppio clic è del Mac (ingrandisce): qui non apre nulla.
    if (document.querySelector("dialog[open]") || e.target.closest(".toolbar")) return;
    const sopra = document.elementFromPoint(e.clientX, e.clientY);
    const nome = sopra?.closest(".mondo h3");
    if (nome && parete.contains(nome)) return scriviNome(riquadroDi(nome));
    if (disegno || e.metaKey || e.shiftKey || trascinato || trascinatoPrima || !stessoPunto(e)) return;
    if (voci.has(cliccata.id)) suApri(cliccata.id);
  });

  /** ⌘ premuto o lasciato senza muovere il puntatore. */
  function liberaGesto(e) {
    if (e.key !== "Meta" || !gesto) return;
    gesto.libero = e.metaKey;
    muovi(vista);
  }
  addEventListener("keyup", liberaGesto);

  /** Il riquadro di larghezza media al centro della vista: l'alternativa al trascinare. */
  function creaAlCentro() {
    const w = larghezzaPer(3, "medie"), h = altezza(0, 3, "medie");
    const c = nelMondo(vista, misura().w / 2, misura().h / 2);
    creaRiquadro({ x: c.x - w / 2, y: c.y - h / 2, w, h });
  }

  /** Le frecce: in serie una stampa sola cambia posto, le sparse si spostano. */
  function freccia(e) {
    if (!e.repeat) pressione++; // una pressione, anche tenuta, è un passo solo
    const [x, y] = FRECCE[e.key], gruppo = `freccia-${pressione}`;
    const sparse = [...scelte].filter((id) => voci.get(id).s.riquadro === undefined);
    if (scelte.size === 1 && !sparse.length) {
      const id = [...scelte][0];
      suCambia((d) => spostaDi(d, id, x, y), { gruppo });
      const v = voci.get(id), q = quadri.get(v.s.riquadro).q;
      vedi(v.s);
      annuncia(`Riquadro ${q.nome}, foto ${v.s.posto + 1} di ${q.serie.length}`);
    } else if (sparse.length) {
      const passo = e.shiftKey ? 10 : 1;
      suSposta(new Set(sparse), x * passo, y * passo, gruppo);
    }
  }

  /** Gli elementi di Tab: ordineTab, con Riordina (se è acceso) prima delle cose del suo riquadro. */
  function giroTab() {
    const fatti = new Set();
    return ordineTab(disposta).flatMap((o) => {
      const id = o.stampa ? o.stampa.riquadro : o.riquadro.id;
      const el = o.stampa ? voci.get(o.stampa.id).el : quadri.get(id).maniglia;
      if (id === undefined || fatti.has(id)) return [el];
      fatti.add(id);
      const { riordina } = quadri.get(id);
      // Spento, o nascosto perché si è lontani: Tab lo salta.
      return riordina.disabled || !riordina.getClientRects().length ? [el] : [riordina, el];
    });
  }

  /** Le frecce sulla maniglia: ← → un posto per riga in meno o in più, ↑ ↓ una riga. */
  function unPasso(e) {
    if (!e.repeat) pressione++; // una pressione, anche tenuta, è un passo solo
    const id = riquadroDi(e.target), [dx, dy] = FRECCE[e.key];
    const { q, maniglia } = quadri.get(id);
    let w = q.w, h;
    if (dx) {
      w = Math.max(LARGHEZZA_MIN, larghezzaPer(q.col + dx, q.misura));
      if (colonne(w, q.misura) === q.col) return;
    } else {
      h = altezza(Math.floor(righe(q.h, q.misura) + 1e-3) + dy, 1, q.misura);
      // Già sul contenuto, e senza un'altezza scritta da togliere.
      if (Math.max(altezza(q.serie.length, q.col, q.misura), h) === q.h && !altezzaScritta(id)) return;
    }
    suCambia((d) => allarga(d, id, w, h), { gruppo: `maniglia-${pressione}` });
    const dopo = quadri.get(id).q;
    const lato = maniglia.offsetWidth / vista.z; // la maniglia, in punti del mondo
    vedi({ x: dopo.x + dopo.w - lato, y: dopo.y + dopo.h - lato, w: lato, h: lato });
    annuncia(`${q.nome}: ${dx ? perRiga(dopo) : quanteRighe(dopo)}`);
  }

  /** Le frecce sul riquadro scelto: 1 punto, 10 con ⇧; contro un altro si ferma. */
  function muoviRiquadro(e) {
    if (!e.repeat) pressione++;
    const [x, y] = FRECCE[e.key], passo = e.shiftKey ? 10 : 1;
    const q = disposta.riquadri.find((r) => r.id === riquadroScelto);
    const altri = disposta.riquadri.filter((r) => r !== q);
    if (!sovrapposto(q, altri) && sovrapposto({ ...q, x: q.x + x * passo, y: q.y + y * passo }, altri)) return;
    suCambia((d) => spostaRiquadro(d, q.id, x * passo, y * passo), { gruppo: `riquadro-${pressione}` });
  }

  addEventListener("keydown", (e) => {
    // Con una finestra modale aperta (foto grande, conferma) i tasti della parete non valgono.
    if (!parete.clientWidth || e.target.closest(SCRIVE) || document.querySelector("dialog[open]")) return;
    const pulsante = e.target.closest(".riordina");
    if (pulsante && (e.key === "Enter" || e.key === " ")) return; // il pulsante lo preme il browser
    if (pulsante && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      return menu.apri(pulsante);
    }
    const comando = e.metaKey && !e.ctrlKey && !e.altKey;
    if (gesto) { // durante un gesto conta solo Esc (⌘Z lo guarda pareti.js); ⌘Q e gli altri passano
      liberaGesto(e);
      if (e.key === "Escape") {
        annullaGesto();
        modoDisegno(false);
      } else if (!(comando && "a+=-0d".includes(e.key))) return;
      return e.preventDefault();
    }
    const qui = e.target === document.body || parete.contains(e.target);
    if (e.target.matches(".maniglia-r") && FRECCE[e.key] && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      return unPasso(e);
    }
    const semplice = !e.metaKey && !e.ctrlKey && !e.altKey;
    if (semplice && e.key.toLowerCase() === "r" && (qui || e.target.closest("#pannello, #nuovo-riquadro"))) {
      if (!e.repeat) modoDisegno(!disegno);
    } else if (disegno && e.key === "Escape") modoDisegno(false);
    else if (disegno && semplice && e.key === "Enter" && qui) {
      if (!e.repeat) creaAlCentro();
    } else if (!attiva()) return;
    else if (comando && e.key !== "Enter") {
      if (e.key.toLowerCase() === "a" && !e.shiftKey) scegliTutte();
      else if (e.key === "+" || e.key === "=") zoom(1.25);
      else if (e.key === "-") zoom(0.8);
      else if (e.key === "0") tutto();
      else if (e.key.toLowerCase() === "d" && !e.shiftKey) {
        if (!e.repeat && scelte.size) suDuplica(scelte);
      } else return;
    } else if (e.ctrlKey || !(qui || (e.target.closest("#pannello") && ["Backspace", "Delete", "Escape"].includes(e.key)))) return;
    else if (e.key === "Tab") {
      // Solo dalla parete, da una stampa, da Riordina o da una maniglia; oltre l'ultima o prima della prima decide il browser.
      if (e.metaKey || e.altKey || e.target === document.body) return;
      const elementi = giroTab();
      const qua = elementi.indexOf(e.target.closest(".stampa, .riordina, .maniglia-r"));
      const i = qua < 0 ? (e.shiftKey ? -1 : 0) : qua + (e.shiftKey ? -1 : 1);
      if (!elementi[i]) {
        // Nella pagina Riordina e maniglia vengono prima delle stampe, e senza stampe la maniglia
        // del primo riquadro è già passata: il browser ritroverebbe chi ha il tabindex e non si uscirebbe più.
        const f = mondo.querySelector('[tabindex="0"]');
        if (f && f !== e.target) {
          f.tabIndex = -1;
          setTimeout(() => { f.tabIndex = 0; });
        }
        return;
      }
      if (elementi[i].matches(".stampa")) fuoco(idDi(elementi[i]));
      else elementi[i].focus({ preventScroll: true });
    } else if (e.altKey) {
      if (e.metaKey || !FRECCE[e.key] || scelte.size !== 1) return;
      const [x, y] = FRECCE[e.key];
      const { s } = voci.get([...scelte][0]);
      if (s.riquadro !== undefined) {
        if (x) freccia(e); // ← → anche con ⌥; in serie non si ridimensiona
      } else {
        if (!e.repeat) pressione++;
        const nuova = scala(s, proporzioni(s), x > 0 || y < 0 ? PASSO_MISURA : 1 / PASSO_MISURA);
        chiediMisura(s, nuova, `misura-${pressione}`);
      }
    } else if (e.key === "Enter" && e.target.matches(".stampa")) {
      scegli(clic(scelte, idDi(e.target), e.metaKey || e.shiftKey));
    } else if (e.metaKey) return;
    else if (e.key === " ") {
      if (e.target.closest("button")) return; // le stampe non sono pulsanti: su una maniglia Spazio la preme
      const id = idDi(e.target) ?? primaScelta();
      if (!e.repeat) id === undefined ? suSfoglia(riquadroScelto) : suApri(id);
    } else if (!scelte.size && riquadroScelto === null) return;
    else if (e.key === "Escape") scegli(new Set());
    else if (e.key === "Backspace" || e.key === "Delete") {
      if (e.repeat) return e.preventDefault();
      if (scelte.size) suTogli(scelte);
      else elimina();
    } else if (FRECCE[e.key] && scelte.size) freccia(e);
    else if (FRECCE[e.key] && riquadroScelto !== null) muoviRiquadro(e);
    else return;
    e.preventDefault();
  });
  new ResizeObserver(() => muovi(vista)).observe(parete);

  return {
    aggiorna,
    annullaGesto,
    scegliTutte,
    primaScelta,
    zoom,
    tutto,
    elimina,
    scegli: (ids, riquadro) => scegli(soloPresenti(ids), riquadro),
    /** Il pulsante «Nuovo riquadro»: come R. */
    nuovoRiquadro() {
      modoDisegno(!disegno);
      parete.focus(); // così Invio lo crea al centro
    },
    /** La stampa diventa la scelta, ha il fuoco e va in vista. */
    mostraStampa(id) {
      if (!voci.has(id)) return;
      scegli(new Set([id]));
      fuoco(id);
    },
    /** Un'altra parete: via ciò che c'era, e tutto il suo in vista. */
    mostra(nuovi) {
      fineGesto();
      modoDisegno(false);
      voci.clear();
      daDipingere.clear();
      quadri.clear();
      fermata = null;
      nomi.replaceChildren();
      mondo.replaceChildren(nomi);
      stampe = [];
      scegli(new Set());
      vista = { x: MARGINE, y: MARGINE, z: 1 };
      mondo.style.setProperty("--z", 1);
      parete.style.backgroundPosition = parete.style.backgroundSize = "";
      parete.classList.remove("lontano", "nomi-sopra", "trascinando");
      aggiorna(nuovi);
      tutto();
    },
    /** Le schede sono cambiate: nomi e indirizzi. */
    rinfresca() {
      for (const v of voci.values()) nomina(v);
      muovi(vista);
    },
    /** Il punto del mondo sotto il puntatore, tenuto dentro la parete. */
    punto(clientX, clientY) {
      const r = libera();
      const fra = (v, spazio) => Math.max(MARGINE, Math.min(v, spazio - MARGINE));
      return nelMondo(vista, fra(clientX - r.left, r.width), fra(clientY - r.top, r.height));
    },
    /** Il riquadro e il posto sotto un punto della finestra, per le foto lasciate dal Finder, o null. */
    sottoPunto(clientX, clientY) {
      const chiunque = { s: { w: 152, h: 108 }, fx: 0.5, fy: 0.5 }; // conta solo il puntatore
      return destinazione(disposta.riquadri, new Set(), chiunque, sotto({ clientX, clientY }));
    },
    /** Porta `origine` in alto a sinistra. */
    vai(origine) {
      muovi({ z: vista.z, x: MARGINE - origine.x * vista.z, y: MARGINE - origine.y * vista.z });
    },
    /** Porta la vista su una stampa e la segna, fino al prossimo clic o tasto. */
    segnala({ id }) { // per id: l'oggetto può essere di prima di un annulla
      const v = voci.get(id);
      if (!v) return;
      centra(v.s, vista.z < 0.5 ? 1 : vista.z);
      smetti();
      v.el.classList.add("segnalata");
    },
    trascina: (si) => parete.classList.toggle("trascinando", si),
  };
}
