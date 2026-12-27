// La tela sotto le mani: selezione, trascinamento, frecce, Annulla e Ripeti (SPEC §4, §9, §10).
import test from "node:test";
import assert from "node:assert/strict";
import { apri, dalMenu } from "./comune.mjs";

const ora = Date.now();
const foto = (id) => ({ id, w: 6000, h: 4000, nome: `DSC_${1000 + id}.jpg`, chiave: `${id}-1-2` });
const stampa = (id, x, y) => ({ id, foto: id, x, y, w: 142, h: 98, angolo: 0 });
/** Tre in fila e una sotto la prima: a zoom 1, al centro della tela. */
const QUATTRO = [stampa(1, 0, 0), stampa(2, 200, 0), stampa(3, 400, 0), stampa(4, 0, 200)];

async function parete(stampe = QUATTRO) {
  const p = await apri({
    pareti: [{ id: 1, nome: "mare", modificata: ora, foto: stampe.length }, { id: 2, nome: "notte", modificata: ora - 1000, foto: 0 }],
    dati: { 1: { versione: 1, stampe: structuredClone(stampe), riquadri: [] } },
    foto: Object.fromEntries([1, 2, 3, 4, 5, 6].map((i) => [i, foto(i)])),
  }, { width: 1280 + 276, height: 800 }); // col pannello a destra (264 e margine) la tela resta larga 1032
  await p.locator(".apri").first().click();
  if (stampe.length) await p.locator(".stampa").first().waitFor({ state: "attached" });
  else await p.getByRole("heading", { name: "Trascina qui le foto o una cartella" }).waitFor();
  await fotogramma(p);
  return p;
}

const fotogramma = (p) => p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
const una = (p, id) => p.locator(`.stampa[data-id="${id}"]`);
const rettangolo = (p, id) => una(p, id).boundingBox(); // senza la stortura, che è della .mat dentro
const scelte = (p) => p.locator('.stampa[aria-pressed="true"]').evaluateAll((s) => s.map((e) => Number(e.dataset.id)).sort((a, b) => a - b));
const conti = (p) => p.locator("#conti").textContent();
const posti = (p) => p.evaluate(() => [...document.querySelectorAll(".stampa")]
  .sort((a, b) => a.dataset.id - b.dataset.id)
  .map((s) => new DOMMatrix(s.style.transform)).map((m) => [Math.round(m.e * 100) / 100, Math.round(m.f * 100) / 100]));
const DOVE = QUATTRO.map((s) => [s.x, s.y]);
const salvate = (p) => p.evaluate(() => window.finto.dati[1].stampe.map((s) => [s.id, s.x, s.y]));
const scritture = (p) => p.evaluate(() => window.finto.chiamate.filter((c) => c[0] === "salva").length);
const esci = (p) => p.evaluate(() => window.parete.salvaPerUscire());

async function centro(p, id) {
  const r = await rettangolo(p, id);
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}
const clic = async (p, id, tasto) => {
  const c = await centro(p, id);
  if (tasto) await p.keyboard.down(tasto);
  await p.mouse.click(c.x, c.y);
  if (tasto) await p.keyboard.up(tasto);
};
/** Preme in `da` e porta il puntatore a `a`, senza rilasciare. */
async function premi(p, da, a) {
  await p.mouse.move(da.x, da.y);
  await p.mouse.down();
  await p.mouse.move(a.x, a.y, { steps: 4 });
  await fotogramma(p);
}
async function trascina(p, id, dx, dy) {
  const c = await centro(p, id);
  await premi(p, c, { x: c.x + dx, y: c.y + dy });
  await p.mouse.up();
}
/** Un punto della tela vuoto, a (dx, dy) dall'angolo in alto a sinistra della stampa 1. */
async function vuoto(p, dx, dy) {
  const r = await rettangolo(p, 1);
  return { x: r.x + dx, y: r.y + dy };
}

test("clic, ⌘-clic, ⇧-clic, clic sul vuoto, ⌘A, Esc e Invio", async () => {
  const p = await parete();
  assert.equal(await conti(p), "4 foto · 0 riquadri");
  assert.equal(await p.getByRole("button", { name: "DSC_1001.jpg", pressed: false }).count(), 1);
  await clic(p, 1);
  assert.deepEqual(await scelte(p), [1]);
  assert.equal(await conti(p), "4 foto · 0 riquadri · 1 selezionata");
  await clic(p, 2, "Meta");
  await clic(p, 3, "Shift");
  assert.deepEqual(await scelte(p), [1, 2, 3]);
  assert.equal(await conti(p), "4 foto · 0 riquadri · 3 selezionate");
  await clic(p, 2, "Meta");
  assert.deepEqual(await scelte(p), [1, 3]);
  await clic(p, 3); // su una già scelta, al rilascio resta solo lei
  assert.deepEqual(await scelte(p), [3]);
  const fuori = await vuoto(p, -60, -60);
  await p.mouse.click(fuori.x, fuori.y);
  assert.deepEqual(await scelte(p), []);
  assert.equal(await conti(p), "4 foto · 0 riquadri");

  await p.keyboard.press("Meta+a");
  assert.deepEqual(await scelte(p), [1, 2, 3, 4]);
  await p.keyboard.press("Escape");
  assert.deepEqual(await scelte(p), []);

  await una(p, 2).focus();
  await p.keyboard.press("Enter");
  assert.deepEqual(await scelte(p), [2]);
  await una(p, 4).focus();
  await p.keyboard.press("Meta+Enter");
  assert.deepEqual(await scelte(p), [2, 4]);
  await p.keyboard.press("Shift+Enter");
  assert.deepEqual(await scelte(p), [2]);
  await una(p, 3).evaluate((s) => s.click()); // VoiceOver: un clic senza puntatore
  assert.deepEqual(await scelte(p), [3]);
  assert.equal(await scritture(p), 0, "scegliere non scrive");

  // Contorno e anello insieme, anche da lontano: stessa misura sullo schermo.
  const contorno = () => una(p, 3).locator(".mat").evaluate((m) => {
    const s = getComputedStyle(m);
    return [s.outlineStyle, parseFloat(s.outlineWidth), s.boxShadow];
  });
  const [stileDiBase, largoDiBase] = await contorno();
  assert.equal(stileDiBase, "solid");
  assert.ok(largoDiBase >= 2 && largoDiBase <= 2.5, `contorno ${largoDiBase}`); // Chromium arrotonda al pixel
  for (let i = 0; i < 6; i++) await p.keyboard.press("Meta+-");
  await p.locator("#parete.lontano").waitFor();
  await p.waitForTimeout(300);
  const [stile, largo] = await contorno();
  assert.equal(stile, "solid");
  assert.ok(largo > 7, `contorno ${largo} nel mondo, cioè circa 2,5 sullo schermo`);
});

