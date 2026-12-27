// Matematica della vista (zoom e spostamento della parete). Nessun DOM: si prova con `node --test`.
// Una vista è {x, y, z}: il punto (px, py) del mondo sta sullo schermo a (x + px*z, y + py*z).

export const ZOOM_MIN = 0.02;
export const ZOOM_MAX = 4;

export const limita = (z, min = ZOOM_MIN, max = ZOOM_MAX) => Math.min(max, Math.max(min, z));

/** Cambia lo zoom di `fattore` tenendo fermo il punto (sx, sy) dello schermo. */
export function zoomIntorno(v, fattore, sx, sy) {
  const z = limita(v.z * fattore);
  const k = z / v.z;
  return { x: sx - (sx - v.x) * k, y: sy - (sy - v.y) * k, z };
}

export const sposta = (v, dx, dy) => ({ ...v, x: v.x + dx, y: v.y + dy });

/** ⌘0: tutto il mondo `r` {x, y, w, h} dentro la finestra {w, h}, con un margine in pixel, al centro. */
export function adatta(r, finestra, margine = 24, massimo = ZOOM_MAX, minimo = ZOOM_MIN) {
  const z = limita(
    Math.min((finestra.w - 2 * margine) / r.w, (finestra.h - 2 * margine) / r.h),
    minimo,
    massimo,
  );
  return {
    z,
    x: (finestra.w - r.w * z) / 2 - r.x * z,
    y: (finestra.h - r.h * z) / 2 - r.y * z,
  };
}

/** Il punto `p` del mondo sta allo schermo a (sx, sy) con zoom z: per il pizzico di Safari, che segue anche le dita che si spostano. */
export const ancora = (p, z, sx, sy) => {
  const zz = limita(z);
  return { z: zz, x: sx - p.x * zz, y: sy - p.y * zz };
};

/** Il punto del mondo che sta allo schermo a (sx, sy). */
export const nelMondo = (v, sx, sy) => ({ x: (sx - v.x) / v.z, y: (sy - v.y) / v.z });

/** Una foto {w, h} non esce dal palco: più piccola resta al centro, più grande non lascia vuoto ai bordi. */
export function trattieni(v, foto, palco) {
  const asse = (dove, lato, spazio) => (lato <= spazio ? (spazio - lato) / 2 : limita(dove, spazio - lato, 0));
  return { z: v.z, x: asse(v.x, foto.w * v.z, palco.w), y: asse(v.y, foto.h * v.z, palco.h) };
}
