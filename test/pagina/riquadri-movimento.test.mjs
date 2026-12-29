// I riquadri in movimento (SPEC §5): le altre fanno posto mentre si trascina, scivolando; il
// riquadro si sposta e si ridimensiona.
import test from "node:test";
import assert from "node:assert/strict";
import { apri, libera } from "./comune.mjs";

const ora = Date.now();
const foto = (id) => ({ id, w: 6000, h: 4000, nome: `DSC_${1000 + id}.jpg`, chiave: `${id}-1-2` });
const stampa = (id, x, y) => ({ id, foto: id, x, y, w: 142, h: 98, angolo: 2 });
const riq = (id, x, y, serie = [], altro) => ({ id, nome: `Serie ${id}`, colore: "blu", x, y, w: 540, misura: "medie", serie, ...altro });
const SEI = [1, 2, 3, 4, 5, 6].map((i) => stampa(i, ((i - 1) % 3) * 180, i <= 3 ? 420 : 560));
const fine = { saltati: 0, illeggibili: [], negate: [], errore: null };

async function parete(stampe = SEI, riquadri = [riq(1, 0, 0, [1, 2, 3, 4, 5])], opzioni = {}) {
  const p = await apri({
    pareti: [{ id: 1, nome: "mare", modificata: ora, foto: stampe.length }],
    dati: { 1: { versione: 2, stampe: structuredClone(stampe), riquadri: structuredClone(riquadri) } },
    foto: Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i + 1, foto(i + 1)])),
  }, { width: 1440, height: 860 });
  if (opzioni.ridotto) await p.emulateMedia({ reducedMotion: "reduce" });
  await p.locator(".apri").first().click();
  await p.locator(".stampa, .riquadro").first().waitFor({ state: "attached" });
  await fotogramma(p);
  return p;
}

const fotogramma = (p) => p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
const una = (p, id) => p.locator(`.stampa[data-id="${id}"]`);
const quadro = (p, id = 1) => p.locator(`.riquadro[data-id="${id}"]`);
const dati = async (p) => {
  await p.evaluate(() => window.parete.salvaPerUscire());
  return p.evaluate(() => structuredClone(window.finto.dati[1]));
};
const serie = async (p, id = 1) => (await dati(p)).riquadri.find((q) => q.id === id).serie;
const schermo = (p, x, y) => p.evaluate(([x, y]) => {
  const m = new DOMMatrix(document.querySelector(".mondo").style.transform);
  const t = document.querySelector("#parete"), r = t.getBoundingClientRect(); // la zona libera sta dentro il bordo
  return { x: r.x + t.clientLeft + m.e + x * m.a, y: r.y + t.clientTop + m.f + y * m.a };
}, [x, y]);
const posto = (p, i, qx = 0, qy = 0) => schermo(p, qx + 22 + (i % 3) * 166 + 71, qy + 52 + Math.floor(i / 3) * 128 + 49);
const rett = (el) => el.evaluate((e) => e.getBoundingClientRect().toJSON());
async function centro(p, id) {
  const r = await rett(una(p, id));
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}
async function premi(p, da, a) {
  await p.mouse.move(da.x, da.y);
  await p.mouse.down();
  await p.mouse.move(a.x, a.y, { steps: 4 });
  await fotogramma(p);
}
async function lascia(p) {
  await p.mouse.up();
}
async function trascina(p, da, a) {
  await premi(p, da, a);
  await lascia(p);
}
const numeri = (p) => p.locator(".stampa").evaluateAll((s) => s
  .sort((a, b) => a.dataset.id - b.dataset.id)
  .map((e) => e.querySelector(".pallino").textContent));
