// Le pareti in WebKit (il motore di Safari, il più vicino alla finestra dell'app), con il ponte finto.
// In locale, dove WebKit può mancare: PARETE_BROWSER=chromium PARETE_BROWSER_PATH=/percorso/chromium
import test from "node:test";
import assert from "node:assert/strict";
import { apri as apriPagina, dalMenu } from "./comune.mjs";

const ora = Date.now();
const PARETI = [
  { id: 1, nome: "mare", modificata: ora - 120_000, foto: 3 },
  { id: 2, nome: "Notturni in città", modificata: ora - 86_400_000, foto: 12 },
];

const apri = (finto = { pareti: PARETI }) => apriPagina(finto);

const nomi = (p) => p.locator(".c-name").allTextContents();
const nel = (p) => p.evaluate(() => window.finto.pareti.map((q) => q.nome).sort());
const chiamate = (p, comando) => p.evaluate((c) => window.finto.chiamate.filter((x) => x[0] === c), comando);
const esci = (p) => p.evaluate(() => window.parete.salvaPerUscire());
const menu = async (p, nome, voce) => {
  await p.getByRole("button", { name: `Azioni per ${nome}` }).click();
  await p.getByRole("menuitem", { name: voce }).click();
};
const campo = (p) => p.getByRole("textbox", { name: "Nuovo nome della parete" });
const titolo = (p) => p.getByRole("textbox", { name: "Nome della parete", exact: true });

test("elenco vuoto, nuova parete col nome già scelto, e ritorno", async () => {
  const p = await apri({ pareti: [] });
  await p.getByRole("heading", { name: "Ancora nessuna parete" }).waitFor();
  await p.locator(".vuoto button").click();
  await p.getByRole("heading", { name: "Trascina qui le foto o una cartella" }).waitFor();
  await p.waitForFunction(() => document.activeElement?.id === "nome");
  const scelto = () => p.evaluate(() => {
    const c = document.activeElement;
    return c.value.slice(c.selectionStart, c.selectionEnd);
  });
  assert.equal(await scelto(), "Parete senza nome");
  await p.keyboard.type("mare");
  await p.keyboard.press("Enter");
  await p.getByRole("button", { name: "Cambia parete" }).click();
  assert.deepEqual(await p.locator("#menu-pareti .name").allTextContents(), ["mare"]);
  await p.getByRole("menuitem", { name: "Tutte le pareti" }).click();
  await p.locator(".c-name").waitFor();
  assert.deepEqual(await nomi(p), ["mare"]);
  assert.deepEqual(await nel(p), ["mare"]);
});

test("il nome in cima: Esc annulla, vuoto torna «senza nome», Tutte le pareti salva", async () => {
  const p = await apri();
  await p.locator(".apri").first().click();
  await titolo(p).fill("altro");
  await titolo(p).press("Escape");
  assert.equal(await titolo(p).inputValue(), "mare");
  assert.deepEqual(await chiamate(p, "rinomina"), []);
  await titolo(p).fill("   ");
  await titolo(p).press("Enter");
  assert.equal(await titolo(p).inputValue(), "Parete senza nome");
  await titolo(p).fill("scogli");
  await dalMenu(p, "Tutte le pareti"); // il nome che si sta scrivendo si salva prima di lasciare la parete
  await p.locator(".c-name").first().waitFor();
  assert.deepEqual(await nel(p), ["Notturni in città", "scogli"]);
});

test("rinomina sul posto: Invio conferma, Esc annulla, un clic altrove conferma, vuoto non vale", async () => {
  const p = await apri();
  await menu(p, "mare", "Rinomina");
  await campo(p).fill("  spiaggia ");
  await campo(p).press("Enter");
  assert.deepEqual(await nomi(p), ["spiaggia", "Notturni in città"]);
  assert.equal(await p.evaluate(() => document.activeElement.querySelector(".c-name")?.textContent), "spiaggia");

  await menu(p, "spiaggia", "Rinomina");
  await campo(p).fill("no");
  await campo(p).press("Escape");
  assert.deepEqual(await nomi(p), ["spiaggia", "Notturni in città"]);

  await menu(p, "spiaggia", "Rinomina");
  await campo(p).fill("   ");
  await campo(p).press("Enter");
  assert.deepEqual(await nomi(p), ["spiaggia", "Notturni in città"]);

  // Il clic altrove salva e arriva lo stesso a destinazione (qui il menu dell'altra parete).
  await menu(p, "Notturni in città", "Rinomina");
  await campo(p).fill("città");
  await p.getByRole("button", { name: "Azioni per spiaggia" }).click();
  await p.getByRole("menu").waitFor();
  assert.deepEqual(await nel(p), ["città", "spiaggia"]);
  await p.keyboard.press("Escape");
  await p.locator(".c-name").nth(1).waitFor(); // si ridisegna appena dopo il clic
  assert.deepEqual(await nomi(p), ["città", "spiaggia"], "la rinominata è la più recente");
});

