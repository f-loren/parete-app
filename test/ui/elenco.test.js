import test from "node:test";
import assert from "node:assert/strict";
import { visibili, quando, quante, scattata, formatoFoto } from "../../ui/js/elenco.js";

const P = (id, nome, modificata = id) => ({ id, nome, modificata });
const nomi = (pareti, cerca) => visibili(pareti, cerca).map((p) => p.nome);

test("Cerca per nome: senza maiuscole né accenti, da una parte e dall'altra", () => {
  const pareti = [P(1, "Città di notte"), P(2, "MARE"), P(3, "Fanzine")];
  assert.deepEqual(nomi(pareti, "citta"), ["Città di notte"]);
  assert.deepEqual(nomi(pareti, " mÀ "), ["MARE"]);
  assert.deepEqual(nomi(pareti, "zzz"), []);
  assert.equal(nomi(pareti, "").length, 3);
});

test("la più recente per prima; a parità di data, l'ultima creata", () => {
  const pareti = [P(1, "a", 10), P(2, "b", 30), P(3, "c", 20), P(4, "d", 30)];
  assert.deepEqual(nomi(pareti, ""), ["d", "b", "c", "a"]);
  assert.equal(pareti[0].nome, "a", "l'elenco dato non si tocca");
});

test("date: Adesso, Oggi, Ieri, il giorno, l'anno se è un altro", () => {
  const ora = new Date(2026, 11, 22, 11, 7).getTime();
  const il = (...d) => quando(new Date(...d).getTime(), ora);
  assert.equal(quando(ora - 59_000, ora), "Adesso");
  assert.equal(quando(ora - 60_000, ora), "Oggi, 11:06");
  assert.equal(il(2026, 11, 22, 0, 0), "Oggi, 00:00");
  assert.equal(il(2026, 11, 21, 23, 59), "Ieri, 23:59");
  assert.equal(il(2026, 11, 20, 23, 59), "20 dicembre");
  assert.equal(il(2025, 0, 3, 10, 30), "3 gennaio 2025");
  // Il 1° gennaio, «ieri» è dell'anno prima.
  assert.equal(quando(new Date(2026, 11, 31, 22, 0).getTime(), new Date(2027, 0, 1, 9, 0).getTime()), "Ieri, 22:00");
});

test("numero di foto", () => {
  assert.equal(quante(0), "Nessuna foto");
  assert.equal(quante(1), "1 foto");
  assert.match(quante(12840), /^12\.840 foto$/);
});

test("la data di scatto resta l'ora della fotocamera; senza data niente", () => {
  assert.equal(scattata("2026-09-14T16:05:00.12"), "14 set 2026, 16:05");
  assert.equal(scattata("2026-11-08T07:41:00"), "8 nov 2026, 07:41");
  for (const no of [null, undefined, "", "ieri"]) assert.equal(scattata(no), "");
});

test("formatoFoto evita la virgola quando manca il formato o la misura", () => {
  assert.equal(formatoFoto({ formato: "JPEG", w: 6000, h: 4000 }), "JPEG, 6000\u00a0×\u00a04000");
  assert.equal(formatoFoto({ formato: "", w: 100, h: 50 }), "100\u00a0×\u00a050");
  assert.equal(formatoFoto({ formato: "  ", w: 100, h: 50 }), "100\u00a0×\u00a050");
  assert.equal(formatoFoto({ formato: "HEIC", w: 0, h: 0 }), "HEIC");
  assert.equal(formatoFoto({ formato: "", w: 0, h: 0 }), "");
});
