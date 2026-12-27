// Le foto che entrano: griglia dal punto del rilascio, doppioni, avvisi, vista e immagini in vista.
// L'app è finta: la prova fa le sue chiamate (window.parete.rilascio, entrate…) come le farebbe lei.
import test from "node:test";
import assert from "node:assert/strict";
import { apri, dalMenu } from "./comune.mjs";

const ora = Date.now();
const PARETI = () => [
  { id: 1, nome: "mare", modificata: ora - 60_000, foto: 0 },
  { id: 2, nome: "notte", modificata: ora - 120_000, foto: 0 },
];
const foto = (id, w = 6000, h = 4000) => ({ id, w, h, nome: `DSC_${1000 + id}.jpg`, chiave: `${id}-1-2` });
const tante = (da, n) => Array.from({ length: n }, (_, i) => foto(da + i));
const FINE = { saltati: 0, illeggibili: [], negate: [], errore: null };

const app = (p, funzione, dato) => p.evaluate(([f, d]) => window.parete[f](d), [funzione, dato]);
const chiamate = (p, comando) => p.evaluate((c) => window.finto.chiamate.filter((x) => x[0] === c), comando);
const salvate = (p, id) => p.evaluate((i) => window.finto.dati[i]?.stampe ?? [], id);
const stampe = (p) => p.locator(".stampa");
const avviso = (p) => p.locator("#esito-testo").textContent();
const altra = (p, nome) => dalMenu(p, new RegExp(`^${nome}, `));
const fotogramma = (p) => p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));

async function parete(finto = { pareti: PARETI() }, viewport) {
  const p = await apri(finto, viewport);
  await p.locator(".apri").first().click();
  await p.getByRole("textbox", { name: "Nome della parete", exact: true }).waitFor();
  return p;
}
/** Un rilascio intero: il punto, poi le foto in un gruppo solo. */
async function lascia(p, giro, gruppo, punto = { x: 320, y: 200 }, fine = FINE) {
  await app(p, "rilascio", { giro, ...punto });
  await app(p, "entrate", { giro, totale: gruppo.length, foto: gruppo, fine });
}

test("dieci foto finte in griglia dal punto del rilascio, in due gruppi", async () => {
  const p = await parete();
  await app(p, "rilascio", { giro: 1, x: 320, y: 200 });
  assert.deepEqual(await chiamate(p, "cataloga"), [["cataloga", 1]]);
  await app(p, "entrate", { giro: 1, totale: 10, foto: tante(1, 6), fine: null });
  assert.equal(await stampe(p).count(), 6);
  assert.equal(await p.locator("#esito").isVisible(), false);
  await app(p, "entrate", { giro: 1, totale: 10, foto: tante(7, 4), fine: FINE });
  assert.equal(await stampe(p).count(), 10);
  assert.equal(await avviso(p), "10 foto aggiunte.");
  assert.equal(await p.locator("#conta").textContent(), "10 foto");
  assert.equal(await p.locator("#invito").isVisible(), false);

  // La prima cornice sta sotto il puntatore (con la sua stortura); quattro per riga.
  await fotogramma(p);
  const posti = await stampe(p).evaluateAll((tutte) => tutte.map((s) => {
    const r = s.getBoundingClientRect(); // senza la rotazione, che è della .mat dentro
    return [Math.round(r.x), Math.round(r.y)];
  }));
  const [x, y] = posti[0];
  assert.deepEqual([x, y], [320, 200]); // l'avviso non sposta la tela
  assert.deepEqual(posti.slice(0, 5).map(([a, b]) => [a - x, b - y]), [[0, 0], [166, 0], [332, 0], [498, 0], [0, 128]]);
  assert.equal(await stampe(p).first().getAttribute("aria-label"), "DSC_1001.jpg");
  await p.locator(".stampa canvas").nth(9).waitFor();
  assert.equal(await p.locator(".stampa img").first().getAttribute("src"), "/foto/1/miniatura?v=1-1-2");

  const scritte = await salvate(p, 1);
  assert.equal(scritte.length, 10);
  assert.deepEqual(Object.keys(scritte[0]).sort(), ["angolo", "foto", "h", "id", "w", "x", "y"]);
  assert.equal(await p.locator("#menu-pareti .count").first().textContent(), "10");
});

