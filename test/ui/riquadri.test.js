// I riquadri senza pagina: dove si vede ogni stampa, chi sta in quale serie e cosa cambia nei dati.
import test from "node:test";
import assert from "node:assert/strict";
import {
  accanto, allarga, cartelle, colora, destinazione, disposte, duplica, eliminaRiquadro, faiSpazio, inMisura, inserisci, misura,
  nomePulito, nomeUnico, nomeUscita, nuovoRiquadro, ordineTab, provvisoria, rilascia, rinomina, riordinata, sovrapposto, spostaDi,
  spostaIn, spostaRiquadro, togliStampe, vicine, inParete,
} from "../../ui/js/riquadri.js";
import { altezza, larghezzaPer, toccano } from "../../ui/js/ordine.js";
import { accogli } from "../../ui/js/stampe.js";
import { creaStoria } from "../../ui/js/storia.js";

const stampa = (id, x = 0, y = 0, w = 142, h = 98) => ({ id, foto: id, x, y, w, h, angolo: 1 });
const riq = (id, x, y, w, serie = [], misura = "medie", nome = `q${id}`) => ({ id, nome, colore: "blu", x, y, w, misura, serie });
const parete = (stampe, riquadri = []) => structuredClone({ versione: 2, stampe, riquadri });
/** Sei stampe in fila in basso e un riquadro di tre colonne, vuoto. */
const SEI = () => parete([1, 2, 3, 4, 5, 6].map((i) => stampa(i, (i - 1) * 200, 600)), [riq(1, 0, 0, 540)]);
const posizioni = (d) => Object.fromEntries(disposte(d).stampe.map((s) => [s.id, [s.x, s.y, s.w, s.h]]));
const serie = (d, i = 0) => disposte(d).riquadri[i].serie;
/** La stampa presa al centro. */
const presa = (d, id) => ({ s: d.stampe.find((s) => s.id === id), fx: 0.5, fy: 0.5 });
const lascia = (d, ids, punto, preso = ids[0]) => {
  const set = new Set(ids);
  rilascia(d, set, destinazione(disposte(d).riquadri, set, presa(d, preso), punto), new Map(ids.map((id) => [id, punto])));
};

test("sei stampe in tre colonne: numeri da sinistra a destra, dall'alto in basso, dritte e nel posto", () => {
  const d = SEI();
  d.riquadri[0].serie = [1, 2, 3, 4, 5, 6];
  const viste = disposte(d);
  assert.deepEqual(viste.stampe.map((s) => [s.posto, s.x, s.y, s.angolo, s.riquadro]).slice(2, 5), [[2, 354, 52, 0, 1], [3, 22, 180, 0, 1], [4, 188, 180, 0, 1]]);
  assert.deepEqual([viste.riquadri[0].col, viste.riquadri[0].h], [3, 52 + 2 * 128 - 30 + 26]);
  // I dati tengono i valori di fuori.
  assert.deepEqual(d.stampe[0], stampa(1, 0, 600));
});

test("la foto sta intera nel posto, con la cornice di 5, anche verticale, grande o ridimensionata", () => {
  const verticale = stampa(1, 0, 0, 69, 98), enorme = stampa(2, 0, 0, 1000, 670);
  assert.deepEqual(inMisura(verticale, "medie"), { w: 69, h: 98 });
  assert.deepEqual(inMisura(stampa(1), "grandi"), { w: 184.6, h: 126.4 });
  assert.deepEqual(inMisura(enorme, "medie"), { w: 142, h: 98 });
  assert.deepEqual(inMisura(stampa(3, 0, 0, 1010, 60), "medie"), { w: 142, h: 16.6 }, "un panorama");
  assert.deepEqual(inMisura(stampa(1, 0, 0, 5, 5), "medie"), { w: 142, h: 98 }, "una cornice rovinata");
  const d = parete([verticale], [riq(1, 0, 0, 540, [1])]);
  assert.deepEqual(posizioni(d)[1], [58.5, 52, 69, 98]);
});

test("appartenenza dal centro: sul bordo e appena dentro sì, appena fuori no", () => {
  const d = parete([stampa(9, 900, 900)], [riq(1, 0, 0, 540)]);
  const { riquadri } = disposte(d);
  const h = riquadri[0].h;
  const dove = (x, y) => destinazione(riquadri, new Set([9]), presa(d, 9), { x, y });
  for (const p of [[0, 0], [540, h], [1, 1], [539, h - 1]]) assert.ok(dove(...p), String(p));
  for (const p of [[-1, 50], [541, 50], [50, -1], [50, h + 1]]) assert.equal(dove(...p), null, String(p));
  // Presa in un angolo: conta il centro, non il puntatore.
  const angolo = { s: d.stampe[0], fx: 0, fy: 0 };
  assert.equal(destinazione(riquadri, new Set([9]), angolo, { x: 500, y: 50 }), null);
  assert.ok(destinazione(riquadri, new Set([9]), angolo, { x: -60, y: -40 }));
});

