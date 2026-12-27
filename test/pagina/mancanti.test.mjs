// Foto mancanti e file .parete (tappa 8): il segno, l'avviso, la foto grande, Esporta e Importa parete.
import test from "node:test";
import assert from "node:assert/strict";
import { apri, dalMenu } from "./comune.mjs";

const foto = (id) => ({ id, w: 6000, h: 4000, nome: `DSC_${1000 + id}.jpg`, chiave: `${id}-1-2`, parole: [] });
const stampa = (id) => ({ id, foto: id, x: (id - 1) * 180, y: 90, w: 142, h: 98, angolo: 1 });
const finto = () => ({
  pareti: [{ id: 1, nome: "mare", modificata: Date.now(), foto: 3 }],
  dati: { 1: { versione: 2, stampe: [1, 2, 3].map(stampa), riquadri: [] } },
  foto: Object.fromEntries([1, 2, 3].map((i) => [i, foto(i)])),
});
const una = (p, id) => p.locator(`.stampa[data-id="${id}"]`);
const chiamate = (p, nome) => p.evaluate((n) => window.finto.chiamate.filter((c) => c[0] === n), nome);
const evento = (p, nome, dato) => p.evaluate(([n, d]) => window.parete[n](d), [nome, dato]);
const aspetta = (p, nome) => p.waitForFunction((n) => window.finto.chiamate.some((c) => c[0] === n), nome);

async function parete() {
  const p = await apri(finto(), { width: 1440, height: 860 });
  await p.locator(".apri").first().click();
  await una(p, 1).waitFor({ state: "attached" });
  return p;
}

test("mancanti: segno, avviso con Ritrova cartella, e il segno se ne va da solo", async () => {
  const p = await parete();
  const avviso = p.locator("#mancanti");
  assert.equal(await avviso.isVisible(), false);
  const richieste = [];
  p.on("request", (r) => r.url().includes("/grande") && richieste.push(r.url()));
  await evento(p, "mancanti", { foto: [1, 2, 3], mancanti: [1, 2] });
  assert.equal(await avviso.locator("[role=status]").textContent(), "2 foto non si trovano");
  assert.equal(await p.locator(".segno-manca").count(), 2);
  assert.match(await una(p, 1).getAttribute("aria-label"), /originale non trovato/);
  await avviso.getByRole("button", { name: "Ritrova cartella" }).click();
  assert.equal((await chiamate(p, "ritrovaCartella")).length, 1);

  // La stampa che manca si sposta, si etichetta; il pannello lo dice.
  await una(p, 1).click();
  assert.equal(await p.locator("#pannello .non-trovato").textContent(), "Non trovato");
  await p.keyboard.press("ArrowRight");
  await p.keyboard.press("3");

  // La foto grande: solo la miniatura, col segno.
  await p.keyboard.press(" ");
  await p.waitForTimeout(400);
  assert.match(await p.locator("#foto-grande .avviso").innerText(), /Originale non trovato/);
  assert.match(await p.locator("#foto-grande .palco img").getAttribute("src"), /\/miniatura/);
  assert.deepEqual(richieste, []);

  // Ritrovata a foto grande aperta: via il segno, arriva la grande.
  await evento(p, "mancanti", { foto: [1], mancanti: [] });
  await p.waitForFunction(() => document.querySelector("#foto-grande .palco img").src.includes("/grande"));
  assert.equal(await p.locator("#foto-grande .avviso").isVisible(), false);
  await p.keyboard.press("Escape");
  assert.equal(await avviso.locator("[role=status]").textContent(), "1 foto non si trova");
  await avviso.getByRole("button", { name: "Chiudi" }).click();
  assert.equal(await avviso.isVisible(), false);
  assert.equal(await p.locator(".segno-manca").count(), 1, "il segno resta");

  await evento(p, "ritrovate", { trovate: 1, mancanti: 0 });
  assert.equal(await p.locator("#esito-testo").textContent(), "1 foto ritrovata.");
  await evento(p, "mancanti", { foto: [1, 2, 3], mancanti: [] });
  assert.equal(await p.locator(".segno-manca").count(), 0);
});

