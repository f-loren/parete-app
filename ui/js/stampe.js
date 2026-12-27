// La geometria delle stampe e ciò che un rilascio porta sulla parete. Nessun DOM: si prova con
// `node --test`. Misure di DESIGN.md: foto 132×88 in una cornice bianca di 5 (stampa media 142×98),
// spazi 24 e 30.
/** La cornice bianca della stampa: --spazio-stretto nel CSS. */
export const CORNICE = 5;
const FOTO_W = 132, FOTO_H = 88, SPAZIO_X = 24, SPAZIO_Y = 30;
const STAMPA_W = FOTO_W + 2 * CORNICE, STAMPA_H = FOTO_H + 2 * CORNICE;
const CELLA_W = STAMPA_W + SPAZIO_X, CELLA_H = STAMPA_H + SPAZIO_Y;

export const LATO_MIN = 60, LATO_MAX = 1000; // lato lungo di una stampa ridimensionata, nel mondo
const cento = (v) => Math.round(v * 100) / 100 + 0; // + 0: mai «-0»
const inclinazione = (caso) => cento(caso() * 6 - 3); // fra −3° e +3°, fissata quando la stampa nasce
/** Anche gli id rimasti in una serie senza più la stampa: riusarli la farebbe entrare nel riquadro. */
export const ultimoId = (stampe, riquadri = []) =>
  [...stampe.map((s) => s.id), ...riquadri.flatMap((q) => (Array.isArray(q?.serie) ? q.serie : []))]
    .reduce((massimo, id) => (Number.isInteger(id) && id > massimo ? id : massimo), 0);

/** La cornice di una foto w×h: intera dentro 132×88, senza ritagli (SPEC 37). */
export function misure(w, h) {
  const s = Math.min(FOTO_W / w, FOTO_H / h);
  return { w: Math.round(w * s) + 2 * CORNICE, h: Math.round(h * s) + 2 * CORNICE };
}

/** Quante colonne per `totale` foto: la griglia viene un po' più larga che alta. */
export const colonne = (totale) => Math.max(1, Math.ceil(Math.sqrt(totale * 1.5)));

/** Dove sta la stampa numero `indice`: centrata nella sua cella, la prima cella in `origine`. */
function posto(origine, indice, n, { w, h }) {
  return {
    x: Math.round(origine.x + (indice % n) * CELLA_W + (STAMPA_W - w) / 2),
    y: Math.round(origine.y + Math.floor(indice / n) * CELLA_H + (STAMPA_H - h) / 2),
  };
}

const finito = (r) => [r.x, r.y, r.w, r.h].every(Number.isFinite);

/** Una stampa che si può disegnare: alla miniatura dell'elenco basta questo. */
export const disegnabile = (s) => Number.isInteger(s.foto) && finito(s);

/** Una stampa della parete: sulla tela si sceglie e si sposta, quindi le serve anche il suo id. */
export const valida = (s) => disegnabile(s) && Number.isInteger(s.id);

/** Il rettangolo che contiene tutti quelli dati (stampe e riquadri), o null. */
export function rettangolo(stampe) {
  let x = Infinity, y = Infinity, destra = -Infinity, basso = -Infinity;
  for (const s of stampe) {
    if (!finito(s)) continue;
    x = Math.min(x, s.x);
    y = Math.min(y, s.y);
    destra = Math.max(destra, s.x + s.w);
    basso = Math.max(basso, s.y + s.h);
  }
  return x < destra ? { x, y, w: destra - x, h: basso - y } : null;
}

/** Dove comincia la griglia di «Aggiungi foto…»: sotto ciò che c'è già. */
export function sotto(stampe) {
  const r = rettangolo(stampe);
  return r ? { x: r.x, y: r.y + r.h + SPAZIO_Y } : { x: 0, y: 0 };
}

/**
 * Mette sulla parete del giro le foto arrivate e restituisce le stampe nuove. Una foto che c'è già
 * non si aggiunge: si conta, e la prima si ricorda per mostrarla. Cambia `giro` e `giro.dati`.
 */
