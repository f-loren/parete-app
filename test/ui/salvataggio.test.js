import test from "node:test";
import assert from "node:assert/strict";
import { salvataggio } from "../../ui/js/salvataggio.js";

const respiro = () => new Promise((ok) => setImmediate(ok));

function prepara(t) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const scritte = [];
  const esiti = [];
  const coda = salvataggio({ esito: (e) => esiti.push(e) });
  const scrivi = (valore) => async () => { scritte.push(valore); };
  const passa = async (ms) => { t.mock.timers.tick(ms); await respiro(); };
  return { coda, scritte, esiti, scrivi, passa };
}

test("scrive mezzo secondo dopo l'ultima modifica, e solo l'ultima", async (t) => {
  const { coda, scritte, scrivi, passa } = prepara(t);
  coda.cambiato("a", scrivi(1));
  await passa(400);
  coda.cambiato("a", scrivi(2));
  await passa(499);
  assert.deepEqual(scritte, []);
  await passa(1);
  assert.deepEqual(scritte, [2]);
});

test("salvaOra scrive subito, ogni chiave, nell'ordine chiesto", async (t) => {
  const { coda, scritte, scrivi } = prepara(t);
  coda.cambiato("parete 1", scrivi("uno"));
  coda.cambiato("parete 2", scrivi("due"));
  assert.equal(await coda.salvaOra(), true);
  assert.deepEqual(scritte, ["uno", "due"]);
});

test("una scrittura alla volta: quella nuova aspetta e non si perde", async (t) => {
  const { coda, scritte, scrivi } = prepara(t);
  let finisci;
  coda.cambiato("a", () => new Promise((ok) => { finisci = () => { scritte.push("vecchia"); ok(); }; }));
  const prima = coda.salvaOra();
  await respiro();
  coda.cambiato("a", scrivi("nuova"));
  const dopo = coda.salvaOra();
  await respiro();
  assert.deepEqual(scritte, [], "la seconda non parte finché la prima non ha finito");
  finisci();
  assert.equal(await prima, true);
  assert.equal(await dopo, true);
  assert.deepEqual(scritte, ["vecchia", "nuova"]);
});

test("una scrittura fallita resta, si vede, si ritenta e non ferma le altre", async (t) => {
  const { coda, scritte, esiti, scrivi, passa } = prepara(t);
  let rotto = true;
  coda.cambiato("a", async () => {
    if (rotto) throw "Il disco è pieno.";
    scritte.push("a");
  });
  coda.cambiato("b", scrivi("b"));
  assert.equal(await coda.salvaOra(), false);
  assert.deepEqual(scritte, ["b"]);
  assert.equal(esiti.at(-1), "Il disco è pieno.");
  assert.equal(await coda.salvaOra(), false, "è ancora in attesa");
  rotto = false;
  await passa(5000);
  assert.deepEqual(scritte, ["b", "a"]);
  assert.equal(esiti.at(-1), null);
});

test("scorda toglie ciò che aspetta", async (t) => {
  const { coda, scritte, scrivi } = prepara(t);
  coda.cambiato("a", scrivi(1));
  coda.scorda("a");
  assert.equal(await coda.salvaOra(), true);
  assert.deepEqual(scritte, []);
});