/** La transizione che ha davvero: «proprietà durata», o "" se nessuna. */
const transizione = (p, sel) => p.locator(sel).evaluate((e) => {
  const c = getComputedStyle(e);
  return parseFloat(c.transitionDuration) ? `${c.transitionProperty} ${c.transitionDuration}` : "";
});
const dove = (p, id) => una(p, id).evaluate((e) => {
  const m = new DOMMatrix(e.style.transform);
  return [Math.round(m.e), Math.round(m.f)];
});
/** A meno di un punto: il puntatore va a pixel interi. */
const vicino = (a, b) => assert.ok(a.every((v, i) => Math.abs(v - b[i]) <= 1), `${a} invece di ${b}`);
const lento = (p) => p.evaluate(() => document.documentElement.style.setProperty("--scivola-durata", "4s"));

test("mentre si trascina le altre fanno posto e i numeri cambiano; i dati solo al rilascio, un passo", async () => {
  const p = await parete();
  await premi(p, await centro(p, 5), await posto(p, 1));
  assert.deepEqual(await numeri(p), ["1", "3", "4", "5", "2", ""]);
  assert.deepEqual(await dove(p, 2), [354, 52], "scivola al posto 3");
  assert.equal(await transizione(p, '.stampa[data-id="2"]'), "transform 0.2s");
  assert.equal(await transizione(p, '.stampa[data-id="5"]'), "", "chi è in mano segue il puntatore");
  assert.equal(await transizione(p, '.stampa[data-id="1"]'), "", "chi non cambia posto non si tocca");
  assert.equal(await p.locator(".targhetta").isVisible(), false);
  assert.equal(await p.locator(".guida").count(), 0, "dentro un riquadro niente guide");
  assert.equal(await p.evaluate(() => window.finto.chiamate.filter((c) => c[0] === "salva").length), 0);
  await lascia(p);
  assert.deepEqual(await serie(p), [1, 5, 2, 3, 4]);
  await p.keyboard.press("Meta+z");
  assert.deepEqual(await serie(p), [1, 2, 3, 4, 5]);
  assert.deepEqual(await dove(p, 2), [188, 52]);
  assert.equal(await transizione(p, '.stampa[data-id="2"]'), "", "annulla non scivola");
});

test("da lontano e con le frecce niente scivola", async () => {
  const p = await parete();
  await p.mouse.click(...Object.values(await centro(p, 5)));
  await p.keyboard.press("ArrowLeft");
  assert.deepEqual(await serie(p), [1, 2, 3, 5, 4]);
  assert.equal(await transizione(p, '.stampa[data-id="4"]'), "");
  for (let i = 0; i < 6; i++) await p.keyboard.press("Meta+-");
  await p.locator("#parete.lontano").waitFor();
  await premi(p, await centro(p, 4), await posto(p, 0));
  assert.equal(await transizione(p, '.stampa[data-id="1"]'), "");
  await lascia(p);
});

test("con Riduci movimento i posti cambiano senza scivolare", async () => {
  const p = await parete(SEI, undefined, { ridotto: true });
  await premi(p, await centro(p, 5), await posto(p, 0));
  assert.deepEqual(await numeri(p), ["2", "3", "4", "5", "1", ""]);
  for (const id of [1, 2, 3, 4]) assert.equal(await transizione(p, `.stampa[data-id="${id}"]`), "");
  await lascia(p);
  assert.equal(await transizione(p, '.stampa[data-id="5"]'), "");
  assert.deepEqual(await serie(p), [5, 1, 2, 3, 4]);
});

test("una sparsa entra alla misura del riquadro, presa nello stesso punto; riportata fuori torna com'era", async () => {
  const p = await parete(SEI, [riq(1, 0, 0, [1, 2, 3], { misura: "grandi", w: 660 })]);
  const c = await centro(p, 6), r = await rett(una(p, 6));
  const presa = { x: r.x + r.width * 0.25, y: r.y + r.height * 0.5 };
  const sopra = await schermo(p, 40, 100);
  await premi(p, presa, sopra);
  const g = await rett(una(p, 6));
  assert.ok(g.width > r.width * 1.2, `${g.width} ${r.width}`);
  assert.ok(Math.abs(g.x + g.width * 0.25 - sopra.x) < 1 && Math.abs(g.y + g.height * 0.5 - sopra.y) < 1, "il punto preso resta sotto il puntatore");
  assert.deepEqual(await numeri(p), ["2", "3", "4", "", "", "1"]);
  await p.mouse.move(c.x, c.y, { steps: 4 });
  await fotogramma(p);
  assert.equal(await una(p, 6).locator(".pallino").textContent(), "");
  assert.ok(Math.abs((await rett(una(p, 6))).width - r.width) < 1);
  assert.deepEqual(await numeri(p), ["1", "2", "3", "", "", ""]);
  await lascia(p);
  assert.deepEqual(await serie(p), [1, 2, 3]);
});

