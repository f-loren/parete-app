// La foto grande e il carosello (SPEC §17): doppio clic, serie e tutta la parete, striscia, 100% e copia intera.
import test from "node:test";
import assert from "node:assert/strict";
import { apri } from "./comune.mjs";

const foto = (id, w = 6000, h = 4000) => ({ id, w, h, nome: `DSC_${1000 + id}.jpg`, chiave: `${id}-1-2` });
const stampa = (id, x, y, di = id) => ({ id, foto: di, x, y, w: 142, h: 98, angolo: 1 });
const riq = (id, nome, x, serie = [], colore = "blu") => ({ id, nome, colore, x, y: 0, w: 540, misura: "medie", serie });
// «monte» è a destra di «mare»: in lettura viene dopo, anche se è scritto prima. La 6 è una copia della foto 1.
const STAMPE = [...[1, 2, 3, 4, 5].map((i) => stampa(i, (i - 1) * 180, 420)), stampa(6, 900, 420, 1)];
const RIQUADRI = [riq(2, "monte", 700, [4, 6], "ambra"), riq(1, "mare", 0, [3, 1])];

async function parete({ stampe = STAMPE, riquadri = RIQUADRI, schede = {}, viewport = { width: 1280, height: 800 }, densita, prima } = {}) {
  const p = await apri({
    pareti: [{ id: 1, nome: "Liguria", modificata: Date.now(), foto: stampe.length }],
    dati: { 1: { versione: 2, stampe: structuredClone(stampe), riquadri: structuredClone(riquadri) } },
    foto: Object.fromEntries(Array.from({ length: 8 }, (_, i) => [i + 1, schede[i + 1] ?? foto(i + 1)])),
  }, viewport, densita);
  if (prima) { // un aggancio che la pagina deve avere già quando parte
    await p.addInitScript(prima);
    await p.reload();
    await p.waitForFunction(() => window.finto.chiamate?.length > 0);
  }
  p.chieste = [];
  p.on("request", (r) => r.url().includes("/intera") && p.chieste.push(Number(/foto\/(\d+)/.exec(r.url())[1])));
  await p.locator(".apri").first().click();
  await p.locator(".stampa").first().waitFor({ state: "attached" });
  await fotogramma(p);
  return p;
}
const fotogramma = (p) => p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
const una = (p, id) => p.locator(`.stampa[data-id="${id}"]`);
const grande = (p) => p.locator("#foto-grande");
const immagine = (p) => grande(p).locator(".palco img");
const titolo = (p) => grande(p).locator("h1").textContent();
const dove = (p) => grande(p).locator(".dove").textContent();
const percento = (p) => grande(p).locator("[data-percento]").textContent();
const aperta = (p) => p.locator("#foto-grande[open]").count();
const miniature = (p) => grande(p).locator(".striscia button").evaluateAll((b) => b.map((e) => Number(e.dataset.id)));
const corrente = (p) => grande(p).locator('.striscia [aria-current="true"]').evaluateAll((b) => b.map((e) => Number(e.dataset.id)));
const chiusa = (p) => p.waitForFunction(() => !document.querySelector("#foto-grande").open);
const arrivata = (p, id) => grande(p).locator(`.palco img[src*='/foto/${id}/grande?']`).waitFor();
/** La copia intera è una tela sopra la grande; sotto i 2^26 punti la tela c'è solo per lei. */
const interaArrivata = (p) => grande(p).locator(".palco canvas").waitFor();
const riquadroFoto = (p) => immagine(p).boundingBox();
const rettangoloPalco = (p) => grande(p).locator(".palco").boundingBox();

