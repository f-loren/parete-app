// La finestra Esporta (SPEC §7, §10, §16): come si apre, le scelte, la tastiera, l'avanzamento, gli esiti,
// tutti i riquadri insieme e le scelte che restano.
import test from "node:test";
import assert from "node:assert/strict";
import { apri, dalMenu } from "./comune.mjs";

const foto = (id) => ({ id, w: 6000, h: 4000, nome: `DSC_${1000 + id}.${id === 2 ? "TIF" : "jpg"}`, chiave: `${id}-1-2` });
const stampa = (id, x, y) => ({ id, foto: id, x, y, w: 142, h: 98, angolo: 2 });
const riq = (id, nome, x, y, serie = []) => ({ id, nome, colore: "blu", x, y, w: 540, misura: "medie", serie });

async function parete(riquadri = [riq(1, "mare", 0, 0, [1, 2, 3]), riq(2, "vuoto", 700, 0)], n = 4, altro = {}) {
  const stampe = Array.from({ length: n }, (_, i) => stampa(i + 1, (i % 6) * 160, 420 + Math.floor(i / 6) * 110));
  const p = await apri({
    pareti: [{ id: 1, nome: "Uscita", modificata: Date.now(), foto: n }],
    dati: { 1: { versione: 2, stampe, riquadri } },
    foto: Object.fromEntries(stampe.map((s) => [s.id, foto(s.id)])),
    ...altro,
  }, { width: 1440, height: 860 });
  await p.locator(".apri").first().click();
  await p.locator(".stampa").first().waitFor({ state: "attached" });
  return p;
}

const finestra = (p) => p.locator("#esporta");
const aperta = (p) => finestra(p).evaluate((d) => d.open);
const fuoco = (p) => p.evaluate(() => document.activeElement.textContent.trim() || document.activeElement.name);
const nomi = (p) => p.locator(".e-file li:visible .esce").allTextContents();
const chiamate = (p, comando) => p.evaluate((c) => window.finto.chiamate.filter((x) => x[0] === c).map((x) => x[1] ?? null), comando);
const evento = (p, nome, dato) => p.evaluate(([n, d]) => window.parete[n](d), [nome, dato]);
const esito = (p, altro) => evento(p, "esportata", { cartella: null, quante: 0, errori: [], mancanti: [], ...altro });
// Sotto il 50% l'intestazione sta nello strato dei nomi.
const scegliRiquadro = (p, id = 1) => p.locator(`:is(.riquadro, .nome-sopra)[data-id="${id}"] header`).click();
const dalPannello = (p) => p.locator("#pannello").getByRole("button", { name: "Esporta" });

test("dal pannello: scelte di partenza, nomi in anteprima, Invio salva ed esporta", async () => {
  const p = await parete();
  await scegliRiquadro(p);
  await dalPannello(p).click();
  assert.equal(await aperta(p), true);
  assert.equal(await finestra(p).locator("h2").textContent(), "Esporta «mare»");
  assert.equal(await finestra(p).locator("[data-sotto]").textContent(), "3 foto");
  assert.equal(await fuoco(p), "Esporta");
  assert.equal(await finestra(p).getByLabel("JPEG per i post").isChecked(), true);
  assert.equal(await finestra(p).getByLabel("Lato lungo").inputValue(), "2048");
  assert.equal(await finestra(p).getByLabel("Togli la posizione GPS").isChecked(), true);
  assert.equal(await finestra(p).getByLabel("Foglio provini PDF").isChecked(), true);
  assert.equal(await finestra(p).locator("[data-cartella]").textContent(), "Immagini/Parete");
  assert.deepEqual(await nomi(p), ["mare-01.jpg", "mare-02.jpg", "mare-03.jpg", "mare-provini.pdf"]);
  // Il solo comando giallo della finestra, senza puntini.
  assert.deepEqual(await finestra(p).locator(".btn-primary:visible").allTextContents(), ["Esporta"]);
  assert.ok((await finestra(p).locator("button").allTextContents()).every((t) => !/…|\.\.\./.test(t)));

  // `[data-nuova]` è di «Nuova parete»: nella finestra nessun testo ne eredita il clic.
  await finestra(p).locator("[data-nuova-cartella]").click();
  assert.deepEqual(await chiamate(p, "nuova"), []);
  await finestra(p).locator("button[type=submit]").focus();
  await p.keyboard.press("Enter");
  assert.deepEqual(await chiamate(p, "esporta"), [{ nome: "mare", foto: [1, 2, 3], modo: "jpeg", lato: 2048, togliGps: true, provini: true }]);
  const ordine = await p.evaluate(() => window.finto.chiamate.map((c) => c[0]));
  assert.ok(ordine.indexOf("salva") === -1 || ordine.indexOf("salva") < ordine.indexOf("esporta"));
  assert.equal(await finestra(p).getAttribute("data-vista"), "corso");
});

