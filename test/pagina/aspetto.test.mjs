// Aspetto «Tela ferma» (SPEC §18): il menu delle pareti, la parete da lontano, il posto dei semafori.
import test from "node:test";
import assert from "node:assert/strict";
import { apri, dalMenu, libera } from "./comune.mjs";

const ora = Date.now();
const foto = (id) => ({ id, w: 6000, h: 4000, nome: `DSC_${1000 + id}.jpg`, chiave: `${id}-1-2` });
const stampa = (id, x, y) => ({ id, foto: id, x, y, w: 142, h: 98, angolo: 0 });
const riq = (id, nome, x, serie) => ({ id, nome, colore: "blu", x, y: 0, w: 540, misura: "medie", serie });
const PARETI = [
  { id: 1, nome: "mare", modificata: ora - 1000, foto: 3 },
  { id: 2, nome: "<img src=x>", modificata: ora - 2000, foto: 0 },
  { id: 3, nome: "notte", modificata: ora - 3000, foto: 12 },
];
const LUNGO = "Uscita al lago d'inverno, la passeggiata sulla riva e la merenda in giardino fino a sera tarda";

async function parete({ viewport = { width: 1280, height: 800 }, pareti = PARETI, riquadri = [] } = {}) {
  const p = await apri({
    pareti: structuredClone(pareti),
    dati: { 1: { versione: 2, stampe: [1, 2, 3].map((i) => stampa(i, (i - 1) * 180, 300)), riquadri: structuredClone(riquadri) } },
    foto: Object.fromEntries([1, 2, 3, 4, 5].map((i) => [i, foto(i)])),
  }, viewport);
  await p.locator(".apri").first().click();
  await p.locator(".stampa").first().waitFor({ state: "attached" });
  return p;
}

const titolo = (p) => p.getByRole("textbox", { name: "Nome della parete", exact: true });
const freccina = (p) => p.getByRole("button", { name: "Cambia parete" });
const menu = (p) => p.locator("#menu-pareti");
const fuoco = (p) => p.evaluate(() => document.activeElement.getAttribute("aria-label") ?? document.activeElement.textContent.trim());
const chiamate = (p, comando) => p.evaluate((c) => window.finto.chiamate.filter((x) => x[0] === c), comando);
const dentroSchermo = async (p, locatore) => {
  const r = await locatore.boundingBox(), v = p.viewportSize();
  return r.x >= 0 && r.y >= 0 && r.x + r.width <= v.width && r.y + r.height <= v.height;
};

test("menu delle pareti col mouse: voci, quella aperta segnata, il nome scritto si salva prima di cambiare", async () => {
  const p = await parete();
  assert.equal(await freccina(p).getAttribute("aria-expanded"), "false");
  const b = await freccina(p).boundingBox();
  assert.ok(b.width >= 28 && b.height >= 28, `${b.width}×${b.height}`);
  await freccina(p).click();
  assert.equal(await freccina(p).getAttribute("aria-expanded"), "true");
  // L'ordine dell'elenco, e un nome è solo testo.
  assert.deepEqual(await menu(p).locator(".name").allTextContents(), ["mare", "<img src=x>", "notte"]);
  assert.deepEqual(await menu(p).locator(".count").allTextContents(), ["3", "0", "12"]);
  assert.equal(await menu(p).locator("img").count(), 0);
  assert.equal(await menu(p).locator("[aria-current=page]").getAttribute("aria-label"), "mare, 3 foto");
  assert.equal(await menu(p).getByRole("menuitem").count(), 6);

  await freccina(p).click();
  assert.equal(await menu(p).isVisible(), false, "la freccina richiude");
  await titolo(p).fill("scogli");
  await dalMenu(p, /^notte, /);
  await p.waitForFunction(() => document.querySelector("#nome").value === "notte");
  assert.equal(await menu(p).isVisible(), false);
  assert.deepEqual(await chiamate(p, "rinomina"), [["rinomina", 1, "scogli"]]);
});

test("il menu si chiude con un clic fuori, la rotella e la finestra che cambia; la rotella sul menu no", async () => {
  const p = await parete();
  for (const chiudi of [
    () => p.mouse.click(900, 600),
    async () => { await p.mouse.move(900, 600); await p.mouse.wheel(0, 40); },
    () => p.setViewportSize({ width: 1200, height: 760 }),
  ]) {
    await freccina(p).click();
    await menu(p).hover();
    await p.mouse.wheel(0, 40);
    await p.waitForTimeout(100);
    assert.equal(await menu(p).isVisible(), true);
    await chiudi();
    await menu(p).waitFor({ state: "hidden" });
    assert.equal(await freccina(p).getAttribute("aria-expanded"), "false");
  }
});

