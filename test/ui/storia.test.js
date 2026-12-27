// Annulla e Ripeti: copie della parete, un gruppo è un passo solo.
import test from "node:test";
import assert from "node:assert/strict";
import { creaStoria } from "../../ui/js/storia.js";

const parete = (x) => ({ versione: 1, stampe: [{ id: 1, x }], riquadri: [] });
const x = (stato) => stato && stato.stampe[0].x;

test("annulla e ripeti, fino ai due capi", () => {
  const s = creaStoria(parete(0));
  assert.equal(s.annulla(), null);
  s.segna(parete(1));
  s.segna(parete(2));
  assert.deepEqual([x(s.annulla()), x(s.annulla()), s.annulla()], [1, 0, null]);
  assert.deepEqual([x(s.ripeti()), x(s.ripeti()), s.ripeti()], [1, 2, null]);
});

test("una modifica nuova toglie i ripeti; uno stato uguale non fa nulla", () => {
  const s = creaStoria(parete(0));
  s.segna(parete(1));
  s.annulla();
  s.segna(parete(0));
  assert.equal(x(s.ripeti()), 1, "nulla è cambiato: il ripeti resta");
  s.annulla();
  s.segna(parete(5));
  assert.equal(s.ripeti(), null);
  assert.equal(x(s.annulla()), 0);
});

test("lo stesso gruppo è un passo solo, finché non arriva altro o si annulla", () => {
  const s = creaStoria(parete(0));
  for (const n of [1, 2, 3]) s.segna(parete(n), "a");
  s.segna(parete(4), "b");
  assert.deepEqual([x(s.annulla()), x(s.annulla()), s.annulla()], [3, 0, null]);
  s.ripeti();
  s.segna(parete(9), "a"); // dopo un ripeti il gruppo di prima non conta più
  assert.equal(x(s.annulla()), 3);
});

test("si tengono 200 passi", () => {
  const s = creaStoria(parete(0));
  for (let n = 1; n <= 201; n++) s.segna(parete(n));
  let ultimo, passi = 0;
  for (let stato; (stato = s.annulla()); passi++) ultimo = x(stato);
  assert.deepEqual([passi, ultimo], [200, 1]);
});

test("ciò che torna è una copia", () => {
  const dati = parete(0);
  const s = creaStoria(dati);
  dati.stampe[0].x = 7;
  s.segna(dati);
  assert.equal(x(s.annulla()), 0);
});