test("il nome scritto nel pannello vale già, ed è salvato prima di partire", async () => {
  const p = await parete();
  await scegliRiquadro(p);
  await p.locator("#pannello [data-chiave=nome]").fill("Fanzine, pagine centrali / città");
  await p.keyboard.press("Meta+e");
  assert.equal(await finestra(p).locator("h2").textContent(), "Esporta «Fanzine, pagine centrali / città»");
  assert.deepEqual((await nomi(p)).slice(2), ["fanzine,-pagine-centrali-città-03.jpg", "fanzine,-pagine-centrali-città-provini.pdf"]);
  await p.keyboard.press("Enter");
  await p.waitForFunction(() => window.finto.chiamate.some((c) => c[0] === "esporta"));
  const ordine = await p.evaluate(() => window.finto.chiamate.map((c) => c[0]));
  assert.ok(ordine.includes("salva") && ordine.indexOf("salva") < ordine.indexOf("esporta"), ordine.join());
});

test("⌘E dalla stampa: la copia identica spegne la posizione e il lato; le scelte si ricordano; Esc chiude", async () => {
  const p = await parete();
  await p.locator('.stampa[data-id="2"]').click();
  await p.keyboard.press("Meta+e");
  assert.equal(await aperta(p), true);
  const gps = finestra(p).getByLabel("Togli la posizione GPS"), lato = finestra(p).getByLabel("Lato lungo");
  await finestra(p).getByLabel("Copia identica").check();
  assert.deepEqual([await gps.isChecked(), await gps.isDisabled(), await lato.isDisabled()], [false, true, true]);
  assert.deepEqual(await nomi(p), ["mare-01.jpg", "mare-02.TIF", "mare-03.jpg", "mare-provini.pdf"]);
  await finestra(p).getByLabel("JPEG per i post").check();
  assert.equal(await gps.isChecked(), true, "la scelta di prima torna");
  await gps.uncheck();
  await lato.fill("1600");
  await finestra(p).getByLabel("Foglio provini PDF").uncheck();
  assert.equal((await nomi(p)).length, 3);
  await p.keyboard.press("Escape");
  assert.equal(await aperta(p), false);
  assert.deepEqual(await chiamate(p, "esporta"), []);

  await p.keyboard.press("Meta+e");
  assert.deepEqual([await lato.inputValue(), await gps.isChecked(), await finestra(p).getByLabel("Foglio provini PDF").isChecked()], ["1600", false, false]);
  await finestra(p).getByLabel("Copia identica").check();
  await p.keyboard.press("Enter"); // anche col fuoco su una scelta
  assert.deepEqual(await chiamate(p, "esporta"), [{ nome: "mare", foto: [1, 2, 3], modo: "identica", lato: 1600, togliGps: false, provini: false }]);
});

test("un lato fuori misura non parte; Annulla chiude", async () => {
  const p = await parete();
  await scegliRiquadro(p);
  await p.keyboard.press("Meta+e");
  const lato = finestra(p).getByLabel("Lato lungo");
  for (const no of ["319", "8001", "", "500.5"]) {
    await lato.fill(no);
    await lato.press("Enter");
  }
  assert.deepEqual(await chiamate(p, "esporta"), []);
  assert.equal(await finestra(p).getAttribute("data-vista"), "scelte");
  await lato.fill("320");
  await lato.press("Enter");
  assert.equal((await chiamate(p, "esporta"))[0].lato, 320);
  await finestra(p).getByRole("button", { name: "Nascondi" }).click();
  assert.equal(await aperta(p), false);
});