test("Esc a metà trascinamento dentro un riquadro: serie e posti com'erano, subito", async () => {
  const p = await parete();
  await premi(p, await centro(p, 6), await posto(p, 0));
  assert.equal(await quadro(p).locator(".meta").textContent(), "6 foto");
  await p.keyboard.press("Escape");
  await p.mouse.up();
  assert.deepEqual(await numeri(p), ["1", "2", "3", "4", "5", ""]);
  assert.deepEqual(await dove(p, 1), [22, 52]);
  assert.deepEqual(await dove(p, 6), [360, 560]);
  assert.equal(await transizione(p, '.stampa[data-id="1"]'), "");
  assert.equal(await quadro(p).locator(".meta").textContent(), "5 foto");
  assert.deepEqual(await serie(p), [1, 2, 3, 4, 5]);
});

test("da un riquadro all'altro: chi resta risale, l'altro fa posto, il colore cambia; l'altezza cala dopo", async () => {
  const p = await parete(SEI, [riq(1, 0, 0, [1, 2, 3, 4]), riq(2, 600, 0, [5, 6], { colore: "verde" })]);
  await premi(p, await centro(p, 4), await posto(p, 0, 600, 0));
  assert.deepEqual(await numeri(p), ["1", "2", "3", "1", "2", "3"]);
  assert.equal(await una(p, 4).evaluate((e) => e.classList.contains("c-verde")), true);
  const alto = () => quadro(p).evaluate((e) => [e.style.height, getComputedStyle(e).height, getComputedStyle(e).transitionDelay]);
  assert.equal((await alto())[0], "176px");
  assert.match((await alto())[2], /0\.2s/);
  await p.waitForTimeout(400);
  assert.equal((await alto())[1], "176px");
  await lascia(p);
  assert.deepEqual([await serie(p, 1), await serie(p, 2)], [[1, 2, 3], [4, 5, 6]]);
});

test("più stampe insieme prendono posti di seguito, nell'ordine che avevano", async () => {
  const p = await parete(SEI, [riq(1, 0, 0, [1, 2, 3])]);
  await p.mouse.click(...Object.values(await centro(p, 6)));
  await p.keyboard.down("Meta");
  await p.mouse.click(...Object.values(await centro(p, 2)));
  await p.mouse.click(...Object.values(await centro(p, 5)));
  await p.keyboard.up("Meta");
  await premi(p, await centro(p, 5), await posto(p, 0));
  assert.deepEqual(await numeri(p), ["4", "1", "5", "", "2", "3"]);
  await lascia(p);
  assert.deepEqual(await serie(p), [2, 5, 6, 1, 3]);
  assert.equal(await p.locator("#annuncio").textContent(), "3 stampe in Serie 1, posto 2 di 5");
});

