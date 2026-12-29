// Il menu del Mac visto dalla pagina (tappa 9): le voci, quali si spengono, «Sposta in riquadro…»,
// il criterio 13 da tastiera, ciò che sente VoiceOver, «Riduci movimento» e il contrasto dei pallini.
import test from "node:test";
import assert from "node:assert/strict";
import { apri, dalMenu } from "./comune.mjs";

const ora = Date.now();
const foto = (id) => ({ id, w: 6000, h: 4000, nome: `DSC_${1000 + id}.jpg`, chiave: `${id}-1-2` });
const stampa = (id, x, y) => ({ id, foto: id, x, y, w: 142, h: 98, angolo: 2 });
const riq = (id, nome, x, serie = [], colore = "blu") => ({ id, nome, colore, x, y: 0, w: 540, misura: "medie", serie });
const SEI = [1, 2, 3, 4, 5, 6, 7].map((i) => stampa(i, ((i - 1) % 3) * 180, 420 + Math.floor((i - 1) / 3) * 140));
const DUE = [riq(1, "mare", 0, [1, 2, 3, 4, 5]), riq(2, "monte", 700, [6], "ambra")];

async function parete({ stampe = SEI, riquadri = DUE, ridotto = false, apre = true, viewport = { width: 1440, height: 860 } } = {}) {
  const p = await apri({
    pareti: [{ id: 1, nome: "Liguria", modificata: ora, foto: stampe.length }],
    dati: { 1: { versione: 2, stampe: structuredClone(stampe), riquadri: structuredClone(riquadri) } },
    foto: Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i + 1, foto(i + 1)])),
  }, viewport);
  if (ridotto) await p.emulateMedia({ reducedMotion: "reduce" });
  if (apre) {
    await p.locator(".apri").first().click();
    await p.locator(".stampa, .riquadro").first().waitFor({ state: "attached" });
    await fotogramma(p);
  }
  return p;
}
const fotogramma = (p) => p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
const una = (p, id) => p.locator(`.stampa[data-id="${id}"]`);
const comando = async (p, nome) => {
  await p.evaluate((n) => window.parete.comando(n), nome);
  await fotogramma(p);
};
const dati = async (p) => {
  await p.evaluate(() => window.parete.salvaPerUscire());
  return p.evaluate(() => structuredClone(window.finto.dati[1]));
};
const serie = async (p) => (await dati(p)).riquadri.map((q) => q.serie);
const detto = (p) => p.locator("#annuncio").textContent();
const spente = (p) => p.evaluate(() => window.finto.menu.spente);
const accese = async (p, ...ids) => {
  await fotogramma(p); // pannello e menu si rifanno a puntatore alzato, un attimo dopo il clic
  const s = await spente(p);
  return ids.filter((id) => !s.includes(id));
};
const fuoco = (p) => p.evaluate(() => document.activeElement.dataset.id ?? document.activeElement.id);
const PARETE = ["aggiungi", "esporta-parete", "nuovo-riquadro", "ingrandisci", "duplica", "sposta", "etichetta-1", "togli", "riordina-data", "esporta", "esporta-tutti", "elimina-riquadro"];

test("le voci si spengono con ciò che c'è: elenco, parete, stampe scelte, riquadro, finestra aperta", async () => {
  const p = await parete({ apre: false });
  assert.deepEqual(await accese(p, "nuova", "importa", ...PARETE), ["nuova", "importa"]);
  await p.locator(".apri").first().click();
  await p.locator(".stampa").first().waitFor({ state: "attached" });
  assert.deepEqual(await accese(p, ...PARETE), ["aggiungi", "esporta-parete", "nuovo-riquadro", "ingrandisci", "esporta-tutti"]);
  await una(p, 7).click(); // sparsa: nessun riquadro
  assert.deepEqual(await accese(p, ...PARETE), ["aggiungi", "esporta-parete", "nuovo-riquadro", "ingrandisci", "duplica", "sposta", "etichetta-1", "togli", "esporta-tutti"]);
  await una(p, 2).click();
  assert.deepEqual(await accese(p, "riordina-data", "esporta", "elimina-riquadro"), ["riordina-data", "esporta"]);
  await comando(p, "foto-grande");
  assert.equal(await p.locator("#foto-grande[open]").count(), 1);
  assert.deepEqual(await accese(p, "nuova", ...PARETE), ["ingrandisci"], "lo zoom vale sulla foto aperta");
  await comando(p, "togli"); // con la finestra aperta non fa nulla
  await p.keyboard.press("Escape");
  assert.equal(await p.locator(".stampa").count(), 7);
  const volte = await p.evaluate(() => window.finto.menuVolte);
  await p.keyboard.press("ArrowRight"); // cambia posto, non le voci
  assert.equal(await p.evaluate(() => window.finto.menuVolte), volte);
});