test("riquadro vuoto: comando spento; senza riquadro ⌘E lo dice; il menu del Mac apre la finestra", async () => {
  const p = await parete();
  await p.keyboard.press("Meta+e");
  assert.equal(await aperta(p), false);
  assert.equal(await p.locator("#annuncio").textContent(), "Scegli un riquadro");
  await p.locator('.stampa[data-id="4"]').click(); // sparsa
  await p.keyboard.press("Meta+e");
  assert.equal(await aperta(p), false);
  await scegliRiquadro(p, 2);
  assert.equal(await dalPannello(p).isDisabled(), true);
  await p.keyboard.press("Meta+e");
  assert.equal(await aperta(p), false);
  assert.equal(await p.locator("#annuncio").textContent(), "Il riquadro vuoto è vuoto");
  await scegliRiquadro(p, 1);
  await evento(p, "comando", "esporta");
  assert.equal(await aperta(p), true);
  await evento(p, "comando", "esporta");
  await evento(p, "comando", "annulla"); // sotto una finestra la parete non cambia
  assert.equal(await aperta(p), true);
});

test("avanzamento, Nascondi, l'esito che riapre, Mostra nel Finder", async () => {
  const p = await parete();
  await scegliRiquadro(p);
  await p.keyboard.press("Meta+e");
  await p.keyboard.press("Enter");
  await evento(p, "esportaAvanzamento", { fatte: 2, totale: 3 });
  assert.equal(await finestra(p).locator("[data-sotto]").textContent(), "2 di 3");
  assert.equal(await finestra(p).locator("progress").evaluate((e) => e.value / e.max), 2 / 3);
  await p.keyboard.press("Escape");
  assert.equal(await aperta(p), false);
  await p.keyboard.press("Meta+e"); // è ancora quella in corso
  assert.equal(await finestra(p).getAttribute("data-vista"), "corso");
  assert.equal(await finestra(p).locator("[data-sotto]").textContent(), "2 di 3");
  await finestra(p).getByRole("button", { name: "Nascondi" }).click();

  await esito(p, { cartella: "Immagini/Parete/mare 2", quante: 3 });
  assert.equal(await aperta(p), true);
  assert.equal(await finestra(p).locator("h2").textContent(), "3 foto esportate");
  assert.equal(await finestra(p).locator("[data-sotto]").textContent(), "in Immagini/Parete/mare 2");
  assert.equal(await fuoco(p), "Mostra nel Finder");
  await p.keyboard.press("Enter");
  await p.waitForFunction(() => !document.querySelector("#esporta").open);
  assert.equal((await chiamate(p, "mostraNelFinder")).length, 1);
  await p.keyboard.press("Meta+e"); // finita: si ricomincia dalle scelte
  assert.equal(await finestra(p).getAttribute("data-vista"), "scelte");
});

test("una foto sola; foto mancanti ed errori per nome; Riprova rimanda la stessa richiesta", async () => {
  const p = await parete([riq(1, "mare", 0, 0, [1])]);
  await scegliRiquadro(p);
  await p.keyboard.press("Meta+e");
  await p.keyboard.press("Enter");
  await esito(p, { mancanti: ["DSC_1001.jpg"] });
  assert.equal(await finestra(p).locator("h2").textContent(), "Manca 1 foto");
  assert.equal(await finestra(p).locator("[data-sotto]").textContent(), "Collega il disco delle foto e riprova");
  assert.deepEqual(await finestra(p).locator(".e-elenco .esce").allTextContents(), ["DSC_1001.jpg"]);
  assert.equal(await fuoco(p), "Riprova");
  await p.keyboard.press("Enter");
  const due = await chiamate(p, "esporta");
  assert.deepEqual(due[1], due[0]);
  await esito(p, { errori: [{ nome: "<b>DSC</b>.jpg", motivo: "il disco è pieno" }, { nome: "altra.jpg", motivo: "non c'è più" }] });
  assert.equal(await finestra(p).locator("h2").textContent(), "Non esportato");
  assert.deepEqual(await finestra(p).locator(".e-elenco li").allTextContents(), ["<b>DSC</b>.jpgil disco è pieno", "altra.jpgnon c'è più"]);
  await finestra(p).getByRole("button", { name: "Riprova" }).click();
  await esito(p, { cartella: "Immagini/Parete/mare", quante: 1 });
  assert.equal(await finestra(p).locator("h2").textContent(), "1 foto esportata");
  await finestra(p).getByRole("button", { name: "Chiudi" }).click();
  assert.equal(await aperta(p), false);
});