test("ripresa mentre scivola, parte da dove si vede", async () => {
  const p = await parete();
  await lento(p);
  await premi(p, await centro(p, 5), await posto(p, 0));
  await p.waitForTimeout(300);
  await lascia(p);
  const a = await rett(una(p, 2)); // in cammino dal posto 2 al 3
  const arrivo = await posto(p, 2);
  assert.ok(Math.abs(a.x + a.width / 2 - arrivo.x) > 20, "sta ancora scivolando");
  // In alto a destra: la 3, andando a capo, le passa sopra il centro.
  const presa = { x: a.x + a.width - 8, y: a.y + 8 };
  await p.mouse.move(presa.x, presa.y);
  await p.mouse.down();
  const vista = await rett(una(p, 2));
  await p.mouse.move(presa.x, presa.y + 200, { steps: 2 });
  await fotogramma(p);
  const b = await rett(una(p, 2));
  assert.ok(Math.abs(b.x - vista.x) < 25 && Math.abs(b.y - vista.y - 200) < 25, `${b.x - vista.x} ${b.y - vista.y}`);
  assert.equal(await transizione(p, '.stampa[data-id="2"]'), "");
  await lascia(p);
});

test("un riquadro di 60 fra 500 stampe: dentro lo stesso posto si muove solo chi è in mano", async () => {
  const stampe = Array.from({ length: 500 }, (_, i) => ({ ...stampa(i + 1, (i % 25) * 160, 2000 + Math.floor(i / 25) * 120), foto: 1 }));
  const p = await parete(stampe, [riq(1, 0, 0, stampe.slice(0, 60).map((s) => s.id), { w: 1020 })]);
  await p.keyboard.press("Meta+-");
  await fotogramma(p);
  const da = await centro(p, 60), a = await centro(p, 1);
  await premi(p, da, a);
  assert.equal(await una(p, 60).locator(".pallino").textContent(), "1");
  assert.equal(await una(p, 59).locator(".pallino").textContent(), "60");
  await p.evaluate(() => {
    window.toccati = new Set();
    new MutationObserver((m) => m.forEach((r) => r.target.closest(".mat") /* le foto che arrivano */ || window.toccati.add(r.target.closest(".stampa, .riquadro, .mondo > *")?.dataset.id ?? r.target.className)))
      .observe(document.querySelector(".mondo"), { subtree: true, attributes: true, childList: true });
  });
  for (let i = 1; i <= 5; i++) {
    await p.mouse.move(a.x + i, a.y);
    await fotogramma(p);
  }
  const toccati = await p.evaluate(() => [...window.toccati].filter((t) => t && t !== "maniglie" && t !== "targhetta"));
  assert.deepEqual(toccati, ["60"]);
  await lascia(p);
});

test("dal Finder le foto entrano dal posto sotto il puntatore, anche a pezzi, e si annulla tutto insieme", async () => {
  const p = await parete(SEI.slice(0, 3), [riq(1, 0, 0, [1, 2, 3])]);
  const app = (f, d) => p.evaluate(([f, d]) => window.parete[f](d), [f, d]);
  const punto = await posto(p, 1);
  await app("rilascio", { giro: 1, x: punto.x, y: punto.y });
  await app("entrate", { giro: 1, totale: 3, foto: [foto(7), foto(8)], fine: null });
  await app("entrate", { giro: 1, totale: 3, foto: [foto(9)], fine });
  const d = await dati(p);
  const nuove = d.stampe.slice(3).map((s) => s.id);
  assert.deepEqual(d.riquadri[0].serie, [1, ...nuove, 2, 3]);
  await p.keyboard.press("Meta+z");
  assert.deepEqual((await dati(p)).stampe.length, 3);
  assert.deepEqual(await serie(p), [1, 2, 3]);
});

test("un riquadro disegnato sopra le sparse le prende in ordine di lettura, scivolando", async () => {
  const p = await parete(SEI, []);
  await p.keyboard.down("Alt");
  await premi(p, await schermo(p, -20, 390), await schermo(p, 520, 540));
  await p.mouse.up();
  await p.keyboard.up("Alt");
  assert.deepEqual(await serie(p), [1, 2, 3]);
  assert.equal(await transizione(p, '.stampa[data-id="1"]'), "transform 0.2s");
  assert.deepEqual(await numeri(p), ["1", "2", "3", "", "", ""]);
  assert.equal(await p.locator("#annuncio").textContent(), "Creato il riquadro Serie 1, 3 foto");
  await p.keyboard.press("Meta+z");
  assert.equal(await p.locator(".riquadro").count(), 0);
  assert.deepEqual(await dove(p, 1), [0, 420]);
});