test("«Esporta tutti» è spento senza foto nei riquadri", async () => {
  const p = await parete({ riquadri: [riq(1, "mare", 0)] });
  assert.deepEqual(await accese(p, "esporta-tutti", "nuovo-riquadro"), ["nuovo-riquadro"]);
});

test("il menu fa ciò che fa la pagina: duplica, togli, etichetta, riordina, elimina riquadro, esporta, zoom", async () => {
  const p = await parete();
  await una(p, 7).click();
  await comando(p, "etichetta-2");
  assert.equal(await detto(p), "Etichetta arancione");
  assert.match(await una(p, 7).getAttribute("aria-label"), /^DSC_1007\.jpg, etichetta arancione$/);
  await comando(p, "duplica");
  assert.equal(await p.locator(".stampa").count(), 8);
  await comando(p, "togli");
  assert.equal(await p.locator(".stampa").count(), 7);
  await comando(p, "annulla");
  assert.equal(await p.locator(".stampa").count(), 8);
  assert.equal(await detto(p), "Annullato");
  await comando(p, "ripeti");
  assert.equal(await detto(p), "Ripetuto");
  await una(p, 2).click();
  await comando(p, "riordina-nome");
  assert.equal(await p.locator("#avviso-basso.aperto").count(), 1);
  await comando(p, "esporta");
  assert.equal(await p.locator("#esporta[open]").count(), 1);
  await p.keyboard.press("Escape");
  const zoom = () => p.locator(".mondo").evaluate((e) => new DOMMatrix(e.style.transform).a);
  const prima = await zoom();
  await comando(p, "ingrandisci");
  assert.ok(await zoom() > prima);
  await comando(p, "riduci");
  await comando(p, "riduci");
  assert.ok(await zoom() < prima);
  await comando(p, "vista");
  await p.locator("#parete").focus();
  await p.keyboard.press("Escape");
  await p.locator(".quadri button").first().click(); // il pannello dei riquadri: sceglie «mare»
  await comando(p, "elimina-riquadro");
  assert.equal(await p.locator(".riquadro").count(), 1);
  await comando(p, "nuova");
  await p.waitForFunction(() => window.finto.chiamate.some(([c]) => c === "nuova"));
});

test("⌘D dal menu mentre si scrive un nome non duplica; le voci delle etichette seguono i nomi", async () => {
  const p = await parete();
  await una(p, 7).click();
  await p.locator("#nome").focus();
  await comando(p, "duplica");
  assert.equal(await p.locator(".stampa").count(), 7);
  await p.getByRole("button", { name: "Rinomina le etichette" }).click();
  const campo = p.getByLabel("Nome dell'etichetta 1, rosso");
  await campo.fill("tenere");
  await campo.press("Enter");
  await p.waitForFunction(() => window.finto.menu.etichette[0] === "tenere");
});