test("l'app rifiuta: lo dice; cartella scelta; il Finder che non si apre", async () => {
  const p = await parete();
  await scegliRiquadro(p);
  await p.keyboard.press("Meta+e");
  await finestra(p).getByRole("button", { name: "Scegli" }).click();
  assert.equal((await chiamate(p, "scegliCartella")).length, 1);
  await evento(p, "cartellaScelta", "Serie per il sito");
  assert.equal(await finestra(p).locator("[data-cartella]").textContent(), "Serie per il sito");

  await p.evaluate(() => { window.finto.errori.esporta = "C'è già un'esportazione in corso."; });
  await finestra(p).locator("button[type=submit]").click();
  await p.waitForFunction(() => document.querySelector("#esporta").dataset.vista === "errori");
  assert.equal(await finestra(p).locator("[data-sotto]").textContent(), "C'è già un'esportazione in corso.");
  await p.evaluate(() => { delete window.finto.errori.esporta; window.finto.errori.mostraNelFinder = "Non si apre."; });
  await finestra(p).getByRole("button", { name: "Riprova" }).click();
  await esito(p, { cartella: "Serie per il sito/mare", quante: 3 });
  await finestra(p).getByRole("button", { name: "Mostra nel Finder" }).click();
  await finestra(p).getByRole("alert").waitFor();
  assert.equal(await finestra(p).getByRole("alert").textContent(), "Non si apre.");
  await p.keyboard.press("Escape");
  await p.keyboard.press("Meta+e");
  assert.equal(await finestra(p).locator("[data-cartella]").textContent(), "Serie per il sito");
});

test("cento foto a 720×480: tre cifre, l'elenco scorre e «Esporta» resta a video", async () => {
  const p = await parete([riq(1, "Ritratti al mercato di Borgo Piccolo, domenica mattina presto, rullino numero dodici", 0, 0, Array.from({ length: 112 }, (_, i) => i + 1))], 112);
  await scegliRiquadro(p);
  await p.setViewportSize({ width: 720, height: 480 });
  await p.keyboard.press("Meta+e");
  assert.equal(await aperta(p), true);
  assert.equal((await nomi(p))[111].endsWith("-112.jpg"), true);
  assert.equal(await finestra(p).locator(".e-file li").last().locator(".da").textContent(), "6 pagine A4");
  const dentro = await finestra(p).evaluate((d) => {
    const f = d.getBoundingClientRect(), b = d.querySelector("button[type=submit]").getBoundingClientRect();
    return [f.top >= 0 && f.bottom <= innerHeight, b.bottom <= f.bottom, d.querySelector(".e-anteprima").scrollHeight > d.querySelector(".e-anteprima").clientHeight,
      d.querySelector(".e-anteprima").scrollWidth <= d.querySelector(".e-anteprima").clientWidth];
  });
  assert.deepEqual(dentro, [true, true, true, true]);
});

test("foto che entrano nel riquadro a finestra aperta: conteggio e nomi si aggiornano", async () => {
  const p = await parete();
  await scegliRiquadro(p);
  const r = await p.locator('.riquadro[data-id="1"]').boundingBox();
  await dalPannello(p).click();
  await evento(p, "rilascio", { giro: 1, x: r.x + 60, y: r.y + 90 });
  await evento(p, "entrate", { giro: 1, totale: 1, foto: [foto(9)], fine: null });
  assert.equal(await finestra(p).locator("[data-sotto]").textContent(), "4 foto");
  assert.equal((await nomi(p)).length, 5);
});

test("uscendo mentre si esporta: la prima volta si resta e lo si dice, la seconda si esce", async () => {
  const p = await parete();
  const esci = () => p.evaluate(() => window.parete.salvaPerUscire());
  const parti = async () => {
    await scegliRiquadro(p);
    await dalPannello(p).click();
    await p.keyboard.press("Enter");
    await finestra(p).getByRole("button", { name: "Nascondi" }).click();
  };
  const avviso = finestra(p).locator(".e-errore");
  await parti();
  assert.equal(await esci(), false);
  assert.equal(await aperta(p), true);
  assert.equal(await avviso.textContent(), "Esportazione in corso. Esci di nuovo per annullarla.");
  // Chi la nasconde o preme Esc lascia finire: la volta dopo si avvisa ancora.
  await finestra(p).getByRole("button", { name: "Nascondi" }).click();
  assert.equal(await esci(), false);
  await p.keyboard.press("Escape");
  assert.equal(await esci(), false);
  assert.equal(await esci(), true);
  // Finita, si esce subito; con una nuova si avvisa di nuovo.
  await esito(p, { cartella: "Immagini/Parete/mare", quante: 3 });
  await p.keyboard.press("Escape");
  await parti();
  assert.equal(await esci(), false);
  await esito(p, { cartella: "Immagini/Parete/mare 2", quante: 3 });
  assert.equal(await esci(), true);
});