test("doppio clic apre la stampa; non con ⌘ o ⇧, dopo un trascinamento o disegnando; Esc rende il fuoco", async () => {
  const p = await parete();
  for (const tasto of ["Meta", "Shift"]) {
    await una(p, 5).dblclick({ modifiers: [tasto] });
    assert.equal(await aperta(p), 0, tasto);
  }
  await p.keyboard.press("Escape");
  await p.keyboard.press("r");
  await una(p, 5).dblclick();
  assert.equal(await aperta(p), 0, "in modo disegno");
  await p.keyboard.press("Escape");

  // Trascinata e subito premuta di nuovo: per il browser è un doppio clic, per la parete no.
  const b = await una(p, 5).boundingBox();
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x + 5, y, { steps: 2 });
  await p.mouse.up();
  await p.mouse.down({ clickCount: 2 });
  await p.mouse.up({ clickCount: 2 });
  assert.equal(await aperta(p), 0, "dopo un trascinamento");

  await una(p, 2).dblclick();
  assert.equal(await aperta(p), 1);
  assert.equal(await titolo(p), "DSC_1002.jpg1 di 2", "le sparse, da quella cliccata");
  assert.equal(await dove(p), "Fuori dai riquadri");
  assert.equal(await grande(p).getByRole("radio", { name: "Sparse" }).isChecked(), true);
  await p.keyboard.press("ArrowRight");
  await p.keyboard.press("Escape");
  await chiusa(p);
  await p.waitForFunction(() => document.activeElement.dataset.id === "5");

  // Il nome del riquadro si rinomina ancora.
  await p.locator(".riquadro h3", { hasText: "mare" }).dblclick();
  assert.equal(await p.getByRole("textbox", { name: "Nome del riquadro" }).count(), 1);
  assert.equal(await aperta(p), 0);
});

test("doppio clic anche quando il primo clic apre il pannello sopra la stampa", async () => {
  const p = await parete({ stampe: [stampa(1, 0, 0), stampa(2, 1500, 0)], riquadri: [] });
  await p.keyboard.press("Meta+0");
  await fotogramma(p);
  const tela = await p.locator("#parete").boundingBox(), b = await una(p, 2).boundingBox();
  assert.ok(b.x + b.width > tela.x + tela.width - 280, "la stampa sta dove comparirà il pannello");
  await p.mouse.dblclick(b.x + b.width / 2, b.y + b.height / 2);
  assert.equal(await aperta(p), 1);
  assert.equal(await titolo(p), "DSC_1002.jpg2 di 2");
  await p.keyboard.press("Escape");
  await chiusa(p);
  await p.evaluate(() => window.parete.salvaPerUscire());
  assert.equal(await p.evaluate(() => window.finto.dati[1].stampe.some((s) => s.etichetta)), false, "il secondo clic non preme il pannello");
});

test("tutta la parete: i riquadri in lettura, le sparse in fondo, le copie due volte; la striscia e i gruppi", async () => {
  const p = await parete();
  await p.getByRole("button", { name: "Sfoglia", exact: true }).click();
  assert.equal(await aperta(p), 1);
  assert.equal(await grande(p).getByRole("radio", { name: "Tutta la parete" }).isChecked(), true);
  assert.deepEqual(await miniature(p), [3, 1, 4, 6, 2, 5]);
  assert.deepEqual(await grande(p).locator(".striscia [role=group]").evaluateAll((g) => g.map((e) => [e.getAttribute("aria-label"), e.className])),
    [["mare", "blocco c-blu"], ["monte", "blocco c-ambra"], ["Fuori dai riquadri", "blocco"]]);
  assert.equal(await titolo(p), "DSC_1003.jpg1 di 6");
  assert.equal(await dove(p), "mare, foto 1 di 2");
  assert.equal(await grande(p).locator("[data-annuncio]").textContent(), "DSC_1003.jpg, foto 1 di 6, mare, foto 1 di 2");
  assert.deepEqual(await corrente(p), [3]);
  for (let i = 0; i < 3; i++) await p.keyboard.press("ArrowRight");
  assert.equal(await titolo(p), "DSC_1001.jpg4 di 6", "la copia, col nome della sua foto");
  assert.equal(await dove(p), "monte, foto 2 di 2");
  assert.deepEqual(await corrente(p), [6]);
  await p.keyboard.press("ArrowRight");
  assert.equal(await dove(p), "Fuori dai riquadri");
  assert.equal(await grande(p).getByRole("radio", { name: "Sparse" }).count(), 1);
  await p.keyboard.press("ArrowRight");
  await p.keyboard.press("ArrowRight"); // ai capi ci si ferma
  assert.equal(await titolo(p), "DSC_1005.jpg6 di 6");

  // Clic nella striscia: va lì. Una sola fermata di Tab, e le frecce portano il fuoco con sé.
  await grande(p).locator('.striscia button[data-id="4"]').click();
  assert.equal(await titolo(p), "DSC_1004.jpg3 di 6");
  assert.equal(await grande(p).locator('.striscia button[tabindex="0"]').count(), 1);
  await p.keyboard.press("ArrowRight");
  assert.equal(await p.evaluate(() => document.activeElement.dataset.id), "6");

  // Alla serie e ritorno: la stessa foto.
  await grande(p).getByRole("radio", { name: "Serie" }).click();
  assert.equal(await titolo(p), "DSC_1001.jpg2 di 2");
  assert.equal(await dove(p), "monte");
  assert.deepEqual(await miniature(p), [4, 6]);
  assert.equal(await grande(p).locator(".striscia .nome-gruppo").count(), 0);
  await p.keyboard.press("ArrowLeft"); // col pallino scelto dal puntatore le frecce restano delle foto
  assert.equal(await titolo(p), "DSC_1004.jpg1 di 2");
  // Da tastiera le frecce sui pallini cambiano ambito.
  await grande(p).getByRole("radio", { name: "Serie" }).focus();
  await p.keyboard.press("ArrowRight");
  assert.equal(await titolo(p), "DSC_1004.jpg3 di 6");
  await p.keyboard.press("Escape");
  await chiusa(p);
  await p.waitForFunction(() => document.activeElement.dataset.id === "4");
  assert.equal(await grande(p).locator(".striscia button").count(), 0);
});

