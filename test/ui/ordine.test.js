// Ordine di lettura e posti fissi.
import test from "node:test";
import assert from "node:assert/strict";
import {
  LARGHEZZA_MIN, altezza, colonne, larghezzaPer, lettura, ordina, posto, riordina, spingi, sposta, toccano, togli, xyPosto,
} from "../../ui/js/ordine.js";

const s = (id, cx, cy, n, h = 100) => ({ id, cx, cy, h, n });
const ids = (a) => ordina(a).map((p) => p.id).join(" ");

test("due righe irregolari, con i centri sfalsati e arrivate in disordine", () => {
  assert.equal(ids([s("e", 300, 230, 0), s("a", 100, 105, 1), s("f", 520, 245, 2), s("c", 500, 95, 3), s("d", 110, 220, 4), s("b", 290, 120, 5)]), "a b c d e f");
});

test("poco più bassa resta nella riga; a metà altezza esatta apre una riga nuova", () => {
  assert.equal(ids([s("b", 300, 130, 0), s("a", 100, 100, 1), s("c", 500, 100, 2)]), "a b c");
  assert.equal(ids([s("b", 100, 150, 0), s("a", 300, 100, 1)]), "a b");
});

test("colonna dall'alto in basso; pari merito esatto, vince la prima arrivata; nessuna stampa", () => {
  assert.equal(ids([s("c", 200, 360, 0), s("a", 205, 100, 1), s("b", 195, 230, 2)]), "a b c");
  assert.equal(ids([s("dopo", 100, 100, 7), s("prima", 100, 100, 2)]), "prima dopo");
  assert.deepEqual(ordina([]), []);
});

test("sulle stampe della parete conta il centro, e a pari merito l'id", () => {
  const stampa = (id, x, y, w = 142, h = 98) => ({ id, x, y, w, h });
  // La 3 è più alta: il suo bordo sta sopra, ma il centro è nella stessa riga.
  const tre = [stampa(3, 400, -30, 108, 158), stampa(2, 200, 4), stampa(1, 200, 4), stampa(4, 0, 300)];
  assert.deepEqual(lettura(tre).map((p) => p.id), [1, 2, 3, 4]);
});

test("posti fissi: colonne dalla larghezza e dalla misura, e ritorno", () => {
  assert.deepEqual([356, 540, 700, 100].map((w) => colonne(w, "medie")), [2, 3, 4, 1]);
  assert.deepEqual([colonne(560, "piccole"), colonne(540, "grandi")], [4, 2]);
  for (const m of ["piccole", "medie", "grandi"]) {
    for (const c of [1, 3, 6]) {
      assert.equal(colonne(larghezzaPer(c, m), m), c);
      assert.equal(colonne(larghezzaPer(c, m) - 1, m), Math.max(1, c - 1));
    }
  }
  assert.ok(LARGHEZZA_MIN > larghezzaPer(1, "grandi"), "il minimo vince su una colonna sola");
  assert.deepEqual(xyPosto(4, 3, "medie"), { x: 188, y: 180 });
  assert.equal(altezza(6, 3, "medie"), 52 + 2 * 128 - 30 + 26);
  assert.equal(altezza(0, 3, "medie"), altezza(1, 3, "medie"));
});

test("il posto dal punto: il centro di ogni posto dà quel posto, oltre l'ultima il primo libero", () => {
  for (let i = 0; i < 6; i++) {
    const p = xyPosto(i, 3, "medie");
    assert.equal(posto(p.x + 71, p.y + 49, 3, "medie", 6), i);
  }
  assert.deepEqual([posto(2000, 2000, 3, "medie", 6), posto(-50, -50, 3, "medie", 6)], [6, 0]);
});

test("inserire, spostare nella serie, uscire", () => {
  const s = (a, nuove, i) => sposta(a.split(""), nuove.split(""), i).join("");
  assert.deepEqual([s("abcd", "x", 2), s("abcd", "b", 3), s("abc", "xy", 9)], ["abxcd", "acdb", "abcxy"]);
  assert.deepEqual(togli(["a", "b", "c", "d"], ["b"]), ["a", "c", "d"]);
});

