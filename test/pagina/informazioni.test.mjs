// La finestra «Informazioni» e tutti i suoi stati, con l'app finta.
import test from "node:test";
import assert from "node:assert/strict";
import { apri } from "./comune.mjs";

const foto = { id: 1, w: 6000, h: 4000, nome: "DSC_1001.jpg", chiave: "1-1-2" };
const stampa = { id: 1, foto: 1, x: 0, y: 420, w: 142, h: 98, angolo: 2 };
const riquadro = { id: 1, nome: "mare", colore: "blu", x: 0, y: 0, w: 540, misura: "medie", serie: [1] };

async function pagina(finto = {}) {
  const p = await apri({
    pareti: [{ id: 1, nome: "Liguria", modificata: Date.now(), foto: 1 }],
    dati: { 1: { versione: 2, stampe: [stampa], riquadri: [riquadro] } },
    foto: { 1: foto },
    ...finto,
  });
  await p.locator(".apri").first().waitFor();
  return p;
}
async function parete(finto) {
  const p = await pagina(finto);
  await p.locator(".apri").first().click();
  await p.locator(".stampa").first().waitFor({ state: "attached" });
  return p;
}
const comando = (p, nome) => p.evaluate((n) => window.parete.comando(n), nome);
const finestra = (p) => p.locator("#informazioni");
const stato = (p) => finestra(p).getByRole("status").textContent();
const attende = (p, testo) => p.waitForFunction((t) => document.querySelector("#informazioni [role=status]").textContent === t, testo, { timeout: 5000 });
const bottone = (p, nome) => finestra(p).getByRole("button", { name: nome });
const pulsanti = (p) => finestra(p).locator("button:visible").allTextContents();
const chiamate = (p, nome) => p.evaluate((n) => window.finto.chiamate.filter(([c]) => c === n).length, nome);
/** Trattiene un comando del ponte finto; `lascia` lo fa rispondere. */
const trattieni = (p, nome) => p.evaluate((n) => { window.finto.attese[n] = new Promise((ok) => { window.lascia = ok; }); }, nome);
const lascia = (p) => p.evaluate(() => window.lascia());

test("apre dal menu, cerca da sola e dice che non c'è niente di nuovo", async () => {
  const p = await pagina();
  await trattieni(p, "cercaVersione");
  await comando(p, "informazioni");
  assert.equal(await finestra(p).getByRole("heading").textContent(), "Parete");
  await attende(p, "Ricerca aggiornamenti in corso");
  await finestra(p).getByText("Versione 0.2.6").waitFor();
  assert.deepEqual(await pulsanti(p), ["Chiudi"]);
  await p.waitForFunction(() => window.finto.menu.spente.includes("informazioni"));
  await lascia(p);
  await attende(p, "Nessun aggiornamento disponibile");
  assert.deepEqual(await pulsanti(p), ["Chiudi"]);
  await bottone(p, "Chiudi").click();
  await finestra(p).waitFor({ state: "hidden" });
  await p.waitForFunction(() => !window.finto.menu.spente.includes("informazioni"));
  assert.equal(await chiamate(p, "installaVersione"), 0);
});

test("versione nuova: Installa, avanzamento, la finestra non si chiude, riavvio", async () => {
  const p = await parete({ nuovaVersione: "0.2.7" });
  await comando(p, "informazioni");
  await attende(p, "Versione 0.2.7 disponibile");
  assert.deepEqual(await pulsanti(p), ["Chiudi", "Installa"]);
  assert.equal(await chiamate(p, "installaVersione"), 0); // solo col pulsante
  await trattieni(p, "installaVersione");
  await bottone(p, "Installa").click();
  await attende(p, "Scaricamento in corso, 0%");
  await p.evaluate(() => window.parete.scaricamentoVersione(45));
  assert.equal(await stato(p), "Scaricamento in corso, 45%");
  assert.equal(await bottone(p, "Chiudi").isDisabled(), true);
  assert.deepEqual(await pulsanti(p), ["Chiudi"]);
  // Due volte: al secondo Esc Chromium chiude comunque, se la pagina non ferma il tasto.
  await p.keyboard.press("Escape");
  await p.keyboard.press("Escape");
  assert.equal(await finestra(p).getAttribute("open"), "");
  // Foto lasciate ora non entrano: l'app sta per uscire.
  await p.evaluate(() => window.parete.rilascio({ giro: 9, x: 10, y: 10 }));
  assert.equal(await chiamate(p, "cataloga"), 0);
  await lascia(p);
  await attende(p, "Riavvio in corso");
  await p.evaluate(() => window.parete.scaricamentoVersione(100)); // in ritardo: non conta
  assert.equal(await stato(p), "Riavvio in corso");
  await p.keyboard.press("Escape");
  assert.equal(await finestra(p).getAttribute("open"), "");
  // L'uscita che segue salva e passa.
  assert.equal(await p.evaluate(() => window.parete.salvaPerUscire()), true);
});

