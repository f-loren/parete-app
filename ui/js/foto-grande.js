// La foto grande (SPEC §4 e §17): un <dialog> modale sopra la parete. Si sfoglia la
// serie o tutta la parete, e si ingrandisce fino alla piena risoluzione. I nomi entrano solo come testo.
import { dettagli, indirizzo } from "./ponte.js";
import { formatoFoto, numero, scattata } from "./elenco.js";
import { inParete, vicine } from "./riquadri.js";
import { adatta, sposta, trattieni, zoomIntorno } from "./vista.js";
import { creaStriscia } from "./striscia.js";

const ATTESA = 150; // ms fermi su una foto prima di chiederne la grande: scorrendo non se ne preparano cento
const SOSTA = 400; // ms sulla foto prima di chiedere quella intera, che costa molto di più
const LATO_GRANDE = 2048; // come TagliaGrande in motore/coda.go
const MASSIMO = 4; // 400% dei punti dello schermo
const TETTO = 2 ** 26; // punti dello schermo: un'immagine stesa oltre, WebKit la schiaccia
const SOGLIA = 3; // punti di schermo prima che una pressione diventi un trascinamento
const PASSO = 0.1; // ⇧+freccia: un decimo del palco
const CODA = 8; // caratteri in fondo al nome che il titolo non taglia mai
const FRECCE = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const RIDOTTA = "Originale non leggibile: si vede la copia ridotta";

/**
 * `disposta()` è la parete come si vede (riquadri.js); `scheda(foto)` come in tela.js; `suChiusa(id)`
 * riceve la stampa mostrata per ultima; `manca(foto)` dice se l'originale non si trova,
 * `suDati(finestra, stampa, scheda)` scrive etichetta e parole.
 */
