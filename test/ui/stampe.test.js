// La geometria delle stampe e ciò che un rilascio porta sulla parete.
import test from "node:test";
import assert from "node:assert/strict";
import { accogli, colonne, disegnabile, misure, rettangolo, sotto, testoEsito, valida, duplicate, ridimensiona, scala } from "../../ui/js/stampe.js";

const giro = (stampe = [], totale = 10) => ({
  dati: { versione: 1, stampe, riquadri: [] },
  origine: { x: 100, y: 200 }, colonne: colonne(totale), indice: 0, aggiunte: 0, presenti: 0, prima: null,
});
const foto = (id, w = 6000, h = 4000) => ({ id, w, h, nome: `DSC_${id}.jpg`, chiave: `${id}-1-2` });

test("la cornice tiene la foto intera: 3:2, 4:3, verticale, panorama", () => {
  assert.deepEqual(misure(6000, 4000), { w: 142, h: 98 });
  assert.deepEqual(misure(4000, 3000), { w: 127, h: 98 });
  assert.deepEqual(misure(4000, 6000), { w: 69, h: 98 });
  assert.deepEqual(misure(3000, 1000), { w: 142, h: 54 });
});

test("la griglia viene un po' più larga che alta", () => {
  assert.equal(colonne(0), 1);
  assert.equal(colonne(1), 2);
  assert.equal(colonne(10), 4);
  assert.equal(colonne(300), 22);
});

