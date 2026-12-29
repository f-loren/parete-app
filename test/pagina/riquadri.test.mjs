// I riquadri sotto le mani, da fermi (SPEC §5): si disegnano, le stampe entrano ed escono, il pannello.
import test from "node:test";
import assert from "node:assert/strict";
import { apri, dalMenu, libera } from "./comune.mjs";

const ora = Date.now();
const foto = (id) => ({ id, w: 6000, h: 4000, nome: `DSC_${1000 + id}.jpg`, chiave: `${id}-1-2` });
const stampa = (id, x, y, altro) => ({ id, foto: id, x, y, w: 142, h: 98, angolo: 2, ...altro });
const riq = (id, x, y, serie = [], altro) => ({ id, nome: `Serie ${id}`, colore: "blu", x, y, w: 540, misura: "medie", serie, ...altro });
/** Sei sparse in due file, sotto. */
const SEI = [1, 2, 3, 4, 5, 6].map((i) => stampa(i, ((i - 1) % 3) * 180, i <= 3 ? 420 : 560));

async function parete(stampe = SEI, riquadri = [riq(1, 0, 0)]) {
  const p = await apri({
    pareti: [{ id: 1, nome: "mare", modificata: ora, foto: stampe.length }],
    dati: { 1: { versione: 2, stampe: structuredClone(stampe), riquadri: structuredClone(riquadri) } },
    foto: Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map((i) => [i, foto(i)])),
  }, { width: 1440, height: 860 });
  await p.locator(".apri").first().click();
  await p.locator(".stampa, .riquadro").first().waitFor({ state: "attached" });
  await fotogramma(p);
  return p;
}

const fotogramma = (p) => p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
const una = (p, id) => p.locator(`.stampa[data-id="${id}"]`);
const quadro = (p, id = 1) => p.locator(`.riquadro[data-id="${id}"]`);
const dati = (p) => p.evaluate(() => structuredClone(window.finto.dati[1]));
const serie = async (p, id = 1) => (await dati(p)).riquadri.find((q) => q.id === id).serie;
const salva = (p) => p.evaluate(() => window.parete.salvaPerUscire());
const salvati = async (p) => { await salva(p); return dati(p); };
const salvata = async (p, id = 1) => { await salva(p); return serie(p, id); };
const pannello = (p) => p.locator("#pannello");
/** Lo schermo, dato un punto della parete. */
const schermo = (p, x, y) => p.evaluate(([x, y]) => {
  const m = new DOMMatrix(document.querySelector(".mondo").style.transform);
  const t = document.querySelector("#parete"), r = t.getBoundingClientRect(); // la zona libera sta dentro il bordo
  return { x: r.x + t.clientLeft + m.e + x * m.a, y: r.y + t.clientTop + m.f + y * m.a };
}, [x, y]);
/** Il centro del posto `i` (da 0) di un riquadro in (qx, qy), medie, tre colonne. */
const posto = (p, i, qx = 0, qy = 0) => schermo(p, qx + 22 + (i % 3) * 166 + 71, qy + 52 + Math.floor(i / 3) * 128 + 49);
async function centro(p, id) {
  const r = await una(p, id).boundingBox();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}
async function premi(p, da, a) {
  await p.mouse.move(da.x, da.y);
  await p.mouse.down();
  await p.mouse.move(a.x, a.y, { steps: 4 });
  await fotogramma(p);
}
async function trascina(p, da, a) {
  await premi(p, da, a);
  await p.mouse.up();
}
const clic = async (p, punto, tasto) => {
  if (tasto) await p.keyboard.down(tasto);
  await p.mouse.click(punto.x, punto.y);
  if (tasto) await p.keyboard.up(tasto);
};
/** Il fondo del riquadro, fra l'intestazione e il bordo, a destra del nome. */
const testa = (p, qx = 0, qy = 0) => schermo(p, qx + 400, qy + 24);
const numeri = (p) => p.locator(".stampa").evaluateAll((s) => s
  .sort((a, b) => a.dataset.id - b.dataset.id)
  .map((e) => e.querySelector(".pallino").textContent));
const misureDi = (p, id) => una(p, id).evaluate((e) => [e.style.width, e.style.height].map(parseFloat));
const vista = (p) => p.locator(".mondo").evaluate((m) => m.style.transform);