test("menu delle pareti da tastiera: frecce, Home, End, Esc, Tab, Invio; un ridisegno non sposta il fuoco", async () => {
  const p = await parete();
  await freccina(p).focus();
  await p.keyboard.press("Enter");
  assert.equal(await fuoco(p), "mare, 3 foto", "si apre su quella aperta");
  await p.keyboard.press("ArrowDown");
  assert.equal(await fuoco(p), "<img src=x>, Nessuna foto");
  await p.keyboard.press("ArrowUp");
  await p.keyboard.press("ArrowUp");
  assert.equal(await fuoco(p), "Importa parete", "il giro riparte dal fondo");
  await p.keyboard.press("Home");
  assert.equal(await fuoco(p), "mare, 3 foto");
  await p.keyboard.press("End");
  assert.equal(await fuoco(p), "Importa parete");
  for (const tasto of ["Escape", "Tab"]) {
    await p.keyboard.press(tasto);
    assert.equal(await menu(p).isVisible(), false, tasto);
    assert.equal(await fuoco(p), "Cambia parete", tasto);
    await p.keyboard.press("ArrowDown");
    assert.equal(await menu(p).isVisible(), true);
  }
  // Foto che entrano a menu aperto: il conto si aggiorna, il fuoco resta sulla stessa voce.
  await p.keyboard.press("ArrowDown");
  await p.keyboard.press("ArrowDown");
  assert.equal(await fuoco(p), "notte, 12 foto");
  await p.evaluate((f) => {
    window.parete.rilascio({ giro: 1, x: 600, y: 500 });
    window.parete.entrate({ giro: 1, totale: 1, foto: [f], fine: { saltati: 0, illeggibili: [], negate: [], errore: null } });
  }, foto(4));
  await menu(p).getByRole("menuitem", { name: "mare, 4 foto" }).waitFor();
  assert.equal(await fuoco(p), "notte, 12 foto");
  await p.keyboard.press("Enter");
  await p.waitForFunction(() => document.querySelector("#nome").value === "notte");
  assert.equal(await menu(p).isVisible(), false);
});

test("le tre voci in fondo: Tutte le pareti, Nuova parete, Importa parete", async () => {
  const p = await parete();
  await dalMenu(p, "Importa parete");
  assert.equal((await chiamate(p, "importaParete")).length, 1);
  await dalMenu(p, "Nuova parete");
  await p.waitForFunction(() => document.querySelector("#nome").value === "Parete senza nome");
  await p.waitForFunction(() => document.activeElement.id === "nome"); // pronto da scrivere
  // Da tastiera, «Tutte le pareti» lascia il fuoco sulla scheda della parete di prima.
  await freccina(p).focus();
  await p.keyboard.press("Enter");
  await menu(p).getByRole("menuitem", { name: "Tutte le pareti" }).focus();
  await p.keyboard.press("Enter");
  await p.getByRole("heading", { name: "Le tue pareti" }).waitFor();
  await p.waitForFunction(() => document.activeElement.querySelector(".c-name")?.textContent === "Parete senza nome");
});

test("tante pareti a 720×480: scorrono, le tre voci in fondo restano", async () => {
  const tante = Array.from({ length: 40 }, (_, i) => ({ id: i + 1, nome: `parete ${i + 1}`, modificata: ora - i * 1000, foto: 3 }));
  const p = await parete({ viewport: { width: 720, height: 480 }, pareti: tante });
  await freccina(p).click();
  assert.equal(await dentroSchermo(p, menu(p)), true);
  assert.equal(await p.locator("#menu-lista").evaluate((l) => l.scrollHeight > l.clientHeight), true);
  for (const voce of ["Tutte le pareti", "Nuova parete", "Importa parete"]) {
    assert.equal(await dentroSchermo(p, menu(p).getByRole("menuitem", { name: voce })), true, voce);
  }
  await p.keyboard.press("ArrowUp"); // dalla prima all'ultima voce, «Importa parete»
  for (let i = 0; i < 3; i++) await p.keyboard.press("ArrowUp");
  assert.equal(await fuoco(p), "parete 40, 3 foto");
  const [voce, lista] = [await menu(p).getByRole("menuitem", { name: "parete 40, 3 foto" }).boundingBox(), await p.locator("#menu-lista").boundingBox()];
  assert.ok(voce.y >= lista.y - 0.5 && voce.y + voce.height <= lista.y + lista.height + 0.5, "portata in vista");
});