test("uscendo mentre si scrive, il nome si salva: nell'elenco e in cima alla parete", async () => {
  const p = await apri();
  await menu(p, "mare", "Rinomina");
  await campo(p).fill("prova");
  assert.equal(await esci(p), true);
  assert.deepEqual(await nel(p), ["Notturni in città", "prova"]);
  assert.equal(await campo(p).count(), 0);

  await p.locator(".apri").first().click();
  await titolo(p).fill("prova due");
  assert.equal(await esci(p), true);
  assert.deepEqual(await nel(p), ["Notturni in città", "prova due"]);
  assert.equal((await chiamate(p, "rinomina")).length, 2);
});

test("la finestra che perde il fuoco non conferma e non chiude; uscendo si salva", async () => {
  const p = await apri();
  // Cambiando app il campo resta quello attivo, ma riceve lo stesso focusout e blur.
  await menu(p, "mare", "Rinomina");
  await campo(p).fill("prova");
  await campo(p).evaluate((c) => c.dispatchEvent(new FocusEvent("focusout", { bubbles: true })));
  assert.deepEqual(await chiamate(p, "rinomina"), []);
  assert.equal(await campo(p).inputValue(), "prova");
  assert.equal(await esci(p), true);
  assert.deepEqual(await nel(p), ["Notturni in città", "prova"]);

  await p.locator(".apri").first().click();
  await titolo(p).fill("scogli ");
  await titolo(p).evaluate((c) => c.dispatchEvent(new FocusEvent("blur")));
  assert.equal((await chiamate(p, "rinomina")).length, 1);
  assert.equal(await titolo(p).inputValue(), "scogli ");
  assert.equal(await esci(p), true);
  assert.deepEqual(await nel(p), ["Notturni in città", "scogli"]);
});

test("un nome non ancora salvato resta a video quando l'elenco si rilegge", async () => {
  const p = await apri({ pareti: PARETI, errori: { rinomina: "Il disco è pieno." } });
  await menu(p, "mare", "Rinomina");
  await campo(p).fill("prova");
  await campo(p).press("Enter");
  await menu(p, "Notturni in città", "Duplica");
  await p.getByText("Creata «Notturni in città (copia)»").waitFor();
  assert.deepEqual(await nomi(p), ["Notturni in città (copia)", "prova", "Notturni in città"]);
  // Riscrivere il nome di prima lo annulla davvero.
  await menu(p, "prova", "Rinomina");
  await campo(p).fill("mare");
  await campo(p).press("Enter");
  await p.evaluate(() => { window.finto.errori = {}; });
  assert.equal(await esci(p), true);
  assert.deepEqual(await nel(p), ["Notturni in città", "Notturni in città (copia)", "mare"]);
});

test("eliminazione non riuscita: il nome che aspettava si salva ancora", async () => {
  const p = await apri({ pareti: PARETI, errori: { rinomina: "Il disco è pieno.", elimina: "Il file è occupato." } });
  await menu(p, "mare", "Rinomina");
  await campo(p).fill("prova");
  await campo(p).press("Enter");
  await menu(p, "prova", "Elimina…");
  await p.getByRole("button", { name: "Elimina", exact: true }).click();
  await p.getByRole("alert").filter({ hasText: "occupato" }).waitFor();
  await p.evaluate(() => { window.finto.errori = {}; });
  assert.equal(await esci(p), true);
  assert.deepEqual(await nel(p), ["Notturni in città", "prova"]);
});

test("salvataggio fallito: si vede, la prima uscita si ferma, la seconda no", async () => {
  const p = await apri({ pareti: PARETI, errori: { rinomina: "Il disco è pieno." } });
  await menu(p, "mare", "Rinomina");
  await campo(p).fill("prova");
  await campo(p).press("Enter");
  await p.getByRole("alert").filter({ hasText: "Non salvato. Il disco è pieno." }).waitFor();
  assert.equal(await esci(p), false);
  await p.getByRole("alert").filter({ hasText: "Esci di nuovo per chiudere comunque." }).waitFor();
  assert.equal(await esci(p), true);
});