test("rettangolo di selezione: in ogni direzione, e con ⌘ inverte", async () => {
  const p = await parete();
  const selettore = p.locator(".selettore");
  await premi(p, await vuoto(p, -30, -30), await vuoto(p, 260, 50));
  assert.equal(await selettore.isVisible(), true);
  assert.deepEqual(await scelte(p), [1, 2], "la selezione segue dal vivo");
  await p.mouse.up();
  assert.equal(await selettore.isVisible(), false);
  assert.deepEqual(await scelte(p), [1, 2]);

  await premi(p, await vuoto(p, 570, 320), await vuoto(p, 100, 60)); // al contrario
  await p.mouse.up();
  assert.deepEqual(await scelte(p), [1, 2, 3, 4]);

  await clic(p, 1);
  await p.keyboard.down("Meta");
  await premi(p, await vuoto(p, -30, -30), await vuoto(p, 260, 50));
  await p.mouse.up();
  await p.keyboard.up("Meta");
  assert.deepEqual(await scelte(p), [2]);

  await premi(p, await vuoto(p, -30, -30), await vuoto(p, 600, 320));
  await p.keyboard.press("Escape");
  assert.equal(await selettore.isVisible(), false);
  assert.deepEqual(await scelte(p), [2], "Esc rimette la selezione di prima");
  await p.mouse.up();
  assert.deepEqual(await scelte(p), [2]);
});

test("frecce di 1 e con ⇧ di 10; tenuta è un passo; ⌘Z, ⇧⌘Z, e una modifica nuova toglie i ripeti", async () => {
  const p = await parete();
  await p.keyboard.press("ArrowRight"); // senza selezione non fa nulla
  await clic(p, 1);
  await p.keyboard.press("ArrowRight");
  await p.keyboard.press("Shift+ArrowDown");
  assert.deepEqual((await posti(p))[0], [1, 10]);
  for (let i = 0; i < 5; i++) await p.keyboard.down("ArrowLeft"); // tenuta: le ripetizioni
  await p.keyboard.up("ArrowLeft");
  assert.deepEqual((await posti(p))[0], [-4, 10]);
  assert.deepEqual(await scelte(p), [1]);

  await p.keyboard.press("Meta+z");
  assert.deepEqual((await posti(p))[0], [1, 10]);
  await p.keyboard.press("Meta+z");
  await p.keyboard.press("Meta+z");
  assert.deepEqual(await posti(p), DOVE);
  await p.keyboard.press("Meta+z"); // non ci sono altri passi
  assert.deepEqual(await posti(p), DOVE);
  await p.keyboard.press("Shift+Meta+z");
  assert.deepEqual((await posti(p))[0], [1, 0]);
  await p.keyboard.press("ArrowUp");
  await p.keyboard.press("Shift+Meta+z");
  assert.deepEqual((await posti(p))[0], [1, -1]);
  assert.equal(await p.locator(".stampa").first().getAttribute("data-id"), "1", "le frecce non cambiano l'ordine");
  assert.equal(await esci(p), true);
  assert.deepEqual((await salvate(p))[0], [1, 1, -1]);
});

test("trascinare una o più stampe: un passo, in cima alle altre, scritto dopo mezzo secondo", async () => {
  const p = await parete();
  const c = await centro(p, 1);
  await premi(p, c, { x: c.x + 2, y: c.y }); // sotto la soglia
  await p.mouse.up();
  assert.deepEqual(await posti(p), DOVE);
  assert.deepEqual(await scelte(p), [1]);

  await premi(p, c, { x: c.x + 30, y: c.y + 45 });
  assert.equal(await una(p, 1).evaluate((s) => s.classList.contains("presa")), true);
  const ombra = await una(p, 1).locator(".mat").evaluate((m) => getComputedStyle(m, "::before").borderImageSource);
  assert.match(ombra, /ombra-presa\.png/);
  assert.equal(await scritture(p), 0, "durante il gesto i dati non cambiano");
  await p.mouse.up();
  assert.deepEqual((await posti(p))[0], [30, 45]);
  assert.equal(await p.locator(".presa").count(), 0);
  assert.equal(await scritture(p), 0, "si scrive mezzo secondo dopo");
  await p.waitForFunction(() => window.finto.chiamate.some((x) => x[0] === "salva"));
  assert.deepEqual(await salvate(p), [[2, 200, 0], [3, 400, 0], [4, 0, 200], [1, 30, 45]]);
  const z = () => p.locator(".stampa").evaluateAll((s) => s.map((e) => [e.dataset.id, e.style.zIndex]));
  assert.deepEqual(await z(), [["1", "3"], ["2", "0"], ["3", "1"], ["4", "2"]], "il DOM non si riordina");

  // Due: la presa è la 3, con la 2 già scelta.
  await clic(p, 2);
  await clic(p, 3, "Meta");
  await trascina(p, 3, -20, 70);
  assert.deepEqual((await posti(p)).slice(1, 3), [[180, 70], [380, 70]]);
  assert.deepEqual(await scelte(p), [2, 3]);
  await p.keyboard.press("Meta+z");
  assert.deepEqual((await posti(p)).slice(1, 3), [[200, 0], [400, 0]]);
  await p.keyboard.press("Meta+z");
  assert.deepEqual(await posti(p), DOVE);
  assert.deepEqual(await z(), [["1", "0"], ["2", "1"], ["3", "2"], ["4", "3"]]);

  // Trascinare una non scelta porta solo lei.
  await trascina(p, 4, 0, 40);
  assert.deepEqual(await scelte(p), [4]);
  assert.deepEqual((await posti(p))[3], [0, 240]);
  await p.keyboard.press("Shift+Meta+z"); // il gesto nuovo ha tolto i ripeti
  assert.deepEqual(await posti(p), [[0, 0], [200, 0], [400, 0], [0, 240]]);
});

test("Esc, ⌘Z e il sistema a metà trascinamento: tutto com'era, senza passi", async () => {
  const p = await parete();
  await trascina(p, 1, 0, 40);
  await clic(p, 2);
  const c = await centro(p, 3);
  for (const ferma of [
    () => p.keyboard.press("Escape"),
    () => p.keyboard.press("Meta+z"),
    () => p.locator("#parete").evaluate((t) => t.dispatchEvent(new PointerEvent("pointercancel", { pointerId: window.puntatore }))),
  ]) {
    await p.evaluate(() => addEventListener("pointerdown", (e) => { window.puntatore = e.pointerId; }, true));
    await premi(p, c, { x: c.x + 50, y: c.y + 50 });
    await p.keyboard.press("ArrowRight"); // durante un gesto gli altri tasti non fanno nulla
    await p.keyboard.press("Meta+a");
    assert.deepEqual(await scelte(p), [3]);
    await ferma();
    await p.mouse.move(c.x + 80, c.y + 80);
    await p.mouse.up();
    assert.deepEqual(await posti(p), [[0, 40], [200, 0], [400, 0], [0, 200]]);
    assert.deepEqual(await scelte(p), [2]);
    assert.equal(await p.locator(".presa").count(), 0);
  }
  await p.keyboard.press("Meta+z"); // il solo passo è quello di prima
  assert.deepEqual(await posti(p), DOVE);
});