test("l'esito si annuncia col titolo, l'avanzamento no", async () => {
  const p = await parete();
  await scegliRiquadro(p);
  await dalPannello(p).click();
  await p.keyboard.press("Enter");
  assert.equal(await finestra(p).locator("[data-sotto]").getAttribute("aria-live"), null);
  const annuncio = finestra(p).getByRole("status");
  await evento(p, "esportaAvanzamento", { fatte: 1, totale: 3 });
  assert.equal(await annuncio.textContent(), "");
  await esito(p, { cartella: "Immagini/Parete/mare", quante: 3 });
  assert.equal(await annuncio.textContent(), "3 foto esportate. in Immagini/Parete/mare");
});

const DUE_PIENI = [
  riq(1, "Mare", 0, 0, [1, 2]), riq(2, "forse", 700, 0),
  { ...riq(3, "mare", 0, 260, [3, 4]), colore: "ambra" },
];
const tutti = (p) => p.locator("#pannello").getByRole("button", { name: "Esporta tutti" });
const testeAnteprima = (p) => p.locator(".e-testa").evaluateAll((t) => t.map((li) => [li.querySelector("h3").textContent, li.querySelector(".quante").textContent]));

test("Esporta tutti dal pannello: conti, cartelle per riquadro, i vuoti no, un Invio e la richiesta", async () => {
  const p = await parete(DUE_PIENI);
  await tutti(p).click();
  assert.equal(await finestra(p).locator("h2").textContent(), "Esporta tutti i riquadri");
  assert.equal(await finestra(p).locator("[data-sotto]").textContent(), "2 riquadri, 4 foto");
  assert.equal(await finestra(p).locator("[data-nuova-cartella]").textContent(),
    "Nuova cartella «uscita», con dentro una cartella per riquadro. «forse» è vuoto e non esce.");
  // Due nomi uguali una volta puliti: cartelle diverse, file con lo stesso nome.
  assert.deepEqual(await testeAnteprima(p), [["mare", "2 foto"], ["mare 2", "2 foto"]]);
  assert.deepEqual(await nomi(p), ["mare-01.jpg", "mare-02.jpg", "mare-provini.pdf", "mare-01.jpg", "mare-02.jpg", "mare-provini.pdf"]);
  assert.deepEqual(await finestra(p).locator(".btn-primary:visible").allTextContents(), ["Esporta"]);
  await finestra(p).getByLabel("Copia identica").check();
  assert.deepEqual((await nomi(p)).slice(0, 2), ["mare-01.jpg", "mare-02.TIF"]);
  await p.keyboard.press("Enter");
  const richiesta = {
    nome: "Uscita", riquadri: [{ nome: "Mare", foto: [1, 2] }, { nome: "mare", foto: [3, 4] }],
    modo: "identica", lato: 2048, togliGps: false, provini: true,
  };
  assert.deepEqual(await chiamate(p, "esporta"), [richiesta]);

  assert.equal(await finestra(p).locator("h2").textContent(), "Esporta tutti i riquadri");
  await evento(p, "esportaAvanzamento", { fatte: 3, totale: 4 });
  assert.equal(await finestra(p).locator("[data-sotto]").textContent(), "3 di 4");
  assert.equal(await finestra(p).locator("progress").evaluate((e) => e.value / e.max), 3 / 4);
  await esito(p, { errori: [{ nome: "DSC_1003.jpg, in «mare»", motivo: "non c'è più" }] });
  await finestra(p).getByRole("button", { name: "Riprova" }).click();
  assert.deepEqual(await chiamate(p, "esporta"), [richiesta, richiesta]);
  await esito(p, { cartella: "Immagini/Parete/uscita", quante: 4 });
  assert.equal(await finestra(p).locator("h2").textContent(), "4 foto esportate");
  assert.equal(await finestra(p).locator("[data-sotto]").textContent(), "in Immagini/Parete/uscita");
});