test("una alla volta riempiono la serie, anche oltre una riga piena; la 5 sul posto 2 dà 1 5 2 3 4 6", () => {
  const d = SEI();
  for (let i = 1; i <= 6; i++) lascia(d, [i], i <= 3 ? { x: 500, y: 80 } : { x: 500, y: 200 });
  assert.deepEqual(serie(d), [1, 2, 3, 4, 5, 6]);
  lascia(d, [5], { x: 259, y: 101 });
  assert.deepEqual(serie(d), [1, 5, 2, 3, 4, 6]);
});

test("uscita: le seguenti risalgono, la misura di fuori torna, la posizione è quella del rilascio", () => {
  const d = parete([stampa(1, 7, 7, 300, 203.33), stampa(2), stampa(3)], [riq(1, 0, 0, 540, [1, 2, 3], "grandi")]);
  assert.deepEqual(posizioni(d)[1].slice(2), [184.6, 126.4]);
  lascia(d, [1], { x: 900, y: 500 });
  assert.deepEqual(serie(d), [2, 3]);
  assert.deepEqual(posizioni(d)[1], [900, 500, 300, 203.33]);
  assert.equal(d.stampe.at(-1).id, 1, "chi esce va in cima");
  assert.equal(posizioni(d)[2][0], posizioni(parete([stampa(2)], [riq(1, 0, 0, 540, [2], "grandi")]))[2][0]);
});

test("più stampe insieme prendono posti di seguito: prima quelle in serie per numero, poi le sparse in lettura", () => {
  const d = parete(
    [stampa(1, 0, 600), stampa(2, 200, 400), stampa(3), stampa(4), stampa(5)],
    [riq(1, 0, 0, 540, [3, 4]), riq(2, 700, 0, 540, [5])],
  );
  lascia(d, [1, 2, 5, 4], { x: 71, y: 101 }, 1);
  assert.deepEqual([serie(d, 0), serie(d, 1)], [[4, 5, 2, 1, 3], []]);
});

test("lasciata dov'era non cambia nulla e non è un passo di Annulla", () => {
  const d = parete([stampa(1), stampa(2)], [riq(1, 0, 0, 540, [1, 2])]);
  const prima = JSON.stringify(d);
  lascia(d, [2], { x: 259, y: 101 });
  assert.equal(JSON.stringify(d), prima);
});

test("la crescita che copre i vicini non cambia l'appartenenza di nessuno", () => {
  // shortcut in riquadri: finché non c'è la spinta (tappa 5) un riquadro può finire sopra ciò che ha sotto.
  const d = parete([1, 2, 3, 4, 5, 6, 7, 8].map((i) => stampa(i, 20, 200)), [riq(1, 0, 0, 540, [1, 2, 3]), riq(2, 0, 200, 540, [4])]);
  const prima = serie(d, 1);
  lascia(d, [5], { x: 500, y: 180 });
  misura(d, 1, "grandi");
  const [a, b] = disposte(d).riquadri;
  assert.ok(a.y + a.h > b.y, "il primo copre il secondo");
  assert.deepEqual([a.serie, b.serie], [[1, 2, 3, 5], prima]);
  assert.ok(disposte(d).stampe.slice(5).every((s) => s.riquadro === undefined), "le sparse coperte restano sparse");
});

test("nomi unici, colori e misure", () => {
  const d = parete([], [riq(1, 0, 0, 540, [], "medie", "mare"), riq(2, 700, 0, 540, [], "medie", "Mare 2")]);
  assert.equal(nomeUnico(d, "mare"), "mare 3");
  assert.equal(nomeUnico(d, "mare", 1), "mare");
  assert.equal(rinomina(d, 2, "  MARE "), true);
  assert.equal(d.riquadri[1].nome, "MARE 2");
  assert.equal(rinomina(d, 2, " \n "), false);
  assert.equal(rinomina(d, 2, "MARE 2"), false);
  assert.equal(rinomina(d, 2, "x".repeat(200)), true);
  assert.equal(d.riquadri[1].nome.length, 120);
  colora(d, 1, "verde");
  assert.equal(disposte(d).riquadri[0].colore, "verde");
});

