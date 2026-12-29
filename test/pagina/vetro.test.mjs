// «Vetro» (decisione 79): le stampe passano sotto i pannelli, il posto nella serie si sceglie con slider e campo.
import test from "node:test";
import assert from "node:assert/strict";
import { apri, libera } from "./comune.mjs";

const foto = (id) => ({ id, w: 6000, h: 4000, nome: `DSC_${1000 + id}.jpg`, chiave: `${id}-1-2`, parole: [] });
const stampa = (id, x, y, altro) => ({ id, foto: id, x, y, w: 142, h: 98, angolo: 1, ...altro });
const riq = (id, serie, altro) => ({ id, nome: `Serie ${id}`, colore: "blu", x: 0, y: 0, w: 540, misura: "medie", serie, ...altro });

async function parete(serie = [1, 2, 3]) {
  const p = await apri({
    pareti: [{ id: 1, nome: "mare", modificata: Date.now(), foto: 5 }],
    dati: { 1: { versione: 2, stampe: [1, 2, 3, 4, 5].map((i) => stampa(i, (i - 1) * 180, 420)), riquadri: [riq(1, serie)] } },
    foto: Object.fromEntries([1, 2, 3, 4, 5].map((i) => [i, foto(i)])),
  }, { width: 1440, height: 860 });
  await p.locator(".apri").first().click();
  await p.locator(".stampa").first().waitFor({ state: "attached" });
  await fotogramma(p);
  return p;
}

const fotogramma = (p) => p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
const una = (p, id) => p.locator(`.stampa[data-id="${id}"]`);
const pannello = (p) => p.locator("#pannello");
const vista = (p) => p.locator(".mondo").evaluate((m) => m.style.transform);
const serie = async (p) => {
  await p.evaluate(() => window.parete.salvaPerUscire());
  return p.evaluate(() => structuredClone(window.finto.dati[1].riquadri[0].serie));
};
const centro = async (l) => {
  const r = await l.boundingBox();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
};
/** Sposta la vista finché il centro della stampa `id` sta in `a` (punti dello schermo). */
async function porta(p, id, a) {
  const c = await centro(una(p, id)), z = await libera(p);
  await p.mouse.move(z.x + 10, z.y + 10);
  await p.mouse.wheel(c.x - a.x, c.y - a.y);
  await p.waitForFunction(([id, x, y]) => {
    const r = document.querySelector(`.stampa[data-id="${id}"]`).getBoundingClientRect();
    return Math.hypot(r.x + r.width / 2 - x, r.y + r.height / 2 - y) < 3;
  }, [id, a.x, a.y]);
}

test("campo e slider: un passo solo di Annulla, fuoco sul comando, limiti; uno solo nel riquadro è spento", async () => {
  const p = await parete();
  await una(p, 1).click();
  const campo = pannello(p).getByRole("spinbutton", { name: /Posizione in/ });
  const slider = pannello(p).getByRole("slider", { name: "Posizione" });
  const fuoco = () => p.evaluate(() => document.activeElement.dataset.chiave);

  await campo.fill("99"); // oltre il limite: l'ultimo
  await campo.press("Enter");
  await fotogramma(p); // il pannello si ridisegna subito dopo
  assert.equal(await fuoco(), "posto-campo"); // prima di salvare, che toglie il fuoco
  assert.equal(await campo.inputValue(), "3");
  assert.deepEqual(await serie(p), [2, 3, 1]);
  await campo.fill(""); // vuoto: torna il numero che vale
  await slider.focus();
  assert.equal(await campo.inputValue(), "3");
  assert.deepEqual(await serie(p), [2, 3, 1]);
  await slider.focus();
  await p.keyboard.press("Meta+z"); // sullo slider annulla la mossa: un passo
  assert.deepEqual(await serie(p), [1, 2, 3]);
  assert.equal(await campo.inputValue(), "1");

  // Freccia tenuta: un passo.
  await slider.focus();
  await p.keyboard.down("ArrowRight");
  await p.keyboard.down("ArrowRight");
  await p.keyboard.up("ArrowRight");
  assert.equal(await fuoco(), "posto");
  assert.deepEqual(await serie(p), [2, 3, 1]);
  await slider.focus();
  await p.keyboard.press("Meta+z");
  assert.deepEqual(await serie(p), [1, 2, 3]);

  // Trascinato: si scrive al rilascio, e un ridisegno a metà non lo rifà.
  const r = await slider.boundingBox();
  await p.mouse.move(r.x + 6, r.y + r.height / 2);
  await p.mouse.down();
  await slider.evaluate((e) => { e.stesso = true; });
  await p.mouse.move(r.x + r.width - 6, r.y + r.height / 2, { steps: 4 });
  await p.evaluate(() => window.parete.fotoCambiate([{ ...window.finto.foto[1], nome: "nuovo.jpg", chiave: "nuovo" }]));
  await fotogramma(p);
  assert.equal(await campo.inputValue(), "3");
  assert.equal(await slider.evaluate((e) => e.stesso), true);
  assert.deepEqual(await serie(p), [1, 2, 3]);
  await p.mouse.up();
  assert.deepEqual(await serie(p), [2, 3, 1]);
  await p.keyboard.press("Meta+z");
  assert.deepEqual(await serie(p), [1, 2, 3]);

  const q = await parete([1]);
  await una(q, 1).click();
  assert.equal(await pannello(q).getByRole("slider").isDisabled(), true);
  assert.equal(await pannello(q).getByRole("spinbutton").isDisabled(), true);
});