test("elenco: «Importa parete» e «Nuova parete» nella barra anche a 720; spenti se il database è guasto", async () => {
  for (const width of [900, 720]) {
    const p = await apri({ pareti: structuredClone(PARETI) }, { width, height: 480 });
    for (const nome of ["Importa parete", "Nuova parete"]) {
      const pulsante = p.locator(".toolbar").getByRole("button", { name: nome });
      assert.equal(await dentroSchermo(p, pulsante), true, `${nome} a ${width}`);
    }
  }
  const p = await apri({ pareti: [], errori: { elenco: "Il database non si apre." } });
  await p.getByRole("heading", { name: "Le pareti non si aprono" }).waitFor();
  for (const nome of ["Importa parete", "Nuova parete"]) {
    assert.equal(await p.locator(".toolbar").getByRole("button", { name: nome }).isDisabled(), true, nome);
  }
});

/** ⌘- finché lo zoom non scende sotto `soglia` (la vista di partenza dipende da ciò che c'è sulla parete). */
async function allontana(p, soglia) {
  const zoom = () => p.locator(".mondo").evaluate((m) => new DOMMatrix(m.style.transform).a);
  for (let i = 0, z = await zoom(); i < 12 && z >= soglia; i++, z = await zoom()) {
    await p.keyboard.press("Meta+-");
    // La pagina applica lo zoom al fotogramma seguente: rileggerlo subito farebbe premere una volta di troppo.
    await p.waitForFunction((prima) => new DOMMatrix(document.querySelector(".mondo").style.transform).a < prima, z);
  }
  await p.waitForTimeout(300);
  return zoom();
}

test("sotto il 35% i numeri non si vedono, tranne sulla stampa in mano", async () => {
  const p = await parete({ riquadri: [riq(1, "Serie 1", 0, [1, 2, 3])] });
  assert.equal(await p.locator(".pallino:visible").count(), 3);
  assert.ok((await allontana(p, 0.35)) < 0.35);
  await p.locator("#parete.lontano").waitFor();
  assert.equal(await p.locator(".pallino:visible").count(), 0);
  const r = await p.locator('.stampa[data-id="2"]').boundingBox();
  await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await p.mouse.down();
  await p.mouse.move(r.x + r.width / 2 + 12, r.y + r.height / 2, { steps: 4 });
  await p.locator(".stampa.presa .pallino").waitFor();
  assert.equal(await p.locator(".pallino:visible").count(), 1);
  await p.mouse.up();
  await p.locator(".stampa.presa").waitFor({ state: "detached" });
  assert.equal(await p.locator(".pallino:visible").count(), 0);
});

test("sotto il 50% nome e conto stanno sopra il riquadro, a misura fissa: Riordina via, rinomina e trascina", async () => {
  const p = await parete({ riquadri: [riq(1, "Serie 1", 0, [1, 2, 3]), riq(2, LUNGO, 700, [])] });
  const testa = (id) => p.locator(`.nome-sopra[data-id="${id}"] header`);
  const quadro = (id) => p.locator(`.riquadro[data-id="${id}"]`);
  const z = await allontana(p, 0.5);
  assert.ok(z >= 0.35 && z < 0.5, String(z));
  await p.locator("#parete.nomi-sopra:not(.lontano)").waitFor();
  const prima = await testa(1).boundingBox();
  for (const id of [1, 2]) {
    const [t, q] = [await testa(id).boundingBox(), await quadro(id).boundingBox()];
    assert.ok(t.y + t.height <= q.y - 2.4, `sopra il riquadro ${id}, senza coprire il contorno di scelta`);
    assert.ok(Math.abs(t.x - q.x) < 2 && t.width < q.width + 2, `mai più largo del riquadro ${id}`);
  }
  assert.equal(await testa(1).locator("h3").textContent(), "Serie 1");
  assert.equal(await testa(1).locator(".meta").innerText(), "3");
  assert.equal(await testa(1).locator("h3").evaluate((h) => h.scrollWidth <= h.clientWidth), true);
  assert.equal(await p.locator(".mondo h3").count(), 2, "il nome c'è una volta sola");
  assert.ok(Math.abs((await testa(2).boundingBox()).width - (await quadro(2).boundingBox()).width) < 2, "il nome lungo si ferma al bordo");
  assert.equal(await p.locator(".riordina:visible").count(), 0);
  assert.deepEqual(await testa(2).locator("h3").evaluate((h) => [h.scrollWidth > h.clientWidth, getComputedStyle(h).textOverflow]), [true, "ellipsis"]);
  const [riga, conto] = [await testa(2).boundingBox(), await testa(2).locator(".meta").boundingBox()];
  assert.ok(conto.y < riga.y + riga.height && conto.x + conto.width <= riga.x + riga.width + 0.5, "il conto resta accanto al nome tagliato (62)");
  // Tab salta Riordina, che non si vede, e non si ferma lì.
  await p.mouse.click(prima.x + prima.width - 4, prima.y + prima.height / 2);
  assert.equal(await p.locator('.riquadro[data-id="1"].scelto').count(), 1);
  const visti = new Set();
  for (let i = 0; i < 8; i++) {
    await p.keyboard.press("Tab");
    visti.add(await p.evaluate(() => document.activeElement.matches(".riordina") ? "riordina" : document.activeElement.dataset.id));
  }
  assert.ok(["1", "2", "3"].every((id) => visti.has(id)) && !visti.has("riordina"), [...visti].join());

  await allontana(p, 0.35);
  await p.locator("#parete.lontano").waitFor();
  assert.ok(Math.abs((await testa(1).boundingBox()).height - prima.height) < 0.5, "stessa misura sullo schermo");

  const nome = await testa(1).locator("h3").boundingBox();
  await p.mouse.dblclick(nome.x + nome.width / 2, nome.y + nome.height / 2);
  const campo = p.getByRole("textbox", { name: "Nome del riquadro" });
  assert.ok((await campo.boundingBox()).height >= 16, "si legge");
  await campo.fill("Scogli");
  await campo.press("Enter");
  assert.equal(await testa(1).locator("h3").textContent(), "Scogli");

  const da = await testa(1).locator("h3").boundingBox(), era = await quadro(1).boundingBox();
  await p.waitForTimeout(500); // oltre il tempo del doppio clic
  await p.mouse.move(da.x + 4, da.y + da.height / 2);
  await p.mouse.down();
  await p.mouse.move(da.x + 64, da.y + da.height / 2 + 40, { steps: 6 });
  await p.mouse.up();
  await p.waitForTimeout(300);
  const ora_ = await quadro(1).boundingBox();
  assert.ok(ora_.x - era.x > 30 && ora_.y - era.y > 20, `${ora_.x - era.x}, ${ora_.y - era.y}`);
});

