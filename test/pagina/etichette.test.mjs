// Etichette, parole e filtro con le mani (tappa 6): tasti 1-6 e 0, ⌘Z, pannello, nomi, filtro che attenua.
import test from "node:test";
import assert from "node:assert/strict";
import { apri } from "./comune.mjs";

const PAROLE = { 1: ["mare", "persone"], 2: ["mare"], 3: ["notte"] };
const foto = (id) => ({ id, w: 6000, h: 4000, nome: `DSC_${1000 + id}.jpg`, chiave: `${id}-1-2`, parole: PAROLE[id] ?? [] });
const stampa = (id) => ({ id, foto: id, x: (id - 1) * 180, y: 40, w: 142, h: 98, angolo: 1 });

async function parete(viewport = { width: 1440, height: 860 }, nome = "mare") {
  const p = await apri({
    pareti: [{ id: 1, nome, modificata: Date.now(), foto: 4 }],
    dati: { 1: { versione: 2, stampe: [1, 2, 3, 4].map(stampa), riquadri: [] } },
    foto: Object.fromEntries([1, 2, 3, 4].map((i) => [i, foto(i)])),
  }, viewport);
  await p.locator(".apri").first().click();
  await p.locator(".stampa").first().waitFor({ state: "attached" });
  return p;
}
const una = (p, id) => p.locator(`.stampa[data-id="${id}"]`);
const dati = async (p) => {
  await p.evaluate(() => window.parete.salvaPerUscire());
  return p.evaluate(() => structuredClone(window.finto.dati[1]));
};
const etichette = async (p) => (await dati(p)).stampe.map((s) => s.etichetta ?? 0);
const opacita = (p) => p.locator(".stampa").evaluateAll((s) => s
  .sort((a, b) => a.dataset.id - b.dataset.id).map((e) => Number(getComputedStyle(e).opacity)));
const tre = async (p) => {
  await una(p, 1).click();
  for (const id of [2, 3]) await una(p, id).click({ modifiers: ["Meta"] });
};

test("1 etichetta le scelte, un tasto nuovo sostituisce, 0 toglie, ⌘Z rimette", async () => {
  const p = await parete();
  await p.keyboard.press("1");
  assert.deepEqual(await etichette(p), [0, 0, 0, 0], "senza scelta non succede nulla");
  await tre(p);
  await p.keyboard.press("1");
  assert.deepEqual(await etichette(p), [1, 1, 1, 0]);
  assert.equal(await una(p, 2).locator(".chip-stampa").textContent(), "rosso");
  assert.match(await una(p, 2).getAttribute("aria-label"), /, etichetta rosso$/);
  await una(p, 2).click();
  await p.keyboard.press("4");
  assert.deepEqual(await etichette(p), [1, 4, 1, 0]);
  await p.keyboard.press("0");
  assert.deepEqual(await etichette(p), [1, 0, 1, 0]);
  assert.equal(await una(p, 2).locator(".chip-stampa").count(), 0);
  await p.keyboard.press("Meta+z");
  assert.deepEqual(await etichette(p), [1, 4, 1, 0]);
  await p.keyboard.press("Meta+d");
  assert.equal((await etichette(p)).filter((e) => e === 4).length, 2, "la copia porta l'etichetta");
});

test("nel nome della parete un numero è un numero", async () => {
  const p = await parete();
  await una(p, 1).click();
  await p.locator("#nome").click();
  await p.keyboard.press("End");
  await p.keyboard.press("3");
  assert.equal(await p.locator("#nome").inputValue(), "mare3");
  assert.deepEqual(await etichette(p), [0, 0, 0, 0]);
});

