// Tappa 5 in pagina (SPEC §5, §10): Riordina col suo avviso, la tastiera, lo spazio attorno a chi cresce.
import test from "node:test";
import assert from "node:assert/strict";
import { apri, libera } from "./comune.mjs";

const scheda = (id, nome, scatto) => ({ id, w: 6000, h: 4000, nome, chiave: `${id}-1-2`, scatto });
const FOTO = {
  1: scheda(1, "DSC_10.jpg", "2026-09-14T16:05:00.5"),
  2: scheda(2, "DSC_11.jpg", null),
  3: scheda(3, "DSC_9.jpg", "2026-09-14T16:05:00.12"),
  4: scheda(4, "DSC_20.jpg", "2026-09-01T10:00:00"),
  5: scheda(5, "DSC_21.jpg", null),
};
const stampa = (id, x, y) => ({ id, foto: id, x, y, w: 142, h: 98, angolo: 2 });
const riq = (id, x, y, serie = []) => ({ id, nome: `Serie ${id}`, colore: "blu", x, y, w: 540, misura: "medie", serie });

async function parete(riquadri = [riq(1, 0, 0, [1, 2, 3])], stampe = [1, 2, 3].map((i) => stampa(i, 0, 0)), movimento) {
  const p = await apri({
    pareti: [{ id: 1, nome: "mare", modificata: Date.now(), foto: stampe.length }],
    dati: { 1: { versione: 2, stampe: structuredClone(stampe), riquadri: structuredClone(riquadri) } },
    foto: FOTO,
  }, { width: 1440, height: 860 });
  if (movimento) await p.emulateMedia({ reducedMotion: movimento });
  await p.locator(".apri").first().click();
  await p.locator(".stampa, .riquadro").first().waitFor({ state: "attached" });
  await fotogramma(p);
  return p;
}
const fotogramma = (p) => p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
const dati = async (p) => {
  await p.evaluate(() => window.parete.salvaPerUscire());
  return p.evaluate(() => structuredClone(window.finto.dati[1]));
};
const serie = async (p) => (await dati(p)).riquadri[0].serie;
const pulsante = (p, n = 1) => p.getByRole("button", { name: `Riordina il riquadro Serie ${n}` });
const menu = (p) => p.getByRole("menu", { name: "Riordina" });
const voce = (p, nome) => p.getByRole("menuitem", { name: nome });
const avviso = (p) => p.locator("#avviso-basso");
const fuoco = (p) => p.evaluate(() => document.activeElement.getAttribute("aria-label") ?? document.activeElement.textContent);
const scivolano = (p) => p.locator(".scivola").count();

test("Riordina col mouse: le stampe scivolano, l'avviso offre Annulla; già in ordine lo dice", async () => {
  const p = await parete();
  await pulsante(p).click();
  assert.equal(await pulsante(p).getAttribute("aria-expanded"), "true");
  await voce(p, "Per nome del file").click();
  assert.equal(await menu(p).isVisible(), false);
  assert.ok(await scivolano(p) > 0);
  assert.deepEqual(await serie(p), [3, 1, 2], "9 prima di 10");
  await avviso(p).getByText("Riordinato per nome del file").waitFor();
  await avviso(p).getByRole("button", { name: "Annulla" }).click();
  assert.deepEqual(await serie(p), [1, 2, 3]);
  await avviso(p).waitFor({ state: "hidden" });
  assert.equal(await p.locator(".riquadro.scelto").count(), 0, "il pulsante non sceglie né sposta il riquadro");

  await pulsante(p).click();
  await voce(p, "Per data di scatto").click();
  assert.deepEqual(await serie(p), [3, 1, 2], "i sottosecondi, e chi non ha data in fondo");
  await pulsante(p).click();
  await voce(p, "Per data di scatto").click();
  await avviso(p).getByText("Già in quest'ordine").waitFor();
  assert.equal(await avviso(p).getByRole("button").isVisible(), false);
  await p.keyboard.press("Meta+z"); // il passo è uno solo
  assert.deepEqual(await serie(p), [1, 2, 3]);
});