test("Sposta in riquadro da tastiera: in fondo alla serie, un passo solo di Annulla, fuoco che torna", async () => {
  const p = await parete();
  await una(p, 7).click();
  await una(p, 1).click({ modifiers: ["Shift"] });
  await una(p, 1).focus();
  await comando(p, "sposta");
  const finestra = p.getByRole("dialog", { name: "Sposta in riquadro" });
  assert.equal(await finestra.getByRole("radio").count(), 3);
  assert.equal(await finestra.getByRole("radio", { name: /mare/ }).isChecked(), true);
  await p.keyboard.press("ArrowDown");
  await p.keyboard.press("Enter");
  assert.deepEqual(await serie(p), [[2, 3, 4, 5], [6, 1, 7]]);
  assert.equal(await detto(p), "2 stampe in monte, 3 foto");
  assert.equal(await fuoco(p), "1");
  await p.keyboard.press("Meta+z");
  assert.deepEqual(await serie(p), [[1, 2, 3, 4, 5], [6]]);

  await una(p, 2).click();
  const bottone = p.getByRole("button", { name: "Sposta in riquadro…" });
  await bottone.click();
  await finestra.getByRole("radio", { name: "Fuori dai riquadri" }).check();
  await p.keyboard.press("Enter");
  assert.deepEqual(await serie(p), [[1, 3, 4, 5], [6]]);
  assert.equal(await detto(p), "1 stampa fuori dai riquadri");
  await p.keyboard.press("Meta+z");

  await comando(p, "sposta");
  await p.keyboard.press("Escape");
  assert.equal(await p.locator("#sposta[open]").count(), 0);
  assert.deepEqual(await serie(p), [[1, 2, 3, 4, 5], [6]]);
});

test("Sposta senza riquadri: lo dice e non si può; il pannello non offre il pulsante", async () => {
  const p = await parete({ riquadri: [] });
  await una(p, 1).click();
  assert.equal(await p.getByRole("button", { name: "Sposta in riquadro…" }).count(), 0);
  await comando(p, "sposta");
  assert.equal(await p.getByText("Nessun riquadro sulla parete.").isVisible(), true);
  assert.equal(await p.getByRole("button", { name: "Sposta", exact: true }).isDisabled(), true);
});

test("criterio 13: solo tastiera, al terzo posto con ⌥←, poi ⌘E e Invio; il nome dice riquadro, posto ed etichetta", async () => {
  const p = await parete({ apre: false });
  await p.locator(".apri").first().focus();
  await p.keyboard.press("Enter");
  await p.locator(".stampa").first().waitFor({ state: "attached" });
  await p.waitForFunction(() => document.activeElement.id === "parete");
  // Dalla parete Tab entra nella prima cosa del primo riquadro; si va avanti fino alla quinta stampa.
  for (let i = 0; i < 12 && (await fuoco(p)) !== "5"; i++) await p.keyboard.press("Tab");
  assert.equal(await fuoco(p), "5");
  await p.keyboard.press("Enter");
  await p.keyboard.press("1");
  await p.keyboard.press("Alt+ArrowLeft");
  await p.keyboard.press("Alt+ArrowLeft");
  assert.equal(await una(p, 5).getAttribute("aria-label"), "Riquadro mare, foto 3 di 5, etichetta rosso");
  assert.equal(await detto(p), "Riquadro mare, foto 3 di 5");
  assert.equal(await fuoco(p), "5");
  await p.keyboard.press("Meta+e");
  assert.equal(await p.getByRole("dialog", { name: /mare/ }).count(), 1);
  await p.keyboard.press("Enter");
  await p.waitForFunction(() => window.finto.chiamate.some(([c]) => c === "esporta"));
  const [, serieEsportata] = await p.evaluate(() => window.finto.chiamate.find(([c]) => c === "esporta"));
  assert.deepEqual(serieEsportata.foto, [1, 2, 5, 3, 4]);
  await p.keyboard.press("Escape");
  await p.waitForFunction(() => !document.querySelector("#esporta[open]"));
  assert.equal(await fuoco(p), "5", "il fuoco torna alla stampa");
  assert.equal(await p.getByRole("region", { name: "Riquadro mare, 5 foto" }).count(), 1);
  assert.equal(await p.getByRole("complementary", { name: "Selezione e riquadri" }).count(), 1);
});