test("il numero scelto è quello che esce, anche se i dati cambiano sotto il pannello", async () => {
  const p = await parete([1, 2, 3, 4, 5]);
  await una(p, 1).click();
  const campo = pannello(p).getByRole("spinbutton"), slider = pannello(p).getByRole("slider");
  // Scritto nel campo e poi, senza Invio, il puntatore sullo slider: vale l'ultimo.
  await campo.fill("4");
  const r = await slider.boundingBox();
  await p.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
  assert.deepEqual(await serie(p), [2, 3, 1, 4, 5]);
  await fotogramma(p);
  await campo.fill("5");
  await p.mouse.click(r.x + 3, r.y + r.height / 2);
  assert.deepEqual(await serie(p), [1, 2, 3, 4, 5]);
});

test("Annulla in «Posizione» vale per la parete, e in nessun campo ne cambia un altro", async () => {
  const p = await parete();
  const nome = p.getByRole("textbox", { name: "Nome della parete", exact: true });
  const comando = async (n) => { await p.evaluate((n) => window.parete.comando(n), n); await fotogramma(p); };
  await nome.click();
  await p.keyboard.press("End");
  await p.keyboard.type("X"); // scritto davvero: fill() non entra nell'annulla di WebKit
  await p.keyboard.press("Enter");
  await una(p, 1).click();
  const campo = pannello(p).getByRole("spinbutton");
  const cifra = async (c) => { await campo.focus(); await campo.press("ControlOrMeta+a"); await p.keyboard.type(c); };
  await cifra("3");
  await p.keyboard.press("Enter");
  await fotogramma(p);
  await comando("annulla");
  assert.equal(await campo.inputValue(), "1", "un passo solo");
  await comando("annulla");
  await comando("annulla");
  assert.equal(await nome.inputValue(), "mareX");
  await comando("ripeti");
  assert.equal(await campo.inputValue(), "3");
  // Mentre si scrive vale per il testo, avanti e indietro.
  await cifra("2");
  await comando("annulla");
  assert.equal(await campo.inputValue(), "3");
  await comando("ripeti");
  assert.equal(await campo.inputValue(), "2");
  assert.equal(await nome.inputValue(), "mareX");
  await p.keyboard.press("Escape");
  assert.deepEqual(await serie(p), [2, 3, 1]);

  // Nel nome di un riquadro appena aperto: niente da annullare.
  await p.locator(".riquadro header h3").first().click();
  await pannello(p).locator("[data-chiave=nome]").focus();
  await comando("annulla");
  assert.equal(await nome.inputValue(), "mareX");
  assert.deepEqual(await serie(p), [2, 3, 1]);
});

test("un testo tolto dal codice non lascia ad Annulla il campo di un altro; dopo Invio in «Cerca» si annulla ancora", async () => {
  const p = await parete();
  await p.evaluate(() => window.parete.fotoCambiate([{ ...window.finto.foto[1], parole: ["mare"] }])); // il campo «Parola» c'è solo con delle parole
  await fotogramma(p);
  const comando = async (n) => { await p.evaluate((n) => window.parete.comando(n), n); await fotogramma(p); };
  const nome = p.getByRole("textbox", { name: "Nome della parete", exact: true });
  await nome.click();
  await p.keyboard.press("End");
  await p.keyboard.type("X");
  await p.keyboard.press("Enter");
  await p.locator(".filtro-apri").click();
  const parola = p.locator("[data-chiave=parola]");
  await parola.click();
  await p.keyboard.type("ma");
  await p.locator("#filtro-parola").click(); // fuori e di nuovo dentro: si parte da «ma»
  await parola.click();
  await p.keyboard.press("Escape"); // svuotato dal codice
  for (let i = 0; i < 3; i++) await comando("annulla");
  assert.equal(await nome.inputValue(), "mareX");

  await p.keyboard.press("Escape");
  await p.evaluate(() => { document.activeElement.blur(); });
  await p.getByRole("button", { name: "Cambia parete" }).click();
  await p.getByRole("menuitem", { name: "Tutte le pareti" }).click();
  const cerca = p.locator("#cerca");
  await cerca.click();
  await p.keyboard.type("mar");
  await p.keyboard.press("Enter");
  await comando("annulla");
  assert.notEqual(await cerca.inputValue(), "mar"); // quante lettere per volta lo decide il browser
});

test("il nome del riquadro accanto a «Posizione in» si legge intero", async () => {
  const p = await parete();
  await una(p, 1).click();
  const [largo, pieno] = await pannello(p).locator('.posto [data-dato="riquadro"]').evaluate((e) => [e.clientWidth, e.scrollWidth]);
  assert.ok(largo > 0 && pieno <= largo, `${pieno} in ${largo}`);
});

