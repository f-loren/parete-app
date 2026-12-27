import test from "node:test";
import assert from "node:assert/strict";
import { aggancio } from "../../ui/js/guide.js";

const r = (x, y, w = 100, h = 60) => ({ x, y, w, h });
const vicina = r(0, 0);

test("appena sotto la soglia aggancia, appena sopra no, sui due assi", () => {
  for (const [d, atteso] of [[5.9, -5.9], [6, -6], [6.1, 0], [-5.9, 5.9], [-6.1, 0]]) {
    assert.ok(Math.abs(aggancio(r(d, 300), [vicina], 6).dx - atteso) < 1e-9, `x ${d}`);
    assert.ok(Math.abs(aggancio(r(300, d), [vicina], 6).dy - atteso) < 1e-9, `y ${d}`);
  }
  assert.deepEqual(aggancio(r(300, 300), [vicina], 6), { dx: 0, dy: 0, linee: [] });
  assert.deepEqual(aggancio(r(3, 3), [], 6), { dx: 0, dy: 0, linee: [] });
});

test("bordo con bordo, anche opposti, e centro con centro; il centro non va sul bordo", () => {
  assert.equal(aggancio(r(103, 300, 40), [vicina], 6).dx, -3, "il mio sinistro sul suo destro");
  assert.equal(aggancio(r(-44, 300, 40), [vicina], 6).dx, 4, "il mio destro sul suo sinistro");
  assert.equal(aggancio(r(32, 300, 40), [vicina], 6).dx, -2, "centri");
  assert.equal(aggancio(r(53, 300, 40), [vicina], 6).dx, 0, "il mio sinistro vicino al suo centro");
});

test("vince la distanza minore, anche fra vicine diverse", () => {
  const c = aggancio(r(204, 2), [vicina, r(209, 500), r(0, -3)], 6);
  assert.deepEqual([c.dx, c.dy], [5, -2]);
});

test("le linee vanno da un capo all'altro di chi è allineato", () => {
  // Stessa larghezza: sinistri, centri e destri coincidono insieme.
  const { linee } = aggancio(r(2, 200), [vicina, r(0, 400)], 6);
  assert.deepEqual(linee, [0, 50, 100].map((x) => ({ x, y: 0, w: 0, h: 460 })));
  const orizzontali = aggancio(r(300, 1, 40, 60), [vicina], 6).linee;
  assert.deepEqual(orizzontali, [0, 30, 60].map((y) => ({ y, x: 0, h: 0, w: 340 })));
});