test("salvataggio fallito e poi riuscito: l'errore se ne va e l'uscita è normale", async () => {
  const p = await apri({ pareti: PARETI, errori: { rinomina: "Il disco è pieno." } });
  await menu(p, "mare", "Rinomina");
  await campo(p).fill("prova");
  assert.equal(await esci(p), false);
  await p.evaluate(() => { window.finto.errori = {}; });
  assert.equal(await esci(p), true);
  assert.equal(await p.getByRole("alert").count(), 0);
  assert.deepEqual(await nel(p), ["Notturni in città", "prova"]);
});

test("eliminata la parete che non si salvava, l'avviso se ne va", async () => {
  const p = await apri({ pareti: PARETI, errori: { rinomina: "Il disco è pieno." } });
  await menu(p, "mare", "Rinomina");
  await campo(p).fill("prova");
  await campo(p).press("Enter");
  await p.getByRole("alert").waitFor();
  await menu(p, "prova", "Elimina…");
  await p.getByRole("button", { name: "Elimina", exact: true }).click();
  await p.getByText("Eliminata «prova»").waitFor();
  assert.equal(await p.getByRole("alert").count(), 0);
  assert.equal(await esci(p), true);
});

test("una parete che non si apre: l'errore si vede e si resta nell'elenco", async () => {
  const p = await apri({ pareti: PARETI, errori: { apri: "La parete è rovinata e non si apre." } });
  await menu(p, "Notturni in città", "Rinomina");
  await campo(p).fill("notte");
  await p.getByRole("button", { name: /^mare/ }).first().click();
  await p.getByRole("alert").filter({ hasText: "rovinata" }).waitFor();
  await campo(p).waitFor({ state: "hidden" });
  assert.deepEqual(await nel(p), ["mare", "notte"]);
});

test("aperta una parete sana, l'avviso di quella rovinata se ne va", async () => {
  const p = await apri({ pareti: PARETI, errori: { apri: "La parete è rovinata e non si apre." } });
  await p.locator(".apri").first().click();
  await p.getByRole("alert").filter({ hasText: "rovinata" }).waitFor();
  await p.evaluate(() => { window.finto.errori = {}; });
  await p.locator(".apri").nth(1).click();
  await titolo(p).waitFor();
  assert.equal(await p.getByRole("alert").count(), 0);
});

test("aprendo da tastiera, dal menu o col clic il fuoco va alla parete", async () => {
  const p = await apri();
  const sullaParete = () => p.evaluate(() => document.activeElement.getAttribute("aria-label") === "Parete");
  await p.locator(".apri").first().focus();
  await p.keyboard.press("Enter");
  await titolo(p).waitFor();
  assert.equal(await sullaParete(), true);

  await dalMenu(p, "Tutte le pareti");
  // Tutto da tastiera: WebKit non dà il fuoco a un pulsante cliccato.
  await p.getByRole("button", { name: "Azioni per mare" }).focus();
  await p.keyboard.press("Enter");
  await p.getByRole("menu").waitFor();
  await p.keyboard.press("Enter"); // la prima voce è «Apri»
  await titolo(p).waitFor();
  assert.equal(await sullaParete(), true);

  await dalMenu(p, "Tutte le pareti");
  await p.evaluate(() => document.activeElement.blur());
  await p.locator(".apri").first().evaluate((b) => b.click()); // come un clic in WebKit: il fuoco resta sul body
  await titolo(p).waitFor();
  assert.equal(await sullaParete(), true);

  await dalMenu(p, /^Notturni in città, /); // le voci del menu spariscono: il fuoco passa alla parete
  await p.waitForFunction(() => document.getElementById("nome").value === "Notturni in città");
  assert.equal(await sullaParete(), true);
});

test("elimina chiede conferma: Annulla ed Esc tengono, Elimina toglie", async () => {
  const p = await apri();
  await menu(p, "mare", "Elimina…");
  const dialogo = p.getByRole("dialog", { name: "Eliminare «mare»?" });
  await dialogo.getByRole("button", { name: "Annulla" }).click();
  assert.equal((await nomi(p)).length, 2);
  await menu(p, "mare", "Elimina…");
  await p.keyboard.press("Escape");
  await dialogo.waitFor({ state: "hidden" });
  assert.equal((await nomi(p)).length, 2);
  assert.deepEqual(await chiamate(p, "elimina"), []);
  await menu(p, "mare", "Elimina…");
  await dialogo.getByRole("button", { name: "Elimina" }).click();
  await p.getByText("Eliminata «mare»").waitFor();
  assert.deepEqual(await nomi(p), ["Notturni in città"]);
});