test("il posto dei semafori c'è solo dentro l'app, e a schermo intero non c'è", async () => {
  const p = await parete();
  // Sulla parete il nome parte a 84 dal bordo della finestra, con la pillola sotto i semafori (79); nella foto
  // grande è la barra ad avere il margine. Tutte e due le barre spostano la finestra.
  const barre = () => p.evaluate(() => {
    const [parete, grande] = document.querySelectorAll(".toolbar");
    const sinistra = (s) => parete.querySelector(s).getBoundingClientRect().left;
    return { quante: document.querySelectorAll(".toolbar[data-sposta]").length, pillola: sinistra(".bar-nav"), nome: sinistra("#nome"), grande: getComputedStyle(grande).paddingLeft };
  });
  const fuori = await barre();
  assert.equal(fuori.quante, 2); // la parete e la foto grande
  assert.equal(fuori.pillola, 8);
  assert.ok(fuori.nome < 24, `${fuori.nome}`);
  assert.notEqual(fuori.grande, "84px");
  await p.evaluate(() => window.finto.semafori(true));
  assert.deepEqual(await barre(), { quante: 2, pillola: 8, nome: 84, grande: "84px" });
  await p.evaluate(() => window.finto.semafori(false));
  assert.deepEqual(await barre(), fuori);
});

// ---------- il rilascio che non arriva ----------

/** Una pressione senza rilascio: dalla barra la finestra la sposta macOS, che si tiene il rilascio. */
const premuta = (p, dove) => p.locator(dove).first().dispatchEvent("pointerdown", { button: 0, buttons: 1 });
/** Una foto che arriva dall'app: ridisegna la parete, ma non mentre si tiene premuto. */
const arriva = (p, id) => p.evaluate((f) => {
  window.parete.rilascio({ giro: f.id, x: 600, y: 600 });
  window.parete.entrate({ giro: f.id, totale: 1, foto: [f], fine: { saltati: 0, illeggibili: [], negate: [], errore: null } });
}, foto(id));
const conta = async (p, attesa) => {
  await p.waitForTimeout(100);
  assert.equal(await p.locator("#conta").textContent(), attesa);
};

test("la finestra trascinata dalla barra non lascia la pagina «premuta»", async () => {
  const p = await parete();
  const nome = () => p.locator('.stampa[data-id="1"]').getAttribute("aria-label");
  await p.locator('.stampa[data-id="1"]').click();
  for (const [dove, tasto, atteso] of [[".toolbar", "1", /etichetta rosso$/], ["#conta", "4", /etichetta verde$/]]) {
    await premuta(p, dove);
    await p.keyboard.press(tasto); // subito, senza aver mosso il puntatore
    assert.match(await nome(), atteso, dove);
  }
  await premuta(p, ".toolbar");
  await p.keyboard.press("Escape");
  await p.locator("#pannello").waitFor({ state: "hidden" });
});

test("un rilascio perso si recupera al primo movimento senza tasti", async () => {
  const p = await parete();
  await p.locator('.stampa[data-id="1"]').click();
  await premuta(p, "#conti");
  await p.mouse.move(600, 500);
  await p.keyboard.press("1");
  assert.match(await p.locator('.stampa[data-id="1"]').getAttribute("aria-label"), /etichetta rosso$/);
});