test("una foto già sulla parete non si aggiunge: l'avviso lo dice e la vista ci va", async () => {
  const p = await parete();
  await lascia(p, 1, tante(1, 3));
  await p.mouse.move(600, 400);
  await p.mouse.wheel(3000, 3000); // lontano dalle stampe
  await p.waitForFunction(() => document.querySelector(".stampa").getBoundingClientRect().right < 0);
  await lascia(p, 2, [foto(2), foto(2)]);
  assert.equal(await avviso(p), "2 foto erano già sulla parete.");
  assert.equal(await stampe(p).count(), 3);
  await fotogramma(p);
  const segnata = p.locator(".stampa.segnalata");
  assert.equal(await segnata.getAttribute("aria-label"), "DSC_1002.jpg");
  const r = await segnata.boundingBox();
  assert.ok(r.x > 248 && r.x < 1280 && r.y > 52 && r.y < 800, "è in vista");
  await p.mouse.click(1200, 700);
  assert.equal(await segnata.count(), 0);
});

test("trascinando: la parete lo mostra; senza parete aperta non entra nulla", async () => {
  const p = await apri({ pareti: PARETI() });
  await app(p, "trascina", true);
  await app(p, "rilascio", { giro: 1, x: 300, y: 200 });
  assert.equal(await avviso(p), "Apri una parete per aggiungere le foto.");
  assert.deepEqual(await chiamate(p, "cataloga"), []);

  await p.locator(".apri").first().click();
  await p.getByRole("heading", { name: "Trascina qui le foto o una cartella" }).waitFor();
  await app(p, "trascina", true);
  await p.getByRole("heading", { name: "Rilascia per aggiungere" }).waitFor();
  await app(p, "trascina", false);
  await p.getByRole("heading", { name: "Trascina qui le foto o una cartella" }).waitFor();
  await lascia(p, 2, tante(1, 2));
  await app(p, "trascina", true);
  await p.locator(".rilascia").waitFor();
});

test("il giro resta della parete dov'è stato lasciato, anche cambiando e riaprendo", async () => {
  const p = await parete();
  await app(p, "rilascio", { giro: 1, x: 320, y: 200 });
  await app(p, "entrate", { giro: 1, totale: 6, foto: tante(1, 2), fine: null });
  await altra(p, "notte");
  await p.getByRole("heading", { name: "Trascina qui le foto o una cartella" }).waitFor();
  await app(p, "entrate", { giro: 1, totale: 6, foto: tante(3, 2), fine: null });
  assert.equal(await stampe(p).count(), 0);
  await p.evaluate(() => { window.finto.foto = Object.fromEntries([1, 2, 3, 4].map((i) => [i, { id: i, w: 6000, h: 4000, nome: `DSC_${1000 + i}.jpg`, chiave: `${i}-1-2` }])); });
  await altra(p, "mare");
  await stampe(p).nth(3).waitFor();
  await app(p, "entrate", { giro: 1, totale: 6, foto: tante(5, 2), fine: FINE });
  assert.equal(await stampe(p).count(), 6);
  assert.equal(await avviso(p), "6 foto aggiunte.");
  assert.equal((await salvate(p, 1)).length, 6);
  assert.equal((await salvate(p, 2)).length, 0);
  // La parete riaperta a metà giro ha ancora il suo passo di Annulla: tutto il rilascio.
  await p.keyboard.press("Meta+z");
  await p.getByRole("heading", { name: "Trascina qui le foto o una cartella" }).waitFor();
  assert.equal(await stampe(p).count(), 0);
});

test("finito mentre si guarda un'altra parete: l'avviso dice quale; eliminata la parete, il giro si butta", async () => {
  const p = await parete();
  await app(p, "rilascio", { giro: 1, x: 320, y: 200 });
  await altra(p, "notte");
  await app(p, "entrate", { giro: 1, totale: 1, foto: [foto(1)], fine: { ...FINE, saltati: 2 } });
  assert.match(await avviso(p), /^«mare»: 1 foto aggiunta\. 2 file saltati/);

  await altra(p, "mare");
  await app(p, "rilascio", { giro: 2, x: 320, y: 200 });
  await dalMenu(p, "Tutte le pareti");
  await p.getByRole("button", { name: "Azioni per mare" }).click();
  await p.getByRole("menuitem", { name: "Elimina…" }).click();
  await p.getByRole("button", { name: "Elimina", exact: true }).click();
  await p.getByText("Eliminata «mare»").waitFor();
  const scritture = (await chiamate(p, "salva")).length;
  await app(p, "entrate", { giro: 2, totale: 1, foto: [foto(9)], fine: FINE });
  assert.equal((await chiamate(p, "salva")).length, scritture);
  assert.equal(await p.getByRole("alert").count(), 0);
});