test("a zoom diverso da 1 e con la rotella a metà gesto la stampa resta sotto il puntatore", async () => {
  const p = await parete();
  await p.keyboard.press("Meta+-");
  await p.keyboard.press("Meta+-"); // zoom 0,64
  await fotogramma(p);
  await trascina(p, 1, 64, 32);
  assert.deepEqual((await posti(p))[0], [100, 50]);

  const c = await centro(p, 2);
  c.y += 20; // il centro può cadere sulla maniglia della 1, scelta e vicina, secondo quanto si è lenti
  await premi(p, c, { x: c.x + 64, y: c.y });
  await p.keyboard.down("Meta"); // qui si prova la vista, non le guide: senza aggancio
  const prima = await rettangolo(p, 2);
  const mondo = () => p.locator(".mondo").evaluate((m) => m.style.transform);
  const era = await mondo();
  await p.mouse.wheel(32, 64);
  await p.waitForFunction((t) => document.querySelector(".mondo").style.transform !== t, era);
  await fotogramma(p);
  const dopo = await rettangolo(p, 2);
  assert.ok(Math.abs(dopo.x - prima.x) < 0.1 && Math.abs(dopo.y - prima.y) < 0.1, "ferma sotto il puntatore");
  await p.mouse.up();
  await p.keyboard.up("Meta");
  assert.deepEqual((await posti(p))[1], [350, 100]);
});

test("al bordo la vista scorre e la stampa resta sotto il puntatore; in mezzo sta ferma", async () => {
  const p = await parete();
  const vista = () => p.locator(".mondo").evaluate((m) => new DOMMatrix(m.style.transform).e);
  const prima = await vista();
  const c = await centro(p, 3);
  const tela = await p.locator("#parete").boundingBox();
  const bordo = { x: tela.x + tela.width - 10, y: c.y };
  await premi(p, c, { x: c.x + 20, y: c.y });
  await p.waitForTimeout(200);
  assert.equal(await vista(), prima);
  await p.mouse.move(bordo.x, bordo.y);
  await p.waitForFunction((x) => new DOMMatrix(document.querySelector(".mondo").style.transform).e < x - 150, prima);
  // A 10 punti dal bordo: tre quarti di 900 punti al secondo.
  const velocita = await p.evaluate(() => new Promise((ok) => {
    const x = () => new DOMMatrix(document.querySelector(".mondo").style.transform).e;
    const x0 = x(), t0 = performance.now();
    setTimeout(() => ok((x0 - x()) / (performance.now() - t0) * 1000), 300);
  }));
  assert.ok(velocita > 100 && velocita < 750, `${velocita} punti al secondo`);
  const sotto = await centro(p, 3);
  assert.ok(Math.abs(sotto.x - bordo.x) < 1 && Math.abs(sotto.y - bordo.y) < 1, "ancora sotto il puntatore");
  await p.mouse.up();
  await fotogramma(p); // l'ultimo passo dello scorrimento si disegna al fotogramma dopo
  const ferma = await vista();
  await p.waitForTimeout(150);
  assert.equal(await vista(), ferma, "lasciata, la vista si ferma");
  assert.ok((await posti(p))[2][0] > 700);

  // Anche il rettangolo, con il puntatore fuori dalla tela.
  await premi(p, { x: tela.x + 200, y: tela.y + 100 }, { x: tela.x + 300, y: tela.y - 30 });
  const y = () => p.locator(".mondo").evaluate((m) => new DOMMatrix(m.style.transform).f);
  const alto = await y();
  await p.waitForFunction((y) => new DOMMatrix(document.querySelector(".mondo").style.transform).f > y + 100, alto);
  await p.mouse.up();
});

test("una stampa presa già al bordo non fa scorrere la vista, finché non ci va più vicina", async () => {
  const p = await parete();
  const tela = await p.locator("#parete").boundingBox();
  const vista = () => p.locator(".mondo").evaluate((m) => new DOMMatrix(m.style.transform).e);
  const c = await centro(p, 1);
  await p.mouse.move(tela.x + 300, tela.y + 60);
  await p.mouse.wheel(c.x - tela.x - 20, 0); // la prima stampa col centro a 20 punti dal bordo
  await fotogramma(p);
  const da = await centro(p, 1);
  assert.equal(Math.round(da.x - tela.x), 20);
  const ferma = await vista();
  await premi(p, da, { x: da.x + 6, y: da.y + 30 });
  await p.waitForTimeout(200);
  assert.equal(await vista(), ferma);
  await p.mouse.move(tela.x + 2, da.y + 30);
  await p.waitForFunction((x) => new DOMMatrix(document.querySelector(".mondo").style.transform).e > x + 50, ferma);
  await p.mouse.up();
});

test("ingrandita la vista d'insieme, chi entra scorrendo ha già la foto grande", async () => {
  const p = await parete(Array.from({ length: 60 }, (_, i) => ({ ...stampa(i + 1, i * 200, 0), foto: 1 })));
  await p.locator("img[src*='/piccola']").nth(59).waitFor({ state: "attached" });
  for (let i = 0; i < 10; i++) await p.keyboard.press("Meta+Equal");
  await p.waitForTimeout(400); // a gesto finito
  const sgranate = await p.evaluate(async () => {
    const tela = document.querySelector("#parete"), t = tela.getBoundingClientRect();
    for (let i = 0; i < 6; i++) {
      tela.dispatchEvent(new WheelEvent("wheel", { deltaX: 120, bubbles: true, cancelable: true }));
      await new Promise((ok) => requestAnimationFrame(ok));
    }
    return [...document.querySelectorAll(".stampa")].filter((s) => {
      const r = s.getBoundingClientRect();
      return r.right > t.left && r.left < t.right && s.querySelector("img[src*='/piccola']");
    }).length;
  });
  assert.equal(sgranate, 0);
});

test("Annulla, Ripeti e Seleziona tutto dal menu: sulla parete, o nel testo se si sta scrivendo", async () => {
  const p = await parete();
  const comando = async (nome) => { await p.evaluate((n) => window.parete.comando(n), nome); await fotogramma(p); };
  const nome = p.getByRole("textbox", { name: "Nome della parete", exact: true });
  await nome.fill("fiume");
  await nome.press("Enter");
  await trascina(p, 1, 0, 40);
  await comando("annulla");
  assert.deepEqual(await posti(p), DOVE);
  assert.equal(await nome.inputValue(), "fiume", "il nome non torna indietro");
  await comando("ripeti");
  assert.deepEqual((await posti(p))[0], [0, 40]);
  await comando("tutto");
  assert.deepEqual(await scelte(p), [1, 2, 3, 4]);
  await p.keyboard.press("Escape");

  await nome.focus();
  await nome.press("End");
  await p.keyboard.type("X");
  await comando("annulla");
  assert.equal(await nome.inputValue(), "fiume");
  await comando("tutto");
  assert.deepEqual(await scelte(p), []);
  assert.deepEqual((await posti(p))[0], [0, 40]);
  await nome.press("Escape");
  await dalMenu(p, "Tutte le pareti");
  await p.locator(".card").first().waitFor();
  await comando("annulla"); // nell'elenco non fa nulla
});

