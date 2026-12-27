import test from "node:test";
import assert from "node:assert/strict";
import { diStampa, etichetta } from "../../ui/js/etichette.js";
import { duplica } from "../../ui/js/riquadri.js";
import { creaStoria } from "../../ui/js/storia.js";

const parete = () => ({ stampe: [1, 2, 3].map((id) => ({ id, foto: id, x: id * 200, y: 0, w: 142, h: 98 })), riquadri: [] });
const sue = (d) => d.stampe.map(diStampa);

test("un tasto nuovo sostituisce, 0 toglie il campo, ciò che è uguale non è una modifica", () => {
  const d = parete();
  assert.equal(etichetta(d, new Set([1, 2]), 1), true);
  assert.deepEqual(sue(d), [1, 1, 0]);
  assert.equal(etichetta(d, new Set([2]), 4), true);
  assert.deepEqual(sue(d), [1, 4, 0]);
  assert.equal(etichetta(d, new Set([2]), 4), false);
  assert.equal(etichetta(d, new Set([3]), 0), false);
  etichetta(d, new Set([1, 2]), 0);
  assert.ok(d.stampe.every((s) => !("etichetta" in s)));
});

test("è un passo solo di Annulla, e la copia la porta con sé", () => {
  const d = parete();
  const storia = creaStoria(d);
  etichetta(d, new Set([1, 2, 3]), 2);
  storia.segna(d);
  assert.deepEqual(sue(storia.annulla()), [0, 0, 0]);
  assert.equal(storia.annulla(), null);
  duplica(d, new Set([1]), () => 0.5);
  assert.deepEqual(sue(d), [2, 2, 2, 2]);
});

test("un valore che non è un colore non vale", () => {
  assert.deepEqual([undefined, 0, 7, "1", 2.5, 6].map((e) => diStampa({ etichetta: e })), [0, 0, 0, 0, 0, 6]);
});
