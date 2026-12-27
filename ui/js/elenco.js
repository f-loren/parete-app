// La logica dell'elenco, senza pagina: si prova con `node --test`.

/** Senza maiuscole né accenti. */
export const piega = (testo) => testo.toLocaleLowerCase("it").normalize("NFD").replace(/\p{M}/gu, "");

/** Le pareti il cui nome contiene la ricerca, la più recente per prima. */
export const visibili = (pareti, cerca) =>
  pareti
    .filter((p) => piega(p.nome).includes(piega(cerca.trim())))
    .sort((a, b) => b.modificata - a.modificata || b.id - a.id);

/** «Adesso», «Oggi, 11:02», «Ieri, 22:40», «14 dicembre», «3 gennaio 2025». */
export function quando(ms, ora = Date.now()) {
  const d = new Date(ms);
  const oggi = new Date(ora);
  if (Math.abs(ora - ms) < 60_000) return "Adesso";
  const alle = d.toLocaleTimeString("it", { hour: "2-digit", minute: "2-digit" });
  if (d.toDateString() === oggi.toDateString()) return `Oggi, ${alle}`;
  const ieri = new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate() - 1);
  if (d.toDateString() === ieri.toDateString()) return `Ieri, ${alle}`;
  const anno = d.getFullYear() === oggi.getFullYear() ? undefined : "numeric";
  return d.toLocaleDateString("it", { day: "numeric", month: "long", year: anno });
}

export const numero = new Intl.NumberFormat("it");
export const quante = (n) => (n ? `${numero.format(n)} foto` : "Nessuna foto");

/** La data di scatto, ISO senza fuso («2026-09-14T16:05:00.12»): «14 set 2026, 16:05», l'ora della fotocamera. */
export function scattata(iso) {
  const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d:\d\d)/.exec(iso ?? "");
  if (!m) return "";
  const giorno = new Date(Number(m[1]), m[2] - 1, Number(m[3]));
  return `${giorno.toLocaleDateString("it", { day: "numeric", month: "short", year: "numeric" })}, ${m[4]}`;
}

/** «JPEG, 6000 × 4000», oppure solo la misura o il formato se uno manca. */
export const formatoFoto = (d) =>
  [d?.formato?.trim(), d?.w && d?.h ? `${d.w}\u00a0×\u00a0${d.h}` : ""].filter(Boolean).join(", ");