test("trascinandone molte, chi entra in vista ha la foto prima del rilascio", async () => {
  const p = await parete(Array.from({ length: 20 }, (_, i) => ({ ...stampa(i + 1, i * 200, 0), foto: 1 })));
  for (let i = 0; i < 6; i++) await p.keyboard.press("Meta+Equal");
  // Da un capo e poi avanti: chi sta oltre il bordo destro non ha mai avuto la foto a questo zoom.
  await p.mouse.move(700, 600);
  for (const dx of [-1800, 1000]) {
    await p.mouse.wheel(dx, 0);
    await p.waitForTimeout(300);
  }
  await p.keyboard.press("Meta+a");
  const tela = await p.locator("#parete").boundingBox();
  const aDestra = (await p.locator(".stampa").evaluateAll((s, x) => s.map((e) => [Number(e.dataset.id), e.getBoundingClientRect()])
    .filter(([, r]) => r.right < x).at(-1)[0], tela.x + tela.width - 45));
  const da = await centro(p, aDestra);
  await premi(p, da, { x: tela.x + 60, y: da.y });
  await p.waitForFunction(() => {
    const t = document.querySelector("#parete").getBoundingClientRect();
    return [...document.querySelectorAll(".stampa")].every((s) => {
      const r = s.getBoundingClientRect();
      return r.right < t.left || r.left > t.right || s.querySelector("img[src]");
    });
  }, null, { timeout: 3000 });
  assert.equal(await p.locator(".stampa.presa").count(), 20, "ancora in mano");
  await p.mouse.up();
});

test("«Tutte le pareti» e subito la parete appena lasciata: vince l'ultimo clic", async () => {
  const p = await parete();
  await trascina(p, 1, 30, 30);
  await p.evaluate(() => {
    const apri = () => document.querySelector("#cambia").click();
    apri();
    document.querySelector("#menu-pareti [data-tutte]").click();
    apri();
    document.querySelector('#menu-pareti [data-id="1"]').click();
  });
  await p.waitForFunction(() => window.finto.chiamate.some((c) => c[0] === "salva"));
  await p.waitForTimeout(200);
  assert.equal(await p.locator("#finestra").getAttribute("data-vista"), "parete");
  assert.equal(await p.locator(".stampa").count(), 4);
});

test("⌘Z nel campo del nome è del campo; ripremuta la parete aperta, storia e selezione restano", async () => {
  const p = await parete();
  await trascina(p, 1, 0, 40);
  const nome = p.getByRole("textbox", { name: "Nome della parete", exact: true });
  await nome.focus();
  await p.keyboard.press("Meta+z");
  await p.keyboard.press("Meta+a");
  await p.keyboard.press("ArrowLeft");
  await p.keyboard.press("Escape");
  assert.deepEqual((await posti(p))[0], [0, 40]);
  assert.deepEqual(await scelte(p), [1]);

  const aperture = () => p.evaluate(() => window.finto.chiamate.filter((c) => c[0] === "apri").length);
  await p.getByRole("button", { name: "Cambia parete" }).focus(); // WebKit col clic non dà il fuoco
  await p.keyboard.press("Enter");
  await p.keyboard.press("Enter"); // la voce col fuoco è la parete aperta
  await fotogramma(p);
  assert.equal(await aperture(), 1);
  assert.deepEqual(await scelte(p), [1]);
  await p.keyboard.press("Meta+z"); // il fuoco è sulla freccina delle pareti: ⌘Z vale lo stesso
  assert.deepEqual(await posti(p), DOVE);
  await p.keyboard.press("ArrowRight"); // le frecce invece no
  assert.deepEqual(await posti(p), DOVE);
});

test("spostata e subito fuori: tutto scritto; riaperta è uguale", async () => {
  const p = await parete();
  await trascina(p, 1, 0, 40);
  assert.equal(await esci(p), true);
  assert.deepEqual((await salvate(p)).at(-1), [1, 0, 40]);
  await p.keyboard.press("Meta+z");
  await dalMenu(p, "Tutte le pareti"); // lasciando la parete si scrive subito
  await p.locator(".card .mini").first().waitFor();
  assert.equal(await p.locator(".card .mini").count(), 4);
  assert.deepEqual((await salvate(p))[0], [1, 0, 0]);
});

test("un rilascio di foto è un passo, anche in due gruppi; mentre entrano non si annulla", async () => {
  const p = await parete([]);
  const app = (f, d) => p.evaluate(([f, d]) => window.parete[f](d), [f, d]);
  const fine = { saltati: 0, illeggibili: [], negate: [], errore: null };
  const quante = () => p.locator(".stampa").count();
  await app("rilascio", { giro: 1, x: 320, y: 200 });
  await app("entrate", { giro: 1, totale: 4, foto: [foto(1), foto(2)], fine: null });
  await p.keyboard.press("Meta+z");
  assert.equal(await quante(), 2);
  assert.equal(await p.locator("#annuncio").textContent(), "Le foto stanno ancora entrando.");
  await app("entrate", { giro: 1, totale: 4, foto: [foto(3), foto(4)], fine });
  assert.equal(await p.locator("#annuncio").textContent(), "");

  await p.keyboard.press("Meta+a");
  await p.keyboard.press("Meta+z");
  assert.equal(await quante(), 0);
  assert.equal(await p.locator("#conta").textContent(), "0 foto");
  assert.equal(await p.locator("#conti").textContent(), "0 foto · 0 riquadri");
  assert.equal(await p.locator("#menu-pareti .count").first().textContent(), "0");
  assert.equal(await p.locator("#invito").isVisible(), true);
  await p.keyboard.press("Shift+Meta+z");
  assert.equal(await quante(), 4);
  assert.equal(await p.locator("#menu-pareti .count").first().textContent(), "4");
  await p.locator(".stampa canvas").nth(3).waitFor();

  // Lasciata la parete a metà rilascio e ripresa: resta un passo solo.
  await app("rilascio", { giro: 2, x: 320, y: 400 });
  await app("entrate", { giro: 2, totale: 2, foto: [foto(5)], fine: null });
  await dalMenu(p, /^notte, /);
  await p.getByRole("heading", { name: "Trascina qui le foto o una cartella" }).waitFor();
  await dalMenu(p, /^mare, /);
  await p.locator(".stampa").nth(4).waitFor({ state: "attached" });
  await app("entrate", { giro: 2, totale: 2, foto: [foto(6)], fine });
  assert.equal(await quante(), 6);
  await p.keyboard.press("Meta+z");
  assert.equal(await quante(), 4);
  assert.equal(await esci(p), true);
  assert.equal((await salvate(p)).length, 4);
});

// ---------- tappa 3b: guide, maniglie, duplica, togli, Tab, foto grande ----------

const misure = (p) => p.evaluate(() => Object.fromEntries(window.finto.dati[1].stampe.map((s) => [s.id, [s.x, s.y, s.w, s.h]])));
const scritte = async (p) => { await esci(p); return misure(p); };
const maniglia = (p, angolo) => p.locator(`.maniglia.${angolo}`);
const linee = (p) => p.locator(".guida").count();
/** Il centro della zona che si afferra. */
const presa = async (p, quale) => {
  const r = await maniglia(p, quale).boundingBox();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
};
/** Trascina un angolo di (dx, dy) punti di schermo. */
async function tira(p, quale, dx, dy) {
  const { x, y } = await presa(p, quale);
  await premi(p, { x, y }, { x: x + dx, y: y + dy });
  await p.mouse.up();
}

