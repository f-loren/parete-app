// Ciò che serve a tutte le prove della pagina: il servitore finto e il browser (WebKit, il motore
// di Safari, il più vicino alla finestra dell'app). In locale, dove WebKit può mancare:
// PARETE_BROWSER=chromium PARETE_BROWSER_PATH=/percorso/chromium
import { before, after } from "node:test";
import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";
import { avviaServitore } from "../servitore-finto.mjs";

let servitore, browser;
const pagine = [];

before(async () => {
  servitore = await avviaServitore(0, { ponteFinto: true });
  const tipo = process.env.PARETE_BROWSER === "chromium" ? chromium : webkit;
  browser = await tipo.launch({ executablePath: process.env.PARETE_BROWSER_PATH || undefined });
});

after(async () => {
  // Nessun errore in nessuna pagina, violazioni della CSP comprese.
  const errori = pagine.flatMap((p) => p.errori);
  await browser?.close();
  await servitore?.chiudi();
  assert.deepEqual(errori, []);
});

/** Una pagina nuova con `window.finto` = `finto` (vedi test/ponte-finto.js). */
export async function apri(finto, viewport = { width: 1280, height: 800 }, deviceScaleFactor = 1) {
  const contesto = await browser.newContext({ viewport, deviceScaleFactor });
  const p = await contesto.newPage();
  p.errori = [];
  p.on("pageerror", (e) => p.errori.push(e.message));
  p.on("console", (m) => m.type() === "error" && p.errori.push(m.text()));
  // Playwright risponde prima che la pagina riceva il gesto: chi guarda subito dopo vede com'era.
  // Due fotogrammi a tempo non bastano su una macchina lenta: si aspetta il gesto, poi (al rilascio) il ridisegno.
  await p.addInitScript(() => {
    window.arrivati = { pointerdown: 0, pointerup: 0 };
    for (const tipo of ["pointerdown", "pointerup"]) addEventListener(tipo, () => { window.arrivati[tipo]++; }, true);
    addEventListener("pointermove", (e) => { window.ultimoPunto = [e.clientX, e.clientY]; }, true);
  });
  for (const [gesto, tipo] of [["click", "pointerup"], ["up", "pointerup"], ["down", "pointerdown"]]) {
    const vero = p.mouse[gesto].bind(p.mouse);
    p.mouse[gesto] = async (...a) => {
      const prima = await p.evaluate((t) => window.arrivati[t], tipo);
      await vero(...a);
      await p.waitForFunction(([t, n]) => window.arrivati[t] > n, [tipo, prima], { timeout: 5000 });
      if (gesto !== "down") await p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
    };
  }
  const muovi = p.mouse.move.bind(p.mouse);
  p.mouse.move = async (x, y, ...a) => {
    await muovi(x, y, ...a);
    // Fuori dalla finestra, o col puntatore già lì, il movimento può non arrivare: dopo un secondo si va avanti.
    await p.waitForFunction(([x, y]) => window.ultimoPunto && Math.hypot(window.ultimoPunto[0] - x, window.ultimoPunto[1] - y) < 2, [x, y], { timeout: 1000 }).catch(() => {});
  };
  await p.addInitScript((f) => { window.finto = f; }, finto);
  await p.goto(servitore.url);
  await p.waitForFunction(() => window.finto.chiamate?.length > 0);
  pagine.push(p);
  return p;
}

/** Dal menu delle pareti (la freccina accanto al nome): una parete («mare, 3 foto») o una delle tre voci in fondo. */
export async function dalMenu(p, voce) {
  await p.getByRole("button", { name: "Cambia parete" }).click();
  await p.locator("#menu-pareti").getByRole("menuitem", { name: voce }).click();
}

/** La zona libera della parete sullo schermo, senza il bordo che passa sotto barra, pannello e stato («Vetro»):
 * è quella che contano puntatore e vista. */
export const libera = (p) => p.locator("#parete").evaluate((e) => {
  const r = e.getBoundingClientRect(), x = r.x + e.clientLeft, y = r.y + e.clientTop, width = e.clientWidth, height = e.clientHeight;
  return { x, y, width, height, left: x, top: y, right: x + width, bottom: y + height };
});
