// L'ordine di lettura delle stampe fuori dai riquadri (SPEC §4), i posti fissi dentro i riquadri
// (decisioni 32-33), Riordina (34) e lo spazio intorno (38). Nessun DOM: si prova con `node --test`.

/**
 * `stampe`: [{cx, cy, h, n}] con il centro della cornice, la sua altezza e n = ordine di arrivo.
 * Le stesse, per righe dall'alto (centri a meno di metà altezza) e poi da sinistra; a pari merito n minore.
 */
export function ordina(stampe) {
  if (!stampe.length) return [];
  const h = stampe.reduce((s, p) => s + p.h, 0) / stampe.length;
  const righe = [];
  for (const p of [...stampe].sort((a, b) => a.cy - b.cy || a.n - b.n)) {
    const riga = righe[righe.length - 1];
    if (riga && Math.abs(p.cy - riga.somma / riga.stampe.length) < h / 2) {
      riga.stampe.push(p);
      riga.somma += p.cy;
    } else righe.push({ stampe: [p], somma: p.cy });
  }
  return righe.flatMap((r) => r.stampe.sort((a, b) => a.cx - b.cx || a.n - b.n));
}

/** Le stampe della parete {id, x, y, w, h} in ordine di lettura: l'id cresce con l'arrivo. */
export const lettura = (stampe) =>
  ordina(stampe.map((s) => ({ s, cx: s.x + s.w / 2, cy: s.y + s.h / 2, h: s.h, n: s.id }))).map((p) => p.s);

// Posti fissi, in punti del mondo. w, h: cornice a misura media; gx, gy: spazio fra i posti; lato:
// margine ai lati; testa: dal bordo alto al primo posto; fondo: sotto l'ultima riga.
export const POSTO = { w: 142, h: 98, gx: 24, gy: 30, lato: 22, testa: 52, fondo: 26 };
export const MISURE = { piccole: 0.75, medie: 1, grandi: 1.3 };
/** Sotto, l'intestazione (colore, nome, foto e Riordina) non sta su una riga. */
export const LARGHEZZA_MIN = 330;
const passoX = (m) => POSTO.w * MISURE[m] + POSTO.gx;
const passoY = (m) => POSTO.h * MISURE[m] + POSTO.gy;

/** Quante colonne di posti stanno in un riquadro largo così (almeno una). */
export const colonne = (larghezza, misura) => Math.max(1, Math.floor((larghezza - 2 * POSTO.lato + POSTO.gx) / passoX(misura)));
/** La larghezza minima di un riquadro di `col` colonne. */
export const larghezzaPer = (col, misura) => 2 * POSTO.lato + col * passoX(misura) - POSTO.gx;
/** L'angolo in alto a sinistra del posto `i` (da 0), dentro il riquadro. */
export const xyPosto = (i, col, misura) => ({ x: POSTO.lato + (i % col) * passoX(misura), y: POSTO.testa + Math.floor(i / col) * passoY(misura) });
/** L'altezza con `n` stampe: segue le righe (vuoto è alto una riga). */
export const altezza = (n, col, misura) => POSTO.testa + Math.max(1, Math.ceil(n / col)) * passoY(misura) - POSTO.gy + POSTO.fondo;
/** Quante righe di posti stanno in un riquadro alto così, decimali compresi. */
export const righe = (h, misura) => (h - POSTO.testa - POSTO.fondo + POSTO.gy) / passoY(misura);

/** Il posto sotto il punto (x, y) del riquadro; mai oltre `n`: niente buchi. */
export function posto(x, y, col, misura, n) {
  const c = Math.min(col - 1, Math.max(0, Math.floor((x - POSTO.lato + POSTO.gx / 2) / passoX(misura))));
  const r = Math.max(0, Math.floor((y - POSTO.testa + POSTO.gy / 2) / passoY(misura)));
  return Math.min(r * col + c, n);
}

/** Le uscite: le seguenti scalano di posto. */
export const togli = (serie, via) => serie.filter((f) => !via.includes(f));

/** Mette `nuove` (anche già nella serie) al posto `i`, le altre si spostano. */
export function sposta(serie, nuove, i) {
  const resto = togli(serie, nuove);
  const k = Math.max(0, Math.min(i, resto.length));
  return [...resto.slice(0, k), ...nuove, ...resto.slice(k)];
}

const COLLAZIONE = new Intl.Collator("it", { numeric: true });

/**
 * `serie`: [{nome, scatto}]. Una copia per «data» (scatto ISO, coi sottosecondi: si confronta com'è)
 * o per «nome» (9 prima di 10). Chi non ha il dato va in fondo; a pari merito resta l'ordine di prima.
 */
export function riordina(serie, modo) {
  const campo = modo === "data" ? "scatto" : "nome";
  const confronta = modo === "data" ? (a, b) => (a < b ? -1 : a > b ? 1 : 0) : COLLAZIONE.compare;
  return [...serie].sort((a, b) => !a[campo] - !b[campo] || (a[campo] ? confronta(a[campo], b[campo]) : 0));
}

/** Fra un riquadro e chi gli sta accanto. */
export const VIA = 20;
/** Due rettangoli {x, y, w, h} si sovrappongono (toccarsi sul bordo non conta). */
export const toccano = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * Spazio intorno: `fonte` è cresciuta e sta ferma. Chi fra gli `altri` la tocca va sotto o a destra,
 * dove basta meno, a VIA punti; chi è spinto spinge a sua volta. Ognuno si muove una volta sola,
 * dall'alto. Due sparse che erano già accavallate (un mucchietto fatto a mano) non si spingono fra
 * loro; chi ha `serie` è un riquadro, e un riquadro spinge sempre: non inghiotte una sparsa. Rende il posto {x, y} di ognuno degli `altri`. `giri` ferma comunque i passi.
 */
export function spingi(fonte, altri, giri = 100_000) {
  const dove = altri.map(({ x, y }) => ({ x, y }));
  const coda = [...altri.keys()].sort((a, b) => altri[a].y - altri[b].y || altri[a].x - altri[b].x);
  const fermi = [], toccati = new Set(); // fermi: {qui, era}, la fonte senza `era`
  const urta = (f, qui, era) => toccano(qui, f.qui) && !(f.era && !f.era.serie && !era.serie && toccano(era, f.era));
  const ferma = (f) => {
    fermi.push(f);
    for (const i of coda) if (urta(f, altri[i], altri[i])) toccati.add(i);
  };
  ferma({ qui: fonte });
  for (let i; (i = coda.find((k) => toccati.has(k))) !== undefined; ) {
    coda.splice(coda.indexOf(i), 1);
    const era = altri[i];
    const qui = { x: era.x, y: era.y, w: era.w, h: era.h };
    for (let f; giri > 0 && (f = fermi.find((q) => urta(q, qui, era))); giri--) {
      const dx = f.qui.x + f.qui.w + VIA - qui.x, dy = f.qui.y + f.qui.h + VIA - qui.y;
      if (dx < dy) qui.x += dx;
      else qui.y += dy;
    }
    dove[i] = { x: Math.round(qui.x * 100) / 100, y: Math.round(qui.y * 100) / 100 };
    ferma({ qui, era });
  }
  return dove;
}