test("un riquadro nuovo ha nome e colore liberi, la larghezza minima e si ferma accanto a chi c'è", () => {
  const d = parete([], []);
  const a = nuovoRiquadro(d, { x: 0, y: 0, w: 10 });
  const b = nuovoRiquadro(d, { x: 100, y: 10, w: 518 });
  assert.deepEqual([a, b], [1, 2]);
  assert.deepEqual(d.riquadri.map((q) => [q.nome, q.colore, q.w, q.misura, q.serie]), [["Serie 1", "blu", 330, "medie", []], ["Serie 2", "ambra", 518, "medie", []]]);
  const [primo, secondo] = disposte(d).riquadri;
  assert.ok(secondo.x >= primo.x + primo.w || secondo.y >= primo.y + primo.h, `${secondo.x} ${secondo.y}`);
  assert.deepEqual(accanto({ x: 0, y: 0, w: 100, h: 100 }, [{ x: 90, y: -500, w: 400, h: 1000 }]), { x: -30, y: 0 });
  assert.deepEqual(accanto({ x: 500, y: 0, w: 100, h: 100 }, [{ x: 90, y: 0, w: 400, h: 100 }]), { x: 500, y: 0 });
});

test("eliminare un riquadro lascia le stampe dove si vedono, sparse, con la misura di fuori", () => {
  const d = parete([stampa(1, 5000, 5000, 300, 203.33), stampa(2)], [riq(1, 100, 100, 540, [1, 2], "piccole")]);
  const viste = posizioni(d);
  eliminaRiquadro(d, 1);
  assert.equal(d.riquadri.length, 0);
  for (const s of d.stampe) {
    const [x, y, w, h] = viste[s.id];
    assert.ok(Math.abs(s.x + s.w / 2 - (x + w / 2)) < 0.01 && Math.abs(s.y + s.h / 2 - (y + h / 2)) < 0.01, `stampa ${s.id}`);
  }
  assert.deepEqual([d.stampe[0].w, d.stampe[0].angolo], [300, 1]);
});

test("togliere e duplicare: la serie segue, le copie sono sparse a destra del riquadro", () => {
  const d = parete([stampa(1), stampa(2), stampa(3), stampa(4, 900, 40)], [riq(1, 0, 0, 540, [1, 2, 3])]);
  togliStampe(d, new Set([2]));
  assert.deepEqual([d.riquadri[0].serie, d.stampe.map((s) => s.id)], [[1, 3], [1, 3, 4]]);
  const copie = duplica(d, new Set([1, 3, 4]), () => 0.5);
  assert.deepEqual(copie, [5, 6, 7]);
  const viste = posizioni(d);
  // Quelle del riquadro a destra del suo bordo (540 + 24), ognuna dov'era rispetto all'altra.
  assert.deepEqual([viste[5].slice(0, 2), viste[6].slice(0, 2), viste[7].slice(0, 2)], [[564, 52], [730, 52], [1066, 40]]);
  assert.deepEqual(serie(d), [1, 3]);
  // Un id rimasto in una serie senza stampa non si riusa: la nuova non entra nel riquadro da sola.
  d.riquadri[0].serie.push(40);
  assert.deepEqual(duplica(d, new Set([4])), [41]);
  const g = { dati: d, origine: { x: 0, y: 0 }, colonne: 2, indice: 0, aggiunte: 0, presenti: 0, prima: null };
  d.riquadri[0].serie.push(50);
  assert.equal(accogli(g, [{ id: 99, w: 3, h: 2 }])[0].id, 51);
});

test("le frecce in serie: un posto o una riga, senza uscire dai capi", () => {
  const d = SEI();
  d.riquadri[0].serie = [1, 2, 3, 4, 5, 6];
  spostaDi(d, 5, -1, 0);
  assert.deepEqual(serie(d), [1, 2, 3, 5, 4, 6]);
  spostaDi(d, 5, 0, -1);
  assert.deepEqual(serie(d), [5, 1, 2, 3, 4, 6]);
  spostaDi(d, 5, -1, 0);
  assert.deepEqual(serie(d), [5, 1, 2, 3, 4, 6]);
  spostaDi(d, 5, 0, 5);
  assert.deepEqual(serie(d), [1, 2, 3, 4, 6, 5]);
});