test("vicino a un'altra compare la guida e la stampa si allinea; con ⌘ no", async () => {
  const p = await parete();
  const c = await centro(p, 1);
  await premi(p, c, { x: c.x + 3, y: c.y + 204 }); // la 1 va sotto, a 4 punti dal fondo della 4... e a 3 dal suo fianco
  assert.ok((await linee(p)) > 0);
  assert.deepEqual((await posti(p))[0], [0, 200], "agganciata alla 4");
  const linea = await p.locator(".guida").first().boundingBox();
  assert.ok(Math.min(linea.width, linea.height) <= 1.5, "sottile");
  await p.keyboard.down("Meta");
  await fotogramma(p);
  assert.equal(await linee(p), 0);
  assert.deepEqual((await posti(p))[0], [3, 204], "senza aggancio, anche a puntatore fermo");
  await p.keyboard.up("Meta");
  await fotogramma(p);
  assert.deepEqual((await posti(p))[0], [0, 200]);
  await p.mouse.up();
  assert.equal(await linee(p), 0);
  assert.deepEqual((await scritte(p))[1].slice(0, 2), [0, 200], "si salva la posizione agganciata");
});

test("la soglia è di 6 punti di schermo anche a zoom diverso da 1, sottile a ogni zoom", async () => {
  const p = await parete();
  await p.keyboard.press("Meta+-");
  await p.keyboard.press("Meta+-"); // zoom 0,64: 6 punti di schermo sono 9,4 del mondo
  await fotogramma(p);
  const c = await centro(p, 2);
  await premi(p, c, { x: c.x, y: c.y + 5 }); // 7,8 punti del mondo: ancora in fila con la 1 e la 3
  assert.deepEqual((await posti(p))[1], [200, 0]);
  const spessore = (await p.locator(".guida").first().boundingBox()).height;
  assert.ok(spessore <= 1.5, `spessore ${spessore}`);
  await p.mouse.move(c.x, c.y + 7); // 10,9: oltre
  await fotogramma(p);
  assert.deepEqual((await posti(p))[1], [200, 10.94]);
  assert.equal(await linee(p), 0);
  await p.keyboard.press("Escape");
  await p.mouse.up();
  assert.deepEqual(await posti(p), DOVE);
});

test("maniglie: solo con una scelta, di 8 punti a ogni zoom; si ridimensiona da ogni angolo in un passo", async () => {
  const p = await parete();
  assert.equal(await p.locator(".maniglia:visible").count(), 0);
  await clic(p, 1);
  assert.equal(await p.locator(".maniglia:visible").count(), 4);
  await clic(p, 2, "Meta");
  assert.equal(await p.locator(".maniglia:visible").count(), 0);
  await clic(p, 1);

  const misuraManiglia = () => maniglia(p, "se").evaluate((m) => {
    const z = new DOMMatrix(document.querySelector(".mondo").style.transform).a;
    return [parseFloat(getComputedStyle(m, "::before").width) * z, m.getBoundingClientRect().width];
  });
  for (const tasto of [null, "Meta+-", "Meta+Equal"]) {
    if (tasto) for (let i = 0; i < 2; i++) await p.keyboard.press(tasto);
    await p.waitForTimeout(300); // --z si aggiorna a gesto finito
    const [quadrato, presa] = await misuraManiglia();
    assert.ok(Math.abs(quadrato - 8) < 0.5 && presa >= 20, `${quadrato} ${presa}`);
  }
  await p.keyboard.press("Meta+0");
  await p.waitForTimeout(300);

  // Foto 132×88: tirando l'angolo di 66×44 diventa 198×132, cornice di 5.
  for (const [quale, dx, dy, dopo] of [
    ["se", 66, 44, [0, 0, 208, 142]],
    ["so", -66, 44, [-66, 0, 208, 142]],
    ["ne", 66, -44, [0, -44, 208, 142]],
    ["no", -66, -44, [-66, -44, 208, 142]],
  ]) {
    await clic(p, 1);
    await tira(p, quale, dx, dy);
    assert.deepEqual((await scritte(p))[1], dopo, quale);
    assert.deepEqual(await scelte(p), [1]);
    await p.keyboard.press("Meta+z");
    assert.deepEqual((await scritte(p))[1], [0, 0, 142, 98], `un passo solo (${quale})`);
  }

  await tira(p, "se", 3000, 3000);
  assert.equal((await scritte(p))[1][2], 1000);
  await p.keyboard.press("Meta+z");
  await tira(p, "se", -130, -90);
  assert.equal((await scritte(p))[1][2], 60);
  await p.keyboard.press("Meta+z");

  // Esc a metà: com'era, senza passi.
  const { x, y } = await presa(p, "se");
  await premi(p, { x, y }, { x: x + 66, y: y + 44 });
  assert.equal(Math.round((await rettangolo(p, 1)).width), 208, "si vede mentre si tira");
  await p.keyboard.press("Escape");
  await p.mouse.up();
  assert.equal(Math.round((await rettangolo(p, 1)).width), 142);
});

test("⌥+freccia ingrandisce e riduce del 5%, un passo per pressione", async () => {
  const p = await parete();
  await clic(p, 1);
  await p.keyboard.press("Alt+ArrowUp");
  assert.deepEqual((await scritte(p))[1], [-3.3, -2.2, 148.6, 102.4]);
  await p.keyboard.press("Alt+ArrowDown");
  assert.deepEqual((await scritte(p))[1], [0, 0, 142, 98]);
  await p.keyboard.press("Alt+ArrowRight");
  await p.keyboard.press("Alt+ArrowRight");
  await p.keyboard.press("Meta+z");
  assert.equal((await scritte(p))[1][2], 148.6, "due pressioni, due passi");
  await p.keyboard.press("Alt+ArrowLeft");
  assert.equal((await scritte(p))[1][2], 142);
  await clic(p, 2, "Meta"); // con più stampe scelte non fa nulla
  await p.keyboard.press("Alt+ArrowUp");
  assert.equal((await scritte(p))[1][2], 142);
});

test("⌘D: copie a destra, già scelte e sopra le altre; un passo solo", async () => {
  const p = await parete();
  await p.keyboard.press("Meta+d"); // senza scelta non fa nulla
  assert.equal(await p.locator(".stampa").count(), 4);
  await clic(p, 1);
  await clic(p, 2, "Meta");
  await p.keyboard.press("Meta+d");
  assert.deepEqual(await scelte(p), [5, 6]);
  const dopo = await scritte(p);
  // L'insieme delle due va da 0 a 342: ognuna si sposta di 366.
  assert.deepEqual([dopo[5], dopo[6]], [[366, 0, 142, 98], [566, 0, 142, 98]]);
  const copia = await p.evaluate(() => window.finto.dati[1].stampe.at(-2));
  assert.equal(copia.foto, 1);
  assert.ok(Math.abs(copia.angolo) <= 3);
  assert.equal(await p.locator("#conta").textContent(), "6 foto");
  await p.keyboard.press("Meta+z");
  assert.equal(await p.locator(".stampa").count(), 4);
});