test("mancanti: rimessa la foto il segno sparisce subito; l'avviso chiuso non torna spostando una stampa", async () => {
  const p = await parete();
  const avviso = p.locator("#mancanti");
  await evento(p, "mancanti", { foto: [1, 2, 3], mancanti: [1, 2, 3] });
  await evento(p, "rilascio", { giro: 1, x: 700, y: 600 });
  await evento(p, "entrate", { giro: 1, totale: 1, foto: [foto(3)], fine: null });
  assert.equal(await avviso.locator("[role=status]").textContent(), "2 foto non si trovano");
  assert.equal(await p.locator(".segno-manca").count(), 2);
  await avviso.getByRole("button", { name: "Chiudi" }).click();
  const r = await una(p, 1).boundingBox();
  await p.mouse.move(r.x + 40, r.y + 40);
  await p.mouse.down();
  await p.mouse.move(r.x + 90, r.y + 240, { steps: 4 });
  await p.mouse.up();
  await p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
  assert.notEqual((await una(p, 1).boundingBox()).y, r.y);
  assert.equal(await avviso.isVisible(), false);
});

test("Esporta parete: dal menu della scheda, salvata prima; l'esito", async () => {
  const p = await apri(finto());
  await p.locator(".card").first().click({ button: "right" });
  await p.getByRole("menuitem", { name: "Esporta parete…" }).click();
  await aspetta(p, "esportaParete");
  assert.deepEqual(await chiamate(p, "esportaParete"), [["esportaParete", 1]]);
  await evento(p, "pareteEsportata", { nome: "mare.parete", senzaMiniatura: 2 });
  assert.equal(await p.locator("#esito-testo").textContent(), "Parete esportata in «mare.parete». 2 foto senza miniatura.");
  await evento(p, "pareteEsportata", { errore: "Il disco è pieno." });
  assert.equal(await p.locator("#errore-testo").textContent(), "Il disco è pieno.");
});

test("Importa: Sostituisci salva e chiude la parete prima di confermare, poi la riapre", async () => {
  const p = await parete();
  await una(p, 1).click();
  await p.keyboard.press("5"); // ancora da salvare
  await dalMenu(p, "Importa parete");
  await aspetta(p, "importaParete");
  await evento(p, "importaScelta", { nome: "mare" });
  const domanda = p.locator("#importa");
  assert.equal(await domanda.locator("h2").textContent(), "Esiste già «mare»");
  await domanda.getByRole("button", { name: "Sostituisci" }).click();
  await aspetta(p, "importaConferma");
  const nomi = await p.evaluate(() => window.finto.chiamate.map((c) => c[0]));
  assert.ok(nomi.indexOf("salva") >= 0 && nomi.indexOf("salva") < nomi.indexOf("importaConferma"));
  assert.equal(await p.locator("#finestra").getAttribute("data-vista"), "elenco", "chiusa");
  // Finché non è entrata, quella di prima non si riapre.
  await p.locator(".apri").first().click();
  assert.equal(await p.locator("#finestra").getAttribute("data-vista"), "elenco");

  // L'app scrive quella importata: le stampe sono due, senza etichette.
  await p.evaluate(() => { window.finto.dati[1] = { versione: 2, stampe: window.finto.dati[1].stampe.slice(0, 2).map(({ etichetta, ...s }) => s), riquadri: [] }; });
  await evento(p, "importata", { id: 1, nome: "mare", senzaMiniatura: 0 });
  await p.waitForFunction(() => document.querySelectorAll(".stampa").length === 2);
  assert.equal(await p.locator(".chip-stampa").count(), 0);
  assert.equal(await p.locator("#esito-testo").textContent(), "«mare» importata.");
  await p.keyboard.press("Meta+z"); // la storia di prima non torna
  assert.equal(await p.locator(".stampa").count(), 2);
});

test("Importa: se non si salva o stanno entrando foto, «Sostituisci» annulla e la parete resta", async () => {
  const casi = {
    async salva(p) {
      await p.evaluate(() => { window.finto.errori.salva = "Il disco è pieno."; });
      await una(p, 1).click();
      await p.keyboard.press("5");
    },
    async giro(p) { await evento(p, "rilascio", { giro: 1, x: 700, y: 600 }); },
  };
  for (const [nome, prepara] of Object.entries(casi)) {
    const p = await parete();
    await prepara(p);
    await evento(p, "importaScelta", { nome: "mare" });
    await p.locator("#importa").getByRole("button", { name: "Sostituisci" }).click();
    await aspetta(p, "importaConferma");
    assert.deepEqual(await chiamate(p, "importaConferma"), [["importaConferma", "annulla"]], nome);
    assert.equal(await p.locator("#finestra").getAttribute("data-vista"), "parete", nome);
    assert.match(await p.locator("#errore-testo").textContent(), nome === "salva" ? /Prima serve salvare/ : /importa quando hanno finito/);
  }
});