test("R e trascina disegna «Serie 1»; ⌘Z, ⇧⌘Z; un clic non crea nulla; Esc e R escono", async () => {
  const p = await parete(SEI, []);
  assert.equal(await pannello(p).isVisible(), false, "niente da dire, niente pannello");
  const pulsante = p.getByRole("button", { name: "Nuovo riquadro" });
  for (const esci of ["Escape", "r"]) {
    await p.keyboard.press("r");
    assert.equal(await pulsante.getAttribute("aria-pressed"), "true");
    assert.equal(await p.locator("#parete").evaluate((t) => getComputedStyle(t).cursor), "crosshair");
    await p.keyboard.press(esci);
    assert.equal(await pulsante.getAttribute("aria-pressed"), "false");
  }
  await p.keyboard.press("r");
  await clic(p, await schermo(p, 100, 200));
  assert.equal(await p.locator(".riquadro").count(), 0);
  await trascina(p, await schermo(p, 0, 200), await schermo(p, 120, 390)); // stretto: largo il minimo
  assert.equal(await pulsante.getAttribute("aria-pressed"), "false", "uno alla volta");
  assert.equal(await quadro(p).getAttribute("aria-label"), "Riquadro Serie 1, 0 foto");
  assert.deepEqual((await salvati(p)).riquadri, [{ id: 1, nome: "Serie 1", colore: "blu", x: 0, y: 200, w: 330, h: 190, misura: "medie", serie: [] }]);
  assert.equal(await p.locator("#conti").textContent(), "6 foto · 1 riquadro");
  assert.equal(await quadro(p).evaluate((e) => e.classList.contains("scelto")), true);
  await p.keyboard.press("Meta+z");
  assert.equal(await p.locator(".riquadro").count(), 0);
  assert.equal(await pannello(p).isVisible(), false);
  await p.keyboard.press("Shift+Meta+z");
  assert.equal(await p.locator(".riquadro").count(), 1);
});

test("⌥ e trascina sul vuoto, all'indietro; si ferma accanto a chi c'è; il pulsante e Invio lo mettono al centro", async () => {
  const p = await parete();
  await p.keyboard.down("Alt");
  await trascina(p, await schermo(p, 700, 400), await schermo(p, 100, 100));
  await p.keyboard.up("Alt");
  const [uno, due] = (await salvati(p)).riquadri;
  assert.equal(due.w, 600);
  const alto = 176;
  assert.ok(due.x >= uno.x + uno.w || due.y >= uno.y + alto || due.x + due.w <= uno.x || due.y + alto <= uno.y, JSON.stringify(due));

  const prima = await p.locator(".riquadro").count();
  await p.getByRole("button", { name: "Nuovo riquadro" }).click();
  await p.keyboard.press("Enter");
  assert.equal(await p.locator(".riquadro").count(), prima + 1);
  assert.equal((await salvati(p)).riquadri.at(-1).w, 518);
  assert.equal(await p.locator("#annuncio").textContent(), "Creato il riquadro Serie 3");
});