test("dal pannello: colore col nome, parole in sola lettura, Rinomina", async () => {
  const p = await parete();
  const pannello = p.locator("#pannello");
  await una(p, 1).click();
  assert.deepEqual(await pannello.locator(".parola").allTextContents(), ["mare", "persone"]);
  const verde = pannello.getByRole("button", { name: "verde" });
  await verde.click();
  assert.equal(await verde.getAttribute("aria-pressed"), "true");
  assert.deepEqual(await etichette(p), [4, 0, 0, 0]);
  await una(p, 2).click({ modifiers: ["Meta"] });
  await verde.and(p.locator('[aria-pressed="mixed"]')).waitFor(); // il pannello si rifà dopo il clic
  assert.equal(await verde.getAttribute("aria-pressed"), "mixed");
  await verde.click();
  assert.deepEqual(await etichette(p), [4, 4, 0, 0]);
  await pannello.getByRole("button", { name: "Rinomina le etichette" }).click();
  const campo = pannello.getByRole("textbox", { name: "Nome dell'etichetta 4, verde" });
  await campo.fill("apertura");
  await campo.press("Enter");
  await p.waitForFunction(() => document.querySelector(".chip-stampa").textContent === "apertura");
  assert.deepEqual(await p.evaluate(() => window.finto.chiamate.find((c) => c[0] === "rinominaEtichetta")), ["rinominaEtichetta", 4, "apertura"]);
  await pannello.getByRole("button", { name: "Fine" }).click();
  await pannello.getByRole("button", { name: "apertura" }).click();
  assert.deepEqual(await etichette(p), [0, 0, 0, 0], "premuta di nuovo si toglie");
});

test("filtro «mare» attenua le altre; Seleziona simili; × lo toglie", async () => {
  const p = await parete();
  const foglio = p.locator("#filtro-foglio"), campo = foglio.getByRole("combobox");
  await p.getByRole("button", { name: "Filtra" }).click();
  await campo.fill("ma");
  assert.deepEqual(await foglio.getByRole("option").allTextContents(), ["mare2"]);
  await campo.press("Enter");
  assert.deepEqual(await opacita(p), [1, 1, 0.28, 0.28]);
  await foglio.getByRole("button", { name: "Seleziona simili (2)" }).click();
  assert.equal(await foglio.isVisible(), false);
  assert.deepEqual(await p.locator('.stampa[aria-pressed="true"]').evaluateAll((s) => s.map((e) => e.dataset.id)), ["1", "2"]);
  await p.getByRole("button", { name: "Togli il filtro" }).click();
  assert.deepEqual(await opacita(p), [1, 1, 1, 1]);
  // Una sola: al singolare.
  await p.getByRole("button", { name: "Filtra" }).click();
  await campo.fill("notte");
  await campo.press("Enter");
  await foglio.getByRole("button", { name: "Seleziona simili (1)" }).click();
  assert.equal(await p.locator("#annuncio").textContent(), "1 stampa selezionata");
});

test("filtro per colore, e i suggerimenti con frecce ed Esc", async () => {
  const p = await parete();
  await una(p, 3).click();
  await p.keyboard.press("6");
  const pulsante = p.locator(".filtro-apri"), foglio = p.locator("#filtro-foglio"), campo = foglio.getByRole("combobox");
  await pulsante.click();
  assert.equal(await foglio.getByRole("button", { name: "rosso" }).isDisabled(), true, "nessuna stampa rossa");
  await foglio.getByRole("button", { name: "viola" }).click();
  assert.deepEqual(await opacita(p), [0.28, 0.28, 1, 0.28]);
  assert.equal(await pulsante.getAttribute("aria-label"), "Filtro: viola");
  // Una parola prende il posto del colore. Le voci: mare (2), notte, persone.
  await campo.focus();
  const attiva = () => foglio.locator('[aria-selected="true"] .capsula-nome').textContent();
  await campo.press("ArrowDown");
  assert.equal(await attiva(), "mare");
  await campo.press("ArrowUp");
  assert.equal(await attiva(), "persone");
  await campo.press("Escape");
  assert.equal(await foglio.getByRole("listbox").isVisible(), false);
  assert.equal(await foglio.isVisible(), true);
  await campo.press("ArrowDown");
  await campo.press("ArrowDown");
  await campo.press("Enter");
  assert.equal(await pulsante.getAttribute("aria-label"), "Filtro: notte");
  assert.deepEqual(await opacita(p), [0.28, 0.28, 1, 0.28]);
  await campo.press("Escape");
  assert.equal(await foglio.isVisible(), false);
  assert.equal(await p.evaluate(() => document.activeElement.classList.contains("filtro-apri")), true);
});

