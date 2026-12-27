// Le guide di allineamento mentre si trascina (SPEC §4). Nessun DOM: si prova con `node --test`.

export const SOGLIA_GUIDA = 6; // punti di schermo: chi chiama divide per lo zoom
const PARI = 0.01; // punti del mondo: sotto, due bordi coincidono

/** Inizio, centro e fine di un rettangolo su un asse. */
const punti = (r, o, l) => [r[o], r[o] + r[l] / 2, r[o] + r[l]];

/** Quanto spostare `mosso` su un asse per allineare bordi a bordi o centro a centro, o null. */
function correzione(mosso, vicine, soglia, o, l) {
  const [inizio, centro, fine] = punti(mosso, o, l);
  let meglio = null;
  for (const v of vicine) {
    const [a, b, c] = punti(v, o, l);
    for (const d of [a - inizio, c - inizio, a - fine, c - fine, b - centro]) {
      if (Math.abs(d) <= soglia && (meglio === null || Math.abs(d) < Math.abs(meglio))) meglio = d;
    }
  }
  return meglio;
}

/** Le linee su un asse, ognuna lunga da un capo all'altro di chi vi è allineato. */
function linee(mosso, vicine, o, l, t, p) {
  return punti(mosso, o, l).flatMap((dove, i) => {
    const pari = vicine.filter((v) => punti(v, o, l).some((q, j) => (i === 1) === (j === 1) && Math.abs(q - dove) < PARI));
    if (!pari.length) return [];
    const tutte = [mosso, ...pari];
    const da = Math.min(...tutte.map((r) => r[t])), a = Math.max(...tutte.map((r) => r[t] + r[p]));
    return [{ [o]: dove, [t]: da, [l]: 0, [p]: a - da }];
  });
}

/**
 * Dato il rettangolo di ciò che si trascina e quelli delle altre stampe in vista, {x, y, w, h} del
 * mondo: la correzione {dx, dy} e le `linee` (rettangoli di spessore 0). Vince la distanza minore.
 */
export function aggancio(mosso, vicine, soglia) {
  const cx = correzione(mosso, vicine, soglia, "x", "w"), cy = correzione(mosso, vicine, soglia, "y", "h");
  const dx = cx ?? 0, dy = cy ?? 0;
  const agganciato = { ...mosso, x: mosso.x + dx, y: mosso.y + dy };
  return {
    dx, dy,
    linee: [
      ...(cx === null ? [] : linee(agganciato, vicine, "x", "w", "y", "h")),
      ...(cy === null ? [] : linee(agganciato, vicine, "y", "h", "x", "w")),
    ],
  };
}