test("il riquadro si sposta dall'intestazione con le stampe; sopra un altro si ferma accanto; frecce", async () => {
  const p = await parete(SEI, [riq(1, 0, 0, [1, 2]), riq(2, 700, 0, [3])]);
  const testa = await schermo(p, 400, 24);
  await premi(p, testa, await schermo(p, 500, 224));
  vicino(await dove(p, 1), [122, 252]);
  assert.equal(await transizione(p, '.stampa[data-id="1"]'), "", "segue il puntatore");
  await lascia(p);
  let d = await dati(p);
  vicino([d.riquadri[0].x, d.riquadri[0].y, d.stampe[0].x], [100, 200, 0]);
  await p.keyboard.press("Meta+z");
  assert.deepEqual(await dove(p, 1), [22, 52]);

  await trascina(p, testa, await schermo(p, 660, 34)); // entrerebbe in quello di destra
  d = await dati(p);
  assert.equal(d.riquadri[0].x + 540 + 20, d.riquadri[1].x);
  assert.deepEqual(d.riquadri.map((q) => q.serie), [[1, 2], [3]]);

  const { y } = d.riquadri[0]; // vicino a 10, dal puntatore
  await p.keyboard.press("Shift+ArrowDown");
  await p.keyboard.press("ArrowLeft");
  d = await dati(p);
  assert.deepEqual([d.riquadri[0].x, d.riquadri[0].y], [139, y + 10]);
  for (let i = 0; i < 3; i++) await p.keyboard.press("Shift+ArrowRight"); // contro l'altro si ferma
  assert.equal((await dati(p)).riquadri[0].x, 159);
});

const angolo = async (p, id = 1) => {
  const m = await rett(quadro(p, id).locator(".maniglia-r"));
  return { x: m.x + m.width / 2, y: m.y + m.height / 2 };
};
const misure = (p, id = 1) => quadro(p, id).evaluate((e) => [parseFloat(e.style.width), parseFloat(e.style.height)]);
const scritto = async (p, i = 0) => {
  const q = (await dati(p)).riquadri[i];
  return [q.x, q.y, q.w, q.h];
};

test("la maniglia allarga: le colonne seguono, i numeri no; il vicino si scansa dal vivo; un passo solo", async () => {
  const p = await parete(SEI, [riq(1, 0, 0, [1, 2, 3, 4, 5, 6]), riq(2, 900, 0)]);
  const maniglia = quadro(p).locator(".maniglia-r");
  assert.equal(await maniglia.getAttribute("aria-label"), "Dimensioni del riquadro Serie 1, 3 posti per riga, 2 righe");
  assert.equal(await maniglia.evaluate((e) => getComputedStyle(e).cursor), "nwse-resize");
  const m = await angolo(p), da = { x: Math.round(m.x), y: Math.round(m.y) };
  const z = await p.evaluate(() => new DOMMatrix(document.querySelector(".mondo").style.transform).a);
  // La parete non è in scala 1: circa 700 punti del mondo, a pixel interi perché WebKit arrotonda il puntatore.
  const a = { x: da.x + Math.round(700 * z), y: da.y }, largo = 540 + (a.x - da.x) / z;
  await premi(p, da, a); // il vicino è a 900: si passa oltre
  vicino(await misure(p), [largo, 304]);
  assert.equal(await p.locator("#parete").getAttribute("data-misura"), "se");
  assert.deepEqual(await dove(p, 4), [520, 52]);
  assert.equal(await transizione(p, '.stampa[data-id="4"]'), "transform 0.2s");
  assert.deepEqual(await numeri(p), ["1", "2", "3", "4", "5", "6"]);
  assert.deepEqual(await dove(p, 6), [852, 52], "sei in fila");
  const vicino2 = () => quadro(p, 2).evaluate((e) => e.style.transform);
  assert.equal(await vicino2(), "translate(900px, 324px)", "scende sotto, mentre si tira");
  assert.deepEqual(await scritto(p), [0, 0, 540, undefined], "i dati solo al rilascio");

  await p.mouse.move(da.x, da.y, { steps: 4 }); // indietro nello stesso gesto
  await fotogramma(p);
  assert.equal(await vicino2(), "translate(900px, 0px)");
  await p.mouse.move(a.x, a.y, { steps: 4 });
  await fotogramma(p);
  await lascia(p);
  const [, , w, h] = await scritto(p);
  vicino([w, h], [largo, 304]);
  assert.equal((await scritto(p, 1))[0], 900);
  vicino([(await scritto(p, 1))[1]], [324]);
  await p.keyboard.press("Meta+z"); // uno solo
  assert.deepEqual(await scritto(p), [0, 0, 540, undefined]);
  assert.deepEqual(await scritto(p, 1), [900, 0, 540, undefined]);
  assert.deepEqual(await dove(p, 4), [22, 180]);
});