export function accogli(giro, foto, caso = Math.random) {
  const { stampe } = giro.dati;
  const gia = new Map(stampe.filter(valida).map((s) => [s.foto, s]));
  let id = ultimoId(stampe, giro.dati.riquadri);
  const nuove = [];
  for (const f of foto) {
    if (gia.has(f.id)) {
      giro.presenti++;
      giro.prima ??= gia.get(f.id);
      continue;
    }
    const m = misure(f.w, f.h);
    const s = { id: ++id, foto: f.id, ...posto(giro.origine, giro.indice++, giro.colonne, m), ...m, angolo: inclinazione(caso) };
    gia.set(f.id, s);
    nuove.push(s);
  }
  stampe.push(...nuove);
  giro.aggiunte += nuove.length;
  return nuove;
}

/**
 * La stampa di una foto larga `larga` con proporzioni `r`: la cornice resta di 5, il lato lungo fra i limiti.
 */
function conFoto(larga, r) {
  const limite = (lato) => (lato - 2 * CORNICE) * Math.min(1, r);
  const w = Math.min(limite(LATO_MAX), Math.max(limite(LATO_MIN), larga));
  return { w: cento(w + 2 * CORNICE), h: cento(w / r + 2 * CORNICE) };
}

/**
 * La stampa `s` tirata per l'angolo "no", "ne", "so" o "se" di (dx, dy): proporzioni `r` della foto
 * (larghezza su altezza) e angolo opposto fermo. Rende {x, y, w, h}.
 */
export function ridimensiona(s, r, angolo, dx, dy) {
  const ovest = angolo.includes("o"), nord = angolo.includes("n");
  const w = s.w + (ovest ? -dx : dx) - 2 * CORNICE, h = s.h + (nord ? -dy : dy) - 2 * CORNICE;
  // La misura con le proporzioni giuste più vicina all'angolo voluto.
  const m = conFoto((w + h / r) / (1 + 1 / (r * r)), r);
  return { x: cento(ovest ? s.x + s.w - m.w : s.x), y: cento(nord ? s.y + s.h - m.h : s.y), ...m };
}

/** La stampa `s` ingrandita o ridotta di `fattore`, col centro fermo: è la misura da tastiera. */
export function scala(s, r, fattore) {
  const m = conFoto((s.w - 2 * CORNICE) * fattore, r);
  return { x: cento(s.x + (s.w - m.w) / 2), y: cento(s.y + (s.h - m.h) / 2), ...m };
}

/**
 * Le copie delle stampe `ids` (Duplica): id nuovi, stessa foto e misura, a destra dell'insieme.
 * Non cambia `stampe`.
 */
export function duplicate(stampe, ids, caso = Math.random) {
  const originali = stampe.filter((s) => ids.has(s.id));
  const r = rettangolo(originali);
  let id = ultimoId(stampe);
  return originali.map((s) => ({ ...s, id: ++id, x: cento(s.x + r.w + SPAZIO_X), angolo: inclinazione(caso) }));
}

const numero = new Intl.NumberFormat("it");
const elenca = (nomi) =>
  nomi.length > 5 ? `${nomi.slice(0, 5).join(", ")} e altri ${numero.format(nomi.length - 5)}` : nomi.join(", ");

/** L'avviso di fine rilascio. */
export function testoEsito({ aggiunte, presenti }, { saltati, illeggibili, negate, errore }) {
  const frasi = [];
  if (aggiunte) frasi.push(aggiunte === 1 ? "1 foto aggiunta." : `${numero.format(aggiunte)} foto aggiunte.`);
  if (presenti) frasi.push(presenti === 1 ? "1 foto era già sulla parete." : `${numero.format(presenti)} foto erano già sulla parete.`);
  if (saltati) frasi.push(`${saltati === 1 ? "1 file saltato" : `${numero.format(saltati)} file saltati`}: Parete legge JPEG, TIFF e HEIC.`);
  if (illeggibili.length) frasi.push(`${illeggibili.length === 1 ? "Non si legge" : "Non si leggono"}: ${elenca(illeggibili)}.`);
  if (negate.length) {
    frasi.push(`Senza permesso di lettura: ${elenca(negate.map((n) => `«${n}»`))}. Consenti l'accesso in Impostazioni di Sistema › Privacy e sicurezza › File e cartelle.`);
  }
  if (errore) frasi.push(`Il resto non è entrato: ${errore}`);
  return frasi.join(" ") || "Nessuna foto trovata.";
}