test("il menu del select si tiene il rilascio: basta la scelta, o un tasto a menu chiuso", async () => {
  const p = await parete({ riquadri: [riq(1, "Serie 1", 0, [])] });
  await premuta(p, ".quadri select");
  await p.locator(".quadri select").selectOption("grandi");
  await arriva(p, 4);
  await conta(p, "4 foto");
  await premuta(p, ".quadri select");
  await p.keyboard.press("Escape");
  await arriva(p, 5);
  await conta(p, "5 foto");
});

test("durante un trascinamento vero un tasto non vale come rilascio", async () => {
  const p = await parete();
  const r = await p.locator('.stampa[data-id="1"]').boundingBox();
  await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await p.mouse.down();
  await p.mouse.move(r.x + r.width / 2 + 40, r.y + r.height / 2 + 40, { steps: 4 });
  await p.keyboard.press("Shift");
  await arriva(p, 4);
  await conta(p, "3 foto");
  await p.mouse.up();
  await p.waitForFunction(() => document.querySelector("#conta").textContent === "4 foto");
});

// ---------- i nomi da lontano ----------

/** Lo zoom voluto, con ⌃rotella (il pizzico) al centro della tela. */
async function zoomA(p, z) {
  const t = await libera(p);
  const ora_ = await p.locator(".mondo").evaluate((m) => new DOMMatrix(m.style.transform).a);
  await p.mouse.move(t.x + t.width / 2, t.y + t.height / 2);
  await p.keyboard.down("Control");
  await p.mouse.wheel(0, -100 * Math.log(z / ora_));
  await p.keyboard.up("Control");
  await p.waitForTimeout(300);
  const dopo = await p.locator(".mondo").evaluate((m) => new DOMMatrix(m.style.transform).a);
  // WebKit tronca a intero il delta della rotella, e un punto di delta vale l'1% di zoom: l'errore è in proporzione.
  assert.ok(Math.abs(dopo - z) < z * 0.015, `zoom ${dopo} invece di ${z}`);
}
const salvati = async (p) => {
  await p.evaluate(() => window.parete.salvaPerUscire());
  return p.evaluate(() => structuredClone(window.finto.dati[1].riquadri));
};
const h3 = (p, nome) => p.locator(".mondo h3", { hasText: nome });

test("due riquadri a 20 punti: il nome di sotto sta sopra le stampe di sopra, e clic e trascinamento sono suoi", async () => {
  const nove = (da) => Array.from({ length: 9 }, (_, i) => da + i);
  const p = await apri({
    pareti: [{ id: 1, nome: "mare", modificata: ora, foto: 18 }],
    dati: { 1: { versione: 2, stampe: [...nove(1), ...nove(10)].map((i) => stampa(i, 0, 0)), riquadri: [riq(1, "Sopra", 0, nove(1)), { ...riq(2, "Sotto", 0, nove(10)), y: 420 }] } },
    foto: Object.fromEntries([...nove(1), ...nove(10)].map((i) => [i, foto(i)])),
  });
  await p.locator(".apri").first().click();
  await p.getByRole("combobox", { name: "Misura delle stampe di Sopra" }).selectOption("grandi"); // Sotto si scansa di 20
  await p.waitForTimeout(400);
  for (const z of [0.4, 0.32, 0.21]) {
    await zoomA(p, z);
    const b = await h3(p, "Sotto").boundingBox();
    const sotto = await p.evaluate(([x, y, h]) => [0.1, 0.3, 0.5, 0.7, 0.9]
      .map((q) => document.elementFromPoint(x, y + h * q)?.closest("h3")?.textContent ?? "altro"), [b.x + 6, b.y, b.height]);
    assert.deepEqual(sotto, Array(5).fill("Sotto"), `a ${z}`);
    const centro = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    await p.mouse.click(centro.x, centro.y);
    assert.equal(await p.locator(".riquadro.scelto").getAttribute("data-id"), "2", `clic a ${z}`);
    await p.waitForTimeout(500); // oltre il tempo del doppio clic
    await p.mouse.dblclick(centro.x, centro.y);
    const campo = p.getByRole("textbox", { name: "Nome del riquadro" }).and(p.locator(".mondo input"));
    assert.equal(await campo.inputValue(), "Sotto", `doppio clic a ${z}`);
    await campo.press("Escape");
    await p.waitForTimeout(500);
    const prima = await salvati(p);
    const d = await h3(p, "Sotto").boundingBox();
    await p.mouse.move(d.x + 6, d.y + d.height / 2);
    await p.mouse.down();
    await p.mouse.move(d.x + 6, d.y + d.height / 2 + 50, { steps: 5 });
    await p.mouse.up();
    const dopo = await salvati(p);
    assert.ok(dopo[1].y > prima[1].y + 40 / z, `trascina a ${z}: ${prima[1].y} → ${dopo[1].y}`);
    assert.equal(dopo[0].y, prima[0].y);
    await p.keyboard.press("Meta+z");
    await p.waitForTimeout(400);
  }
  assert.equal(await p.locator(".mondo h3").count(), 2, "il nome c'è una volta sola");
});