test("i testi grigi sul vetro si leggono sopra una foto quasi nera", async () => {
  const p = await parete();
  await una(p, 1).click();
  const contrasto = await pannello(p).evaluate((el) => {
    const numeri = (c) => { const x = document.createElement("canvas").getContext("2d"); x.fillStyle = c; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data]; };
    const luce = (c) => c.map((v) => v / 255).map((v) => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
    const [r, g, b, a] = numeri(getComputedStyle(el).backgroundColor);
    const fondo = [r, g, b].map((v) => v * a / 255 + 10 * (1 - a / 255));
    const grigio = numeri(getComputedStyle(el.querySelector('[data-dato="di"]')).color).slice(0, 3);
    return (luce(fondo) + .05) / (luce(grigio) + .05);
  });
  assert.ok(contrasto >= 4.5, `${contrasto}`);
});

test("sotto il pannello e sotto lo stato: la stampa si sceglie, si prende senza far scorrere, e scorre solo più fuori", async () => {
  for (const dove of ["pannello", "stato"]) {
    const p = await parete();
    const z = await libera(p), corto = await pannello(p).boundingBox();
    // La tabella dei riquadri è bassa: sotto di lei, nella sua colonna, c'è la parete.
    const a = dove === "pannello" ? { x: z.right + 140, y: corto.y + corto.height + 120 } : { x: z.x + 600, y: z.bottom + 24 };
    assert.ok(a.y < 860 && a.x < 1440);
    await porta(p, 4, a);
    await p.mouse.move(a.x, a.y);
    const prima = await vista(p), x0 = (await centro(una(p, 4))).x;
    await p.mouse.down();
    const poco = dove === "pannello" ? { x: a.x - 30, y: a.y } : { x: a.x, y: a.y - 6 };
    await p.mouse.move(poco.x, poco.y, { steps: 3 });
    await p.waitForTimeout(300);
    assert.equal(await vista(p), prima, `${dove}: presa e mossa verso l'interno, la vista sta ferma`);
    // Una mano non va dritta: tornare dov'era, e una decina di punti più in fuori, non fa scorrere.
    for (const d of [0, 10]) {
      await p.mouse.move(dove === "pannello" ? a.x + d : a.x, dove === "pannello" ? a.y : a.y + d, { steps: 3 });
      await p.waitForTimeout(300);
      assert.equal(await vista(p), prima, `${dove}: ${d} punti in fuori, la vista sta ferma`);
    }
    await p.mouse.move(poco.x, poco.y, { steps: 3 });
    if (dove === "pannello") assert.ok((await centro(una(p, 4))).x < x0 - 20, "la stampa segue il puntatore");
    await p.mouse.move(dove === "pannello" ? a.x + 40 : a.x, dove === "pannello" ? a.y : a.y + 14, { steps: 3 });
    await p.waitForFunction((t) => document.querySelector(".mondo").style.transform !== t, prima);
    await p.keyboard.press("Escape");
    await p.mouse.up();
    await p.mouse.click(...Object.values(await centro(una(p, 4))));
    assert.equal(await una(p, 4).getAttribute("aria-pressed"), "true", `${dove}: il clic la sceglie`);
  }
});

test("⌘0 mette tutto nella zona libera; le sezioni restano aperte cambiando stampa; «Non trovato» è fuori dalle sezioni", async () => {
  const p = await parete();
  await una(p, 1).click();
  await p.keyboard.press("Meta+0");
  await fotogramma(p);
  await p.waitForTimeout(400); // la vista scivola
  const z = await libera(p);
  for (const r of await Promise.all([1, 2, 3, 4, 5].map((i) => una(p, i).boundingBox()))) {
    assert.ok(r.x >= z.x && r.y >= z.y && r.x + r.width <= z.right && r.y + r.height <= z.bottom);
  }

  const aperte = () => pannello(p).locator("details").evaluateAll((d) => d.map((e) => [e.dataset.sezione, e.open]));
  assert.deepEqual(await aperte(), [["dettagli", false], ["scorciatoie", false]]);
  await pannello(p).getByText("Dettagli").click();
  await pannello(p).getByText("Scorciatoie").click();
  await una(p, 4).click(); // una sparsa
  await fotogramma(p); // il pannello si ridisegna subito dopo
  assert.deepEqual(await aperte(), [["dettagli", true], ["scorciatoie", true]]);
  await pannello(p).getByText("Dettagli").click();
  await p.keyboard.press("Escape");
  await una(p, 2).click();
  await fotogramma(p); // il pannello si ridisegna subito dopo
  assert.deepEqual(await aperte(), [["dettagli", false], ["scorciatoie", true]]);
  await pannello(p).getByText("Scorciatoie").click();

  await p.evaluate(() => window.parete.mancanti({ foto: [1, 2, 3, 4, 5], mancanti: [2] }));
  for (const l of [pannello(p).locator(".non-trovato"), pannello(p).getByRole("button", { name: "Ritrova cartella" })]) {
    assert.equal(await l.isVisible(), true);
    assert.equal(await l.evaluate((e) => Boolean(e.closest("details"))), false);
  }
});