test("«Aggiungi foto…»: le stampe vanno sotto quelle che ci sono e la vista le segue", async () => {
  const p = await parete();
  await p.locator("#invito").getByRole("button", { name: "Aggiungi foto" }).click();
  await lascia(p, 1, tante(1, 2), { x: null, y: null });
  await p.locator(".toolbar").getByRole("button", { name: "Aggiungi foto" }).click();
  assert.equal((await chiamate(p, "aggiungiFoto")).length, 2);
  await lascia(p, 2, tante(3, 2), { x: null, y: null });
  const scritte = await salvate(p, 1);
  assert.deepEqual(scritte.map((s) => [s.x, s.y]), [[0, 0], [166, 0], [0, 128], [166, 128]]);
  await fotogramma(p);
  const nuova = await stampe(p).nth(2).boundingBox();
  const tela = await p.locator("#parete").boundingBox();
  assert.ok(Math.abs(nuova.y - tela.y - 24) < 8 && Math.abs(nuova.x - tela.x - 24) < 8, "in alto a sinistra");
});

test("500 stampe: immagini solo in vista, piccole da lontano, l'app sa cosa si vede", async () => {
  const lista = Array.from({ length: 500 }, (_, i) => ({ id: i + 1, foto: i + 1, x: (i % 25) * 166, y: Math.floor(i / 25) * 128, w: 142, h: 98, angolo: 1 }));
  const schede = Object.fromEntries(lista.map((s) => [s.foto, foto(s.foto)]));
  const p = await parete({ pareti: [{ id: 1, nome: "mare", modificata: ora, foto: 500 }], dati: { 1: { versione: 1, stampe: lista, riquadri: [] } }, foto: schede });
  assert.equal(await stampe(p).count(), 500);
  const tela = p.locator("#parete");
  // Aprendo si vede tutto: da lontano, foto piccole e sfondo senza puntini.
  await p.waitForFunction(() => document.querySelector("#parete").classList.contains("lontano"));
  await p.locator(".stampa canvas").first().waitFor();
  assert.match(await tela.evaluate((c) => getComputedStyle(c).backgroundImage), /vuoto\.png/); // senza puntini, ma mai senza immagine: vedi parete.css

  // ⌘+ fino al 100% circa: lontano dalla vista le immagini si lasciano andare.
  for (let i = 0; i < 8; i++) await p.keyboard.press("Meta+Equal");
  await p.waitForFunction(() => !document.querySelector("#parete").classList.contains("lontano"));
  await p.waitForFunction(() => {
    const n = document.querySelectorAll(".stampa img[src]").length;
    return n > 0 && n < 250;
  });
  await p.waitForTimeout(300);
  // In vista c'è la miniatura (le immagini tenute appena fuori possono essere ancora quelle piccole).
  const piccoleInVista = await p.locator(".stampa img[src*='/piccola']").evaluateAll((tutte) => {
    const tela = document.querySelector("#parete").getBoundingClientRect();
    return tutte.filter((i) => {
      const r = i.closest(".stampa").getBoundingClientRect();
      return r.right > tela.left && r.left < tela.right && r.bottom > tela.top && r.top < tela.bottom;
    }).length;
  });
  assert.equal(piccoleInVista, 0);
  const [, ids] = (await chiamate(p, "inVista")).at(-1);
  assert.ok(ids.length > 0 && ids.length < 250, `${ids.length} in vista`);

  // ⌘0 rimette tutto; scrivendo il nome i tasti non toccano la vista.
  await p.keyboard.press("Meta+0");
  await p.waitForFunction(() => document.querySelector("#parete").classList.contains("lontano"));
  const dove = () => p.locator(".mondo").evaluate((m) => m.style.transform);
  const prima = await dove();
  await p.getByRole("textbox", { name: "Nome della parete", exact: true }).focus();
  await p.keyboard.press("Meta+Equal");
  await fotogramma(p);
  assert.equal(await dove(), prima);
});

test("pizzico e due dita muovono la vista; un'immagine saltata si richiede al gesto dopo", async () => {
  const p = await apri({ pareti: PARETI() });
  let salta = true, richieste = 0;
  await p.route("**/foto/**", (r) => (richieste++, salta ? r.fulfill({ status: 204 }) : r.continue()));
  await p.locator(".apri").first().click();
  await p.locator("#invito").waitFor();
  await lascia(p, 1, tante(1, 2));
  await p.waitForFunction(() => window.finto.chiamate.some((c) => c[0] === "inVista"));
  await p.waitForFunction(() => !document.querySelector(".stampa img[src]")); // saltate: senza immagine
  await p.waitForTimeout(400);
  assert.ok(richieste <= 4, `una richiesta e un solo ritento a testa, non a ripetizione: ${richieste}`);
  salta = false;

  const prima = await stampe(p).first().boundingBox();
  await p.mouse.move(600, 400);
  await p.mouse.wheel(40, 30);
  await p.waitForFunction(() => document.querySelectorAll(".stampa img[src]").length === 2);
  const spostata = await stampe(p).first().boundingBox();
  assert.deepEqual([spostata.x - prima.x, spostata.y - prima.y].map(Math.round), [-40, -30]);
  await p.keyboard.down("Control");
  await p.mouse.wheel(0, -50);
  await p.keyboard.up("Control");
  await fotogramma(p);
  assert.ok((await stampe(p).first().boundingBox()).width > spostata.width);
});