test("⌫ e Canc tolgono le scelte in un passo, il fuoco torna alla parete; nel nome non tolgono nulla", async () => {
  const p = await parete();
  const nome = p.getByRole("textbox", { name: "Nome della parete", exact: true });
  await clic(p, 1);
  await nome.focus();
  await nome.press("End");
  await nome.press("Backspace");
  await nome.press("Delete");
  assert.equal(await p.locator(".stampa").count(), 4);
  await nome.press("Escape");

  await clic(p, 1);
  await clic(p, 3, "Meta");
  await una(p, 3).focus();
  await p.keyboard.press("Backspace");
  assert.equal(await p.locator(".stampa").count(), 2);
  assert.equal(await p.evaluate(() => document.activeElement.id), "parete");
  assert.equal(await conti(p), "2 foto · 0 riquadri");
  await p.keyboard.press("Meta+z");
  assert.equal(await p.locator(".stampa").count(), 4);
  await p.keyboard.press("Meta+a");
  await p.keyboard.press("Delete");
  assert.equal(await p.locator(".stampa").count(), 0);
  assert.equal(await p.locator("#invito").isVisible(), true);
  assert.equal(Object.keys(await scritte(p)).length, 0);
});

const aFuoco = (p) => p.evaluate(() => Number(document.activeElement?.closest(".stampa")?.dataset.id ?? 0));
/** In disordine nell'array: l'ordine di lettura è 3, 1, 2 nella prima riga, poi 4. */
const SPARSE = [stampa(1, 200, 10), stampa(2, 400, -10), stampa(3, 0, 0), stampa(4, 100, 200)];

test("Tab passa le stampe in ordine di lettura, ⇧Tab indietro, ed esce ai due capi", async () => {
  const p = await parete(SPARSE);
  const fermate = () => p.locator('.stampa[tabindex="0"]').evaluateAll((s) => s.map((e) => Number(e.dataset.id)));
  assert.deepEqual(await fermate(), [3]);
  assert.equal(await p.locator('.stampa[tabindex="-1"]').count(), 3);
  assert.equal(await p.evaluate(() => document.activeElement.id), "parete");
  const giro = [];
  for (let i = 0; i < 4; i++) {
    await p.keyboard.press("Tab");
    giro.push(await aFuoco(p));
  }
  assert.deepEqual(giro, [3, 1, 2, 4]);
  assert.deepEqual(await fermate(), [4]);
  await p.keyboard.press("Tab");
  assert.equal(await aFuoco(p), 0, "oltre l'ultima si esce");
  await una(p, 4).focus();
  for (const atteso of [2, 1, 3, 0]) {
    await p.keyboard.press("Shift+Tab");
    assert.equal(await aFuoco(p), atteso);
  }
  assert.deepEqual(await scelte(p), [], "Tab non sceglie");
});

test("Tab porta in vista la stampa fuori dalla tela", async () => {
  const p = await parete();
  for (let i = 0; i < 6; i++) await p.keyboard.press("Meta+Equal"); // la 4 finisce fuori
  await fotogramma(p);
  for (let i = 0; i < 4; i++) await p.keyboard.press("Tab");
  await fotogramma(p);
  const t = await p.locator("#parete").boundingBox(), c = await centro(p, 4);
  assert.ok(Math.abs(c.x - t.x - t.width / 2) < 2 && Math.abs(c.y - t.y - t.height / 2) < 2, `${c.x} ${c.y}`);
});

const grande = (p) => p.locator("#foto-grande");
const titolo = (p) => grande(p).locator("h1").textContent();
const dato = (p, nome) => grande(p).locator(`[data-dato="${nome}"]`);
const aperta = (p) => p.locator("#foto-grande[open]").count();

test("Spazio apre la foto grande con i dati, le frecce vanno alle vicine, Spazio o Esc chiude sulla stampa vista", async () => {
  const p = await parete(SPARSE);
  await p.evaluate(() => {
    window.finto.dettagli[1] = { nome: "DSC_1001.jpg", cartella: "Archivio › 2026 › mare", formato: "JPEG", w: 6000, h: 4000, scatto: "2026-09-14T16:05:00.12", camera: "FUJIFILM X-T5" };
  });
  await p.keyboard.press(" "); // niente scelto e niente a fuoco: tutta la parete, dalla prima
  assert.equal(await titolo(p), "DSC_1003.jpg1 di 4");
  await p.keyboard.press("Escape");
  await chiusa(p);
  await p.keyboard.press("Escape"); // chiudendo è rimasta scelta: si toglie
  await clic(p, 1);
  await clic(p, 2, "Meta");
  await p.keyboard.press(" "); // vale la stampa col fuoco, non la prima delle scelte
  assert.equal(await titolo(p), "DSC_1002.jpg3 di 4");
  await p.keyboard.press("Escape");
  await p.waitForFunction(() => !document.querySelector("#foto-grande").open);
  await clic(p, 2);
  await clic(p, 1, "Meta");
  await p.locator("#parete").focus();
  await p.keyboard.press(" "); // fuoco fuori dalle stampe: la prima delle scelte in ordine di lettura
  assert.equal(await aperta(p), 1);
  assert.equal(await titolo(p), "DSC_1001.jpg2 di 4");
  await dato(p, "camera").filter({ hasText: "X-T5" }).waitFor();
  assert.equal(await dato(p, "nome").textContent(), "DSC_1001.jpg");
  assert.equal(await dato(p, "cartella").textContent(), "Archivio › 2026 › mare");
  assert.equal(await dato(p, "formato").textContent(), "JPEG, 6000\u00a0×\u00a04000");
  assert.equal(await dato(p, "scatto").textContent(), "14 set 2026, 16:05");
  await grande(p).locator("img[src*='/grande']").waitFor();

  await p.keyboard.press("ArrowRight");
  assert.equal(await titolo(p), "DSC_1002.jpg3 di 4");
  assert.equal(await dato(p, "camera").isVisible(), false, "senza dato, niente riga");
  await p.keyboard.press("ArrowRight");
  await p.keyboard.press("ArrowRight"); // in fondo ci si ferma
  assert.equal(await titolo(p), "DSC_1004.jpg4 di 4");
  assert.equal(await grande(p).getByRole("button", { name: "Foto seguente" }).isDisabled(), true);
  await p.keyboard.press(" ");
  await p.waitForFunction(() => !document.querySelector("#foto-grande").open && document.activeElement.dataset?.id === "4");
  assert.deepEqual(await scelte(p), [4]);

  // Senza scelta vale la stampa col fuoco.
  await p.keyboard.press("Escape");
  await una(p, 3).focus();
  await p.keyboard.press(" ");
  assert.equal(await titolo(p), "DSC_1003.jpg1 di 4");
  await p.keyboard.press("Escape");
  await p.waitForFunction(() => !document.querySelector("#foto-grande").open);
  assert.equal(await aFuoco(p), 3);

  // Coi pulsanti: quello che si spegne passa il fuoco alla finestra, i tasti continuano ad arrivare.
  await p.keyboard.press(" ");
  await grande(p).getByRole("button", { name: "Foto seguente" }).focus();
  for (let i = 0; i < 3; i++) await p.keyboard.press("Enter");
  await p.keyboard.press("ArrowLeft");
  assert.equal(await titolo(p), "DSC_1002.jpg3 di 4");
  await grande(p).getByRole("button", { name: /Torna alla parete/ }).click();
  await p.waitForFunction(() => document.activeElement.dataset?.id === "2");
});