export function creaFotoGrande(finestra, { disposta, scheda, suChiusa, manca = () => false, suDati = () => {} }) {
  const $ = (quale) => finestra.querySelector(quale);
  const avviso = $(".avviso"), prima = $("[data-prima]"), dopo = $("[data-dopo]");
  const riga = avviso.querySelector("span"), illeggibile = riga.textContent;
  const palco = $(".palco"), cento = $("[data-cento]"), percento = $("[data-percento]"), attendo = $(".attesa");
  const ambiti = $(".ambito");
  const striscia = creaStriscia($(".striscia"), { scheda, suScelta: (nuovo) => { if (nuovo !== id) mostra(nuovo); } });
  let id = null, turno = 0, attesa, sosta;
  let ambito = "serie", ordine = [], riquadri = [];
  let disegnata; // nome e chiave della foto a video
  let img = null, dati = null; // l'immagine nel palco e la scheda della sua foto
  // La copia intera non sta nella pagina: WebKit la schiaccerebbe (TETTO). Se ne disegna solo il ritaglio che
  // si vede, in una tela grande quanto il palco, sopra la grande; oltre il tetto si fa lo stesso con la ridotta.
  let intera = null;
  const tela = document.createElement("canvas"), penna = tela.getContext("2d");
  tela.setAttribute("aria-hidden", "true"); // la descrive l'immagine che ha sotto
  const inArrivo = new Set(); // le copie chieste per la foto a video
  let foto = null; // {w, h} dell'originale: la vista è in questi punti
  let vista = { x: 0, y: 0, z: 1 }, ingrandita = false;
  let livello = 0, chiesta = false, arrivo = 0; // 0 miniatura, 1 grande, 2 intera
  let presa = null, mosso = false, mossoPrima = false, pizzico = null;
  const firma = (f) => `${f?.nome}\n${f?.chiave}\n${manca(f?.id)}`;

  function dato(nome, valore) {
    const dd = $(`[data-dato="${nome}"]`);
    dd.textContent = valore ?? "";
    dd.parentElement.hidden = !valore; // ciò che non si sa non ha una riga
  }

  // ---------- la vista ----------

  const spazio = () => ({ w: palco.clientWidth, h: palco.clientHeight });
  const relativo = (e) => {
    const r = palco.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  /** Tutta nel palco, senza superare il 100% (un punto della foto per uno dello schermo). */
  const tutta = () => adatta({ x: 0, y: 0, ...foto }, spazio(), 0, 1 / devicePixelRatio, 0);
  const alCento = () => Math.abs(vista.z * devicePixelRatio - 1) < 0.001;

  function impagina() {
    const p = spazio();
    if (!img || !foto || !p.w || !p.h) return;
    const adattata = tutta();
    if (!ingrandita || vista.z <= adattata.z) {
      ingrandita = false;
      vista = adattata;
    } else vista = trattieni(vista, foto, p);
    const intero = (v) => Math.round(v * devicePixelRatio) / devicePixelRatio; // al 100% niente ricampionamento
    Object.assign(img.style, {
      left: `${intero(vista.x)}px`, top: `${intero(vista.y)}px`,
      width: `${foto.w * vista.z}px`, height: `${foto.h * vista.z}px`,
    });
    ritaglia(p);
    percento.textContent = `${Math.round(vista.z * devicePixelRatio * 100)}%`;
    cento.setAttribute("aria-pressed", alCento());
    palco.classList.toggle("si-muove", foto.w * vista.z > p.w + 0.5 || foto.h * vista.z > p.h + 0.5);
    forseIntera();
  }

  /** Il pezzo della copia migliore che sta nel palco `p`, punto per punto dello schermo. */
  function ritaglia(p) {
    const d = devicePixelRatio, largo = foto.w * vista.z * d, alto = foto.h * vista.z * d;
    const copia = intera ?? (largo * alto > TETTO && img.naturalWidth ? img : null);
    if (!copia) return tela.remove();
    if (!tela.isConnected) palco.append(tela);
    const w = Math.round(p.w * d), h = Math.round(p.h * d);
    if (tela.width !== w || tela.height !== h) Object.assign(tela, { width: w, height: h });
    else penna.clearRect(0, 0, w, h);
    const x = Math.round(vista.x * d), y = Math.round(vista.y * d); // come l'immagine sotto
    const da = Math.max(0, x), su = Math.max(0, y);
    const lw = Math.min(w, x + largo) - da, lh = Math.min(h, y + alto) - su;
    const kx = copia.naturalWidth / largo, ky = copia.naturalHeight / alto;
    penna.imageSmoothingQuality = "high";
    penna.drawImage(copia, (da - x) * kx, (su - y) * ky, lw * kx, lh * ky, da, su, lw, lh);
  }

  /** Allo zoom `z` tenendo fermo il punto (sx, sy) del palco; sotto l'adattata torna adattata. */
  function portaA(z, sx = spazio().w / 2, sy = spazio().h / 2) {
    if (!img || !foto) return;
    const nuovo = Math.min(z, MASSIMO / devicePixelRatio);
    ingrandita = nuovo > tutta().z * 1.001;
    if (ingrandita) vista = zoomIntorno(vista, nuovo / vista.z, sx, sy);
    impagina();
  }
  /** Fra adattata e 100%. */
  const alterna = (sx, sy) => portaA(alCento() ? 0 : 1 / devicePixelRatio, sx, sy);
  function muovi(dx, dy) {
    vista = sposta(vista, dx, dy);
    impagina(); // adattata torna al centro
  }
  /** ⌘+, ⌘− e ⌘0, dal menu o da tastiera. */
  function comando(nome) {
    if (nome === "ingrandisci") portaA(vista.z * 1.25);
    else if (nome === "riduci") portaA(vista.z * 0.8);
    else if (nome === "vista") portaA(0);
  }

  // ---------- le copie ----------

  function immagine() {
    const i = new Image();
    i.draggable = false;
    i.addEventListener("error", () => i.removeAttribute("src")); // niente icona rotta
    return i;
  }

  /** `nuova` nel palco; senza le misure nella scheda valgono quelle dell'immagine. */
  function metti(nuova) {
    nuova.alt = dati?.nome || "Foto";
    nuova.style.cssText = img?.style.cssText ?? "";
    if (img) img.replaceWith(nuova);
    else palco.append(nuova);
    img = nuova;
    if (!(dati?.w && dati?.h) && nuova.naturalWidth) foto = { w: nuova.naturalWidth, h: nuova.naturalHeight };
    impagina();
  }

  /** Lasciata la foto, le sue copie si abbandonano: ciò che non è arrivato non si decodifica. */
  function abbandona() {
    for (const i of inArrivo) i.removeAttribute("src");
    inArrivo.clear();
    intera = null;
    tela.remove();
    tela.width = 0; // la memoria della tela si lascia subito
  }

  /** Prepara la copia a parte e la mette al posto di quella a video solo quando è pronta: niente lampi. */
  function carica(taglia, grado, no) {
    const mio = turno, nuova = immagine();
    const pronta = () => {
      if (mio !== turno || grado <= livello) return;
      livello = grado;
      if (grado === 2) {
        attendo.textContent = "";
        intera = nuova;
        return impagina();
      }
      metti(nuova);
      anticipa();
    };
    // L'intera che non si decodifica (troppo grande per la memoria) è persa; la grande si mostra lo stesso.
    const rifiutata = () => { if (mio === turno) (grado === 2 ? no : pronta)(); };
    nuova.onload = () => { if (mio === turno) nuova.decode().then(pronta, rifiutata); };
    nuova.onerror = () => { if (mio === turno) no(); };
    inArrivo.add(nuova);
    nuova.src = indirizzo(dati, taglia);
  }

  /** La copia intera si chiede quando lo schermo mostra più punti di quella grande, dopo una sosta. */
  function forseIntera() {
    clearTimeout(sosta);
    const lato = Math.max(foto.w, foto.h);
    if (livello !== 1 || chiesta || lato <= LATO_GRANDE || lato * vista.z * devicePixelRatio <= LATO_GRANDE) return;
    sosta = setTimeout(() => {
      chiesta = true;
      attendo.textContent = "Piena risoluzione…";
      carica("intera", 2, () => {
        attendo.textContent = "";
        riga.textContent = RIDOTTA;
        avviso.hidden = false;
      });
    }, Math.max(0, arrivo + SOSTA - performance.now()));
  }

  /** Le grandi delle vicine, pronte prima che servano. */
  function anticipa() {
    const i = ordine.findIndex((s) => s.id === id);
    for (const s of [ordine[i + 1], ordine[i - 1]]) {
      const f = s && scheda(s.foto);
      if (f && !manca(s.foto)) immagine().src = indirizzo(f, "grande");
    }
  }

  // ---------- quale foto ----------

  /** L'ordine dell'ambito e la striscia: cambiano con l'ambito o con i dati, non a ogni freccia. */
  function riordina(intorno) {
    const d = disposta();
    ordine = ambito === "parete" ? inParete(d) : vicine(d, intorno);
    riquadri = d.riquadri;
    striscia.disegna(ordine, riquadri, ambito === "parete");
  }

  /** Il posto e i pulsanti: cambiano anche quando entrano foto, senza rifare l'immagine. Rende ciò che si dice. */
  function posiziona(i) {
    const s = ordine[i], q = riquadri.find((r) => r.id === s.riquadro);
    const posto = `${numero.format(i + 1)} di ${numero.format(ordine.length)}`;
    let dove = q?.nome ?? "Fuori dai riquadri";
    if (q && ambito === "parete") dove += `, foto ${numero.format(s.posto + 1)} di ${numero.format(q.serie.length)}`;
    $(".pos").textContent = posto;
    $(".dove").textContent = $(".dove").title = dove;
    $("input[value=serie] + span").textContent = q ? "Serie" : "Sparse";
    // Un pulsante che si spegne perde il fuoco, e i tasti non arriverebbero più alla finestra.
    for (const [b, spento] of [[prima, i === 0], [dopo, i === ordine.length - 1]]) {
      if (spento && document.activeElement === b) finestra.focus();
      b.disabled = spento;
    }
    striscia.segna(s.id);
    return `foto ${posto}, ${dove}`;
  }

  const annuncia = (cosa) => { $("[data-annuncio]").textContent = `${dati?.nome || "Foto"}, ${cosa}`; };

  function mostra(nuovo) {
    const i = ordine.findIndex((s) => s.id === nuovo);
    if (i < 0) return;
    id = nuovo;
    const mio = ++turno;
    dati = scheda(ordine[i].foto);
    disegnata = firma(dati);
    const nome = dati?.nome || "Foto";
    const taglio = nome.length > CODA ? nome.length - CODA : nome.length;
    $(".stem").textContent = nome.slice(0, taglio);
    $(".end").textContent = nome.slice(taglio);
    $("h1").title = nome;
    annuncia(posiziona(i));

    for (const n of ["cartella", "formato", "scatto", "camera"]) dato(n, "");
    dato("nome", nome);
    suDati(finestra, ordine[i], dati);
    dettagli(ordine[i].foto).then((d) => {
      if (mio !== turno || !d) return;
      dato("cartella", d.cartella);
      dato("formato", formatoFoto(d));
      dato("scatto", scattata(d.scatto));
      dato("camera", d.camera);
    }).catch(() => {}); // restano la foto e il nome

    // Subito la miniatura, poi la grande; se la grande non si può fare resta la miniatura.
    clearTimeout(attesa);
    clearTimeout(sosta);
    abbandona();
    const via = manca(ordine[i].foto);
    riga.textContent = via ? "Originale non trovato: si vede la miniatura" : illeggibile;
    avviso.hidden = !via;
    attendo.textContent = "";
    livello = 0;
    chiesta = ingrandita = false;
    arrivo = performance.now();
    foto = dati?.w && dati?.h ? { w: dati.w, h: dati.h } : null;
    // Un elemento nuovo: mai la foto di prima sotto il titolo nuovo, e quella intera si lascia andare.
    const piccola = immagine();
    metti(piccola);
    if (!dati) return;
    piccola.addEventListener("load", () => { if (img === piccola) metti(piccola); });
    piccola.src = indirizzo(dati, "miniatura");
    if (via) return; // la grande non si può fare
    attesa = setTimeout(() => carica("grande", 1, () => { avviso.hidden = false; }), ATTESA);
  }

  /** La vicina nell'ambito; ai due capi non si gira. */
  function vai(passo) {
    const vicina = ordine[ordine.findIndex((s) => s.id === id) + passo];
    if (vicina) mostra(vicina.id);
  }

  // ---------- comandi ----------

  $("[data-chiudi]").addEventListener("click", () => finestra.close());
  prima.addEventListener("click", () => vai(-1));
  dopo.addEventListener("click", () => vai(1));
  cento.addEventListener("click", () => alterna());
  ambiti.addEventListener("change", (e) => {
    ambito = e.target.value;
    riordina(id);
    annuncia(posiziona(ordine.findIndex((s) => s.id === id)));
  });
  // Scelto col puntatore, le frecce tornano alle foto e non ai pallini.
  ambiti.addEventListener("click", (e) => { if (e.detail) finestra.focus(); });
  finestra.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.altKey) return;
    if (e.metaKey) {
      const nome = { "+": "ingrandisci", "=": "ingrandisci", "-": "riduci", 0: "vista" }[e.key];
      if (!nome) return;
      comando(nome);
    } else if (e.key === "Escape") {
      if (!e.repeat) finestra.close();
    } else if (e.target.matches("input") && (e.key === " " || FRECCE[e.key])) return; // sui pallini dell'ambito sono loro
    else if (e.key === " " && !e.target.closest("button")) { // Spazio su un pulsante lo preme, come ovunque
      if (!e.repeat) finestra.close();
    } else if (e.key.toLowerCase() === "z") {
      if (!e.repeat) alterna();
    } else if (FRECCE[e.key] && e.shiftKey) {
      const [x, y] = FRECCE[e.key], { w, h } = spazio();
      muovi(-x * w * PASSO, -y * h * PASSO);
    } else if (e.key === "ArrowLeft") vai(-1);
    else if (e.key === "ArrowRight") vai(1);
    else return;
    e.preventDefault();
  });

  // Il pizzico arriva come `wheel` con ctrlKey (Chromium) o come gesture* (WebKit), come sulla parete.
  palco.addEventListener("wheel", (e) => {
    e.preventDefault();
    const riga = e.deltaMode === 1 ? 16 : 1;
    if (e.ctrlKey || e.metaKey) portaA(vista.z * Math.exp(-e.deltaY * riga * 0.01), ...relativo(e));
    else muovi(-e.deltaX * riga, -e.deltaY * riga);
  }, { passive: false });
  for (const tipo of ["gesturestart", "gesturechange", "gestureend"]) {
    addEventListener(tipo, (e) => {
      e.preventDefault(); // la pagina non si ingrandisce mai
      if (tipo === "gesturestart" && finestra.open) pizzico = vista.z;
      else if (tipo === "gesturechange" && pizzico && finestra.open) portaA(pizzico * e.scale, ...relativo(e));
      else pizzico = null;
    }, { passive: false });
  }
  palco.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || e.ctrlKey) return;
    [mossoPrima, mosso] = [mosso, false];
    if (!palco.classList.contains("si-muove")) return;
    presa = { puntatore: e.pointerId, x: e.clientX, y: e.clientY, daX: e.clientX, daY: e.clientY };
    palco.setPointerCapture(e.pointerId);
    palco.classList.add("presa");
  });
  palco.addEventListener("pointermove", (e) => {
    if (e.pointerId !== presa?.puntatore) return;
    mosso ||= Math.hypot(e.clientX - presa.daX, e.clientY - presa.daY) >= SOGLIA;
    muovi(e.clientX - presa.x, e.clientY - presa.y);
    presa.x = e.clientX;
    presa.y = e.clientY;
  });
  for (const tipo of ["pointerup", "pointercancel", "lostpointercapture"]) {
    palco.addEventListener(tipo, () => {
      presa = null;
      palco.classList.remove("presa");
    });
  }
  palco.addEventListener("dblclick", (e) => {
    if (mosso || mossoPrima || !img || !foto) return;
    const [x, y] = relativo(e);
    const sulla = x >= vista.x && x <= vista.x + foto.w * vista.z && y >= vista.y && y <= vista.y + foto.h * vista.z;
    if (sulla) alterna(x, y);
  });
  new ResizeObserver(() => {
    impagina();
    striscia.centra();
  }).observe(palco);
  // La finestra su un altro schermo: cambiano i pixel per punto, e il 100% resta 100%.
  let densita = devicePixelRatio;
  (function schermo() {
    matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener("change", () => {
      const eraAlCento = ingrandita && Math.abs(vista.z * densita - 1) < 0.001;
      densita = devicePixelRatio;
      if (eraAlCento) portaA(1 / densita);
      else impagina();
      schermo();
    }, { once: true });
  })();

  finestra.addEventListener("close", () => {
    clearTimeout(attesa);
    clearTimeout(sosta);
    turno++;
    abbandona();
    img?.remove();
    img = foto = presa = pizzico = null;
    striscia.svuota();
    if (id !== null) suChiusa(id);
  });

  return {
    get aperta() {
      return finestra.open;
    },
    comando,
    /** Le miniature rimaste vuote: l'app risponde vuoto a chi chiede mentre le prepara. */
    ritenta() {
      if (finestra.open) striscia.ritenta();
    },
    /** Sulla stampa `nuovo`, sfogliando la sua serie (o le sparse) oppure, con «parete», tutta la parete. */
    apri(nuovo, quale = "serie") {
      ambito = quale;
      $(`input[value="${quale}"]`).checked = true;
      finestra.showModal(); // prima: palco e striscia hanno una misura solo a finestra aperta
      finestra.focus();
      riordina(nuovo);
      mostra(nuovo);
    },
    /** La chiude l'app (uscita, foto in arrivo, altra parete): il fuoco non va a nessuna stampa. */
    chiudi() {
      if (!finestra.open) return;
      id = null; // l'evento close arriva dopo, forse con un'altra parete già sotto
      finestra.close();
    },
    /** Schede o stampe cambiate: l'immagine si rifà solo se sono cambiati nome o copia di quella a video. */
    rinfresca() {
      if (!finestra.open) return;
      riordina(id);
      const i = ordine.findIndex((s) => s.id === id);
      if (i < 0) return;
      const f = scheda(ordine[i].foto);
      if (firma(f) !== disegnata) mostra(id);
      else {
        posiziona(i);
        suDati(finestra, ordine[i], f);
      }
      striscia.ritenta();
    },
  };
}