test("Tab e foto grande: le serie nell'ordine dei numeri, riquadri e sparse in ordine di lettura", () => {
  const d = parete(
    [stampa(1, 900, 900), stampa(2), stampa(3), stampa(4), stampa(5, 0, 900)],
    // Il secondo riquadro è a sinistra e più alto: conta il bordo alto, non il centro.
    [riq(1, 700, 10, 540, [4]), riq(2, 0, 0, 330, [3, 2])],
  );
  const giro = ordineTab(disposte(d)).map((v) => v.stampa?.id ?? `q${v.riquadro.id}`);
  assert.deepEqual(giro, [3, 2, "q2", 4, "q1", 5, 1]);
  assert.deepEqual(vicine(disposte(d), 2).map((s) => s.id), [3, 2]);
  assert.deepEqual(vicine(disposte(d), 1).map((s) => s.id), [5, 1]);
});

test("tutta la parete: i riquadri in lettura, di ognuno la serie, le sparse in fondo, le copie due volte", () => {
  const d = parete(
    [stampa(1, 900, 900), stampa(2), stampa(3), { ...stampa(4), foto: 2 }, stampa(5, 0, 900)],
    [riq(1, 700, 10, 540, [4]), riq(2, 0, 0, 330, [3, 2])],
  );
  assert.deepEqual(inParete(disposte(d)).map((s) => s.id), [3, 2, 4, 5, 1]);
  assert.deepEqual(inParete(disposte(d)).map((s) => s.foto), [3, 2, 2, 5, 1]);
  assert.deepEqual(inParete(disposte(parete([]))), []);
});

test("il nome con cui esce", () => {
  assert.equal(nomeUscita("Mare d'inverno", 2, 6, "DSC_1.JPG"), "mare-d'inverno-03.JPG");
  assert.equal(nomeUscita("a/b: c", 0, 100, "x.tif"), "ab-c-001.tif");
  assert.equal(nomeUscita(" /: ", 0, 1000), "serie-0001.jpg");
  assert.equal(nomeUscita("..", 98, 99, "x"), "serie-99.jpg");
});

// Gli stessi casi stanno in motore/esporta_test.go: pagina e app devono coincidere.
test("nomi strani: la stessa regola dell'app", () => {
  for (const [nome, pulito] of [
    ["Fanzine, pagine centrali", "fanzine,-pagine-centrali"],
    ["Citta\u0300 / NOTTE: 1", "città-notte-1"],
    ["a\u0085b\ufeffc\u00a0d\u0007e", "a-b\ufeffc-de"],
    ["İ ΟΔΟΣ", "i\u0307-οδος"],
  ]) assert.equal(nomePulito(nome), pulito, JSON.stringify(nome));
  assert.equal(nomePulito("€".repeat(120)), "€".repeat(66)); // 200 byte, non 200 lettere
});

test("dati rovinati: non cade nulla, la prima serie vince e il resto resta nel file", () => {
  const d = {
    versione: 2,
    stampe: [stampa(1), stampa(2), { id: 3 }, null, stampa(4, NaN, 0)],
    riquadri: [
      null, 7, { id: 1, x: 0, y: 0, w: 540, serie: [1, 1, 99, 3, 4, "2"] },
      { id: 2, x: 700, y: 0, w: 5, nome: 12, colore: "oro", misura: "toString", serie: [1, 2] },
      { id: 2, x: 0, y: 700, w: 540, serie: [2] }, { id: 3, x: null, y: 0, w: 540, serie: [2] }, { id: 4, x: 0, y: 0, w: 540, serie: "no" },
    ],
  };
  const prima = JSON.stringify(d);
  const viste = disposte(d);
  assert.deepEqual(viste.riquadri.map((q) => [q.id, q.nome, q.colore, q.misura, q.w, q.serie]), [
    [1, "Serie", "blu", "medie", 540, [1]], [2, "Serie", "blu", "medie", 330, [2]], [4, "Serie", "blu", "medie", 540, []],
  ]);
  assert.equal(viste.stampe.length, 2);
  ordineTab(viste);
  assert.equal(JSON.stringify(d), prima);
  assert.deepEqual(disposte({}), { stampe: [], riquadri: [] });
  // Alla prima modifica non si cade.
  nuovoRiquadro(d, { x: 0, y: 0, w: 400 });
  togliStampe({ ...d, stampe: d.stampe.filter(Boolean) }, new Set([2]));
});