test("Sfoglia dal riquadro, dal pannello, dal menu e con Spazio", async () => {
  const p = await parete();
  const comando = async (nome) => {
    await p.evaluate((n) => window.parete.comando(n), nome);
    await fotogramma(p);
  };
  const apre = async (cosa, atteso, ambito) => {
    await cosa();
    assert.equal(await titolo(p), atteso);
    assert.equal(await grande(p).getByRole("radio", { checked: true }).getAttribute("value"), ambito);
    await p.keyboard.press("Escape");
    await chiusa(p);
    await p.waitForFunction(() => document.activeElement.matches(".stampa")); // l'evento close arriva dopo
    await p.keyboard.press("Escape"); // via la scelta
  };
  const pannello = p.locator("#pannello");
  await apre(() => pannello.getByRole("button", { name: "Sfoglia monte" }).click(), "DSC_1004.jpg1 di 2", "serie");
  await apre(async () => {
    await pannello.getByRole("button", { name: "monte", exact: true }).click();
    await pannello.getByRole("button", { name: "Sfoglia", exact: true }).click();
  }, "DSC_1004.jpg1 di 2", "serie");
  await apre(async () => {
    await pannello.getByRole("button", { name: "monte", exact: true }).click();
    await p.locator("#parete").focus();
    await p.keyboard.press(" ");
  }, "DSC_1004.jpg1 di 2", "serie");
  await apre(async () => {
    await p.locator("#parete").focus();
    await p.keyboard.press(" ");
  }, "DSC_1003.jpg1 di 6", "parete");
  await apre(() => comando("sfoglia"), "DSC_1003.jpg1 di 6", "parete");
  await apre(async () => {
    await una(p, 2).click();
    await p.getByRole("button", { name: "Sfoglia", exact: true }).click();
  }, "DSC_1002.jpg5 di 6", "parete");
  await apre(async () => {
    await una(p, 1).click();
    await comando("sfoglia-serie");
  }, "DSC_1003.jpg1 di 2", "serie");
  await apre(async () => {
    await una(p, 2).click();
    await pannello.getByRole("button", { name: "Foto grande" }).click();
  }, "DSC_1002.jpg1 di 2", "serie");

  await p.locator("#parete").focus();
  await comando("sfoglia-serie");
  assert.equal(await aperta(p), 0);
  assert.equal(await p.locator("#annuncio").textContent(), "Scegli un riquadro");
  assert.deepEqual(await p.evaluate(() => window.finto.menu.spente.filter((s) => s.startsWith("sfoglia"))), ["sfoglia-serie"]);
});

