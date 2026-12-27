import test from "node:test";
import assert from "node:assert/strict";
import { stato, testoMancanti, testoRitrovate } from "../../ui/js/mancanti.js";

test("vale lo stato nuovo solo per le foto controllate", () => {
  const via = stato(new Set(), { foto: [1, 2, 3], mancanti: [1, 3] });
  assert.deepEqual([...via], [1, 3]);
  stato(via, { foto: [3, 4], mancanti: [4] });
  assert.deepEqual([...via].sort(), [1, 4]);
  stato(via, { foto: [1, 4], mancanti: [] });
  assert.equal(via.size, 0);
});

test("le frasi", () => {
  assert.equal(testoMancanti(1), "1 foto non si trova");
  assert.equal(testoMancanti(12), "12 foto non si trovano");
  assert.equal(testoRitrovate({ trovate: 3, mancanti: 0 }), "3 foto ritrovate.");
  assert.equal(testoRitrovate({ trovate: 0, mancanti: 2 }), "Nessuna foto ritrovata. 2 foto non si trovano.");
});