test("annulla e ripeti di ogni cosa che si fa a un riquadro", () => {
  const d = parete([stampa(1, 0, 600), stampa(2, 200, 600), stampa(3, 400, 600)]);
  const storia = creaStoria(d);
  const passi = [structuredClone(d)];
  for (const azione of [
    () => nuovoRiquadro(d, { x: 0, y: 0, w: 540 }),
    () => lascia(d, [1, 2], { x: 50, y: 60 }),
    () => spostaDi(d, 2, -1, 0),
    () => rinomina(d, 1, "mare"),
    () => colora(d, 1, "rosa"),
    () => misura(d, 1, "grandi"),
    () => duplica(d, new Set([1])),
    () => lascia(d, [2], { x: 900, y: 900 }),
    () => togliStampe(d, new Set([1])),
    () => eliminaRiquadro(d, 1),
  ]) {
    azione();
    storia.segna(d);
    passi.push(structuredClone(d));
  }
  assert.equal(new Set(passi.map((p) => JSON.stringify(p))).size, passi.length, "ogni azione cambia qualcosa");
  for (let i = passi.length - 2; i >= 0; i--) assert.deepEqual(storia.annulla(), passi[i], `annulla ${i}`);
  for (let i = 1; i < passi.length; i++) assert.deepEqual(storia.ripeti(), passi[i], `ripeti ${i}`);
});

// ---------- tappa 4b ----------

const unaSparsa = (id, x, y) => ({ id, foto: id, x, y, w: 142, h: 98, angolo: 0 });
const parete4b = (serie = [1, 2, 3], altri = []) => ({
  versione: 2,
  stampe: [1, 2, 3, 4, 5, 6].map((id) => unaSparsa(id, ((id - 1) % 3) * 200, 600 + Math.floor((id - 1) / 3) * 150)),
  riquadri: [{ id: 1, nome: "mare", colore: "blu", x: 0, y: 0, w: 540, misura: "medie", serie }, ...altri],
});

test("la serie provvisoria: via le trascinate, dentro al posto; i dati non si toccano", () => {
  const d = parete4b([1, 2, 3, 4]), prima = JSON.stringify(d);
  assert.deepEqual(provvisoria(d, new Set([4]), { id: 1, posto: 1 }).riquadri[0].serie, [1, 4, 2, 3]);
  assert.deepEqual(provvisoria(d, new Set([2]), null).riquadri[0].serie, [1, 3, 4]);
  assert.equal(JSON.stringify(d), prima);
});

test("più stampe insieme prendono i posti di seguito: prima quelle in serie, per numero, poi le sparse", () => {
  const d = parete4b([1, 2, 3]);
  rilascia(d, new Set([5, 3, 4, 1]), { id: 1, posto: 0 }, new Map());
  assert.deepEqual(d.riquadri[0].serie, [1, 3, 4, 5, 2]);
});

test("dal Finder: le nuove entrano al posto 2, e il pezzo dopo continua di seguito", () => {
  const d = parete4b([1, 2, 3]);
  assert.equal(inserisci(d, 1, [6, 4], 1), true); // l'ordine del rilascio, non quello di lettura
  assert.equal(inserisci(d, 1, [5], 3), true);
  assert.deepEqual(d.riquadri[0].serie, [1, 6, 4, 5, 2, 3]);
  assert.equal(inserisci(d, 9, [5], 0), false);
});

test("un riquadro disegnato sopra le sparse le prende, per il centro e in ordine di lettura", () => {
  const d = parete4b([]);
  d.stampe = [unaSparsa(1, 200, 800), unaSparsa(2, 20, 810), unaSparsa(3, 100, 660), unaSparsa(4, 700, 700), unaSparsa(5, -80, 700)];
  const id = nuovoRiquadro(d, { x: 0, y: 640, w: 400, h: 300 });
  assert.deepEqual(d.riquadri.find((q) => q.id === id).serie, [3, 2, 1]);
  const vuoto = nuovoRiquadro(d, { x: 900, y: 0, w: 400 }); // senza altezza disegnata non prende nulla
  assert.deepEqual(d.riquadri.find((q) => q.id === vuoto).serie, []);
});

test("il riquadro spostato sopra un altro si ferma accanto, con la sua serie", () => {
  const d = parete4b([1, 2], [{ id: 2, nome: "bosco", colore: "verde", x: 800, y: 0, w: 540, misura: "medie", serie: [] }]);
  spostaRiquadro(d, 1, 300, 10);
  const [a, b] = disposte(d).riquadri;
  assert.equal(sovrapposto(a, [b]), false);
  assert.equal(a.x + a.w + 20, b.x);
  assert.deepEqual(a.serie, [1, 2]);
  assert.equal(d.stampe[0].x, 0); // i valori di fuori restano
});