test("Importa: Annulla ed Esc non toccano nulla; un file che non si apre si dice", async () => {
  const p = await parete();
  for (const chiudi of [() => p.locator("#importa").getByRole("button", { name: "Annulla" }).click(), () => p.keyboard.press("Escape")]) {
    await evento(p, "importaScelta", { nome: "mare" });
    await chiudi();
  }
  await p.waitForFunction(() => window.finto.chiamate.filter((c) => c[0] === "importaConferma").length === 2);
  assert.deepEqual(await chiamate(p, "importaConferma"), [["importaConferma", "annulla"], ["importaConferma", "annulla"]]);
  assert.equal(await p.locator("#finestra").getAttribute("data-vista"), "parete");
  await evento(p, "importata", { errore: "Questo file non è una parete che si possa aprire." });
  assert.equal(await p.locator("#errore-testo").textContent(), "Questo file non è una parete che si possa aprire.");
});

test("l'avviso in alto sta sopra la parete e non sopra il pannello, anche a 720×480", async () => {
  const p = await parete();
  await una(p, 1).click(); // il pannello
  await evento(p, "mancanti", { foto: [1, 2, 3], mancanti: [1] });
  await evento(p, "ritrovate", { trovate: 0, mancanti: 105 });
  for (const [width, height] of [[1440, 860], [720, 480]]) {
    await p.setViewportSize({ width, height });
    const avviso = await p.locator("#esito").boundingBox();
    const pannello = await p.locator("#pannello").boundingBox();
    assert.ok(avviso.x + avviso.width <= pannello.x + 0.5, `${width}: ${JSON.stringify({ avviso, pannello })}`);
    for (const nome of ["Ritrova cartella", "Chiudi"]) {
      const b = await p.locator("#esito").getByRole("button", { name: nome }).boundingBox();
      assert.ok(b.x >= avviso.x && b.x + b.width <= avviso.x + avviso.width, `${width} ${nome}`);
    }
  }
  await dalMenu(p, "Tutte le pareti");
  await evento(p, "pareteEsportata", { nome: "mare.parete", senzaMiniatura: 0 });
  const largo = (s) => p.locator(s).boundingBox().then((r) => r.width);
  assert.ok((await largo("#esito")) > (await largo(".content")) - 30, "nell'elenco è largo tutto, margini a parte");
});

test("cartella sbagliata: l'esito offre ancora «Ritrova cartella», solo lui", async () => {
  const p = await parete();
  await evento(p, "mancanti", { foto: [1, 2, 3], mancanti: [1, 2] });
  const riprova = p.locator("#esito").getByRole("button", { name: "Ritrova cartella" });
  await evento(p, "ritrovate", { trovate: 0, mancanti: 2 });
  await riprova.click();
  assert.equal((await chiamate(p, "ritrovaCartella")).length, 1);
  await evento(p, "pareteEsportata", { nome: "mare.parete", senzaMiniatura: 0 });
  assert.equal(await riprova.isVisible(), false, "un altro avviso");
  await evento(p, "ritrovate", { trovate: 1, mancanti: 1 });
  assert.equal(await riprova.isVisible(), true);
  await evento(p, "ritrovate", { trovate: 2, mancanti: 0 });
  assert.equal(await riprova.isVisible(), false, "tutte ritrovate");
});

// Il conto è della parete di cui si sono controllate le foto, che può non essere quella davanti.
test("esito di Ritrova su una parete senza mancanti: niente pulsante", async () => {
  const p = await parete();
  await evento(p, "ritrovate", { trovate: 0, mancanti: 2 });
  assert.equal(await p.locator("#esito-testo").textContent(), "Nessuna foto ritrovata. 2 foto non si trovano.");
  assert.equal(await p.locator("#esito").getByRole("button", { name: "Ritrova cartella" }).isVisible(), false);
});