test("100%: Z, pulsante e doppio clic; ⌘+, ⌘− e ⌘0; trascinando non lascia vuoto ai bordi", async () => {
  const p = await parete();
  const cento = grande(p).getByRole("button", { name: "100%" });
  await una(p, 2).dblclick();
  await arrivata(p, 2);
  const adattata = await riquadroFoto(p), palco = await rettangoloPalco(p);
  assert.ok(adattata.width <= palco.width + 1 && adattata.height <= palco.height + 1, "tutta nel palco");
  assert.ok(Math.abs(adattata.width / adattata.height - 1.5) < 0.01);
  const partenza = await percento(p);
  const scritta = grande(p).locator("[data-percento]");
  assert.equal(await cento.getAttribute("aria-pressed"), "false");
  assert.equal(await scritta.isVisible(), true);

  await p.keyboard.press("z");
  assert.equal(await percento(p), "100%");
  assert.equal(await scritta.isVisible(), false, "lo dice già il pulsante");
  await interaArrivata(p); // poi l'immagine non cambia più: misurarla non inciampa nello scambio
  assert.equal(await cento.getAttribute("aria-pressed"), "true");
  let r = await riquadroFoto(p);
  assert.deepEqual([r.width, r.height], [6000, 4000]);
  assert.ok(Math.abs(r.x + r.width / 2 - palco.x - palco.width / 2) < 2, "attorno al centro");

  // Si trascina; oltre il bordo si ferma; il cambio di foto riparte adattata.
  await p.mouse.move(palco.x + 100, palco.y + 100);
  await p.mouse.down();
  await p.mouse.move(palco.x + 130, palco.y + 140);
  await p.mouse.up();
  const s = await riquadroFoto(p);
  assert.deepEqual([Math.round(s.x - r.x), Math.round(s.y - r.y)], [30, 40]);
  await p.keyboard.press("Shift+ArrowRight");
  assert.ok((await riquadroFoto(p)).x < s.x, "⇧→ la sposta da tastiera");
  assert.equal(await titolo(p), "DSC_1002.jpg1 di 2");
  await p.mouse.move(palco.x + 10, palco.y + 10);
  await p.mouse.down();
  await p.mouse.move(palco.x + 9000, palco.y + 9000);
  await p.mouse.up();
  r = await riquadroFoto(p);
  assert.deepEqual([Math.round(r.x - palco.x), Math.round(r.y - palco.y)], [0, 0]);

  await cento.click();
  assert.equal(await percento(p), partenza);
  await p.mouse.dblclick(adattata.x + adattata.width * 0.25, adattata.y + adattata.height * 0.25);
  assert.equal(await percento(p), "100%");
  r = await riquadroFoto(p);
  const sotto = (adattata.x + adattata.width * 0.25 - r.x) / r.width;
  assert.ok(Math.abs(sotto - 0.25) < 0.01, `attorno al punto: ${sotto}`);
  await p.mouse.dblclick(palco.x + 50, palco.y + 50);
  assert.equal(await percento(p), partenza);

  for (let i = 0; i < 30; i++) await p.keyboard.press("Meta+Equal");
  assert.equal(await percento(p), "400%");
  await p.keyboard.press("Meta+0");
  assert.equal(await percento(p), partenza);
  await p.keyboard.press("Meta+Minus");
  assert.equal(await percento(p), partenza, "sotto l'adattata non si va");
  await p.evaluate(() => window.parete.comando("ingrandisci"));
  assert.notEqual(await percento(p), partenza);
  await p.evaluate(() => window.parete.comando("vista"));
  assert.equal(await percento(p), partenza);
  // Il pizzico come `wheel` con Ctrl; due dita spostano.
  await p.mouse.move(palco.x + palco.width / 2, palco.y + palco.height / 2);
  await p.keyboard.down("Control");
  await p.mouse.wheel(0, -200);
  await p.keyboard.up("Control");
  await p.waitForFunction((era) => document.querySelector("[data-percento]").textContent !== era, partenza);
  r = await riquadroFoto(p);
  await p.mouse.wheel(20, 0);
  await fotogramma(p);
  assert.equal(Math.round((await riquadroFoto(p)).x - r.x), -20);

  // Ridimensionando la finestra un'adattata resta adattata.
  await p.keyboard.press("Meta+0");
  await p.setViewportSize({ width: 900, height: 600 });
  await fotogramma(p);
  const stretto = await rettangoloPalco(p), dopo = await riquadroFoto(p);
  assert.ok(dopo.width <= stretto.width + 1 && dopo.height <= stretto.height + 1 && dopo.width < adattata.width);

  await p.keyboard.press("z");
  await p.keyboard.press("ArrowRight");
  assert.notEqual(await percento(p), "100%");
});