test("la maniglia: larga almeno il minimo, senza massimo né fermata al vicino; l'altezza può lasciare vuoto", () => {
  const d = parete4b([], [{ id: 2, nome: "bosco", colore: "verde", x: 700, y: 100, w: 540, misura: "medie", serie: [] }]);
  const q = () => disposte(d).riquadri[0];
  allarga(d, 1, 10, 0);
  assert.deepEqual([d.riquadri[0].w, "h" in d.riquadri[0]], [330, false]);
  allarga(d, 1, larghezzaPer(9, "medie"), 0); // oltre il vicino e oltre sei posti
  assert.equal(q().col, 9);
  allarga(d, 1, 700.456, 500.456);
  assert.deepEqual([d.riquadri[0].w, d.riquadri[0].h, q().h], [700.46, 500.46, 500.46]);
  allarga(d, 1, 540); // senza altezza resta quella scelta
  assert.equal(q().h, 500.46);
  allarga(d, 1, 540, 10); // sotto il contenuto: torna a seguirlo
  assert.deepEqual(["h" in d.riquadri[0], q().h], [false, altezza(2, 3, "medie")]);
});

test("il contenuto non esce mai dall'altezza scelta, e lo spazio vuoto si riempie", () => {
  const d = parete([1, 2, 3, 4, 5, 6, 7].map((i) => stampa(i)), [riq(1, 0, 0, 540, [1, 2, 3])]);
  const q = () => disposte(d).riquadri[0];
  allarga(d, 1, 540, 320);
  inserisci(d, 1, [4], 3);
  assert.equal(q().h, 320, "c'è posto: non cresce");
  inserisci(d, 1, [5, 6, 7], 4);
  assert.equal(q().h, altezza(7, 3, "medie"), "tre righe non stanno in 320");
  togliStampe(d, new Set([4, 5, 6, 7]));
  assert.equal(q().h, 320, "l'altezza scelta torna");
  allarga(d, 1, 330, 100); // una colonna sola: tre righe
  assert.deepEqual(["h" in d.riquadri[0], q().h], [false, altezza(3, 1, "medie")]);
});

test("un'altezza rovinata nei dati non conta, e la maniglia la toglie", () => {
  for (const h of ["900", NaN, -500, null, Infinity, {}]) {
    const d = parete([], [riq(1, 0, 0, 540)]);
    d.riquadri[0].h = h;
    assert.equal(disposte(d).riquadri[0].h, altezza(0, 3, "medie"), String(h));
    allarga(d, 1, 600);
    assert.equal("h" in d.riquadri[0], false, String(h));
  }
});

test("un riquadro disegnato alto tiene la sua altezza, e gli sta accanto per intero", () => {
  const d = parete([], [riq(1, 0, 400, 540)]);
  nuovoRiquadro(d, { x: 0, y: 0, w: 540, h: 700 });
  const [sopra, nuovo] = disposte(d).riquadri;
  assert.equal(nuovo.h, 700);
  assert.equal(sovrapposto(nuovo, [sopra]), false);
  nuovoRiquadro(d, { x: 2000, y: 0, w: 540, h: altezza(0, 3, "medie") });
  assert.equal("h" in d.riquadri[2], false, "alto quanto il contenuto: lo segue");
});

/** La modifica con lo spazio intorno, come `cambia` in pareti.js. */
const cresci = (d, modifica) => {
  const { riquadri } = disposte(d);
  modifica(d);
  faiSpazio(riquadri, d);
};
/** Nessun riquadro tocca un altro riquadro o una sparsa. */
const spaziati = (d) => {
  const v = disposte(d);
  return v.riquadri.every((q) => !sovrapposto(q, [...v.riquadri.filter((r) => r !== q), ...v.stampe.filter((s) => s.riquadro === undefined)]));
};
const dove = (d) => [...d.riquadri.map((q) => [q.x, q.y]), ...d.stampe.map((s) => [s.x, s.y])];

test("il riquadro che cresce spinge a cascata i riquadri e le sparse, senza inghiottirle", () => {
  const d = parete([...[1, 2, 3].map((i) => stampa(i)), stampa(4, 100, 240), stampa(5, 100, 750), stampa(9, 2000, 0)],
    [riq(1, 0, 0, 540, [1, 2, 3]), riq(2, 0, 360, 540), riq(3, 0, 560, 540)]);
  cresci(d, (p) => misura(p, 1, "grandi"));
  assert.ok(spaziati(d));
  assert.deepEqual(serie(d), [1, 2, 3], "nessuna sparsa è entrata");
  const [primo, secondo, terzo] = disposte(d).riquadri;
  // Il riquadro di 2 righe spinge la sparsa, la sparsa il secondo, il secondo il terzo, il terzo l'altra sparsa.
  assert.equal(d.stampe[3].y, primo.h + 20);
  assert.equal(secondo.y, d.stampe[3].y + 98 + 20);
  assert.equal(terzo.y, secondo.y + secondo.h + 20);
  assert.equal(d.stampe[4].y, terzo.y + terzo.h + 20);
  assert.deepEqual([d.stampe[5].x, d.stampe[5].y], [2000, 0], "chi non è toccato sta dov'è");
});

