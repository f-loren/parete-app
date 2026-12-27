// La selezione come nel Finder (SPEC §4): funzioni su Set di id. Nessun DOM: si prova con `node --test`.

/** Un clic sulla stampa `id`: senza modificatore resta solo lei, con ⌘ o ⇧ si aggiunge o si toglie. */
export function clic(scelte, id, modificatore) {
  if (!modificatore) return new Set([id]);
  const nuove = new Set(scelte);
  if (!nuove.delete(id)) nuove.add(id);
  return nuove;
}

/** Il rettangolo fra due punti, in qualsiasi direzione. */
export const rettangoloFra = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });

/** Gli id delle stampe che il rettangolo `r` tocca. */
export const toccate = (stampe, r) =>
  new Set(stampe.filter((s) => s.x < r.x + r.w && s.x + s.w > r.x && s.y < r.y + r.h && s.y + s.h > r.y).map((s) => s.id));

/** La selezione mentre si disegna il rettangolo: con ⌘ o ⇧ inverte quella di partenza. */
export function conRettangolo(partenza, prese, modificatore) {
  if (!modificatore) return new Set(prese);
  const nuove = new Set(partenza);
  for (const id of prese) if (!nuove.delete(id)) nuove.add(id);
  return nuove;
}