test("dallo slider del pannello si sente il posto nuovo", async () => {
  const p = await parete();
  await una(p, 2).click();
  await p.getByRole("slider", { name: "Posizione" }).press("ArrowRight");
  assert.equal(await detto(p), "Riquadro mare, foto 3 di 5");
});

test("Riduci movimento: nessuna animazione dopo Riordina, spostamento, etichetta, filtro e avviso", async () => {
  const p = await parete({ ridotto: true });
  const ferme = async () => assert.equal(await p.evaluate(() => document.getAnimations().length), 0);
  await una(p, 2).click();
  await comando(p, "riordina-nome");
  await ferme();
  await comando(p, "sposta");
  await p.keyboard.press("Enter");
  await ferme();
  await comando(p, "etichetta-1");
  await p.getByRole("button", { name: "Filtra" }).click();
  await ferme();
  await comando(p, "annulla");
  await ferme();
  const conTempo = await p.evaluate(() => [...document.querySelectorAll("*")].filter((e) =>
    [null, "::before", "::after", "::backdrop"].some((q) => parseFloat(getComputedStyle(e, q).transitionDuration) > 0)).length);
  assert.equal(conTempo, 0);
});

test("contrasto AA del numero nel pallino, sugli otto colori", async () => {
  const colori = ["blu", "ambra", "verde", "rosso", "viola", "turchese", "rosa", "grafite"];
  const riquadri = colori.map((c, i) => riq(i + 1, c, i * 600, i < 7 ? [i + 1] : [8], c));
  const p = await parete({ stampe: colori.map((_, i) => stampa(i + 1, i * 180, 420)), riquadri });
  const rapporti = await p.locator(".in-riquadro .pallino").evaluateAll((pallini) => pallini.map((e) => {
    const luce = (rgb) => rgb.match(/\d+/g).slice(0, 3).map((v) => v / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    const { color, backgroundColor } = getComputedStyle(e);
    const [a, b] = [luce(color), luce(backgroundColor)].sort((x, y) => y - x);
    return (a + 0.05) / (b + 0.05);
  }));
  assert.equal(rapporti.length, 8);
  for (const r of rapporti) assert.ok(r >= 4.5, `contrasto ${r.toFixed(2)}`);
});

for (const [caso, stampe, riquadri, passi] of [
  ["tutte le foto nei riquadri", SEI.slice(0, 6), DUE, 10], // 6 stampe, 2 Riordina, 2 maniglie
  ["due riquadri vuoti", [], [riq(1, "mare", 0), riq(2, "monte", 700)], 2],
]) {
  test(`Tab oltre l'ultima maniglia esce dalla parete: ${caso}`, async () => {
    const p = await parete({ stampe, riquadri });
    const dentro = () => p.evaluate(() => Boolean(document.activeElement.closest("#parete")));
    await p.locator("#parete").focus();
    let n = 0;
    do await p.keyboard.press("Tab"); while (await dentro() && ++n < 20);
    assert.ok(n >= passi && n < 20, `esce dopo ${n}`);
    await fotogramma(p);
    assert.equal(await p.locator('.mondo [tabindex="0"]').count(), 1, "si può rientrare");
  });
}

test("l'annuncio in basso è della parete aperta: cambiando parete se ne va", async () => {
  const p = await apri({ pareti: [{ id: 1, nome: "Liguria", modificata: ora, foto: 0 }, { id: 2, nome: "Alpi", modificata: ora - 1000, foto: 0 }] });
  const vai = (nome) => dalMenu(p, new RegExp(`^${nome}, `));
  const annuncia = async () => {
    await comando(p, "esporta");
    assert.equal(await detto(p), "Scegli un riquadro");
  };
  const sparito = () => p.waitForFunction(() => document.getElementById("annuncio").textContent === "");
  await p.locator(".apri", { hasText: "Liguria" }).click();
  await p.waitForFunction(() => document.getElementById("nome").value === "Liguria");
  await annuncia();
  await vai("Alpi");
  await sparito();
  await annuncia();
  await dalMenu(p, "Tutte le pareti");
  await sparito();
});