test("un riquadro spinto non inghiotte la sparsa che aveva sotto un lembo", () => {
  const d = parete([...[1, 2, 3].map((i) => stampa(i)), stampa(4, 100, 500)], [riq(1, 0, 0, 540, [1, 2, 3]), riq(2, 0, 360, 540)]);
  cresci(d, (p) => misura(p, 1, "grandi"));
  assert.ok(spaziati(d));
});

test("il riquadro che si stringe o resta com'è non muove nessuno", () => {
  const d = parete([...[1, 2, 3, 4].map((i) => stampa(i)), stampa(5, 20, 300)], [riq(1, 0, 0, 540, [1, 2, 3, 4], "grandi"), riq(2, 600, 0, 540)]);
  const prima = dove(d);
  cresci(d, (p) => misura(p, 1, "piccole"));
  cresci(d, (p) => rinomina(p, 2, "altro"));
  assert.deepEqual(dove(d), prima);
});

test("più stampe, la maniglia e un riquadro nuovo fanno spazio", () => {
  const d = parete([...[1, 2, 3].map((i) => stampa(i)), stampa(4, 900, 0), stampa(5, 20, 190), stampa(6, 600, 40)], [riq(1, 0, 0, 540, [1, 2, 3])]);
  cresci(d, (p) => inserisci(p, 1, [4], 3));
  assert.ok(spaziati(d), "una riga in più");
  cresci(d, (p) => allarga(p, 1, 700));
  assert.ok(spaziati(d), "la maniglia: la sparsa di fianco va a destra");
  assert.equal(d.stampe[5].x, 720);
  cresci(d, (p) => nuovoRiquadro(p, { x: 1000, y: 0, w: 400, h: 0 }));
  cresci(d, (p) => nuovoRiquadro(p, { x: 0, y: 600, w: 400, h: 0 }));
  assert.ok(spaziati(d));
  cresci(d, (p) => allarga(p, 1, 700, 900));
  assert.ok(spaziati(d), "più alto: chi è sotto scende");
});

test("Riordina un riquadro: i nomi e le date delle sue foto, o null se è già così", () => {
  const d = SEI();
  d.riquadri[0].serie = [1, 2, 3];
  const schede = { 1: { nome: "DSC_10.jpg", scatto: "2026-09-14T16:00:00" }, 2: { nome: "DSC_9.jpg" }, 3: { nome: "DSC_11.jpg", scatto: "2026-09-13T16:00:00" } };
  const scheda = (id) => schede[id];
  assert.deepEqual(riordinata(d, 1, "nome", scheda), [2, 1, 3]);
  assert.deepEqual(riordinata(d, 1, "data", scheda), [3, 1, 2]);
  d.riquadri[0].serie = [2, 1, 3];
  assert.equal(riordinata(d, 1, "nome", scheda), null);
  assert.equal(riordinata(d, 7, "nome", scheda), null);
});

test("⌥← due volte: dal posto 5 al 3", () => {
  const d = SEI();
  d.riquadri[0].serie = [1, 2, 3, 4, 5, 6];
  spostaDi(d, 5, -1, 0);
  spostaDi(d, 5, -1, 0);
  assert.equal(disposte(d).stampe.find((s) => s.id === 5).posto, 2);
});

test("oltre sei posti per riga: disegnando, cambiando misura e con la maniglia", () => {
  const d = parete([], [riq(1, 0, 0, larghezzaPer(8, "medie"))]);
  misura(d, 1, "piccole");
  assert.equal(d.riquadri[0].w, larghezzaPer(8, "medie"), "la misura non stringe il riquadro");
  assert.ok(disposte(d).riquadri[0].col > 8);
  nuovoRiquadro(d, { x: 0, y: 2000, w: 5000, h: 0 });
  assert.equal(d.riquadri[1].w, 5000);
  assert.ok(disposte(d).riquadri[1].col > 6);
});