test("con la foto grande aperta la parete è ferma, anche dal menu", async () => {
  const p = await parete();
  await trascina(p, 1, 0, 40);
  await clic(p, 1);
  await p.keyboard.press(" ");
  const vista = () => p.locator(".mondo").evaluate((m) => m.style.transform);
  const era = await vista();
  const fermo = async () => {
    assert.equal(await p.locator(".stampa").count(), 4);
    assert.deepEqual(await scelte(p), [1]);
    assert.deepEqual((await posti(p))[0], [0, 40]);
    assert.equal(await vista(), era);
  };
  // Il fuoco può finire sul body: non deve cambiare nulla.
  for (const prima of [() => {}, () => p.evaluate(() => document.activeElement.blur())]) {
    await prima();
    for (const tasto of ["Meta+z", "Meta+a", "Meta+d", "Backspace", "Meta+-", "Meta+0", "Alt+ArrowUp", "ArrowDown", "Tab"]) {
      await p.keyboard.press(tasto);
    }
    for (const nome of ["annulla", "ripeti", "tutto"]) await p.evaluate((n) => window.parete.comando(n), nome);
    await fotogramma(p);
    await fermo();
  }
  assert.equal(await aperta(p), 1);
});

test("nomi con caratteri HTML restano testo; se la grande non si fa resta la miniatura con una riga", async () => {
  const p = await parete();
  const nome = "<img src=x onerror=alert(1)> & «mare» molto lungo.jpg";
  await p.evaluate((n) => {
    window.finto.foto[1].nome = n;
    window.finto.dettagli[1] = { nome: n, cartella: "<b>disco</b>", formato: "JPEG", w: 1, h: 1, scatto: null, camera: "<i>X</i>" };
    window.parete.fotoCambiate([{ ...window.finto.foto[1] }]);
  }, nome);
  await p.route("**/grande?*", (r) => r.abort());
  await clic(p, 1);
  await p.keyboard.press(" ");
  await grande(p).locator(".avviso").waitFor();
  assert.match(await origine(p), /\/miniatura/);
  assert.equal(await titolo(p), `${nome}1 di 4`);
  assert.equal(await dato(p, "cartella").textContent(), "<b>disco</b>");
  assert.equal(await dato(p, "camera").textContent(), "<i>X</i>");
  assert.equal(await grande(p).locator("b, i, h1 img, dd img").count(), 0);
});

const chiusa = (p) => p.waitForFunction(() => !document.querySelector("#foto-grande").open);
const immagine = (p) => grande(p).locator(".palco img");
const origine = (p) => immagine(p).getAttribute("src");
async function apriGrande(p, id) {
  await clic(p, id);
  await p.keyboard.press(" ");
}
/** Trattiene le richieste che corrispondono a `url`, finché non si chiama la funzione restituita. */
async function trattieni(p, url) {
  let lascia, arrivata;
  const via = new Promise((ok) => { lascia = ok; }), chiesta = new Promise((ok) => { arrivata = ok; });
  await p.route(url, async (r) => { arrivata(); await via; await r.continue(); });
  return { chiesta, lascia };
}

test("uscita col salvataggio fallito e la foto grande aperta: si chiude, l'errore si vede", async () => {
  const p = await parete();
  await p.evaluate(() => { window.finto.errori.salva = "Il disco è pieno."; });
  await clic(p, 1);
  await p.keyboard.press("ArrowRight");
  await p.keyboard.press(" ");
  assert.equal(await esci(p), false);
  assert.equal(await aperta(p), 0);
  await p.getByRole("alert").filter({ hasText: "Esci di nuovo per chiudere comunque." }).waitFor();
});

test("⌘ e trascinamento su una stampa non scelta: va solo lei; il ⌘-clic aggiunge come prima", async () => {
  const p = await parete();
  await clic(p, 2);
  await clic(p, 3, "Meta");
  assert.deepEqual(await scelte(p), [2, 3]);
  await p.keyboard.down("Meta");
  await trascina(p, 1, 0, 60);
  await p.keyboard.up("Meta");
  assert.deepEqual(await scelte(p), [1]);
  assert.deepEqual(await posti(p), [[0, 60], [200, 0], [400, 0], [0, 200]]);
  await clic(p, 2, "Meta");
  assert.deepEqual(await scelte(p), [1, 2]);
});

test("da lontano le maniglie non ci sono; un ridimensionamento in corso finisce lo stesso", async () => {
  const p = await parete();
  await clic(p, 1);
  for (let i = 0; i < 5; i++) await p.keyboard.press("Meta+-"); // zoom 0,33
  await fotogramma(p);
  assert.equal(await p.locator(".maniglia:visible").count(), 0);
  await p.keyboard.press("Meta+0");
  await fotogramma(p);
  assert.equal(await p.locator(".maniglia:visible").count(), 4);
  // La misura delle maniglie segue lo zoom solo quando la vista si ferma: presa prima, la maniglia scapperebbe.
  await p.waitForFunction(() => {
    const mondo = document.querySelector(".mondo");
    return Math.abs(new DOMMatrix(getComputedStyle(mondo).transform).a - mondo.style.getPropertyValue("--z")) < 1e-6;
  });
  const { x, y } = await presa(p, "se");
  await premi(p, { x, y }, { x: x + 20, y: y + 20 });
  await p.keyboard.down("Control");
  await p.mouse.wheel(0, 150); // il pizzico: ben sotto il 35%
  await p.keyboard.up("Control");
  await fotogramma(p);
  assert.equal(await p.locator(".maniglia:visible").count(), 0);
  await p.mouse.move(x + 40, y + 30);
  await p.mouse.up();
  assert.ok((await scritte(p))[1][2] > 142);
});

test("foto in arrivo con la foto grande aperta: il posto si aggiorna, l'immagine resta; un rilascio nuovo la chiude", async () => {
  const p = await parete();
  await p.evaluate(() => window.parete.rilascio({ giro: 1, x: 900, y: 600 }));
  await apriGrande(p, 1);
  await grande(p).locator("img[src*='/grande']").waitFor();
  await p.evaluate((f) => {
    window.parete.trascina(true);
    window.parete.entrate({ giro: 1, totale: 2, foto: [f], fine: null });
  }, foto(5));
  assert.equal(await p.locator("#parete.trascinando").count(), 0);
  assert.equal(await titolo(p), "DSC_1001.jpg1 di 5");
  assert.match(await origine(p), /\/1\/grande/);
  await p.evaluate(() => window.parete.rilascio({ giro: 2, x: 300, y: 300 }));
  await chiusa(p);
});