test("l'avviso resta 6 secondi, se ne va se la parete cambia e non copre il pannello", async () => {
  const p = await parete();
  await p.clock.install();
  await pulsante(p).click();
  await voce(p, "Per nome del file").click();
  await p.clock.runFor(5800);
  assert.equal(await avviso(p).evaluate((e) => e.classList.contains("aperto")), true);
  await p.clock.runFor(400);
  assert.equal(await avviso(p).evaluate((e) => e.classList.contains("aperto")), false);

  await pulsante(p).click();
  await voce(p, "Per data di scatto").click(); // è già così
  await pulsante(p).click();
  await voce(p, "Per nome del file").click();
  await p.keyboard.press("Meta+z");
  assert.equal(await avviso(p).evaluate((e) => e.classList.contains("aperto")), false, "il suo Annulla non vale più");

  await pulsante(p).click();
  await voce(p, "Per nome del file").click();
  await p.locator('.stampa[data-id="1"]').click();
  await p.clock.runFor(500);
  const [a, pannello, tela] = await Promise.all([...["#avviso-basso", "#pannello"].map((q) => p.locator(q).boundingBox()), libera(p)]);
  assert.ok(a.x + a.width <= pannello.x && a.y + a.height <= tela.y + tela.height && a.x >= tela.x);
});

test("Riordina da tastiera: Tab ci arriva, il menu si gira con le frecce, Esc torna al pulsante, niente scivola", async () => {
  const p = await parete();
  await p.locator('.stampa[data-id="1"]').focus();
  await p.keyboard.press("Shift+Tab");
  assert.equal(await fuoco(p), "Riordina il riquadro Serie 1");
  for (const apre of ["Enter", "Space", "ArrowDown"]) {
    await p.keyboard.press(apre);
    assert.equal(await fuoco(p), "Per data di scatto", apre);
    await p.keyboard.press("Escape");
    assert.equal(await menu(p).isVisible(), false);
    assert.equal(await fuoco(p), "Riordina il riquadro Serie 1");
  }
  assert.equal(await p.locator("#foto-grande[open]").count(), 0);
  await p.keyboard.press("Enter");
  await p.keyboard.press("ArrowUp"); // dall'alto torna in fondo
  assert.equal(await fuoco(p), "Per nome del file");
  await p.keyboard.press("Enter");
  assert.deepEqual(await serie(p), [3, 1, 2]);
  assert.equal(await scivolano(p), 0);
  assert.equal(await fuoco(p), "Riordina il riquadro Serie 1");
  await p.keyboard.press("Tab");
  assert.match(await fuoco(p), /foto 1 di 3$/);
  assert.equal(await p.evaluate(() => document.activeElement.getAttribute("aria-description")), "DSC_9.jpg");
});

test("il menu si chiude con un clic fuori o sullo stesso pulsante; vuoto, Riordina è spento; col Riduci movimento non scivola", async () => {
  const p = await parete([riq(1, 0, 0, [1, 2, 3]), riq(2, 700, 0)], undefined, "reduce");
  assert.equal(await pulsante(p, 2).isDisabled(), true);
  await pulsante(p).click();
  await pulsante(p).click();
  assert.equal(await menu(p).isVisible(), false);
  await pulsante(p).click();
  await p.mouse.click(1000, 700);
  assert.equal(await menu(p).isVisible(), false);
  await pulsante(p).click();
  await voce(p, "Per nome del file").click();
  assert.equal(await p.locator(".stampa").first().evaluate((e) => getComputedStyle(e).transitionDuration), "0s");
  assert.deepEqual(await serie(p), [3, 1, 2]);
});

test("«Grandi» dal pannello: il riquadro cresce, l'altro e le sparse scendono scivolando, e ⌘Z rimette tutto", async () => {
  const stampe = [...[1, 2, 3].map((i) => stampa(i, 0, 0)), stampa(4, 100, 190), stampa(5, 320, 190)];
  const p = await parete([riq(1, 0, 0, [1, 2, 3]), riq(2, 0, 320)], stampe);
  const prima = await dati(p);
  await p.getByRole("combobox", { name: "Misura delle stampe di Serie 1" }).selectOption("grandi");
  assert.ok(await scivolano(p) > 0);
  const poi = await dati(p);
  const alto = await p.locator('.riquadro[data-id="1"]').evaluate((e) => parseFloat(e.style.height));
  assert.ok(poi.stampe[3].y >= alto + 20 && poi.stampe[4].y >= alto + 20 && poi.riquadri[1].y > 320);
  assert.deepEqual(poi.riquadri[0].serie, [1, 2, 3], "nessuna sparsa è entrata");
  await p.keyboard.press("Meta+z");
  assert.deepEqual(await dati(p), prima);
});