test("duplica: la copia va in cima, col fuoco", async () => {
  const p = await apri();
  await menu(p, "Notturni in città", "Duplica");
  await p.getByText("Creata «Notturni in città (copia)»").waitFor();
  assert.deepEqual(await nomi(p), ["Notturni in città (copia)", "mare", "Notturni in città"]);
  assert.match(await p.evaluate(() => document.activeElement.textContent), /\(copia\)/);
});

test("cerca per nome, ⌘F, nessun risultato", async () => {
  const p = await apri();
  await p.keyboard.press("Control+Meta+f"); // Schermo intero, non la ricerca
  assert.notEqual(await p.evaluate(() => document.activeElement.id), "cerca");
  await p.keyboard.press("Meta+f");
  await p.keyboard.type("MA");
  assert.deepEqual(await nomi(p), ["mare"]);
  assert.equal(await p.locator("#conti").textContent(), "1 di 2 pareti");
  await p.getByRole("searchbox").fill("citta");
  assert.deepEqual(await nomi(p), ["Notturni in città"]);
  await p.getByRole("searchbox").fill("zzz");
  await p.getByRole("heading", { name: "Nessuna parete si chiama «zzz»" }).waitFor();
  await p.getByRole("button", { name: "Cancella la ricerca" }).click();
  assert.equal((await nomi(p)).length, 2);
});

test("menu: clic destro, frecce, Esc che torna a •••, clic fuori", async () => {
  const p = await apri();
  await p.locator(".apri").first().click({ button: "right" });
  const fuoco = () => p.evaluate(() => document.activeElement.textContent.trim());
  assert.equal(await fuoco(), "Apri");
  await p.keyboard.press("ArrowUp");
  assert.equal(await fuoco(), "Elimina…");
  await p.keyboard.press("ArrowDown");
  await p.keyboard.press("ArrowDown");
  assert.equal(await fuoco(), "Rinomina");
  await p.keyboard.press("Escape");
  assert.equal(await p.evaluate(() => document.activeElement.getAttribute("aria-label")), "Azioni per mare");
  await p.keyboard.press("Enter");
  await p.getByRole("menu").waitFor();
  await p.locator("#conti").click();
  assert.equal(await p.getByRole("menu").count(), 0);
});

test("database che non si apre: l'errore si vede e non si crea nulla", async () => {
  const p = await apri({ errori: { elenco: "Il file delle pareti è rovinato." } });
  await p.getByRole("heading", { name: "Le pareti non si aprono" }).waitFor();
  await p.getByText("Il file delle pareti è rovinato.").waitFor();
  assert.equal(await p.getByRole("button", { name: "Nuova parete" }).first().isDisabled(), true);
  assert.equal(await esci(p), true);
});

test("un nome è solo testo, mai HTML", async () => {
  const nome = '<img src=x onerror="window.colpito=1">';
  const p = await apri({ pareti: [{ id: 1, nome, modificata: ora, foto: 0 }] });
  assert.deepEqual(await nomi(p), [nome]);
  await menu(p, nome, "Elimina…");
  assert.equal(await p.locator("img").count(), 0);
});

test("Vista › Mostra fotogrammi accende il contatore", async () => {
  const p = await apri();
  await p.evaluate(() => window.parete.mostraFotogrammi(true));
  await p.locator("#fotogrammi").filter({ hasText: "fotogrammi/s" }).waitFor();
  await p.evaluate(() => window.parete.mostraFotogrammi(false));
  await p.locator("#fotogrammi").waitFor({ state: "hidden" });
});

test("un salvataggio che continua a fallire non riscrive lo stesso avviso", async () => {
  const p = await apri({ pareti: [{ id: 1, nome: "mare", modificata: Date.now(), foto: 0 }], errori: { rinomina: "Il disco è pieno." } });
  await p.locator(".apri").first().click();
  const rinomina = async (nome) => {
    await titolo(p).fill(nome);
    await titolo(p).press("Enter");
    await p.waitForFunction((n) => window.finto.chiamate.some((c) => c[0] === "rinomina" && c[2] === n), nome);
  };
  await rinomina("lago");
  await p.locator("#errore").waitFor();
  await p.evaluate(() => {
    window.scritte = 0;
    new MutationObserver(() => window.scritte++).observe(document.getElementById("errore-testo"), { childList: true });
  });
  await rinomina("fiume");
  assert.equal(await p.evaluate(() => window.scritte), 0);
});