test("altra parete o elenco mentre la foto grande si apre: si chiude senza toccare la parete nuova", async () => {
  const p = await parete();
  await p.evaluate((s) => {
    window.finto.dati[2] = { versione: 1, stampe: [s], riquadri: [] };
    window.finto.attese.apri = new Promise((ok) => { window.via = ok; });
  }, stampa(1, 0, 0));
  await clic(p, 1);
  await dalMenu(p, /^notte, /);
  await p.evaluate(() => document.activeElement.blur()); // in Safari un clic non dà il fuoco al pulsante
  await p.keyboard.press(" ");
  assert.equal(await aperta(p), 1);
  await p.evaluate(() => window.via());
  await chiusa(p);
  await p.waitForFunction(() => document.querySelectorAll(".stampa").length === 1);
  await fotogramma(p);
  assert.deepEqual(await scelte(p), []);

  await p.evaluate(() => { window.finto.attese = { salva: new Promise((ok) => { window.via = ok; }) }; });
  await clic(p, 1);
  await p.keyboard.press("ArrowRight");
  await dalMenu(p, "Tutte le pareti");
  await p.evaluate(() => document.activeElement.blur()); // in Safari un clic non dà il fuoco al pulsante
  await p.keyboard.press(" ");
  assert.equal(await aperta(p), 1);
  await p.evaluate(() => window.via());
  await chiusa(p);
  await p.locator(".card").first().waitFor();
});

test("foto grande: la grande della 1 in ritardo non copre la 2", async () => {
  const p = await parete();
  const lenta = await trattieni(p, "**/foto/1/grande?*");
  await apriGrande(p, 1);
  await lenta.chiesta;
  await p.keyboard.press("ArrowRight");
  await grande(p).locator("img[src*='/2/grande']").waitFor();
  const risposta = p.waitForResponse(/\/foto\/1\/grande/);
  lenta.lascia();
  await risposta;
  await p.waitForTimeout(300);
  assert.match(await origine(p), /\/2\/grande/);
});

test("foto grande: mai la foto di prima sotto il titolo nuovo, niente icona rotta, si rifà solo se cambia", async () => {
  // La 2 e la 3 sono lontane: la tela non ne ha ancora chiesto le immagini.
  const p = await parete([stampa(1, 0, 0), stampa(2, 5000, 0), stampa(3, 5200, 0)]);
  const lenta = await trattieni(p, "**/foto/2/**");
  await p.route("**/foto/3/**", (r) => r.abort());
  await apriGrande(p, 1);
  await grande(p).locator("img[src*='/1/grande']").waitFor();
  await p.keyboard.press("ArrowRight");
  // `naturalWidth` è 0 anche se WebKit dipinge ancora la foto di prima: si guarda lo schermo.
  const palco = () => grande(p).locator(".palco").screenshot();
  const visto = await palco();
  await immagine(p).evaluate((i) => { i.style.visibility = "hidden"; });
  assert.ok(visto.equals(await palco()), "sotto il titolo della 2 non resta la 1");
  await immagine(p).evaluate((i) => { i.style.visibility = ""; });
  lenta.lascia();
  await grande(p).locator("img[src*='/2/grande']").waitFor();
  const scheda = { ...foto(2) };
  await p.evaluate((f) => window.parete.fotoCambiate([f]), scheda);
  assert.match(await origine(p), /\/2\/grande/, "stesso nome e stessa copia: l'immagine resta");
  await p.evaluate((f) => window.parete.fotoCambiate([f]), { ...scheda, chiave: "2-9-9" });
  await grande(p).locator("img[src*='/2/grande?v=2-9-9']").waitFor();
  await p.keyboard.press("ArrowRight");
  await grande(p).locator(".avviso").waitFor();
  assert.equal(await origine(p), null);
});

test("⌥+freccia tenuta è un passo solo", async () => {
  const p = await parete();
  await clic(p, 1);
  await p.keyboard.down("Alt");
  for (let i = 0; i < 3; i++) await p.keyboard.down("ArrowUp"); // dopo la prima sono ripetizioni
  await p.keyboard.up("ArrowUp");
  await p.keyboard.up("Alt");
  assert.ok((await scritte(p))[1][2] > 160);
  await p.keyboard.press("Meta+z");
  assert.deepEqual((await scritte(p))[1], [0, 0, 142, 98]);
});

test("Esc a metà ridimensionamento non lascia passi: ⌘Z annulla quello di prima", async () => {
  const p = await parete();
  await clic(p, 1);
  await p.keyboard.press("ArrowRight");
  const { x, y } = await presa(p, "se");
  await premi(p, { x, y }, { x: x + 66, y: y + 44 });
  await p.keyboard.press("Escape");
  await p.mouse.up();
  await p.keyboard.press("Meta+z");
  assert.deepEqual((await scritte(p))[1], [0, 0, 142, 98]);
});

test("dopo un ridimensionamento il fuoco resta sulla stampa e Tab va avanti; il nome scritto si conferma", async () => {
  const p = await parete();
  await clic(p, 2);
  await tira(p, "se", 30, 20);
  assert.equal(await aFuoco(p), 2);
  await p.keyboard.press("Tab");
  assert.equal(await aFuoco(p), 3);

  await clic(p, 1);
  await p.getByRole("textbox", { name: "Nome della parete", exact: true }).fill("lago");
  await tira(p, "se", 30, 20);
  await p.waitForFunction(() => window.finto.pareti[0].nome === "lago");
});

test("⌥↓ al limite non salva nulla", async () => {
  const p = await parete();
  await clic(p, 1);
  for (let i = 0; i < 25; i++) await p.keyboard.press("Alt+ArrowDown");
  assert.equal((await scritte(p))[1][2], 60);
  const era = await scritture(p);
  await p.keyboard.press("Alt+ArrowDown");
  await p.waitForTimeout(700);
  assert.equal(await scritture(p), era);
});

test("se il canvas non si può fare si vede l'<img>, e un errore non ferma le copie dopo", async () => {
  const p = await parete();
  await p.locator(".stampa canvas").nth(3).waitFor();
  await p.evaluate(() => {
    const vero = HTMLCanvasElement.prototype.getContext;
    window.ripristina = () => { HTMLCanvasElement.prototype.getContext = vero; };
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  for (let i = 0; i < 5; i++) await p.keyboard.press("Meta+-"); // così piccole che le copie si rifanno
  await p.waitForFunction(() => !document.querySelector(".stampa canvas"));
  assert.equal(await p.locator(".stampa img:visible").count(), 4);
  await p.evaluate(() => {
    window.ripristina();
    const vero = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function () {
      CanvasRenderingContext2D.prototype.drawImage = vero;
      throw new Error("finto");
    };
  });
  await p.keyboard.press("Meta+0");
  await p.locator(".stampa canvas").nth(2).waitFor(); // solo la prima è andata male
  assert.deepEqual(p.errori.splice(0), ["finto"]); // voluto
});