test("l'avanzamento si vede mentre si preparano le miniature, poi sparisce", async () => {
  const p = await parete();
  const barra = p.getByRole("progressbar", { name: "Preparazione delle miniature" });
  assert.equal(await barra.count(), 0);
  await app(p, "avanzamento", { fatte: 3, totale: 10 });
  await barra.waitFor();
  assert.equal(await p.locator("#copie-conto").textContent(), "3 di 10");
  await app(p, "avanzamento", { fatte: 10, totale: 10 });
  await barra.waitFor({ state: "hidden" });
});

test("riaprendo la parete le stampe tornano, e l'elenco ne disegna la miniatura", async () => {
  const p = await parete();
  await lascia(p, 1, tante(1, 3));
  await p.evaluate(() => { window.finto.foto = Object.fromEntries([1, 2, 3].map((i) => [i, { id: i, w: 6000, h: 4000, nome: `DSC_${1000 + i}.jpg`, chiave: `${i}-1-2` }])); });
  await dalMenu(p, "Tutte le pareti");
  await p.locator(".card .mini img").nth(2).waitFor();
  assert.equal(await p.locator(".card .mini").count(), 3);
  assert.equal(await p.locator(".card .mini img").first().getAttribute("src"), "/foto/1/piccola?v=1-1-2");
  // Cercando, l'elenco si ridisegna con le stesse immagini, senza richiederle.
  await p.locator(".card .mini img").first().evaluate((i) => { i.dataset.mia = "1"; });
  await p.getByRole("searchbox").fill("ma");
  assert.equal(await p.locator(".card .mini img[data-mia]").count(), 1);
  await p.getByRole("searchbox").fill("");
  await p.locator(".apri").first().click();
  await stampe(p).nth(2).waitFor();
  // La verifica parte dopo le schede: chiesta prima, una foto cambiata resterebbe vecchia.
  const ordine = await p.evaluate(() => window.finto.chiamate.map((c) => c[0]).filter((c) => /foto/i.test(c)).slice(-2));
  assert.deepEqual(ordine, ["foto", "verificaFoto"]);
  assert.deepEqual((await chiamate(p, "verificaFoto")).at(-1), ["verificaFoto", [1, 2, 3]]);

  // L'originale è stato riesportato: chiave nuova, immagine nuova.
  await app(p, "fotoCambiate", [{ ...foto(1), chiave: "1-9-9" }]);
  await p.locator(".stampa img[src='/foto/1/miniatura?v=1-9-9']").waitFor({ state: "attached" });
});

test("con l'avviso aperto il rilascio cade ancora sotto il puntatore", async () => {
  const p = await parete();
  await lascia(p, 1, tante(1, 1));
  await fotogramma(p);
  assert.equal(await p.locator("#esito").isVisible(), true);
  await lascia(p, 2, tante(2, 1), { x: 700, y: 500 });
  await fotogramma(p);
  const r = await stampe(p).nth(1).evaluate((s) => { const q = s.getBoundingClientRect(); return [q.x, q.y].map(Math.round); });
  assert.deepEqual(r, [700, 500]);
});

test("mentre le foto entrano un clic arriva, e la parete non si duplica a metà", async () => {
  const p = await parete();
  await app(p, "rilascio", { giro: 1, x: 320, y: 200 });
  await p.getByRole("button", { name: "Cambia parete" }).click();
  await p.getByRole("menuitem", { name: /^notte, / }).hover();
  await p.mouse.down();
  await app(p, "entrate", { giro: 1, totale: 6, foto: tante(1, 2), fine: null });
  await p.mouse.up();
  await p.getByRole("heading", { name: "Trascina qui le foto o una cartella" }).waitFor();

  await dalMenu(p, "Tutte le pareti");
  await p.getByRole("button", { name: "Azioni per mare" }).click();
  await p.getByRole("menuitem", { name: "Duplica" }).click();
  await p.getByRole("alert").getByText("Le foto stanno ancora entrando").waitFor();
  assert.deepEqual(await chiamate(p, "duplica"), []);
});