test("i nomi da lontano stanno sotto le maniglie; rinomina e nuovo riquadro attraversano il 50%", async () => {
  const p = await apri({
    pareti: [{ id: 1, nome: "mare", modificata: ora, foto: 1 }],
    // Sparsa appena sopra il riquadro, dove da lontano sta il nome.
    dati: { 1: { versione: 2, stampe: [stampa(1, 60, -118)], riquadri: [riq(1, "Serie lunga lunga", 0, [])] } },
    foto: { 1: foto(1) },
  });
  await p.locator(".apri").first().click();
  await p.locator(".stampa").waitFor();
  const nomeFuori = () => p.locator(".mondo h3").first().evaluate((h) => !h.closest(".riquadro"));
  // Si riscrive da vicino, ci si allontana a campo aperto, si conferma.
  const b = await h3(p, "Serie").boundingBox();
  await p.mouse.dblclick(b.x + 10, b.y + b.height / 2);
  const campo = p.locator(".mondo input");
  await campo.fill("Scogli al largo");
  await zoomA(p, 0.4);
  assert.equal(await campo.evaluate((c) => c === document.activeElement), true, "lo zoom non toglie il campo");
  await campo.press("Enter");
  assert.equal((await salvati(p))[0].nome, "Scogli al largo");
  assert.equal(await nomeFuori(), true);
  // La maniglia in basso a sinistra della sparsa cade sul nome: vince la maniglia.
  const s = await p.locator(".stampa").boundingBox();
  await p.mouse.click(s.x + s.width / 2, s.y + 4);
  const m = await p.locator('.maniglia[data-angolo="so"]').boundingBox();
  assert.equal(await p.evaluate(([x, y]) => document.elementFromPoint(x, y).closest(".maniglia")?.dataset.angolo,
    [m.x + m.width / 2 + 2, m.y + m.height / 2 - 2]), "so");
  await p.keyboard.press("Escape");
  // Un nome aperto da lontano si salva uscendo dall'app.
  const c = await h3(p, "Scogli").boundingBox();
  await p.mouse.dblclick(c.x + 10, c.y + c.height / 2);
  await campo.fill("Molo");
  assert.equal((await salvati(p))[0].nome, "Molo");
  // Un riquadro nato da lontano ha subito il nome sopra; tornando vicini l'intestazione rientra.
  await p.keyboard.press("r");
  await p.locator("#parete").focus();
  await p.keyboard.press("Enter");
  await p.locator(".riquadro").nth(1).waitFor();
  assert.deepEqual(await p.locator(".mondo h3").evaluateAll((t) => t.map((h) => !h.closest(".riquadro"))), [true, true]);
  await zoomA(p, 0.8);
  assert.equal(await p.locator(".riquadro header h3").count(), 2);
  assert.equal(await p.locator(".riquadro header .riordina:visible").count(), 2);
});

test("menu con molte pareti: un ridisegno non lo riporta in cima", async () => {
  const tante = Array.from({ length: 40 }, (_, i) => ({ id: i + 1, nome: `parete ${i + 1}`, modificata: ora - i * 1000, foto: 3 }));
  const p = await parete({ viewport: { width: 1280, height: 600 }, pareti: tante });
  await p.evaluate(() => window.parete.rilascio({ giro: 1, x: 600, y: 400 }));
  await freccina(p).click();
  await p.locator("#menu-lista").hover();
  await p.mouse.wheel(0, 600);
  // Fino in fondo ai 600 punti della rotella: WebKit li scorre a passi, e l'ultimo può tardare.
  await p.waitForFunction(() => document.querySelector("#menu-lista").scrollTop === 600);
  const scorso = () => p.locator("#menu-lista").evaluate((e) => e.scrollTop);
  await p.evaluate((f) => window.parete.entrate({ giro: 1, totale: 9, foto: [f], fine: null }), foto(4));
  await menu(p).getByRole("menuitem", { name: "parete 1, 4 foto" }).waitFor();
  assert.equal(await scorso(), 600);
});

// ---------- con i riquadri di dimensioni libere e la foto grande ----------