const nomi = (a) => a.map((f) => f.nome).join(" ");
const f = (nome, scatto) => ({ nome, scatto });

test("Riordina per data: le senza data in fondo nell'ordine di prima, i sottosecondi contano", () => {
  const serie = [
    f("senzaB", null), f("tardi", "2026-09-15T08:00:00"), f("senzaA"), f("raffica2", "2026-09-14T16:05:00.5"),
    f("raffica1", "2026-09-14T16:05:00.12"), f("tondo", "2026-09-14T16:05:00"),
  ];
  assert.equal(nomi(riordina(serie, "data")), "tondo raffica1 raffica2 tardi senzaB senzaA");
  assert.equal(serie[0].nome, "senzaB", "una copia: la serie di partenza non si tocca");
});

test("Riordina per nome: 9 prima di 10; a pari merito e senza nome resta l'ordine di prima", () => {
  const serie = [f(""), f("DSC_10.jpg", 1), f("b.jpg", 2), f("DSC_9.jpg", 3), f("b.jpg", 4)];
  const dopo = riordina(serie, "nome");
  assert.equal(nomi(dopo), "b.jpg b.jpg DSC_9.jpg DSC_10.jpg ");
  assert.deepEqual(dopo.slice(0, 2).map((v) => v.scatto), [2, 4]);
  assert.deepEqual(riordina(dopo, "nome"), dopo);
});

const r = (x, y, w = 100, h = 100) => ({ x, y, w, h });
/** Chi si tocca fra i rettangoli, dopo la spinta: nessuno. */
const liberi = (tutti) => tutti.every((a, i) => tutti.every((b, j) => i === j || !toccano(a, b)));
const dopo = (fonte, altri) => spingi(fonte, altri).map((p, i) => ({ ...altri[i], ...p }));

test("spinta: sotto o a destra, dove basta meno, a 20 punti; chi non tocca sta fermo", () => {
  const fonte = r(0, 0, 200, 200);
  assert.deepEqual(spingi(fonte, [r(150, 20), r(20, 150), r(200, 0), r(500, 500)]),
    [{ x: 220, y: 20 }, { x: 20, y: 220 }, { x: 200, y: 0 }, { x: 500, y: 500 }]);
});

test("spinta a cascata: tre in colonna e tre in fila, ognuno spinge il seguente", () => {
  const colonna = [r(0, 150), r(0, 270), r(0, 390)];
  assert.deepEqual(spingi(r(0, 0, 100, 200), colonna).map((p) => p.y), [220, 340, 460]);
  const fila = [r(150, 0), r(270, 0), r(390, 0)];
  const poi = dopo(r(0, 0, 180, 500), fila);
  assert.deepEqual(poi.map((p) => p.x), [200, 320, 440]);
  assert.ok(liberi(poi));
});

test("spinta: due sparse già accavallate restano accavallate, e scendono tutte e due", () => {
  const poi = dopo(r(0, 0, 100, 200), [r(0, 150), r(10, 160)]);
  assert.deepEqual(poi.map((p) => [p.x, p.y]), [[0, 220], [10, 220]]);
});

test("spinta: una folla fitta si libera senza girare all'infinito, e il limite dei giri la ferma", () => {
  const folla = Array.from({ length: 200 }, (_, i) => r((i % 20) * 120, Math.floor(i / 20) * 120));
  const fonte = r(0, 0, 900, 700);
  assert.ok(liberi([fonte, ...dopo(fonte, folla)]));
  const colonna = [r(0, 150), r(0, 270), r(0, 390)];
  assert.deepEqual(spingi(r(0, 0, 100, 200), colonna, 2).map((p) => p.y), [220, 340, 390], "finiti i giri, il resto sta dov'è");
  assert.deepEqual(spingi(r(0, 0, 100, 200), colonna, 0).map((p) => p.y), [150, 270, 390]);
});