test("⇧⌘E e il menu aprono «tutti»; il nome di un riquadro che si sta scrivendo vale già", async () => {
  const p = await parete(DUE_PIENI);
  await scegliRiquadro(p, 3);
  await p.locator("#pannello [data-chiave=nome]").fill("notte");
  await p.keyboard.press("Meta+Shift+E");
  assert.equal(await finestra(p).locator("h2").textContent(), "Esporta tutti i riquadri");
  assert.deepEqual(await testeAnteprima(p), [["mare", "2 foto"], ["notte", "2 foto"]]);
  await evento(p, "comando", "esporta"); // sopra una finestra non se ne apre un'altra
  assert.equal(await finestra(p).locator("h2").textContent(), "Esporta tutti i riquadri");
  await p.keyboard.press("Escape");
  await evento(p, "comando", "esporta-tutti");
  assert.equal(await aperta(p), true);
});

test("senza foto nei riquadri «Esporta tutti» è spento e ⇧⌘E lo dice", async () => {
  const p = await parete([riq(1, "mare", 0, 0), riq(2, "forse", 700, 0)]);
  assert.equal(await tutti(p).isDisabled(), true);
  await p.keyboard.press("Meta+Shift+E");
  assert.equal(await aperta(p), false);
  assert.equal(await p.locator("#annuncio").textContent(), "Nessun riquadro ha foto");
});

test("«tutti» a finestra aperta: foto che entrano in un riquadro vuoto lo fanno uscire", async () => {
  const p = await parete();
  const r = await p.locator('.riquadro[data-id="2"]').boundingBox();
  await tutti(p).click();
  assert.equal(await finestra(p).locator("[data-sotto]").textContent(), "1 riquadro, 3 foto");
  await evento(p, "rilascio", { giro: 1, x: r.x + 40, y: r.y + 60 });
  await evento(p, "entrate", { giro: 1, totale: 1, foto: [foto(9)], fine: null });
  assert.equal(await finestra(p).locator("[data-sotto]").textContent(), "2 riquadri, 4 foto");
  assert.equal(await finestra(p).locator("[data-nuova-cartella]").textContent(), "Nuova cartella «uscita», con dentro una cartella per riquadro.");
});

test("le scelte si ricordano, la posizione GPS no", async () => {
  const p = await parete();
  await scegliRiquadro(p);
  await p.keyboard.press("Meta+e");
  await finestra(p).getByLabel("Togli la posizione GPS").uncheck();
  await finestra(p).getByLabel("Lato lungo").fill("1600");
  await finestra(p).getByLabel("Foglio provini PDF").uncheck();
  await finestra(p).getByLabel("Copia identica").check();
  assert.deepEqual((await chiamate(p, "ricordaScelte")).at(-1), { modo: "identica", lato: 1600, provini: false });
});

test("uscendo col lato lungo ancora nel campo, il lato si ricorda", async () => {
  const p = await parete();
  await scegliRiquadro(p);
  await p.keyboard.press("Meta+e");
  await finestra(p).getByLabel("Lato lungo").fill("1600");
  await p.evaluate(() => window.parete.salvaPerUscire());
  assert.equal((await chiamate(p, "ricordaScelte")).at(-1)?.lato, 1600);
});

test("alla riapertura: le scelte e il nome della cartella di prima, e la posizione GPS di nuovo attiva", async () => {
  const p = await parete(undefined, 4, { scelte: { modo: "identica", lato: 1600, provini: false, cartella: "Serie per il sito" } });
  await tutti(p).click();
  assert.equal(await finestra(p).getByLabel("Copia identica").isChecked(), true);
  assert.equal(await finestra(p).getByLabel("Foglio provini PDF").isChecked(), false);
  assert.equal(await finestra(p).locator("[data-cartella]").textContent(), "Serie per il sito");
  await finestra(p).getByLabel("JPEG per i post").check();
  assert.equal(await finestra(p).getByLabel("Lato lungo").inputValue(), "1600");
  assert.equal(await finestra(p).getByLabel("Togli la posizione GPS").isChecked(), true);
});