test("la maniglia in altezza: spazio vuoto, mai sotto le stampe, senza ritardo; Esc rimette tutto", async () => {
  const p = await parete(SEI, [riq(1, 0, 0, [1, 2, 3, 4, 5])]); // la 6 è sparsa sotto, a y 560
  await lento(p);
  const da = await angolo(p);
  await premi(p, da, { x: da.x, y: da.y + 320 });
  assert.deepEqual(await misure(p), [540, 624]);
  assert.deepEqual(await dove(p, 1), [22, 52], "le stampe restano dove sono");
  assert.deepEqual(await dove(p, 6), [360, 644], "la sparsa si scansa");
  await p.mouse.move(da.x, da.y + 100, { steps: 2 });
  await fotogramma(p);
  assert.equal(await quadro(p).evaluate((e) => getComputedStyle(e).height), "404px", "abbassato: subito");
  assert.deepEqual(await dove(p, 6), [360, 560], "torna");
  await p.mouse.move(da.x, da.y - 200, { steps: 2 });
  await fotogramma(p);
  assert.deepEqual(await misure(p), [540, 304], "non scende sotto le stampe");
  await p.mouse.move(da.x, da.y + 320, { steps: 2 });
  await fotogramma(p);
  await p.keyboard.press("Escape");
  await p.mouse.up();
  assert.deepEqual(await misure(p), [540, 304]);
  assert.deepEqual(await dove(p, 6), [360, 560]);
  assert.deepEqual(await scritto(p), [0, 0, 540, undefined]);

  // pointercancel: come Esc.
  await premi(p, da, { x: da.x + 100, y: da.y + 320 });
  await p.locator("#parete").evaluate((e) => e.dispatchEvent(new PointerEvent("pointercancel", { pointerId: 1, bubbles: true })));
  await p.mouse.up();
  assert.deepEqual(await misure(p), [540, 304]);
  assert.deepEqual(await dove(p, 6), [360, 560]);
  assert.deepEqual(await scritto(p), [0, 0, 540, undefined]);

  // Al rilascio nessun ritorno a com'era: né il riquadro né la sparsa spinta.
  const visti = () => p.evaluate(() => [getComputedStyle(document.querySelector('.riquadro')).height,
    new DOMMatrix(getComputedStyle(document.querySelector('.stampa[data-id="6"]')).transform).f]);
  await premi(p, da, { x: da.x, y: da.y + 320 });
  await p.waitForTimeout(4200); // la sparsa è arrivata
  await lascia(p);
  assert.deepEqual(await visti(), ["624px", 644]);
  assert.deepEqual(await scritto(p), [0, 0, 540, 624]);
  const basso = await angolo(p);
  await trascina(p, basso, { x: basso.x, y: basso.y - 220 });
  assert.equal((await visti())[0], "404px", "stringendo, niente ritardo nemmeno al rilascio");
  assert.deepEqual(await scritto(p), [0, 0, 540, 404]);
  await p.keyboard.press("Meta+z"); // un trascinamento, un passo
  assert.deepEqual(await scritto(p), [0, 0, 540, 624]);
  await p.keyboard.press("Meta+z");
  assert.deepEqual(await scritto(p), [0, 0, 540, undefined]);
});