test("la copia intera si chiede solo se lo schermo mostra più punti di quella grande", async () => {
  const p = await parete({ schede: { 5: foto(5, 2048, 1365) } });
  await una(p, 2).dblclick();
  await arrivata(p, 2);
  await p.waitForTimeout(700);
  assert.deepEqual(p.chieste, [], "adattata, la grande basta");
  await p.keyboard.press("z");
  await interaArrivata(p);
  assert.deepEqual(p.chieste, [2]);
  const r = await riquadroFoto(p);
  assert.deepEqual([r.width, r.height], [6000, 4000], "il cambio di copia non sposta né ridimensiona");
  // L'originale non ha di più: niente intera, e al 100% resta la grande.
  await p.keyboard.press("ArrowRight");
  await arrivata(p, 5);
  await p.keyboard.press("z");
  await p.waitForTimeout(700);
  assert.deepEqual(p.chieste, [2]);
});

/** Una foto 6000 × 4000 a quadretti di 500 punti, in una copia larga `w`: il colore dice colonna e riga. */
const quadretti = (w) => ({
  contentType: "image/svg+xml",
  body: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${w / 1.5}" viewBox="0 0 6000 4000">${
    Array.from({ length: 96 }, (_, i) => [i % 12, Math.floor(i / 12)])
      .map(([c, r]) => `<rect x="${c * 500}" y="${r * 500}" width="500" height="500" fill="rgb(${c * 20},${r * 30},128)"/>`).join("")
  }</svg>`,
});
/** I punti della tela hanno il colore del quadretto che dovrebbe stare lì. */
async function pezzoGiusto(p, che) {
  const punti = await p.evaluate(() => {
    const tela = document.querySelector(".palco canvas"), c = tela.getContext("2d");
    const t = tela.getBoundingClientRect(), i = document.querySelector(".palco img").getBoundingClientRect();
    const d = devicePixelRatio, z = i.width / 6000;
    return [0.07, 0.31, 0.62, 0.86].flatMap((fx) => [0.13, 0.42, 0.81].map((fy) => {
      const x = Math.floor(t.width * fx), y = Math.floor(t.height * fy);
      return { X: (t.x + x - i.x) / z, Y: (t.y + y - i.y) / z, letto: [...c.getImageData(x * d, y * d, 1, 1).data].slice(0, 2) };
    }));
  });
  const sulConfine = (v) => Math.min(v % 500, 500 - (v % 500)) < 8;
  const buoni = punti.filter(({ X, Y }) => !sulConfine(X) && !sulConfine(Y));
  assert.ok(buoni.length >= 4, `${che}: ${buoni.length} punti`);
  for (const { X, Y, letto } of buoni) {
    const atteso = [Math.floor(X / 500) * 20, Math.floor(Y / 500) * 30];
    assert.ok(letto.every((v, k) => Math.abs(v - atteso[k]) <= 4), `${che}, punto ${X},${Y}: ${letto} invece di ${atteso}`);
  }
}
async function inUnAngolo(p) {
  for (let i = 0; i < 80; i++) await p.keyboard.press(i % 2 ? "Shift+ArrowRight" : "Shift+ArrowDown");
}

test("la copia intera mostra il pezzo giusto, al centro e in un angolo, anche se è ridotta o lo schermo è Retina", async () => {
  for (const [w, densita] of [[6000, 1], [3000, 1], [6000, 2]]) {
    const p = await parete({ densita });
    await p.route("**/intera?*", (r) => r.fulfill(quadretti(w)));
    await una(p, 2).dblclick();
    await arrivata(p, 2);
    await p.keyboard.press("z");
    await interaArrivata(p);
    await pezzoGiusto(p, `${w}, densità ${densita}, centro`);
    await inUnAngolo(p);
    await pezzoGiusto(p, `${w}, densità ${densita}, angolo`);
    await p.keyboard.press("Meta+0");
    const accanto = await p.evaluate(() => {
      const tela = document.querySelector(".palco canvas");
      return tela.getContext("2d").getImageData(1, tela.height >> 1, 1, 1).data[3];
    });
    assert.equal(accanto, 0, "adattata, accanto alla foto non resta niente di prima");
  }
});

test("oltre il tetto di WebKit anche la copia ridotta passa dalla tela, finché manca l'intera e se non arriva", async () => {
  const p = await parete();
  let lascia;
  const via = new Promise((ok) => { lascia = ok; });
  await p.route("**/grande?*", (r) => r.fulfill(quadretti(2048)));
  await p.route("**/intera?*", async (r) => { await via; await r.fulfill({ status: 204 }); });
  const tela = grande(p).locator(".palco canvas");
  await una(p, 2).dblclick();
  await arrivata(p, 2);
  await p.keyboard.press("z");
  await grande(p).getByText("Piena risoluzione…").waitFor();
  assert.equal(await tela.count(), 0, "24 milioni di punti: basta l'immagine");
  for (let i = 0; i < 8; i++) await p.keyboard.press("Meta+=");
  assert.equal(await percento(p), "400%");
  await pezzoGiusto(p, "in attesa, centro");
  lascia();
  await grande(p).locator(".avviso").waitFor();
  await inUnAngolo(p);
  await pezzoGiusto(p, "non arrivata, altrove");
  await p.keyboard.press("Meta+0");
  assert.equal(await tela.count(), 0, "adattata torna la sola immagine");
});

test("su uno schermo grande l'intera si chiede anche adattata, dopo una sosta; intanto lo dice", async () => {
  const p = await parete({ viewport: { width: 2800, height: 1800 } });
  let lascia;
  const via = new Promise((ok) => { lascia = ok; });
  await p.route("**/intera?*", async (r) => { await via; await r.continue(); });
  await una(p, 2).dblclick();
  await arrivata(p, 2);
  assert.deepEqual(p.chieste, [], "prima la sosta");
  await grande(p).getByText("Piena risoluzione…").waitFor();
  assert.match(await immagine(p).getAttribute("src"), /\/grande/);
  lascia();
  await interaArrivata(p);
  assert.equal(await grande(p).locator(".attesa").textContent(), "");
});

test("se l'intera non si può fare resta la grande, con l'avviso", async () => {
  const p = await parete();
  await p.route("**/intera?*", (r) => r.fulfill({ status: 204 }));
  await una(p, 2).dblclick();
  await arrivata(p, 2);
  await p.keyboard.press("z");
  await grande(p).locator(".avviso").waitFor();
  assert.equal(await grande(p).locator(".avviso span").textContent(), "Originale non leggibile: si vede la copia ridotta");
  assert.match(await immagine(p).getAttribute("src"), /\/grande/);
  assert.equal(await grande(p).locator(".attesa").textContent(), "");
});

test("le grandi delle vicine si preparano prima", async () => {
  const p = await parete();
  const grandi = new Set();
  p.on("request", (r) => r.url().includes("/grande") && grandi.add(Number(/foto\/(\d+)/.exec(r.url())[1])));
  await p.getByRole("button", { name: "Sfoglia", exact: true }).click();
  await p.keyboard.press("ArrowRight");
  await arrivata(p, 1);
  await p.waitForTimeout(200);
  assert.deepEqual([...grandi].sort(), [1, 3, 4]);
});

test("una miniatura non arrivata non lascia icona rotta e si richiede", async () => {
  const p = await parete({ stampe: [stampa(1, 0, 0), stampa(2, 9000, 0)], riquadri: [] });
  let niente = true;
  await p.route("**/foto/2/miniatura?*", (r) => (niente ? r.fulfill({ status: 204 }) : r.continue()));
  const seconda = grande(p).locator('.striscia button[data-id="2"] img');
  await una(p, 1).dblclick();
  await p.waitForFunction(() => document.querySelector('.striscia button[data-id="2"] img:not([src])'));
  niente = false;
  await p.evaluate(() => window.parete.fotoCambiate([{ ...window.finto.foto[1] }]));
  await p.waitForFunction(() => document.querySelector('.striscia button[data-id="2"] img').naturalWidth > 0);
  assert.match(await seconda.getAttribute("src"), /\/2\/miniatura/);
});

test("lasciata la foto, le copie in arrivo si abbandonano e non si decodificano", async () => {
  const p = await parete({ prima: () => {
    const Vera = window.Image, decodifica = HTMLImageElement.prototype.decode;
    window.immagini = [];
    window.decodificate = [];
    window.Image = function () { const i = new Vera(); window.immagini.push(i); return i; };
    HTMLImageElement.prototype.decode = function () { window.decodificate.push(this.src); return decodifica.call(this); };
  } });
  let lascia;
  const via = new Promise((ok) => { lascia = ok; });
  await p.route("**/intera?*", async (r) => { await via; await r.continue().catch(() => {}); });
  const intere = () => p.evaluate(() => window.immagini.filter((i) => i.getAttribute("src")?.includes("/intera")).length);
  await una(p, 2).dblclick();
  for (const lasciala of ["ArrowRight", "Escape"]) {
    await grande(p).locator(".palco img[src*='/grande']").waitFor();
    await p.keyboard.press("z");
    await grande(p).getByText("Piena risoluzione…").waitFor();
    assert.equal(await intere(), 1);
    await p.keyboard.press(lasciala);
    if (lasciala === "Escape") await chiusa(p);
    await fotogramma(p);
    assert.equal(await intere(), 0, lasciala);
  }
  lascia();
  await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => window.decodificate.some((u) => u.includes("/intera"))), false);
});

test("se l'intera arriva ma non si decodifica resta la grande, con l'avviso", async () => {
  const p = await parete({ prima: () => {
    const decodifica = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = function () {
      return this.src.includes("/intera") ? Promise.reject(new DOMException("troppo grande")) : decodifica.call(this);
    };
  } });
  await una(p, 2).dblclick();
  await arrivata(p, 2);
  await p.keyboard.press("z");
  await grande(p).locator(".avviso").waitFor({ timeout: 3000 });
  assert.equal(await grande(p).locator(".avviso span").textContent(), "Originale non leggibile: si vede la copia ridotta");
  assert.match(await immagine(p).getAttribute("src"), /\/grande/);
  assert.equal(await grande(p).locator(".attesa").textContent(), "");
});

test("cambiando schermo la vista si rifà, e al 100% resta al 100%", async () => {
  const p = await parete({ prima: () => {
    const vera = window.matchMedia.bind(window);
    window.schermi = [];
    window.matchMedia = (q) => { const m = vera(q); if (q.includes("resolution")) window.schermi.push(m); return m; };
  } });
  // La finestra spostata su uno schermo con `n` pixel per punto.
  const schermo = (n) => p.evaluate((n) => {
    Object.defineProperty(window, "devicePixelRatio", { value: n, configurable: true });
    window.schermi.at(-1).dispatchEvent(new Event("change"));
  }, n);
  await una(p, 2).dblclick();
  await arrivata(p, 2);
  await p.keyboard.press("z");
  await interaArrivata(p);
  for (const n of [2, 1]) {
    await schermo(n);
    assert.equal(await percento(p), "100%");
    assert.equal((await riquadroFoto(p)).width, 6000 / n);
  }
});

test("le miniature della striscia rimaste vuote si richiedono a ogni avanzamento delle copie", async () => {
  const p = await parete({ stampe: [stampa(1, 0, 0), stampa(2, 9000, 0)], riquadri: [] });
  let niente = true;
  await p.route("**/foto/2/miniatura?*", (r) => (niente ? r.fulfill({ status: 204 }) : r.continue()));
  await una(p, 1).dblclick();
  await p.waitForFunction(() => document.querySelector('.striscia button[data-id="2"] img:not([src])'));
  niente = false;
  await p.evaluate(() => window.parete.avanzamento({ fatte: 1, totale: 2 }));
  await p.waitForFunction(() => document.querySelector('.striscia button[data-id="2"] img').naturalWidth > 0, null, { timeout: 3000 });
});

test("Spazio sulla maniglia di un riquadro sceglie il riquadro, non apre la parete", async () => {
  const p = await parete();
  await p.locator(".riquadro .maniglia-r").first().focus();
  await p.keyboard.press(" ");
  assert.equal(await aperta(p), 0);
  await p.locator("#pannello").getByRole("button", { name: "Sfoglia", exact: true }).waitFor({ timeout: 3000 });
});

test("foto senza originale: Formato non mostra virgola iniziale né nel pannello né nella foto grande", async () => {
  const p = await parete({ prima: () => { window.finto.dettagli = { 2: { cartella: "Test", formato: "", w: 100, h: 50, scatto: "", camera: "" } }; } });
  await una(p, 2).click();
  await p.waitForFunction(() => document.querySelector('#pannello [data-dato="formato"]')?.textContent !== "");
  assert.equal(await p.locator('#pannello [data-dato="formato"]').textContent(), "100\u00a0×\u00a050");
  await p.getByRole("button", { name: "Foto grande" }).click();
  await p.waitForFunction(() => document.querySelector('#foto-grande [data-dato="formato"]')?.textContent !== "");
  assert.equal(await grande(p).locator('[data-dato="formato"]').textContent(), "100\u00a0×\u00a050");
});