// Pulsanti più stretti della loro scritta, comandi oltre il bordo o uno sopra l'altro.
const stipati = (p) => p.locator(".toolbar").first().evaluate((barra) => {
  const bordo = barra.getBoundingClientRect().right - 11;
  const chi = (e) => e.id || e.getAttribute("aria-label") || e.textContent.trim() || e.className;
  const pezzi = [...barra.querySelectorAll("button, input, h1, .avanzamento")]
    .filter((e) => e.getClientRects().length && e.getBoundingClientRect().width);
  return pezzi.flatMap((a, i) => {
    const r = a.getBoundingClientRect(), guai = [];
    if (a.tagName === "BUTTON" && a.scrollWidth > a.clientWidth + 1) guai.push(`${chi(a)}: scritta fuori`);
    if (r.right > bordo) guai.push(`${chi(a)}: oltre il bordo`);
    for (const b of pezzi.slice(i + 1)) {
      if (a.closest(".cerca") && a.closest(".cerca") === b.closest(".cerca")) continue; // la ✕ sta nel campo
      const s = b.getBoundingClientRect();
      if (Math.min(r.right, s.right) - Math.max(r.left, s.left) > 0.5) guai.push(`${chi(a)} sopra ${chi(b)}`);
    }
    return guai;
  });
});

test("la barra ci sta a 900 e a 720, col filtro attivo e il pannello aperto, anche col posto dei semafori", async () => {
  const lungo = "Uscita lunga di fine autunno fra i boschi e i laghi di montagna";
  for (const [width, height, semafori] of [[1440, 860], [900, 600], [720, 480], [720, 480, true]]) {
    const p = await parete({ width, height }, lungo);
    await p.locator(".filtro-apri").click();
    await p.locator("#filtro-foglio").getByRole("combobox").fill("per");
    await p.keyboard.press("Enter");
    await p.keyboard.press("Escape");
    if (semafori) await p.evaluate(() => window.finto.semafori(true));
    await una(p, 1).click({ force: true });
    await p.locator("#pannello").waitFor();
    assert.deepEqual(await stipati(p), [], `${width}`);
    await p.evaluate(() => window.parete.avanzamento({ fatte: 1, totale: 2 }));
    assert.deepEqual(await stipati(p), [], `${width}: miniature in preparazione`);
    await p.locator(".filtro-nome").evaluate((e) => { e.textContent = "ritratti in studio con luce di taglio"; });
    assert.deepEqual(await stipati(p), [], `${width}: parola lunga nel filtro`);
    await p.locator(".filtro-apri").click();
    const foglio = await p.locator("#filtro-foglio").boundingBox();
    assert.ok(foglio.x >= 0 && foglio.x + foglio.width <= width && foglio.y + foglio.height <= height, `${width}: foglio fuori`);
    await p.keyboard.press("Escape");
    await p.getByRole("button", { name: "Cambia parete" }).click();
    await p.locator("#menu-pareti").getByRole("menuitem", { name: "Tutte le pareti" }).click();
    await p.locator(".apri").first().waitFor();
    await p.evaluate(() => window.parete.avanzamento({ fatte: 1, totale: 2 }));
    assert.deepEqual(await stipati(p), [], `${width}: elenco`);
  }
});

test("la foto grande mostra etichetta e parole", async () => {
  const p = await parete();
  await una(p, 1).click();
  await p.keyboard.press("2");
  await p.keyboard.press(" ");
  const grande = p.locator("#foto-grande");
  assert.equal(await grande.locator('[data-dato="etichetta"]').textContent(), "arancione");
  assert.deepEqual(await grande.locator(".parola").allTextContents(), ["mare", "persone"]);
  await p.keyboard.press("ArrowRight");
  assert.equal(await grande.locator('[data-dato="etichetta"]').isVisible(), false);
});

test("Esc chiude il filtro anche col fuoco fuori dal foglio, e la scelta resta", async () => {
  const p = await parete();
  await p.locator(".stampa").first().click();
  await p.locator("#filtro button").first().click();
  assert.equal(await p.locator("#filtro-foglio").isVisible(), true);
  await p.evaluate(() => document.activeElement.blur());
  await p.keyboard.press("Escape");
  assert.equal(await p.locator("#filtro-foglio").isVisible(), false);
  assert.equal(await p.locator('.stampa[aria-pressed="true"]').count(), 1);
});
