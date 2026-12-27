// Il ponte delle prove: le stesse funzioni di ui/js/ponte.js, con le pareti in memoria al posto dell'app.
// Il servitore finto lo dà alla pagina come js/ponte.js. La prova può preparare `window.finto` prima.
const finto = (window.finto ??= {});
finto.pareti ??= []; // {id, nome, modificata, foto}
finto.dati ??= {}; // id della parete → il suo JSON
finto.foto ??= {}; // id della foto → {id, w, h, nome, chiave}
finto.dettagli ??= {}; // id della foto → ciò che l'app sa del file
finto.errori ??= {}; // comando → messaggio d'errore
finto.attese = {}; // comando → promessa che lo trattiene
finto.chiamate = [];
let prossimo = Math.max(0, ...finto.pareti.map((p) => p.id)) + 1;

async function fai(comando, argomenti, lavoro) {
  finto.chiamate.push([comando, ...argomenti]);
  await finto.attese[comando];
  if (finto.errori[comando]) throw finto.errori[comando];
  return lavoro();
}
const trova = (id) => {
  const p = finto.pareti.find((q) => q.id === id);
  if (!p) throw "La parete non c'è più.";
  return p;
};
const aggiungi = (nome, foto) => {
  const p = { id: prossimo++, nome, modificata: Date.now(), foto };
  finto.pareti.push(p);
  return { ...p };
};

// Come l'app: con l'elenco arrivano le stampe di ogni parete, per le miniature.
const mini = (id) => (finto.dati[id]?.stampe ?? []).map(({ id, foto, x, y, w, h, angolo }) =>
  ({ id, foto, x, y, w, h, angolo, chiave: finto.foto[foto]?.chiave ?? null }));
export const elenco = () => fai("elenco", [], () => finto.pareti.map((p) =>
  ({ ...p, stampe: mini(p.id), riquadri: structuredClone(finto.dati[p.id]?.riquadri ?? []) })));
export const nuova = () => fai("nuova", [], () => aggiungi("Parete senza nome", 0));
export const rinomina = (id, nome) =>
  fai("rinomina", [id, nome], () => { Object.assign(trova(id), { nome, modificata: Date.now() }); });
export const duplica = (id) => fai("duplica", [id], () => aggiungi(`${trova(id).nome} (copia)`, trova(id).foto));
export const elimina = (id) =>
  fai("elimina", [id], () => { finto.pareti.splice(finto.pareti.indexOf(trova(id)), 1); });
export const apri = (id) =>
  fai("apri", [id], () =>
    structuredClone(finto.dati[id] ?? { versione: 1, stampe: Array(trova(id).foto).fill({}), riquadri: [] }));
export const salva = (id, parete) =>
  fai("salva", [id, structuredClone(parete)], () => {
    finto.dati[id] = structuredClone(parete);
    Object.assign(trova(id), { foto: parete.stampe.length, modificata: Date.now() });
  });
export const foto = (ids) => fai("foto", [ids], () => ids.map((id) => finto.foto[id]).filter(Boolean));
export const dettagli = (id) => fai("dettagli", [id], () => finto.dettagli[id] ?? null);
export const verificaFoto = (ids) => fai("verificaFoto", [ids], () => {});
export const inVista = (ids) => fai("inVista", [ids], () => {});
export const cataloga = (giro) => fai("cataloga", [giro], () => {});
export const aggiungiFoto = () => fai("aggiungiFoto", [], () => {});
// Gli eventi (`cartellaScelta`, `esportata`…) li manda la prova chiamando `window.parete`.
export const esporta = (serie) => fai("esporta", [structuredClone(serie)], () => {});
export const scegliCartella = () => fai("scegliCartella", [], () => {});
// Come il database: ciò che si ricorda torna a chi ricarica la pagina con lo stesso `finto.scelte`.
finto.scelte ??= { modo: "jpeg", lato: 2048, provini: true, cartella: null };
export const scelte = () => fai("scelte", [], () => ({ ...finto.scelte }));
export const ricordaScelte = (s) => fai("ricordaScelte", [{ ...s }], () => { Object.assign(finto.scelte, s); });
export const mostraNelFinder = () => fai("mostraNelFinder", [], () => {});
export const indirizzo = (f, taglia) => `/foto/${f.id}/${taglia}?v=${encodeURIComponent(f.chiave)}`;

// Gli eventi (`mancanti`, `importata`…) li manda la prova chiamando `window.parete`.
finto.etichette ??= ["rosso", "arancione", "giallo", "verde", "blu", "viola"].map((nome, i) => ({ colore: i + 1, nome }));
export const etichette = () => fai("etichette", [], () => structuredClone(finto.etichette));
export const rinominaEtichetta = (colore, nome) =>
  fai("rinominaEtichetta", [colore, nome], () => { finto.etichette[colore - 1].nome = nome; });
// Non fra le `chiamate`: arriva a ogni cambio di scelta.
export const menuStato = async (spente, etichette) => { finto.menu = { spente, etichette }; finto.menuVolte = (finto.menuVolte ?? 0) + 1; };
export const ritrovaCartella = () => fai("ritrovaCartella", [], () => {});
export const esportaParete = (id) => fai("esportaParete", [id], () => {});
export const importaParete = () => fai("importaParete", [], () => {});
export const importaConferma = (scelta) => fai("importaConferma", [scelta], () => {});

// La prova mette `finto.nuovaVersione`; l'avanzamento lo manda chiamando `window.parete`.
export const versione = () => fai("versione", [], () => "0.2.6");
export const cercaVersione = () =>
  fai("cercaVersione", [], () => (finto.nuovaVersione ? { versione: finto.nuovaVersione } : null));
export const installaVersione = () => fai("installaVersione", [], () => {});

// La prova fa «l'app Mac» chiamando `finto.semafori(true|false)`.
export const semafori = (dico) => { finto.semafori = dico; };

export function ascolta(funzioni) {
  window.parete = funzioni;
}
