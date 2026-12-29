// Le prove della pagina usano un ponte finto: qui si guarda che quello vero chiami coi nomi giusti (che
// siano quelli del motore in Go lo prova test/ponte-vero.mjs).
import test from "node:test";
import assert from "node:assert/strict";

globalThis.window = {};
const ponte = await import("../../ui/js/ponte.js");

test("comandi e argomenti: POST /comando/<nome> con gli argomenti in JSON", async () => {
  const chiamate = [];
  globalThis.fetch = async (dove, { method, body }) => {
    chiamate.push([method, dove, JSON.parse(body)]);
    return { ok: true, json: async () => null };
  };
  await ponte.elenco();
  await ponte.nuova();
  await ponte.rinomina(1, "mare");
  await ponte.duplica(1);
  await ponte.elimina(1);
  await ponte.apri(1);
  await ponte.salva(1, { versione: 1 });
  await ponte.foto([3, 4]);
  await ponte.inVista([3]);
  await ponte.cataloga(2);
  await ponte.aggiungiFoto();
  const serie = { nome: "mare", foto: [3, 3], modo: "jpeg", lato: 2048, togliGps: true, provini: false };
  await ponte.esporta(serie);
  await ponte.scegliCartella();
  await ponte.mostraNelFinder();
  await ponte.dettagli(3);
  await ponte.verificaFoto([3, 4]);
  await ponte.etichette();
  await ponte.rinominaEtichetta(2, "tenere");
  await ponte.menuStato(["togli"], ["rosso"]);
  await ponte.ritrovaCartella();
  await ponte.esportaParete(1);
  await ponte.importaParete();
  await ponte.importaConferma("tieni");
  await ponte.versione();
  await ponte.cercaVersione();
  await ponte.installaVersione();
  const entrate = () => {};
  ponte.ascolta({ salvaPerUscire: async () => false, mostraFotogrammi() {}, entrate });
  assert.equal(window.parete.entrate, entrate);
  await window.parete.salvaPerUscire();
  assert.deepEqual(chiamate, [
    ["elenco", {}],
    ["nuova", {}],
    ["rinomina", { id: 1, nome: "mare" }],
    ["duplica", { id: 1 }],
    ["elimina", { id: 1 }],
    ["apri", { id: 1 }],
    ["salva", { id: 1, json: '{"versione":1}' }],
    ["foto", { ids: [3, 4] }],
    ["in_vista", { ids: [3] }],
    ["cataloga", { giro: 2 }],
    ["aggiungi_foto", {}],
    ["esporta", serie],
    ["scegli_cartella", {}],
    ["mostra_nel_finder", {}],
    ["dettagli", { id: 3 }],
    ["verifica_foto", { ids: [3, 4] }],
    ["etichette", {}],
    ["rinomina_etichetta", { colore: 2, nome: "tenere" }],
    ["menu_stato", { spente: ["togli"], etichette: ["rosso"] }],
    ["ritrova_cartella", {}],
    ["esporta_parete", { id: 1 }],
    ["importa_parete", {}],
    ["importa_conferma", { scelta: "tieni" }],
    ["versione", {}],
    ["cerca_versione", {}],
    ["installa_versione", {}],
    ["uscita_pronta", { ok: false }],
  ].map(([comando, argomenti]) => ["POST", `/comando/${comando}`, argomenti]));
});

test("l'indirizzo di una copia: id, taglia e chiave", () => {
  assert.equal(ponte.indirizzo({ id: 7, chiave: "7-1700-42" }, "miniatura"), "/foto/7/miniatura?v=7-1700-42");
});

test("un errore respinge la promessa con la stringa; fuori da wails: i semafori restano muti", async () => {
  globalThis.fetch = async () => ({ ok: false, json: async () => "La parete non c'è più." });
  await assert.rejects(ponte.apri(9), (e) => e === "La parete non c'è più.");
  ponte.semafori(() => assert.fail("fuori da wails: non si sa dei semafori"));
});

test("i comandi partono in fila, anche dopo un errore; i dettagli non aspettano", async () => {
  const partite = [], rispondi = {};
  globalThis.fetch = (dove) => new Promise((ok) => {
    partite.push(dove.split("/").pop());
    rispondi[partite.at(-1)] = (bene) => ok({ ok: bene, json: async () => (bene ? null : "Il disco è pieno.") });
  });
  const giro = () => new Promise(setImmediate);
  const salvata = assert.rejects(ponte.salva(1, {}), (e) => e === "Il disco è pieno.");
  const letta = ponte.apri(1);
  const dettagli = ponte.dettagli(3);
  await giro();
  assert.deepEqual(partite.toSorted(), ["dettagli", "salva"]);
  rispondi.salva(false);
  await salvata;
  await giro();
  assert.equal(partite.at(-1), "apri");
  rispondi.apri(true);
  rispondi.dettagli(true);
  await Promise.all([letta, dettagli]);
});

test("dentro l'app: la barra sposta la finestra, i comandi no, e lo schermo intero toglie i semafori", () => {
  const ascolti = {}, messaggi = [], detti = [];
  globalThis.location = { protocol: "wails:" };
  const classi = new Map();
  globalThis.document = {
    addEventListener: (tipo, f) => { ascolti[tipo] = f; },
    documentElement: { classList: { toggle: (nome, si) => classi.set(nome, si) } },
  };
  window.webkit = { messageHandlers: { external: { postMessage: (m) => messaggi.push(m) } } };
  ponte.ascolta({ salvaPerUscire: async () => true });
  ponte.semafori((si) => detti.push(si));
  window.parete.schermoIntero(true);
  window.parete.schermoIntero(false);
  assert.deepEqual(detti, [true, false, true]);
  window.parete.senzaTrasparenza(true);
  assert.equal(classi.get("senza-trasparenza"), true);
  assert.deepEqual(messaggi.splice(0), ["wails:runtime:ready"]);

  const el = (tagName, attributi = {}) => ({ tagName, getAttribute: (n) => attributi[n] ?? null });
  const barra = el("HEADER", { "data-sposta": "" });
  const titolo = [el("H1"), barra], pulsante = [el("SPAN"), el("BUTTON"), barra];
  let fermati = 0;
  const topo = (tipo, percorso, altro = {}) => ascolti[tipo]({
    button: 0, buttons: 1, detail: 1, clientX: 5, clientY: 5, composedPath: () => percorso,
    preventDefault() { fermati++; }, stopImmediatePropagation() {}, ...altro,
  });

  topo("mousedown", titolo);
  assert.deepEqual(messaggi, [], "si sposta al primo movimento");
  topo("mousemove", titolo);
  topo("mousemove", titolo);
  assert.deepEqual(messaggi.splice(0), ["sposta"]);
  topo("mousedown", titolo, { detail: 2 });
  topo("mouseup", titolo, { detail: 2, buttons: 0 });
  assert.deepEqual(messaggi.splice(0), ["ingrandisci"]);
  assert.equal(fermati, 1);

  for (const percorso of [pulsante, [el("DIV", { tabindex: "0" }), barra], [el("DIV")]]) {
    topo("mousedown", percorso);
    topo("mousemove", percorso);
  }
  topo("mousedown", titolo, { button: 2 });
  topo("mousemove", titolo);
  topo("mousedown", titolo);
  topo("mouseup", titolo, { buttons: 0 });
  topo("mousemove", titolo);
  assert.deepEqual(messaggi, []);
  delete globalThis.location;
  delete globalThis.document;
});