test("stato errore: Tab e Shift+Tab restano visibili nel ciclo Riprova, elenco, Chiudi", async () => {
  const p = await parete([riq(1, "mare", 0, 0, [1])]);
  await scegliRiquadro(p);
  await p.keyboard.press("Meta+e");
  await p.keyboard.press("Enter");
  await esito(p, { errori: [{ nome: "DSC_1001.jpg", motivo: "disco pieno" }] });
  const statoFuoco = () => p.evaluate(() => {
    const a = document.activeElement;
    return [a.matches(".e-elenco") ? "elenco" : a.textContent.trim(), getComputedStyle(a).outlineStyle];
  });
  const visti = [];
  for (let i = 0; i < 4; i++) {
    visti.push(await statoFuoco());
    await p.keyboard.press("Tab");
  }
  assert.deepEqual(visti.map(([n]) => n), ["Riprova", "elenco", "Chiudi", "Riprova"]);
  assert.ok(visti.every(([, st]) => st !== "none"), JSON.stringify(visti));
  await p.keyboard.press("Shift+Tab");
  assert.equal((await statoFuoco())[0], "Riprova");
  await p.keyboard.press("Shift+Tab");
  assert.equal((await statoFuoco())[0], "Chiudi");
  // Con elenco errori vuoto il ciclo salta `.e-elenco`.
  await p.evaluate(() => { window.finto.errori.esporta = "C'è già un'esportazione."; });
  await finestra(p).getByRole("button", { name: "Riprova" }).click();
  await p.waitForFunction(() => !document.querySelector(".e-elenco").children.length);
  await p.keyboard.press("Tab");
  assert.equal((await statoFuoco())[0], "Chiudi");
  await p.keyboard.press("Tab");
  assert.equal((await statoFuoco())[0], "Riprova");
});

test("stato scelte: Tab salta radio non selezionati e campi spenti con Copia identica", async () => {
  const p = await parete([riq(1, "mare", 0, 0, [1])]);
  await scegliRiquadro(p);
  await p.keyboard.press("Meta+e");
  await finestra(p).getByLabel("Copia identica").check();
  const passi = [];
  for (let i = 0; i < 6; i++) {
    passi.push(await p.evaluate(() => {
      const a = document.activeElement;
      return a.name || a.className || a.textContent.trim();
    }));
    await p.keyboard.press("Tab");
  }
  assert.ok(!passi.includes("lato") && !passi.includes("gps"), JSON.stringify(passi));
  assert.equal(passi.filter((x) => x === "modo").length, 1, JSON.stringify(passi));
});

test("a 720×480 con i semafori Mac «Esporta tutti» resta sotto la barra e mostra Esporta", async () => {
  const p = await parete([riq(1, "mare", 0, 0, [1, 2]), riq(2, "notte", 700, 0, [3, 4])]);
  await p.setViewportSize({ width: 720, height: 480 });
  await p.evaluate(() => window.finto.semafori(true));
  await tutti(p).click();
  const misure = await finestra(p).evaluate((d) => {
    const f = d.getBoundingClientRect();
    const b = d.querySelector("button[type=submit]").getBoundingClientRect();
    return { top: f.top, bottom: f.bottom, submitBottom: b.bottom };
  });
  assert.ok(misure.top >= 52, `sopra la barra: ${misure.top}`);
  assert.ok(misure.bottom <= 480, `sotto la finestra: ${misure.bottom}`);
  assert.ok(misure.submitBottom <= misure.bottom, `Esporta fuori: ${misure.submitBottom} > ${misure.bottom}`);
});