test("da lontano un riquadro ridimensionato porta con sé nome e conto, e chi si scansa pure", async () => {
  const p = await parete({ riquadri: [riq(1, "Sopra", 0, [1]), riq(2, "Accanto", 600, [2])] });
  await zoomA(p, 0.4);
  const quadro = (id) => p.locator(`.riquadro[data-id="${id}"]`).boundingBox();
  const nomiAlPosto = async (quando) => {
    for (const id of [1, 2]) {
      const [t, q] = [await p.locator(`.nome-sopra[data-id="${id}"] header`).boundingBox(), await quadro(id)];
      const stacco = q.y - t.y - t.height;
      assert.ok(Math.abs(t.x - q.x) < 2 && t.width < q.width + 2 && stacco > 0 && stacco < 6, `${quando}, riquadro ${id}`);
    }
  };
  const [era, accanto] = [await quadro(1), await quadro(2)];
  const m = await p.getByRole("button", { name: /^Dimensioni del riquadro Sopra,/ }).boundingBox();
  await p.mouse.move(m.x + m.width / 2, m.y + m.height / 2);
  await p.mouse.down();
  await p.mouse.move(m.x + m.width / 2 + 200, m.y + m.height / 2 + 120, { steps: 6 });
  await p.waitForTimeout(400); // chi si scansa scivola
  await nomiAlPosto("mentre si tira");
  await p.mouse.up();
  await p.waitForTimeout(400);
  await nomiAlPosto("lasciato");
  const [ora_, spinto] = [await quadro(1), await quadro(2)];
  assert.ok(ora_.width - era.width > 150 && ora_.height - era.height > 100, `${ora_.width}×${ora_.height}`);
  assert.ok(spinto.x !== accanto.x || spinto.y !== accanto.y, "il vicino si è scansato");
});

test("il doppio clic sulla barra della finestra non apre nulla, neanche sopra una stampa appena cliccata", async () => {
  const p = await parete();
  const tela = await libera(p);
  const stampa1 = () => p.locator('.stampa[data-id="1"]').boundingBox();
  // Con due dita la parete sale, finché la stampa passa sotto il filo della barra.
  await p.mouse.move(700, 600);
  await p.mouse.wheel(0, (await stampa1()).y - tela.y + 20);
  await p.waitForTimeout(300);
  const r = await stampa1(), x = r.x + r.width / 2;
  await p.mouse.click(x, tela.y + 2);
  assert.equal(await p.locator('.stampa[aria-pressed="true"]').count(), 1);
  await p.mouse.dblclick(x, tela.y - 3);
  await p.waitForTimeout(100);
  assert.equal(await p.locator("#foto-grande[open]").count(), 0);
});

test("da lontano il nome segue il riquadro trascinato, già prima del rilascio, e torna con Esc", async () => {
  const p = await parete({ riquadri: [riq(1, "Serie 1", 0, [1, 2, 3])] });
  await zoomA(p, 0.4);
  const testa = p.locator(".nome-sopra header");
  const dove = async () => [await p.locator(".riquadro").boundingBox(), await testa.boundingBox()];
  const [q0, n0] = await dove();
  await p.mouse.move(n0.x + 5, n0.y + n0.height / 2);
  await p.mouse.down();
  await p.mouse.move(n0.x + 155, n0.y + n0.height / 2 + 100, { steps: 6 });
  await p.waitForTimeout(100);
  const [q1, n1] = await dove();
  assert.ok(q1.x - q0.x > 100, "il riquadro si è mosso");
  assert.ok(Math.abs(n1.x - n0.x - (q1.x - q0.x)) < 1 && Math.abs(n1.y - n0.y - (q1.y - q0.y)) < 1, `nome ${n1.x - n0.x}, ${n1.y - n0.y}`);
  await p.keyboard.press("Escape");
  await p.mouse.up();
  assert.deepEqual((await dove()).map((r) => [r.x, r.y]), [q0, n0].map((r) => [r.x, r.y]));
});

// Due riquadri a 20 punti: il nome di quello sotto arriva fino alla maniglia di quello sopra, allineati o sfalsati.
for (const [z, x] of [[0.45, 0], [0.3, 0], [0.2, 0], [0.3, 400], [0.3, -60]]) {
  test(`a ${z * 100}% la maniglia vince sul nome del riquadro sotto, spostato di ${x}`, async () => {
    const p = await parete({ riquadri: [riq(1, "Serie 1", 0, [1]), { ...riq(2, LUNGO, x, [2]), y: 196 }] });
    await zoomA(p, z);
    const maniglia = p.getByRole("button", { name: /^Dimensioni del riquadro Serie 1,/ });
    const m = await maniglia.boundingBox();
    const sopra = await p.evaluate(([x, y]) => [4, 8, 12, 16, 20].flatMap((i) => [4, 8, 12, 16, 20]
      .map((j) => document.elementFromPoint(x + i, y + j)?.closest(".maniglia-r") ? "maniglia" : "altro")), [m.x, m.y]);
    assert.deepEqual(sopra, Array(25).fill("maniglia"));
    const era = await p.locator('.riquadro[data-id="1"]').boundingBox();
    await p.mouse.move(m.x + 12, m.y + 12);
    await p.mouse.down();
    await p.mouse.move(m.x + 112, m.y + 62, { steps: 5 });
    await p.mouse.up();
    await p.waitForTimeout(400);
    assert.ok((await p.locator('.riquadro[data-id="1"]').boundingBox()).width > era.width + 50, "si è allargato il suo");
  });
}