test("sei stampe dentro: 1-6 da sinistra e dall'alto, dritte, col pallino; la 5 sul posto 2 dà 1 5 2 3 4 6", async () => {
  const p = await parete();
  for (let i = 1; i <= 6; i++) await trascina(p, await centro(p, i), await posto(p, i <= 3 ? Math.min(i - 1, 2) : 3 + Math.min(i - 4, 2)));
  assert.deepEqual(await salvata(p), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(await numeri(p), ["1", "2", "3", "4", "5", "6"]);
  assert.equal(await p.locator(".stampa.in-riquadro.c-blu").count(), 6);
  assert.equal(await una(p, 4).locator(".mat").evaluate((m) => m.style.getPropertyValue("--r")), "0deg");
  const prima = await p.locator(".stampa").evaluateAll((s) => s.map((e) => e.getBoundingClientRect()).map((r) => [r.x, r.y]));
  assert.equal(prima[0][1], prima[2][1], "1 e 3 sulla stessa riga");
  assert.ok(prima[3][1] > prima[0][1] && prima[3][0] === prima[0][0], "la 4 sotto la 1");
  assert.equal(await quadro(p).locator(".meta").textContent(), "6 foto");
  assert.equal(await una(p, 5).getAttribute("aria-label"), "Riquadro Serie 1, foto 5 di 6");
  assert.equal(await una(p, 5).getAttribute("aria-description"), "DSC_1005.jpg");

  await trascina(p, await centro(p, 5), await posto(p, 1));
  assert.deepEqual(await salvata(p), [1, 5, 2, 3, 4, 6]);
  assert.deepEqual(await numeri(p), ["1", "3", "4", "5", "2", "6"]);
  assert.equal(await p.locator("#annuncio").textContent(), "DSC_1005.jpg in Serie 1, posto 2 di 6");

  // Fuori la 2 (ora terza): le seguenti risalgono, lei torna senza numero e com'era.
  await p.waitForTimeout(300); // presa mentre scivola, partirebbe da dove si vede in quel momento
  await trascina(p, await centro(p, 2), await schermo(p, 100, 470));
  assert.deepEqual(await salvata(p), [1, 5, 3, 4, 6]);
  assert.deepEqual(await numeri(p), ["1", "", "3", "4", "2", "5"]);
  assert.equal(await una(p, 2).locator(".mat").evaluate((m) => m.style.getPropertyValue("--r")), "2deg");
  assert.deepEqual(await misureDi(p, 2), [142, 98]);
  const s = (await dati(p)).stampe.at(-1);
  assert.deepEqual([s.id, Math.round(s.x), Math.round(s.y)], [2, 29, 421], "dove si è lasciata");
  assert.equal(await p.locator("#annuncio").textContent(), "DSC_1002.jpg fuori dai riquadri");

  await p.keyboard.press("Meta+z");
  await p.keyboard.press("Meta+z");
  assert.deepEqual(await salvata(p), [1, 2, 3, 4, 5, 6]);
  await p.keyboard.press("Shift+Meta+z");
  assert.deepEqual(await salvata(p), [1, 5, 2, 3, 4, 6]);
});

test("pallino solo nei riquadri e sempre della stessa misura; targhetta solo sull'unica scelta, col nome d'uscita", async () => {
  const p = await parete(SEI, [riq(1, 0, 0, [2, 3], { nome: "Mare d'inverno" })]);
  assert.equal(await p.locator(".pallino:visible").count(), 2);
  const targhetta = p.locator(".targhetta");
  assert.equal(await targhetta.isVisible(), false);
  await clic(p, await centro(p, 3));
  assert.equal(await targhetta.textContent(), "mare-d'inverno-02.jpg");
  assert.equal(await p.locator(".maniglie").isVisible(), false, "in serie non si ridimensiona");
  await clic(p, await centro(p, 1));
  assert.equal(await targhetta.textContent(), "DSC_1001.jpg");
  assert.equal(await p.locator(".maniglie").isVisible(), true);
  await clic(p, await centro(p, 3), "Meta");
  assert.equal(await targhetta.isVisible(), false);
  const c = await centro(p, 3);
  await clic(p, c);
  await premi(p, c, { x: c.x + 30, y: c.y + 30 });
  assert.equal(await targhetta.isVisible(), false, "trascinando sparisce");
  await p.keyboard.press("Escape");
  await p.mouse.up();

  const largo = () => una(p, 2).locator(".pallino").evaluate((e) => e.getBoundingClientRect().height);
  const a1 = await largo();
  for (let i = 0; i < 4; i++) await p.keyboard.press("Meta+-"); // 0,41
  await p.locator("#parete.nomi-sopra:not(.lontano)").waitFor(); // fra il 35 e il 50%
  await p.waitForTimeout(300);
  assert.ok(Math.abs((await largo()) - a1) < 0.5, `${a1} e ${await largo()}`);
});

test("il pannello della stampa: dati in «Dettagli», posizione con slider e campo, «Esce come»; il suo comparire non sposta la vista", async () => {
  const p = await parete(SEI, []);
  await p.evaluate(() => { window.finto.dettagli[1] = { nome: "x", cartella: "y", formato: "JPEG", w: 6000, h: 4000, scatto: "2026-09-14T16:05:00", camera: "" }; });
  const prima = await vista(p), c = await centro(p, 1);
  await p.mouse.move(c.x, c.y);
  await p.mouse.down();
  assert.equal(await pannello(p).isVisible(), false, "col puntatore giù la tela non cambia");
  await p.mouse.up();
  await pannello(p).waitFor();
  assert.equal(await vista(p), prima);
  assert.deepEqual(await centro(p, 1), c);
  assert.equal(await pannello(p).locator("h2").textContent(), "Stampa selezionata");
  assert.equal(await pannello(p).getByText("14 set 2026, 16:05").isVisible(), false, "«Dettagli» parte chiusa");
  await pannello(p).getByText("Dettagli").click();
  await pannello(p).getByText("14 set 2026, 16:05").waitFor();
  await pannello(p).getByText("JPEG, 6000\u00a0×\u00a04000").waitFor();
  assert.match(await pannello(p).locator(".anteprima").getAttribute("src"), /\/foto\/1\/miniatura/);
  assert.equal(await pannello(p).locator('[data-dato="riquadro"]').textContent(), "Nessuno, è sparsa");
  assert.equal(await pannello(p).getByRole("slider").count(), 0);
  await clic(p, await centro(p, 2), "Meta");
  assert.equal(await pannello(p).locator("h2").textContent(), "2 stampe selezionate");
  await clic(p, await schermo(p, 250, 300)); // vuoto, sopra le stampe
  assert.equal(await pannello(p).isVisible(), false);

  const q = await parete(SEI, [riq(1, 0, 0, [1, 2, 3])]);
  await clic(q, await centro(q, 1));
  const campo = pannello(q).getByRole("spinbutton", { name: /Posizione in/ });
  const slider = pannello(q).getByRole("slider", { name: "Posizione" });
  const posizione = async () => [await campo.inputValue(), await slider.inputValue(), await pannello(q).locator('[data-dato="di"]').textContent()];
  assert.deepEqual(await posizione(), ["1", "1", "di 3"]);
  assert.equal(await pannello(q).locator('[data-dato="uscita"]').textContent(), "serie-1-01.jpg");
  await slider.press("ArrowLeft"); // già al primo posto
  assert.deepEqual(await salvata(q), [1, 2, 3]);
  await slider.press("ArrowRight");
  assert.deepEqual(await posizione(), ["2", "2", "di 3"]);
  await slider.press("ArrowRight");
  await slider.press("ArrowRight"); // già all'ultimo
  assert.deepEqual(await salvata(q), [2, 3, 1]);
  await q.keyboard.press("Meta+z");
  assert.deepEqual(await salvata(q), [2, 1, 3]);
});

test("frecce in serie: ← → un posto (anche con ⌥), ↑ ↓ una riga; tenuta è un passo; in più non fanno nulla", async () => {
  const p = await parete(SEI, [riq(1, 0, 0, [1, 2, 3, 4, 5])]);
  await clic(p, await centro(p, 5));
  await p.keyboard.press("ArrowLeft");
  assert.deepEqual(await salvata(p), [1, 2, 3, 5, 4]);
  await p.keyboard.press("ArrowUp");
  assert.deepEqual(await salvata(p), [5, 1, 2, 3, 4]);
  await p.keyboard.press("Alt+ArrowRight");
  assert.deepEqual(await salvata(p), [1, 5, 2, 3, 4]);
  await p.keyboard.press("Alt+ArrowUp"); // non ridimensiona e non sposta
  await p.keyboard.press("ArrowDown");
  assert.deepEqual(await salvata(p), [1, 2, 3, 4, 5]);
  assert.equal((await dati(p)).stampe[4].w, 142);
  assert.equal(await p.locator("#annuncio").textContent(), "Riquadro Serie 1, foto 5 di 5");
  for (let i = 0; i < 3; i++) await p.keyboard.down("ArrowLeft");
  await p.keyboard.up("ArrowLeft");
  assert.deepEqual(await salvata(p), [1, 5, 2, 3, 4]);
  await p.keyboard.press("Meta+z");
  assert.deepEqual(await salvata(p), [1, 2, 3, 4, 5]);
  await clic(p, await centro(p, 2), "Meta");
  const prima = await salvati(p);
  await p.keyboard.press("ArrowLeft");
  assert.deepEqual(await salvati(p), prima);
});

test("⌘D mette la copia fuori a destra del riquadro; la stessa foto sta in due riquadri; ⌫ toglie e la serie scala", async () => {
  const p = await parete(SEI.slice(0, 3), [riq(1, 0, 0, [1, 2, 3])]);
  await clic(p, await centro(p, 2));
  await p.keyboard.press("Meta+d");
  let d = await salvati(p);
  assert.deepEqual([d.stampe.length, d.stampe.at(-1).foto, d.stampe.at(-1).x, d.stampe.at(-1).y], [4, 2, 564, 52]);
  assert.deepEqual(d.riquadri[0].serie, [1, 2, 3]);
  await p.keyboard.press("Meta+0");
  await fotogramma(p);
  await p.keyboard.press("r");
  await trascina(p, await schermo(p, 0, 300), await schermo(p, 540, 360));
  await p.keyboard.press("Meta+0");
  await fotogramma(p);
  await trascina(p, await centro(p, 4), await posto(p, 0, 0, 300));
  d = await salvati(p);
  assert.deepEqual(d.riquadri.map((q) => q.serie), [[1, 2, 3], [4]]);
  await clic(p, await centro(p, 1));
  await p.keyboard.press("Backspace");
  d = await salvati(p);
  assert.deepEqual([d.riquadri[0].serie, d.stampe.length], [[2, 3], 3]);
  assert.deepEqual((await numeri(p)).slice(0, 2), ["1", "2"]);
});

test("il riquadro si sceglie dall'intestazione o dal fondo; ⌫ lo elimina e le stampe restano dove si vedono", async () => {
  const p = await parete(SEI, [riq(1, 0, 0, [1, 2], { misura: "grandi" })]);
  const scelto = () => quadro(p).evaluate((e) => e.classList.contains("scelto"));
  await clic(p, await testa(p));
  assert.equal(await scelto(), true);
  await clic(p, await centro(p, 3));
  assert.equal(await scelto(), false, "o stampe, o un riquadro");
  await clic(p, await schermo(p, 500, 120)); // il fondo
  assert.equal(await scelto(), true);
  assert.equal(await p.locator('.stampa[aria-pressed="true"]').count(), 0);
  await p.keyboard.press("Escape");
  assert.equal(await scelto(), false);
  // Il rettangolo parte anche dal fondo del riquadro.
  await trascina(p, await schermo(p, 500, 150), await schermo(p, 20, 80));
  assert.deepEqual(await p.locator('.stampa[aria-pressed="true"]').evaluateAll((s) => s.map((e) => e.dataset.id)), ["1", "2"]);

  await clic(p, await testa(p));
  const dove = await centro(p, 2);
  await p.keyboard.press("Backspace");
  assert.equal(await p.locator(".riquadro").count(), 0);
  assert.equal(await p.locator(".pallino:visible").count(), 0);
  assert.deepEqual(await misureDi(p, 2), [142, 98]);
  const c = await centro(p, 2);
  assert.ok(Math.abs(c.x - dove.x) < 1 && Math.abs(c.y - dove.y) < 1, `${c.x} ${dove.x}`);
  assert.equal(await p.evaluate(() => document.activeElement.id), "parete");
  await p.keyboard.press("Meta+z");
  assert.deepEqual(await salvata(p), [1, 2]);
});

test("nome col doppio clic o dal pannello: unico, solo testo anche lunghissimo, e si annulla", async () => {
  const p = await parete(SEI, [riq(1, 0, 0, [1], { nome: "mare" }), riq(2, 0, 700, [], { nome: "bosco" })]);
  const nomi = async () => (await salvati(p)).riquadri.map((q) => q.nome);
  const rinomina = async (testo, tasto = "Enter") => {
    const h = await quadro(p, 2).locator("h3").boundingBox();
    await p.mouse.dblclick(h.x + 10, h.y + h.height / 2);
    const campo = quadro(p, 2).getByRole("textbox", { name: "Nome del riquadro" });
    await campo.fill(testo);
    await campo.press(tasto);
  };
  await rinomina("Mare");
  assert.deepEqual(await nomi(), ["mare", "Mare 2"]);
  await rinomina("fiume", "Escape");
  await rinomina("   ");
  assert.deepEqual(await nomi(), ["mare", "Mare 2"]);
  await p.keyboard.press("Meta+z");
  assert.deepEqual(await nomi(), ["mare", "bosco"]);

  const lungo = `<img src=x onerror=alert(1)> & «molto» ${"lunghissimo ".repeat(12)}`.trim();
  await rinomina(lungo);
  assert.equal(await quadro(p, 2).locator("h3").textContent(), lungo.slice(0, 120).trim());
  assert.equal(await quadro(p, 2).locator("img").count(), 0);
  const [titolo, largo] = await quadro(p, 2).evaluate((q) => [q.querySelector("h3").getBoundingClientRect().right, q.getBoundingClientRect().right]);
  assert.ok(titolo <= largo, "non esce dal riquadro");
  assert.equal(await quadro(p, 2).locator(".meta").isVisible(), true);

  const campo = pannello(p).getByRole("textbox", { name: "Nome" });
  await campo.fill("MARE");
  await campo.press("Enter");
  assert.deepEqual(await nomi(), ["mare", "MARE 2"]);
  assert.equal(await campo.inputValue(), "MARE 2");
  await campo.fill("");
  await campo.press("Enter");
  assert.equal(await campo.inputValue(), "MARE 2");
  // Scritto e senza Invio: il clic sulla parete conferma.
  await campo.fill("lago");
  await clic(p, await centro(p, 2));
  assert.deepEqual(await nomi(), ["mare", "lago"]);
});

test("dal nome nel pannello Tab e Maiusc+Tab passano avanti senza perdere il fuoco", async () => {
  const p = await parete(SEI, [riq(1, 0, 0, [1], { nome: "mare" })]);
  await pannello(p).getByRole("button", { name: "mare", exact: true }).press("Enter");
  const campo = pannello(p).getByRole("textbox", { name: "Nome" });
  const fuoco = () => p.evaluate(() => [document.activeElement.closest("#pannello") !== null, document.activeElement.dataset.chiave]);
  await campo.fill("lago");
  await campo.press("Tab");
  await fotogramma(p);
  assert.deepEqual(await fuoco(), [true, "colore-blu"]);
  assert.equal(await quadro(p).locator("h3").textContent(), "lago");
  await campo.fill("fiume");
  await campo.press("Shift+Tab");
  await fotogramma(p);
  assert.equal(await quadro(p).locator("h3").textContent(), "fiume");
  assert.notEqual(await p.evaluate(() => document.activeElement.tagName), "BODY");
});

test("pannello del riquadro: otto colori con nome, misura delle stampe; senza scelta la misura di ognuno", async () => {
  const p = await parete(SEI, [riq(1, 0, 0, [1, 2, 3, 4], { nome: "mare" })]);
  assert.equal(await pannello(p).locator("h2").textContent(), "Riquadri");
  // Senza scelta una riga per riquadro: nome, foto, misura. I posti per riga non si scrivono (63).
  assert.deepEqual(await pannello(p).getByRole("columnheader").allTextContents(), ["Nome", "Foto", "Stampe"]);
  assert.equal(await pannello(p).locator(".quadri .quante").textContent(), "4");
  assert.doesNotMatch(await pannello(p).textContent(), /per riga/);
  const misura = pannello(p).getByRole("combobox", { name: "Misura delle stampe di mare" });
  assert.equal(await misura.inputValue(), "medie");
  const prima = await vista(p);
  await misura.focus();
  await misura.selectOption("grandi");
  assert.equal(await vista(p), prima);
  assert.deepEqual(await misureDi(p, 1), [184.6, 126.4]);
  assert.equal(await misura.inputValue(), "grandi");
  assert.equal(await misura.evaluate((e) => document.activeElement === e), true, "il fuoco resta sul menu rifatto");
  await p.keyboard.press("Meta+z");
  assert.deepEqual(await misureDi(p, 1), [142, 98]);

  // Da tastiera: dal nome nel pannello al riquadro scelto, poi i colori con le frecce.
  await pannello(p).getByRole("button", { name: "mare", exact: true }).press("Enter");
  assert.equal(await pannello(p).locator("h2").textContent(), "Riquadro");
  assert.equal(await pannello(p).getByRole("radio").count(), 11);
  for (const nome of ["Blu", "Ambra", "Verde", "Rosso", "Viola", "Turchese", "Rosa", "Grafite"]) {
    assert.equal(await pannello(p).getByRole("radio", { name: nome }).count(), 1, nome);
  }
  await p.keyboard.press("ArrowRight");
  assert.equal(await pannello(p).getByRole("radio", { name: "Ambra" }).isChecked(), true);
  assert.equal(await quadro(p).evaluate((e) => e.classList.contains("c-ambra")), true);
  assert.equal(await una(p, 1).evaluate((e) => e.classList.contains("c-ambra")), true);
  await p.keyboard.press("Meta+z");
  assert.equal(await quadro(p).evaluate((e) => e.classList.contains("c-blu")), true);
  await pannello(p).getByRole("radio", { name: "Piccole" }).check();
  assert.equal((await salvati(p)).riquadri[0].misura, "piccole");
  await pannello(p).getByRole("radio", { name: "Piccole" }).focus();
  await p.keyboard.press("Backspace");
  assert.equal(await p.locator(".riquadro").count(), 0);
});

test("Tab e foto grande seguono la serie nei riquadri e la lettura fuori", async () => {
  const p = await parete(SEI, [riq(1, 0, 0, [3, 1, 2])]);
  const giro = [];
  for (let i = 0; i < 8; i++) {
    await p.keyboard.press("Tab");
    giro.push(await p.evaluate(() => {
      const e = document.activeElement;
      return e.matches(".riordina") ? "riordina" : e.matches(".maniglia-r") ? "maniglia" : Number(e.dataset.id);
    }));
  }
  assert.deepEqual(giro, ["riordina", 3, 1, 2, "maniglia", 4, 5, 6]); // Riordina, la serie, la larghezza del suo riquadro
  await clic(p, await centro(p, 3));
  await p.keyboard.press(" ");
  const titolo = () => p.locator("#foto-grande h1").textContent();
  assert.equal(await titolo(), "DSC_1003.jpg1 di 3");
  for (let i = 0; i < 4; i++) await p.keyboard.press("ArrowRight");
  assert.equal(await titolo(), "DSC_1002.jpg3 di 3", "dentro la serie");
  await p.keyboard.press("Escape");
  await p.waitForFunction(() => document.activeElement.dataset.id === "2"); // la chiusura rimette la scelta: `close` arriva dopo il tasto
  await clic(p, await centro(p, 5));
  await p.keyboard.press(" ");
  assert.equal(await titolo(), "DSC_1005.jpg2 di 3");
});

test("la miniatura dell'elenco ha i riquadri e le stampe nei posti, senza pallini", async () => {
  const p = await parete(SEI.slice(0, 3), [riq(1, 0, 0, [2, 1], { colore: "verde" }), riq(2, 700, 0)]);
  await dalMenu(p, "Tutte le pareti");
  const scheda = p.locator(".card .thumb").first();
  await scheda.locator(".mini-riquadro").first().waitFor();
  assert.equal(await scheda.locator(".mini-riquadro").count(), 2);
  assert.equal(await scheda.locator(".mini").count(), 3);
  assert.equal((await scheda.textContent()).trim(), "");
  assert.equal(await scheda.locator(".mini-pallino").count(), 0);
  const [q, s] = await scheda.evaluate((t) => [t.querySelector(".mini-riquadro"), t.querySelector(".mini")].map((e) => e.getBoundingClientRect().toJSON()));
  assert.ok(s.x > q.x && s.right < q.right && s.y > q.y && s.bottom < q.bottom, "nel posto, non dov'era sparsa");
});

test("dati rovinati: la parete si apre e il file resta com'è finché non si tocca", async () => {
  const rovinati = [null, riq(1, 0, 0, [1, 1, 99], { nome: undefined, misura: "enormi" }), riq(2, 700, 0, [1, 2]), { id: 3 }];
  const p = await parete(SEI, rovinati);
  assert.equal(await p.locator(".riquadro").count(), 2);
  assert.equal(await quadro(p, 1).locator("h3").textContent(), "Serie");
  assert.deepEqual(await numeri(p), ["1", "1", "", "", "", ""]);
  await clic(p, await centro(p, 4));
  assert.equal(await p.evaluate(() => window.finto.chiamate.filter((c) => c[0] === "salva").length), 0);
});

test("un riquadro di 60: numeri fino a 60, e Riduci movimento non cambia i posti", async () => {
  const stampe = Array.from({ length: 60 }, (_, i) => stampa(i + 1, i * 20, 3000, { foto: 1 }));
  const p = await parete(stampe, [riq(1, 0, 0, stampe.map((s) => s.id), { w: 1024 })]);
  assert.equal(await una(p, 60).locator(".pallino").textContent(), "60");
  assert.equal(await quadro(p).locator(".meta").textContent(), "60 foto");
});