test("ricerca non riuscita: Riprova", async () => {
  const p = await pagina({ errori: { cercaVersione: "Ricerca non riuscita." } });
  await comando(p, "informazioni");
  await attende(p, "Ricerca non riuscita");
  assert.deepEqual(await pulsanti(p), ["Chiudi", "Riprova"]);
  await p.evaluate(() => { delete window.finto.errori.cercaVersione; window.finto.nuovaVersione = "0.2.7"; });
  await bottone(p, "Riprova").click();
  await attende(p, "Versione 0.2.7 disponibile");
});

test("installazione non riuscita: il motivo dell'app, poi Riprova", async () => {
  const p = await pagina({ nuovaVersione: "0.2.7", errori: { installaVersione: "Versione scaricata non valida." } });
  await comando(p, "informazioni");
  await bottone(p, "Installa").click();
  await attende(p, "Versione scaricata non valida");
  assert.deepEqual(await pulsanti(p), ["Chiudi", "Riprova"]);
  assert.equal(await bottone(p, "Chiudi").isDisabled(), false);
  await p.evaluate(() => { delete window.finto.errori.installaVersione; });
  await bottone(p, "Riprova").click();
  await attende(p, "Riavvio in corso");
});

test("non installa se non si salva, se entrano foto o se si sta esportando", async () => {
  const p = await parete({ nuovaVersione: "0.2.7", errori: { rinomina: "Il disco è pieno." } });
  const prova = async (testo) => {
    await comando(p, "informazioni");
    await bottone(p, "Installa").click();
    await attende(p, `Installazione non avviata: ${testo}`);
    assert.equal(await chiamate(p, "installaVersione"), 0);
    await bottone(p, "Chiudi").click();
  };
  await p.locator("#nome").fill("Sardegna");
  await p.locator("#nome").press("Enter");
  await prova("salvataggio non riuscito");
  await p.evaluate(() => { delete window.finto.errori.rinomina; });

  await p.evaluate(() => window.parete.rilascio({ giro: 1, x: null, y: null }));
  await prova("aggiunta di foto in corso");
  await p.evaluate(() => window.parete.entrate({ giro: 1, totale: 0, foto: [], fine: { saltati: 0, illeggibili: [], negate: [], errore: null } }));

  await comando(p, "esporta-tutti");
  await p.locator("#esporta").getByRole("button", { name: "Esporta", exact: true }).click();
  await p.locator("#esporta").getByRole("button", { name: "Nascondi" }).click();
  await prova("esportazione in corso");
});

test("uscita rifiutata: la finestra torna usabile", async () => {
  const p = await parete({ nuovaVersione: "0.2.7" });
  await comando(p, "informazioni");
  await bottone(p, "Installa").click();
  await attende(p, "Riavvio in corso");
  await p.evaluate(() => { window.finto.errori.rinomina = "Il disco è pieno."; });
  // Un nome che si stava scrivendo e non si salva: la pagina dice di restare.
  const risposta = await p.evaluate(() => { document.getElementById("nome").value = "Sardegna"; return window.parete.salvaPerUscire(); });
  assert.equal(risposta, false);
  await attende(p, "Installazione non avviata: salvataggio non riuscito");
  assert.equal(await bottone(p, "Chiudi").isDisabled(), false);
  assert.deepEqual(await pulsanti(p), ["Chiudi", "Riprova"]);
});

test("la versione entra solo come testo", async () => {
  const p = await pagina({ nuovaVersione: "<img src=x onerror=alert(1)>" });
  await comando(p, "informazioni");
  await attende(p, "Versione <img src=x onerror=alert(1)> disponibile");
  assert.equal(await finestra(p).locator("img").count(), 0);
});