test("la maniglia tiene fuoco, nome e tasti attraversando il 50%, e la vista non salta", async () => {
  // Il riquadro sotto ha il nome lungo: da lontano la maniglia cambia casa per stargli sopra.
  const p = await parete({ riquadri: [riq(1, "Serie 1", 0, [1, 2, 3]), { ...riq(2, LUNGO, 0, []), y: 196 }] });
  const maniglia = p.getByRole("button", { name: /^Dimensioni del riquadro Serie 1,/ });
  const aFuoco = () => maniglia.evaluate((e) => e === document.activeElement);
  await maniglia.focus();
  await p.keyboard.press("ArrowDown"); // fuoco da tastiera: è quello che porta la maniglia in vista
  await p.mouse.move(700, 400);
  await p.mouse.wheel(900, 0); // e la maniglia esce di vista
  await p.waitForTimeout(300);
  const centro = () => p.evaluate(() => {
    const m = new DOMMatrix(document.querySelector(".mondo").style.transform), t = document.querySelector("#parete");
    return [(t.clientWidth / 2 - m.e) / m.a, (t.clientHeight / 2 - m.f) / m.a];
  });
  const prima = await centro();
  await allontana(p, 0.5);
  await p.locator("#parete.nomi-sopra").waitFor();
  assert.equal(await aFuoco(), true, "da lontano");
  assert.equal(await maniglia.evaluate((e) => e.parentElement.className.includes("angolo-sopra")), true, "sopra il nome");
  // Il pannello si è già aperto: ⌘− tiene fermo il centro della tela.
  (await centro()).forEach((v, i) => assert.ok(Math.abs(v - prima[i]) < 2, `la vista è saltata: ${v} da ${prima[i]}`));
  await p.keyboard.press("ArrowDown");
  assert.match(await maniglia.getAttribute("aria-label"), /3 righe$/);
  for (let i = 0; i < 6; i++) await p.keyboard.press("Meta+=");
  await p.locator("#parete:not(.nomi-sopra)").waitFor();
  assert.equal(await aFuoco(), true, "da vicino");
});

test("la maniglia di una stampa scelta sta sopra quella del riquadro", async () => {
  const p = await apri({
    pareti: [{ id: 1, nome: "mare", modificata: ora, foto: 1 }],
    // Sparsa fuori dal riquadro, con l'angolo in alto a sinistra sulla sua maniglia.
    dati: { 1: { versione: 2, stampe: [stampa(1, 530, 166)], riquadri: [riq(1, "Serie 1", 0, [])] } },
    foto: { 1: foto(1) },
  });
  await p.locator(".apri").first().click();
  await p.locator(".stampa").waitFor();
  await zoomA(p, 0.4);
  const s = await p.locator(".stampa").boundingBox();
  await p.mouse.click(s.x + s.width - 4, s.y + s.height - 4);
  const m = await p.locator('.maniglia[data-angolo="no"]').boundingBox();
  assert.equal(await p.evaluate(([x, y]) => document.elementFromPoint(x, y).closest(".maniglia")?.dataset.angolo,
    [m.x + m.width / 2, m.y + m.height / 2]), "no");
});

test("il menu delle pareti non resta aperto dietro le finestre chiamate dal menu del Mac", async () => {
  const p = await parete({ riquadri: [riq(1, "Serie 1", 0, [1, 2])] });
  await p.locator('.stampa[data-id="3"]').click(); // «Foto grande» e «Sposta» vogliono una stampa scelta
  const menu = p.locator("#menu-pareti");
  for (const comando of ["sfoglia", "esporta-tutti", "foto-grande", "sposta"]) {
    await p.getByRole("button", { name: "Cambia parete" }).click();
    await menu.waitFor();
    await p.evaluate((c) => window.parete.comando(c), comando);
    await p.locator("dialog[open]").waitFor();
    assert.equal(await menu.isHidden(), true, comando);
    await p.keyboard.press("Escape");
    await p.locator("dialog[open]").waitFor({ state: "detached" });
  }
  // «Importa parete» chiede prima il file: la finestra «Esiste già…» arriva dopo.
  await p.getByRole("button", { name: "Cambia parete" }).click();
  await menu.waitFor();
  await p.evaluate(() => window.parete.comando("importa"));
  assert.equal(await menu.isHidden(), true, "importa");
});
