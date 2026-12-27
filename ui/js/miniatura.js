// La miniatura di una parete nell'elenco: riquadri e stampe in scala, con la foto
// piccola; nei posti il pallino del colore, senza numero.
import { CORNICE, rettangolo } from "./stampe.js";
import { disposte } from "./riquadri.js";
import { indirizzo } from "./ponte.js";

const LARGA = 930, ALTA = 581, MARGINE = 20; // lo spazio minimo, 16:10 come la scheda

const parte = (v, tutto) => `${(v / tutto) * 100}%`;
const metti = (el, x, y, w, h, W, H) => {
  Object.assign(el.style, { left: parte(x, W), top: parte(y, H), width: parte(w, W), height: parte(h, H) });
};

// L'elenco si ridisegna a ogni lettera cercata: gli elementi di una parete si fanno una volta sola,
// così le immagini non si richiedono da capo. Un elenco riletto ha liste nuove.
// shortcut: cercare stacca e riattacca tutte le stampe (circa mezzo secondo con 20 pareti da 300
// foto); se le pareti diventano tante, nascondere le schede invece di sostituirle.
const fatte = new WeakMap();

/** Riempie `contenitore` con la parete {stampe: [{id, foto, chiave, x, y, w, h, angolo}], riquadri}. */
export function miniatura(contenitore, parete) {
  const { stampe } = parete;
  if (!fatte.has(stampe)) fatte.set(stampe, disegna(parete));
  contenitore.append(...fatte.get(stampe));
}

function disegna(parete) {
  const { stampe, riquadri } = disposte(parete);
  const r = rettangolo([...stampe, ...riquadri]);
  if (!r) return [];
  let W = Math.max(LARGA, r.w + 2 * MARGINE), H = Math.max(ALTA, r.h + 2 * MARGINE);
  if (W / H > 1.6) H = W / 1.6;
  else W = H * 1.6;
  const x0 = r.x + r.w / 2 - W / 2, y0 = r.y + r.h / 2 - H / 2;
  const quadri = riquadri.map((q) => {
    const el = document.createElement("span");
    el.className = `mini-riquadro c-${q.colore}`;
    metti(el, q.x - x0, q.y - y0, q.w, q.h, W, H);
    return el;
  });
  return [...quadri, ...stampe.map((s) => {
    const el = document.createElement("span");
    el.className = "mini";
    metti(el, s.x - x0, s.y - y0, s.w, s.h, W, H);
    el.style.transform = `rotate(${Number(s.angolo) || 0}deg)`;
    if (s.chiave) {
      const img = new Image();
      img.alt = "";
      img.loading = "lazy";
      img.decoding = "async";
      img.draggable = false;
      metti(img, CORNICE, CORNICE, s.w - 2 * CORNICE, s.h - 2 * CORNICE, s.w, s.h);
      img.addEventListener("error", () => img.remove());
      img.src = indirizzo({ id: s.foto, chiave: s.chiave }, "piccola");
      el.append(img);
    }
    return el;
  })];
}