test("premere la maniglia, o tornare al punto di partenza, non è un passo di Annulla", async () => {
  const p = await parete(SEI, [riq(1, 0, 0, [1, 2, 3])]);
  await p.mouse.click(...Object.values(await centro(p, 4)));
  await p.keyboard.press("ArrowLeft"); // il passo che ⌘Z deve ritrovare
  const mosso = (await dati(p)).stampe[3].x;
  const da = await angolo(p);
  await p.mouse.move(da.x, da.y);
  await p.mouse.down();
  await lascia(p);
  await premi(p, da, { x: da.x + 100, y: da.y + 150 });
  await p.mouse.move(da.x, da.y, { steps: 4 });
  await fotogramma(p);
  await lascia(p);
  await trascina(p, da, { x: da.x, y: da.y - 100 }); // già sul contenuto
  assert.deepEqual(await misure(p), [540, 176]);
  assert.deepEqual(await scritto(p), [0, 0, 540, undefined]);
  await p.keyboard.press("Meta+z");
  assert.equal((await dati(p)).stampe[3].x, mosso + 1);
});

test("le frecce sulla maniglia: ← → un posto per riga, ↑ ↓ una riga", async () => {
  const p = await parete(SEI, [riq(1, 0, 0, [1, 2, 3, 4, 5, 6])]);
  const maniglia = quadro(p).locator(".maniglia-r");
  const detto = () => p.locator("#annuncio").textContent();
  await maniglia.focus();
  await p.keyboard.press("ArrowLeft");
  assert.deepEqual(await dove(p, 3), [22, 180]);
  assert.equal(await detto(), "Serie 1: 2 posti per riga");
  assert.equal(await transizione(p, '.stampa[data-id="3"]'), "", "da tastiera niente scivola");
  await p.keyboard.press("ArrowLeft");
  await p.keyboard.press("ArrowLeft"); // un posto solo è il minimo, largo comunque 330
  assert.equal((await dati(p)).riquadri[0].w, 330);
  assert.equal(await detto(), "Serie 1: 1 posto per riga");
  await p.keyboard.press("ArrowRight");
  assert.equal(await detto(), "Serie 1: 2 posti per riga");
  for (let i = 0; i < 6; i++) await p.keyboard.press("ArrowRight");
  assert.equal(await detto(), "Serie 1: 8 posti per riga", "nessun massimo");

  await p.keyboard.press("ArrowDown");
  assert.equal(await detto(), "Serie 1: 2 righe");
  assert.equal(await maniglia.getAttribute("aria-label"), "Dimensioni del riquadro Serie 1, 8 posti per riga, 2 righe");
  assert.deepEqual(await misure(p), [1348, 304]);
  await p.keyboard.press("ArrowLeft");
  assert.deepEqual(await misure(p), [1182, 304], "l'altezza scelta resta");
  await p.keyboard.press("ArrowUp");
  assert.equal(await detto(), "Serie 1: 1 riga");
  assert.equal((await dati(p)).riquadri[0].h, undefined);
  await p.keyboard.press("ArrowDown");
  await p.keyboard.press("ArrowUp");
  await p.keyboard.press("ArrowUp"); // sul contenuto: non cambia nulla, nessun passo
  await p.keyboard.press("Meta+z");
  assert.equal((await dati(p)).riquadri[0].h, 304);

  // Un'altezza a metà fra due righe: si conta dalle righe intere, come le colonne.
  const q = await parete(SEI, [riq(1, 0, 0, [1, 2, 3], { h: 600 })]);
  await quadro(q).locator(".maniglia-r").focus();
  await q.keyboard.press("ArrowUp");
  assert.equal(await q.locator("#annuncio").textContent(), "Serie 1: 3 righe");
  assert.equal((await dati(q)).riquadri[0].h, 432);
});