// In WebKit un clic lascia il fuoco al body; Chromium lo lascia sul comando, quindi `blur`.
test("Invio ed Esc col fuoco al body; su un pulsante Invio preme quello", async () => {
  const p = await parete();
  await scegliRiquadro(p);
  await dalPannello(p).click();
  const alBody = () => p.evaluate(() => document.activeElement.blur());
  const scegli = finestra(p).getByRole("button", { name: "Scegli" });

  await scegli.focus();
  await p.keyboard.press("Enter");
  assert.equal((await chiamate(p, "scegliCartella")).length, 1);
  assert.deepEqual(await chiamate(p, "esporta"), []);

  await alBody();
  await p.keyboard.press("Tab");
  assert.equal(await finestra(p).evaluate((d) => d.contains(document.activeElement)), true);

  await alBody();
  await p.keyboard.press("Shift+Enter");
  assert.deepEqual(await chiamate(p, "esporta"), []);

  await p.evaluate(() => addEventListener("keydown", (e) => { if (e.key === "Escape") window.esc = e; }, true));
  await alBody();
  await p.keyboard.press("Escape");
  assert.equal(await p.evaluate(() => window.esc.defaultPrevented), true);
  assert.equal(await aperta(p), false);

  await dalPannello(p).click();
  await finestra(p).getByLabel("Copia identica").click();
  await alBody();
  await p.keyboard.press("Enter");
  assert.deepEqual((await chiamate(p, "esporta")).map((r) => r.modo), ["identica"]);

  await esito(p, { cartella: "Immagini/Parete/mare", quante: 3 });
  await alBody();
  await p.keyboard.press("Enter");
  assert.equal((await chiamate(p, "mostraNelFinder")).length, 1);
});

/** Esportazione nascosta: l'esito la riapre. */
async function nascosta() {
  const p = await parete();
  await scegliRiquadro(p);
  await p.keyboard.press("Meta+e");
  await p.keyboard.press("Enter");
  await finestra(p).getByRole("button", { name: "Nascondi" }).click();
  return p;
}
const aperte = (p) => p.evaluate(() => [...document.querySelectorAll("dialog[open]")].map((d) => d.id));
const alBody = (p) => p.evaluate(() => document.activeElement.blur());

test("due finestre, «Esiste già» sopra Esporta: Tab, Invio ed Esc sono suoi", async () => {
  const p = await nascosta();
  await esito(p, { mancanti: ["a.jpg"] });
  await evento(p, "importaScelta", { nome: "Uscita" });

  assert.equal(await fuoco(p), "Annulla");
  await p.keyboard.press("Shift+Tab");
  assert.equal(await fuoco(p), "Sostituisci");
  await p.keyboard.press("Shift+Tab");
  assert.equal(await fuoco(p), "Tieni tutte e due");

  await alBody(p);
  await p.keyboard.press("Enter");
  assert.equal((await chiamate(p, "esporta")).length, 1, "nessuna seconda esportazione");

  await p.keyboard.press("Escape");
  assert.deepEqual(await aperte(p), ["esporta"]);
});

test("due finestre, Esporta sopra «Elimina»: Tab, Esc sono suoi e la conferma resta", async () => {
  const p = await nascosta();
  await dalMenu(p, "Tutte le pareti");
  await p.getByRole("button", { name: "Azioni per Uscita" }).click();
  await p.getByRole("menuitem", { name: "Elimina…" }).click();
  await esito(p, { cartella: "Immagini/Parete/mare", quante: 3 });

  await alBody(p);
  await p.keyboard.press("Tab");
  assert.equal(await finestra(p).evaluate((d) => d.contains(document.activeElement)), true);
  await alBody(p);
  await p.keyboard.press("Escape");
  assert.deepEqual(await aperte(p), ["conferma"]);
  assert.deepEqual(await chiamate(p, "elimina"), []);
});

// La foto grande viene dopo Esporta nella pagina: qui l'ordine della pagina darebbe la finestra sbagliata.
test("due finestre, Esporta sopra la foto grande: Tab ed Esc sono suoi", async () => {
  const p = await nascosta();
  await alBody(p);
  await p.keyboard.press("Space");
  assert.deepEqual(await aperte(p), ["foto-grande"]);
  await esito(p, { cartella: "Immagini/Parete/mare", quante: 3 });

  await alBody(p);
  await p.keyboard.press("Shift+Tab");
  assert.equal(await fuoco(p), "Mostra nel Finder");
  await alBody(p);
  await p.keyboard.press("Escape");
  assert.deepEqual(await aperte(p), ["foto-grande"]);
});

test("Invio tenuto dal body: una sola esportazione e la finestra resta", async () => {
  const p = await parete();
  await scegliRiquadro(p);
  await p.keyboard.press("Meta+e");
  await alBody(p);
  for (let i = 0; i < 4; i++) await p.keyboard.down("Enter");
  await p.keyboard.up("Enter");
  assert.equal((await chiamate(p, "esporta")).length, 1);
  assert.equal(await aperta(p), true);
  assert.equal(await finestra(p).getAttribute("data-vista"), "corso");
});
