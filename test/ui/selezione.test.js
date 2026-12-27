// La selezione come nel Finder: clic, ⌘ e ⇧, rettangolo.
import test from "node:test";
import assert from "node:assert/strict";
import { clic, conRettangolo, rettangoloFra, toccate } from "../../ui/js/selezione.js";

const lista = (s) => [...s].sort();
const stampa = (id, x, y) => ({ id, x, y, w: 100, h: 100 });

test("il clic sceglie solo quella; con ⌘ o ⇧ aggiunge e toglie", () => {
  const due = new Set([1, 2]);
  assert.deepEqual(lista(clic(due, 3, false)), [3]);
  assert.deepEqual(lista(clic(due, 1, false)), [1]);
  assert.deepEqual(lista(clic(due, 3, true)), [1, 2, 3]);
  assert.deepEqual(lista(clic(due, 1, true)), [2]);
  assert.deepEqual(lista(due), [1, 2], "quella di prima non cambia");
});

test("il rettangolo vale in qualsiasi direzione", () => {
  const atteso = { x: 10, y: 20, w: 30, h: 40 };
  assert.deepEqual(rettangoloFra({ x: 10, y: 20 }, { x: 40, y: 60 }), atteso);
  assert.deepEqual(rettangoloFra({ x: 40, y: 60 }, { x: 10, y: 20 }), atteso);
  assert.deepEqual(rettangoloFra({ x: 40, y: 20 }, { x: 10, y: 60 }), atteso);
});

test("basta toccare una stampa; sfiorare il bordo no", () => {
  const stampe = [stampa(1, 0, 0), stampa(2, 200, 0), stampa(3, 0, 200)];
  assert.deepEqual(lista(toccate(stampe, { x: 99, y: 99, w: 102, h: 1 })), [1, 2]);
  assert.deepEqual(lista(toccate(stampe, { x: 100, y: 0, w: 100, h: 100 })), []);
  assert.deepEqual(lista(toccate(stampe, { x: 50, y: 50, w: 0, h: 200 })), [1, 3], "anche una linea");
});

test("con ⌘ o ⇧ il rettangolo inverte la selezione di partenza", () => {
  const partenza = new Set([1, 2]);
  assert.deepEqual(lista(conRettangolo(partenza, new Set([2, 3]), false)), [2, 3]);
  assert.deepEqual(lista(conRettangolo(partenza, new Set([2, 3]), true)), [1, 3]);
  assert.deepEqual(lista(conRettangolo(partenza, new Set(), true)), [1, 2]);
});