// `h` scritta a 304, poi le stampe sono salite a tre righe (432): il riquadro segue il contenuto.
const SUPERATA = [riq(1, 0, 0, [1, 2, 3, 4, 5, 6], { w: 352, h: 304 })];

test("la maniglia verso l'alto toglie un'altezza superata dalle stampe; premere o tornare no", async () => {
  const p = await parete(SEI, SUPERATA);
  const da = await angolo(p);
  await p.mouse.move(da.x, da.y);
  await p.mouse.down();
  await lascia(p);
  await premi(p, da, { x: da.x, y: da.y - 60 });
  await p.mouse.move(da.x, da.y, { steps: 4 });
  await fotogramma(p);
  await lascia(p);
  assert.equal((await dati(p)).riquadri[0].h, 304, "senza effetto");
  await trascina(p, da, { x: da.x, y: da.y - 60 });
  assert.equal((await dati(p)).riquadri[0].h, undefined);
  await p.keyboard.press("Meta+z");
  assert.equal((await dati(p)).riquadri[0].h, 304);

  await quadro(p).locator(".maniglia-r").focus();
  await p.keyboard.press("ArrowUp");
  assert.equal((await dati(p)).riquadri[0].h, undefined);
});

test("freccia tenuta sulla maniglia: un passo di Annulla solo", async () => {
  const p = await parete(SEI, [riq(1, 0, 0, [1, 2, 3])]);
  await quadro(p).locator(".maniglia-r").focus();
  for (let i = 0; i < 3; i++) await p.keyboard.down("ArrowRight"); // dalla seconda è ripetizione
  await p.keyboard.up("ArrowRight");
  assert.equal((await dati(p)).riquadri[0].w, 1016);
  await p.keyboard.press("Meta+z");
  assert.equal((await dati(p)).riquadri[0].w, 540);
});

test("con le frecce la maniglia resta in vista", async () => {
  const p = await parete(SEI, [riq(1, 0, 0, [1, 2, 3])]);
  const maniglia = quadro(p).locator(".maniglia-r");
  await maniglia.focus();
  const dentro = async () => {
    await fotogramma(p);
    const [m, t] = [await rett(maniglia), await libera(p)];
    assert.ok(m.left >= t.left && m.right <= t.right && m.top >= t.top && m.bottom <= t.bottom, `maniglia ${m.x},${m.y} fuori`);
  };
  for (const tasto of ["ArrowRight", "ArrowDown"]) {
    for (let i = 0; i < 8; i++) await p.keyboard.press(tasto);
    await dentro();
  }
});

test("al rilascio si scivola da dove si era in mano, non dal posto di prima", async () => {
  const p = await parete(SEI, [riq(1, 0, 0, [1, 2, 3])]);
  await lento(p);
  const bersaglio = await schermo(p, 45, 110); // nel posto 1, lontano dal suo centro
  await premi(p, await centro(p, 6), bersaglio);
  await p.mouse.up();
  const c = await centro(p, 6);
  assert.ok(Math.hypot(c.x - bersaglio.x, c.y - bersaglio.y) < 25, `${c.x - bersaglio.x} ${c.y - bersaglio.y}`);

  // Spostato dall'intestazione senza nessuno vicino: resta dov'è, nessun andirivieni.
  const testa = await schermo(p, 400, 24);
  await premi(p, testa, { x: testa.x + 200, y: testa.y + 100 });
  const prima = await rett(quadro(p));
  await p.mouse.up();
  const dopo = await rett(quadro(p));
  assert.ok(Math.abs(dopo.x - prima.x) < 1 && Math.abs(dopo.y - prima.y) < 1, `${dopo.x - prima.x} ${dopo.y - prima.y}`);
});
