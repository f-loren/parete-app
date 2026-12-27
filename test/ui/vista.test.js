import test from "node:test";
import assert from "node:assert/strict";
import { adatta, zoomIntorno, sposta, ancora, nelMondo, trattieni, ZOOM_MAX, ZOOM_MIN } from "../../ui/js/vista.js";

const vicino = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);

test("zoomIntorno tiene fermo il punto sotto il dito", () => {
  const v = { x: 100, y: -50, z: 0.5 };
  const mondo = { x: (300 - v.x) / v.z, y: (200 - v.y) / v.z }; // punto del mondo sotto (300, 200)
  const n = zoomIntorno(v, 2, 300, 200);
  vicino(n.z, 1);
  vicino(n.x + mondo.x * n.z, 300);
  vicino(n.y + mondo.y * n.z, 200);
});

test("lo zoom non esce dai limiti", () => {
  assert.equal(zoomIntorno({ x: 0, y: 0, z: 3 }, 10, 0, 0).z, ZOOM_MAX);
  assert.equal(zoomIntorno({ x: 0, y: 0, z: 0.05 }, 0.001, 0, 0).z, ZOOM_MIN);
});

test("sposta cambia solo x e y", () => {
  assert.deepEqual(sposta({ x: 1, y: 2, z: 3 }, 10, -5), { x: 11, y: -3, z: 3 });
});

test("adatta mette tutto il mondo dentro la finestra, al centro", () => {
  const mondo = { x: 0, y: 0, w: 6000, h: 4000 };
  const f = { w: 1200, h: 800 };
  const v = adatta(mondo, f, 20);
  // gli angoli del mondo stanno dentro la finestra
  for (const [px, py] of [[0, 0], [6000, 4000]]) {
    const sx = v.x + px * v.z;
    const sy = v.y + py * v.z;
    assert.ok(sx >= 0 && sx <= f.w && sy >= 0 && sy <= f.h, `${sx},${sy} fuori`);
  }
  // centrato: margini uguali sul lato libero
  vicino(v.x, f.w - (v.x + mondo.w * v.z));
  vicino(v.y, f.h - (v.y + mondo.h * v.z));
});

test("adatta rispetta l'origine del mondo", () => {
  const v = adatta({ x: -500, y: -500, w: 1000, h: 1000 }, { w: 1000, h: 1000 }, 0);
  vicino(v.z, 1);
  vicino(v.x, 500);
});

test("ancora e nelMondo sono inverse", () => {
  const v = { x: 40, y: -10, z: 0.8 };
  const p = nelMondo(v, 300, 200);
  const n = ancora(p, v.z, 300, 200);
  vicino(n.x, v.x);
  vicino(n.y, v.y);
  vicino(n.z, v.z);
});

test("ancora segue le dita che si spostano mentre si pizzica", () => {
  const v = { x: 0, y: 0, z: 1 };
  const p = nelMondo(v, 100, 100);
  const n = ancora(p, 2, 150, 120); // dita spostate di (50, 20) e zoom doppio
  vicino(n.x + p.x * n.z, 150);
  vicino(n.y + p.y * n.z, 120);
});

test("trattieni: la foto piccola sta al centro, quella grande non lascia vuoto ai bordi", () => {
  const foto = { w: 1000, h: 500 }, palco = { w: 800, h: 600 };
  assert.deepEqual(trattieni({ x: -999, y: 999, z: 0.5 }, foto, palco), { x: 150, y: 175, z: 0.5 });
  assert.deepEqual(trattieni({ x: 40, y: -40, z: 1 }, foto, palco), { x: 0, y: 50, z: 1 });
  assert.deepEqual(trattieni({ x: -500, y: 0, z: 2 }, foto, palco), { x: -500, y: 0, z: 2 });
  assert.deepEqual(trattieni({ x: -1500, y: -900, z: 2 }, foto, palco), { x: -1200, y: -400, z: 2 });
});

test("adatta può scendere sotto lo zoom minimo della parete", () => {
  vicino(adatta({ x: 0, y: 0, w: 16384, h: 16384 }, { w: 328, h: 164 }, 0, 1, 0).z, 164 / 16384);
});
