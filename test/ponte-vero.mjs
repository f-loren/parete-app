// Il VERO ui/js/ponte.js contro il motore in Go, senza pagina: `node test/ponte-vero.mjs <url>`. La
// lancia motore/ponte_test.go, con una cartella di foto finte già rilasciata (giro 1). Un nome di
// comando o di argomento diverso fra pagina e Go qui si vede.
import assert from "node:assert/strict";

const base = process.argv[2];
const vero = globalThis.fetch;
globalThis.fetch = (dove, opzioni) => vero(new URL(dove, base), opzioni);
globalThis.window = {};
const ponte = await import("../ui/js/ponte.js");

const usate = new Set();
const p = new Proxy(ponte, { get: (t, nome) => { usate.add(nome); return t[nome]; } });
/** Ripete finché non riesce: ciò che il motore fa per conto suo non ha una risposta da aspettare. */
async function finche(prova) {
  for (const fine = Date.now() + 5000; ; await new Promise((r) => setTimeout(r, 5))) {
    try {
      return await prova();
    } catch (e) {
      if (Date.now() > fine) throw e;
    }
  }
}

assert.deepEqual(await p.elenco(), []);
const parete = await p.nuova();
assert.equal(parete.nome, "Parete senza nome");
assert.equal(await p.rinomina(parete.id, "Mare"), null);
const copia = await p.duplica(parete.id);
assert.equal(copia.nome, "Mare (copia)");
assert.equal(await p.elimina(copia.id), null);
const dati = await p.apri(parete.id);
assert.deepEqual(dati, { versione: 2, stampe: [], riquadri: [] });
assert.equal(await p.salva(parete.id, dati), null);
await assert.rejects(p.apri(999), (e) => e === "La parete non c'è più.");

assert.equal(await p.cataloga(1), null);
const schede = await finche(async () => {
  const s = await p.foto([1, 2]);
  assert.equal(s.length, 2);
  return s;
});
assert.deepEqual(Object.keys(schede[0]), ["id", "w", "h", "nome", "chiave", "parole", "scatto"]);
assert.equal((await p.dettagli(1)).formato, "JPEG");
assert.equal(await p.verificaFoto([1, 2]), null);
assert.equal(await p.inVista([1, 2]), null);
const foto = await fetch(p.indirizzo(schede[0], "miniatura"));
assert.equal(foto.status, 200);
assert.equal(foto.headers.get("content-type"), "image/jpeg");
assert.match(Buffer.from(await foto.arrayBuffer()).toString("latin1"), /400 a$/);
assert.equal(await p.aggiungiFoto(), null);

assert.equal((await p.etichette()).length, 6);
assert.equal(await p.rinominaEtichetta(2, "tenere"), null);
assert.equal(await p.menuStato(["togli"], ["rosso"]), null);
assert.deepEqual(await p.scelte(), { modo: "jpeg", lato: 2048, provini: true, cartella: null });
assert.equal(await p.ricordaScelte({ modo: "identica", lato: 1600, provini: false }), null);
assert.equal(await p.scegliCartella(), null);
assert.deepEqual(await p.scelte(), { modo: "identica", lato: 1600, provini: false, cartella: "Serie" });
const serie = { nome: "Mare", modo: "jpeg", lato: 2048, togliGps: true, provini: true };
assert.equal(await p.esporta({ ...serie, foto: [1, 2] }), null);
await finche(() => p.mostraNelFinder());
// La seconda volta tutti i riquadri, con la forma che manda la pagina.
await finche(() => p.esporta({ ...serie, riquadri: [{ nome: "uno", foto: [2] }] }));

assert.equal(await p.ritrovaCartella(), null);
// Il finto salva e riapre lo stesso file: «Mare» c'è già, e si tiene in due.
assert.equal(await p.salva(parete.id, { ...dati, stampe: [{ id: 1, foto: 1 }] }), null);
assert.equal(await p.esportaParete(parete.id), null);
await assert.rejects(p.esportaParete(999), (e) => e === "La parete non c'è più.");
assert.equal(await p.importaParete(), null);
assert.equal(await p.importaConferma("tieni"), null);
assert.deepEqual((await p.elenco()).map((x) => x.nome).sort(), ["Mare", "Mare 2"]);
await assert.rejects(p.importaConferma("tieni"), (e) => e === "Non c'è niente da importare.");
assert.equal(await p.versione(), "0.2.6");
assert.deepEqual(await p.cercaVersione(), { versione: "0.2.7" });
// Per ultimo: da qui l'app chiede di uscire, e la risposta è il `salvaPerUscire` qui sotto.
assert.equal(await p.installaVersione(), null);
p.semafori(() => assert.fail("fuori da wails: la funzione resta muta"));
p.ascolta({ salvaPerUscire: async () => true });
await window.parete.salvaPerUscire();

assert.deepEqual(Object.keys(ponte).filter((nome) => !usate.has(nome)), [], "funzioni del ponte non provate");