test("dieci foto in griglia dal punto del rilascio, anche in due gruppi", () => {
  const g = giro();
  const nuove = [...accogli(g, [1, 2, 3, 4, 5, 6].map((i) => foto(i))), ...accogli(g, [7, 8, 9, 10].map((i) => foto(i)))];
  assert.equal(g.dati.stampe.length, 10);
  assert.deepEqual(nuove.map((s) => [s.x, s.y]).slice(0, 5), [[100, 200], [266, 200], [432, 200], [598, 200], [100, 328]]);
  assert.deepEqual(nuove.map((s) => s.id), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.ok(nuove.every((s) => s.angolo >= -3 && s.angolo <= 3));
});

test("una verticale sta centrata nel suo posto", () => {
  const [s] = accogli(giro(), [foto(1, 2000, 3000)]);
  assert.deepEqual([s.x, s.y, s.w, s.h], [137, 200, 69, 98]);
});

test("una foto già sulla parete, o due volte nello stesso rilascio, non si aggiunge", () => {
  const c = { id: 4, foto: 7, x: 0, y: 0, w: 142, h: 98, angolo: 0 };
  const g = giro([c]);
  const nuove = accogli(g, [foto(7), foto(8), foto(8)]);
  assert.deepEqual(nuove.map((s) => [s.id, s.foto, s.x]), [[5, 8, 100]]);
  assert.deepEqual([g.aggiunte, g.presenti], [1, 2]);
  assert.equal(g.prima, c);
});

test("rettangolo delle stampe e posto sotto di loro; le stampe rotte non contano", () => {
  assert.equal(rettangolo([{}]), null);
  const stampe = [{ foto: 1, x: -10, y: 5, w: 142, h: 98 }, { foto: 2, x: 200, y: 300, w: 69, h: 98 }, {}];
  assert.deepEqual(rettangolo(stampe), { x: -10, y: 5, w: 279, h: 393 });
  assert.deepEqual(sotto(stampe), { x: -10, y: 428 });
  assert.deepEqual(sotto([]), { x: 0, y: 0 });
});

test("sulla tela serve anche l'id; alla miniatura dell'elenco no", () => {
  const senza = { foto: 1, x: 0, y: 0, w: 142, h: 98 };
  assert.deepEqual([disegnabile(senza), valida(senza), valida({ ...senza, id: 1.5 }), valida({ ...senza, id: 1 })], [true, false, false, true]);
});

test("l'avviso di fine rilascio", () => {
  const vuota = { saltati: 0, illeggibili: [], negate: [], errore: null };
  assert.equal(testoEsito({ aggiunte: 1, presenti: 0 }, vuota), "1 foto aggiunta.");
  assert.equal(testoEsito({ aggiunte: 0, presenti: 0 }, vuota), "Nessuna foto trovata.");
  assert.equal(
    testoEsito({ aggiunte: 1200, presenti: 1 }, { ...vuota, saltati: 3 }),
    "1200 foto aggiunte. 1 foto era già sulla parete. 3 file saltati: Parete legge JPEG, TIFF e HEIC.",
  );
  const lunghi = ["a.jpg", "b.jpg", "c.jpg", "d.jpg", "e.jpg", "f.jpg", "g.jpg"];
  assert.match(testoEsito({ aggiunte: 0, presenti: 0 }, { ...vuota, illeggibili: lunghi }), /Non si leggono: a\.jpg, .*e\.jpg e altri 2\./);
  assert.match(testoEsito({ aggiunte: 0, presenti: 0 }, { ...vuota, negate: ["Scansioni"] }), /«Scansioni».*File e cartelle\.$/);
});

const unaStampa = { id: 1, foto: 1, x: 100, y: 200, w: 142, h: 98, angolo: 0 }; // foto 132×88, 3:2
const proporzioni = (m) => (m.w - 10) / (m.h - 10);

test("ridimensiona da ogni angolo: proporzioni tenute, angolo opposto fermo", () => {
  for (const [angolo, dx, dy] of [["se", 66, 44], ["so", -66, 44], ["ne", 66, -44], ["no", -66, -44]]) {
    const m = ridimensiona(unaStampa, 1.5, angolo, dx, dy);
    assert.deepEqual([m.w, m.h], [208, 142], angolo);
    assert.equal(angolo.includes("o") ? m.x + m.w : m.x, angolo.includes("o") ? 242 : 100, angolo);
    assert.equal(angolo.includes("n") ? m.y + m.h : m.y, angolo.includes("n") ? 298 : 200, angolo);
  }
  const storta = ridimensiona(unaStampa, 1.5, "se", 90, 5); // il puntatore fuori dalla diagonale
  assert.ok(Math.abs(proporzioni(storta) - 1.5) < 0.001);
  assert.deepEqual(ridimensiona(unaStampa, 1.5, "se", 0, 0), { x: 100, y: 200, w: 142, h: 98 });
});

test("ridimensiona: il lato lungo sta fra 60 e 1000, anche in verticale", () => {
  const lungo = (m) => Math.max(m.w, m.h);
  for (const r of [1.5, 2 / 3]) {
    const s = { ...unaStampa, ...misure(r * 600, 600) };
    assert.equal(lungo(ridimensiona(s, r, "se", -5000, -5000)), 60);
    assert.equal(lungo(ridimensiona(s, r, "se", 5000, 5000)), 1000);
    assert.ok(Math.abs(proporzioni(ridimensiona(s, r, "no", -5000, -5000)) - r) < 0.001);
    // Tirata oltre l'angolo opposto non si rovescia.
    assert.equal(lungo(ridimensiona(s, r, "no", 900, 900)), 60);
  }
});

test("scala da tastiera: del 5%, avanti e indietro, col centro fermo e gli stessi limiti", () => {
  const su = scala(unaStampa, 1.5, 1.05);
  assert.deepEqual(su, { x: 96.7, y: 197.8, w: 148.6, h: 102.4 });
  assert.deepEqual(scala({ ...unaStampa, ...su }, 1.5, 1 / 1.05), { x: 100, y: 200, w: 142, h: 98 });
  assert.equal(scala({ ...unaStampa, w: 995, h: 666.67 }, 1.5, 1.05).w, 1000);
  assert.equal(scala({ ...unaStampa, w: 61, h: 44 }, 1.5, 1 / 1.05).w, 60);
});

test("duplica: id nuovi, stessa foto e misura, a destra; più stampe si spostano insieme", () => {
  const stampe = [unaStampa, { ...unaStampa, id: 7, foto: 2, x: 400, y: 0 }, { ...unaStampa, id: 3, x: 900 }];
  const prima = JSON.stringify(stampe);
  assert.deepEqual(duplicate(stampe, new Set([1]), () => 0.75), [{ ...unaStampa, id: 8, x: 266, angolo: 1.5 }]);
  const due = duplicate(stampe, new Set([1, 7]), () => 0);
  // L'insieme va da 100 a 542: ognuna si sposta di 442 più lo spazio di 24.
  assert.deepEqual(due.map((s) => [s.id, s.foto, s.x, s.y, s.w, s.h, s.angolo]), [[8, 1, 566, 200, 142, 98, -3], [9, 2, 866, 0, 142, 98, -3]]);
  assert.equal(JSON.stringify(stampe), prima);
  assert.deepEqual(duplicate(stampe, new Set(), () => 0), []);
});