// A schermo intero un Esc «non gestito» fa uscire l'app: la pagina deve annullarlo, e chiudere da sé.
test("Esc nelle finestre: annullato dalla pagina, chiude senza eliminare, importare o togliere la scelta", async () => {
  const stampa = { id: 1, foto: 1, x: 0, y: 90, w: 142, h: 98, angolo: 1 };
  const p = await apri({
    pareti: PARETI,
    dati: { 1: { versione: 2, stampe: [stampa], riquadri: [{ id: 1, nome: "scogli", colore: "blu", x: 0, y: 300, w: 540, misura: "medie", serie: [] }] } },
    foto: { 1: { id: 1, w: 6000, h: 4000, nome: "DSC_1.jpg", chiave: "1-1-2" } },
  });
  await p.evaluate(() => addEventListener("keydown", (e) => { if (e.key === "Escape") window.esc = e; }, true));
  const esc = async (dove) => {
    await p.keyboard.press("Escape");
    assert.equal(await p.evaluate(() => window.esc.defaultPrevented), true, dove);
    assert.equal(await p.locator("dialog[open]").count(), 0, dove);
  };
  const fuocoAlBody = () => p.evaluate(() => document.activeElement.blur()); // come WebKit dopo un clic
  const scelte = () => p.locator('.stampa[aria-pressed="true"]').count();

  await p.getByRole("button", { name: "Azioni per mare" }).click();
  await p.evaluate(() => document.activeElement.blur());
  await p.keyboard.press("Escape");
  assert.equal(await p.evaluate(() => window.esc.defaultPrevented), true, "menu della scheda");

  await menu(p, "mare", "Elimina…");
  await esc("conferma");
  assert.deepEqual(await chiamate(p, "elimina"), []);
  // Il fuoco torna con «close», che il browser manda un momento dopo la chiusura.
  await p.waitForFunction(() => document.activeElement.getAttribute("aria-label") === "Azioni per mare", null, { timeout: 5000 });

  await p.evaluate(() => window.parete.importaScelta({ nome: "mare" }));
  await esc("importa");
  await p.waitForFunction(() => window.finto.chiamate.some((c) => c[0] === "importaConferma"));
  assert.deepEqual(await chiamate(p, "importaConferma"), [["importaConferma", "annulla"]]);

  await p.locator(".apri").first().click();
  await titolo(p).press("Escape");
  assert.equal(await p.evaluate(() => window.esc.defaultPrevented), true, "nome in cima");

  await p.locator(".stampa").click();
  const prima = await scelte();
  assert.ok(prima > 0);
  await p.getByRole("button", { name: "Sposta in riquadro…" }).click();
  await fuocoAlBody();
  await esc("sposta");
  assert.equal(await scelte(), prima, "la scelta resta");

  await p.keyboard.press("Meta+Shift+e");
  assert.equal(await p.locator("#esporta[open]").count(), 0); // riquadro vuoto: niente da esportare
  await p.locator(".stampa").focus();
  await p.keyboard.press(" ");
  await p.locator("#foto-grande[open]").waitFor();
  await fuocoAlBody();
  await esc("foto grande col fuoco al body");
});

test("Esc tenuto: le ripetizioni sono annullate e non tolgono la scelta", async () => {
  const p = await apri({
    pareti: PARETI,
    dati: { 1: { versione: 2, stampe: [{ id: 1, foto: 1, x: 0, y: 90, w: 142, h: 98, angolo: 1 }], riquadri: [] } },
    foto: { 1: { id: 1, w: 6000, h: 4000, nome: "DSC_1.jpg", chiave: "1-1-2" } },
  });
  await p.locator(".apri").first().click();
  await p.locator(".stampa").click();
  await p.keyboard.press(" ");
  await p.locator("#foto-grande[open]").waitFor();
  await p.evaluate(() => {
    document.activeElement.blur();
    window.esc = [];
    addEventListener("keydown", (e) => window.esc.push(e), true);
  });
  for (let i = 0; i < 3; i++) await p.keyboard.down("Escape");
  await p.keyboard.up("Escape");
  assert.deepEqual(await p.evaluate(() => window.esc.map((e) => [e.repeat, e.defaultPrevented])), [[false, true], [true, true], [true, true]]);
  assert.equal(await p.locator("dialog[open]").count(), 0);
  assert.equal(await p.locator('.stampa[aria-pressed="true"]').count(), 1);
});