test("dal Finder, una foto già sulla parete lasciata in un riquadro resta dov'è", async () => {
  const p = await parete([riq(1, 0, 0, [1, 2])], [1, 2, 3].map((i) => stampa(i, 0, 400)));
  const b = await p.locator('.riquadro[data-id="1"]').boundingBox();
  const prima = await dati(p);
  await p.evaluate(([x, y]) => {
    window.parete.rilascio({ giro: 1, x, y });
    window.parete.entrate({ giro: 1, totale: 1, foto: [window.finto.foto[3]], fine: { saltati: 0, illeggibili: [], negate: [] } });
  }, [b.x + b.width - 40, b.y + 60]);
  assert.deepEqual(await dati(p), prima);
  assert.equal(await p.locator('.stampa[data-id="3"].segnalata').count(), 1);
});

test("disegnando il riquadro va oltre i sei posti", async () => {
  const p = await parete([], [stampa(1, 0, 0)]);
  await p.keyboard.press("Meta+-");
  await p.keyboard.press("Meta+-");
  await p.keyboard.press("Meta+-");
  await fotogramma(p);
  await p.keyboard.press("r");
  const t = await libera(p);
  await p.mouse.move(t.x + 20, t.y + 500);
  await p.mouse.down();
  await p.mouse.move(t.x + t.width - 60, t.y + 600, { steps: 4 }); // più vicino al bordo la vista scorrerebbe
  await fotogramma(p);
  const [largo, z] = await p.locator(".bozza-riquadro").evaluate((e) => {
    const z = new DOMMatrix(document.querySelector(".mondo").style.transform).a;
    return [parseFloat(e.style.width) / z, z];
  });
  assert.ok(Math.abs(largo - (t.width - 80) / z) < 2 && largo > 1016, `${largo}`);
  await p.mouse.up();
  assert.ok(Math.abs((await dati(p)).riquadri[0].w - largo) < 1);
});

test("il riquadro ripreso dall'intestazione mentre scivola non salta", async () => {
  const p = await parete([riq(1, 0, 0, [1, 2, 3]), riq(2, 700, 0)]);
  await p.evaluate(() => document.documentElement.style.setProperty("--scivola-durata", "4s"));
  const q = p.locator('.riquadro[data-id="1"]');
  const rett = () => q.evaluate((e) => e.getBoundingClientRect().toJSON());
  const da = await rett();
  // Lasciato addosso all'altro: scivola accanto.
  await p.mouse.move(da.x + 250, da.y + 12);
  await p.mouse.down();
  await p.mouse.move(da.x + 650, da.y + 12, { steps: 4 });
  await fotogramma(p);
  await p.mouse.up();
  await p.waitForTimeout(300);
  const a = await rett();
  await p.mouse.move(a.x + 250, a.y + 12);
  await p.mouse.down();
  const vista = await rett();
  await p.mouse.move(a.x + 250, a.y + 212, { steps: 2 });
  await fotogramma(p);
  const b = await rett();
  await p.mouse.up();
  assert.ok(Math.abs(b.x - vista.x) < 25 && Math.abs(b.y - vista.y - 200) < 25, `${b.x - vista.x} ${b.y - vista.y}`);
});

test("foto cambiate: il pannello cambia nome e anteprima, anche dopo un pointercancel", async () => {
  const p = await parete();
  await p.locator('.stampa[data-id="1"]').click();
  const pannello = p.locator("#pannello");
  await pannello.getByText("Dettagli").click(); // il nome del file sta lì
  const cambia = (nome) => p.evaluate((nome) => window.parete.fotoCambiate([{ ...window.finto.foto[1], nome, chiave: nome }]), nome);
  await cambia("nuovo.jpg");
  await pannello.getByText("nuovo.jpg", { exact: true }).waitFor({ timeout: 2000 });
  assert.match(await pannello.locator(".anteprima").getAttribute("src"), /v=nuovo\.jpg/);

  await pannello.locator("h2").hover();
  await p.mouse.down();
  await cambia("altro.jpg"); // a puntatore premuto il pannello aspetta
  assert.equal(await pannello.getByText("altro.jpg", { exact: true }).count(), 0);
  await pannello.locator("h2").dispatchEvent("pointercancel", { pointerId: 1, bubbles: true });
  await pannello.getByText("altro.jpg", { exact: true }).waitFor({ timeout: 2000 });
  await p.mouse.up();
});