test("un riquadro lasciato sopra una sparsa la spinge fuori; la sparsa portata dentro non entra", () => {
  const d = parete([stampa(1, 700, 40)], [riq(1, 0, 0, 540)]);
  cresci(d, (p) => spostaRiquadro(p, 1, 400, 0));
  assert.ok(spaziati(d));
  assert.deepEqual(serie(d), []);
  assert.equal(d.riquadri[0].x, 400, "il riquadro resta dove l'hanno lasciato");
  cresci(d, (p) => Object.assign(p.stampe[0], { x: 450, y: 40 })); // le frecce
  assert.deepEqual([serie(d), d.stampe[0].x], [[], 450]);
});


test("Sposta in riquadro: in fondo nell'ordine in cui sono; fuori, in un posto libero; chi è già lì resta", () => {
  const s = (id, x = 0, y = 900) => ({ id, foto: id, x, y, w: 142, h: 98 });
  const q = (id, x, serie) => ({ id, nome: `S${id}`, colore: "blu", misura: "medie", x, y: 0, w: 540, serie });
  const dati = { stampe: [s(1), s(2), s(3), s(4, 300), s(5, 0), s(6, 600, 0)], riquadri: [q(1, 0, [3, 1]), q(2, 1200, [2])] };
  assert.equal(spostaIn(dati, new Set([4, 5, 1, 2]), 2), 3);
  assert.deepEqual(dati.riquadri.map((r) => r.serie), [[3], [2, 1, 5, 4]]);
  assert.equal(spostaIn(dati, new Set([2, 1]), 2), 0);
  // La 6 è sparsa a destra di S1: le uscite non le finiscono sopra, né sopra un riquadro.
  assert.equal(spostaIn(dati, new Set([2, 1, 5, 4, 3, 6]), null), 5);
  assert.deepEqual(dati.riquadri.map((r) => r.serie), [[], []]);
  const d = disposte(dati);
  const fuori = d.stampe.filter((v) => v.id !== 6);
  for (const a of fuori) {
    for (const b of [...d.riquadri, ...d.stampe]) if (a !== b) assert.equal(toccano(a, b), false, `${a.id} sopra ${b.id}`);
  }
  assert.equal(spostaIn(dati, new Set([1]), 9), 0, "il riquadro non c'è");
});

test("due riquadri impilati: il primo posto di quello sotto è suo, anche se quello sopra è pieno e creato dopo", () => {
  const d = parete([1, 2, 3].map((i) => stampa(i)).concat(stampa(9, 900, 900)), [riq(1, 0, 0, 540), riq(2, 0, 0, 540, [1, 2, 3])]);
  d.riquadri[0].y = disposte(d).riquadri[1].h + 20;
  const sotto = d.riquadri[0].y;
  const dove = (x, y) => destinazione(disposte(d).riquadri, new Set([9]), presa(d, 9), { x, y });
  assert.deepEqual(dove(93, sotto + 101), { id: 1, posto: 0 });
  assert.equal(dove(93, sotto + 1).id, 1);
  // Nello spazio fra i due si entra ancora in fondo a quello pieno.
  assert.equal(dove(93, sotto - 10).id, 2);
});

test("↑ in prima riga e ↓ in ultima non fanno nulla", () => {
  const d = SEI();
  d.riquadri[0].serie = [1, 2, 3, 4, 5, 6];
  spostaDi(d, 3, 0, -1);
  spostaDi(d, 4, 0, 1);
  assert.deepEqual(serie(d), [1, 2, 3, 4, 5, 6]);
});

test("accanto: con mille stampe in griglia il posto libero si trova in fretta", () => {
  const griglia = Array.from({ length: 1000 }, (_, i) => ({ x: (i % 40) * 170, y: Math.floor(i / 40) * 130, w: 142, h: 98 }));
  const prima = performance.now();
  const p = accanto({ x: 3000, y: 1500, w: 142, h: 98 }, griglia);
  const ms = performance.now() - prima;
  assert.ok(!sovrapposto({ ...p, w: 142, h: 98 }, griglia));
  assert.ok(ms < 500, `${ms} ms`);
});

// Come `esportaTutti` in motore/esporta.go: l'anteprima di «Esporta tutti» mostra questi nomi.
test("cartelle di «Esporta tutti»: due nomi uguali una volta puliti escono come mare e mare 2", () => {
  assert.deepEqual(cartelle(["Mare", "mare ", "mare 2", "MARE", "/", "Città", "Citta\u{300}"]),
    ["mare", "mare 2", "mare-2", "mare 3", "serie", "città", "città 2"]);
});
