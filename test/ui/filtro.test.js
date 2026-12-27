import test from "node:test";
import assert from "node:assert/strict";
import { corrisponde, paroleDelle, suggerisci } from "../../ui/js/filtro.js";

const PAROLE = { 1: ["mare", "persone"], 2: ["mare"], 3: ["città", "amare"], 4: [] };
const stampe = [1, 2, 3, 4].map((id) => ({ id, foto: id, ...(id === 2 ? { etichetta: 4 } : {}) }));
const paroleDi = (f) => PAROLE[f] ?? [];
const restano = (filtro) => stampe.filter((s) => corrisponde(s, paroleDi(s.foto), filtro)).map((s) => s.id);

test("filtro per parola intera e per colore", () => {
  assert.deepEqual(restano({ parola: "mare" }), [1, 2]);
  assert.deepEqual(restano({ colore: 4 }), [2]);
  assert.deepEqual(restano({ colore: 1 }), []);
});

test("suggerimenti: la più usata per prima, senza accenti, prima ciò che comincia così", () => {
  const voci = paroleDelle(stampe, paroleDi);
  assert.deepEqual(voci, [["mare", 2], ["amare", 1], ["città", 1], ["persone", 1]]);
  assert.deepEqual(suggerisci(voci, "").map(([p]) => p), ["mare", "amare", "città", "persone"]);
  assert.deepEqual(suggerisci(voci, "MAR").map(([p]) => p), ["mare", "amare"]);
  assert.deepEqual(suggerisci(voci, "citta"), [["città", 1]]);
  assert.deepEqual(suggerisci(voci, "zzz"), []);
});

test("una parola ripetuta sulla stessa foto conta una stampa", () => {
  assert.deepEqual(paroleDelle([{ foto: 9 }], () => ["neve", "neve"]), [["neve", 1]]);
});
