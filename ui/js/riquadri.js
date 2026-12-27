// I riquadri: dove si vede ogni cosa e cosa cambia nei dati (SPEC §5, §9). Nessun DOM: si prova con
// `node --test`. La `serie` di un riquadro è l'unica verità su chi c'è dentro e con che numero; una
// stampa in serie tiene in x, y, w, h, angolo i valori di fuori.
import {
  LARGHEZZA_MIN, MISURE, POSTO, VIA, altezza, colonne, lettura, ordina, posto, riordina, spingi, sposta, toccano, xyPosto,
} from "./ordine.js";
import { CORNICE, disegnabile, duplicate, ultimoId, valida } from "./stampe.js";

export const COLORI = [
  ["blu", "Blu"], ["ambra", "Ambra"], ["verde", "Verde"], ["rosso", "Rosso"],
  ["viola", "Viola"], ["turchese", "Turchese"], ["rosa", "Rosa"], ["grafite", "Grafite"],
].map(([chiave, nome]) => ({ chiave, nome }));
export const NOMI_MISURA = { piccole: "Piccole", medie: "Medie", grandi: "Grandi" };

const NOME_MAX = 120;
const cento = (v) => Math.round(v * 100) / 100 + 0;
const lista = (v) => (Array.isArray(v) ? v : []);

/** La cornice della stampa `s` nel posto di un riquadro: foto intera, proporzioni sue (decisione 37). */
export function inMisura(s, misura) {
  const fw = s.w - 2 * CORNICE, fh = s.h - 2 * CORNICE;
  const [w, h] = fw > 0 && fh > 0 ? [fw, fh] : [3, 2];
  const k = Math.min((POSTO.w * MISURE[misura] - 2 * CORNICE) / w, (POSTO.h * MISURE[misura] - 2 * CORNICE) / h);
  return { w: cento(w * k + 2 * CORNICE), h: cento(h * k + 2 * CORNICE) };
}

/** La stampa `s` al posto `i` del riquadro `q` già formato (con `col`). */
export function inPosto(s, q, i) {
  const { w, h } = inMisura(s, q.misura);
  const p = xyPosto(i, q.col, q.misura);
  const m = MISURE[q.misura];
  return { x: cento(q.x + p.x + (POSTO.w * m - w) / 2), y: cento(q.y + p.y + (POSTO.h * m - h) / 2), w, h };
}

/** Un riquadro com'è disegnato, con la serie `serie`; ciò che è rovinato prende il valore di partenza. */
export function forma(q, serie) {
  const misura = Object.hasOwn(MISURE, q.misura) ? q.misura : "medie";
  const w = Math.max(LARGHEZZA_MIN, q.w);
  const col = colonne(w, misura);
  return {
    id: q.id,
    nome: typeof q.nome === "string" && q.nome.trim() ? q.nome : "Serie",
    colore: COLORI.some((c) => c.chiave === q.colore) ? q.colore : COLORI[0].chiave,
    misura, x: q.x, y: q.y, w, col, serie,
    // `h` è l'altezza scelta con la maniglia: il contenuto non ne esce mai.
    h: Math.max(altezza(serie.length, col, misura), Number.isFinite(q.h) ? q.h : 0),
  };
}

/**
 * Tutto ciò che si vede: le `stampe` (quelle in serie con x, y, w, h del posto, dritte, con
 * `riquadro` e `posto`; le sparse così come sono) e i `riquadri` con altezza e colonne. Tela,
 * miniatura, foto grande e Tab partono da qui. Un id che non c'è o ripetuto si ignora: la prima
 * serie vince, e i dati non si toccano.
 */
export function disposte(dati) {
  const stampe = lista(dati?.stampe).filter((s) => s && disegnabile(s));
  const perId = new Map(stampe.filter(valida).map((s) => [s.id, s]));
  const prese = new Set(), visti = new Set(), dentro = new Map();
  const riquadri = [];
  for (const q of lista(dati?.riquadri)) {
    if (!q || !Number.isInteger(q.id) || visti.has(q.id) || ![q.x, q.y, q.w].every(Number.isFinite)) continue;
    visti.add(q.id);
    const serie = lista(q.serie).filter((id) => perId.has(id) && !prese.has(id) && prese.add(id));
    const r = forma(q, serie);
    riquadri.push(r);
    serie.forEach((id, i) => {
      const s = perId.get(id);
      dentro.set(s, { ...s, ...inPosto(s, r, i), angolo: 0, riquadro: r.id, posto: i });
    });
  }
  return { stampe: stampe.map((s) => dentro.get(s) ?? s), riquadri };
}

/** I riquadri in ordine di lettura, contando il bordo alto: uno di tre righe non passa dopo il vicino. */
const inLettura = (riquadri) =>
  ordina(riquadri.map((q) => ({ q, cx: q.x + q.w / 2, cy: q.y, h: POSTO.h, n: q.id }))).map((p) => p.q);

/**
 * L'ordine di Tab: i riquadri in ordine di lettura, di ognuno la serie, poi le sparse. Ogni voce è
 * {stampa} o {riquadro} (la maniglia, dopo le sue stampe).
 */
export function ordineTab({ stampe, riquadri }) {
  const perId = new Map(stampe.filter(valida).map((s) => [s.id, s]));
  return [
    ...inLettura(riquadri).flatMap((q) => [...q.serie.map((id) => ({ stampa: perId.get(id) })), { riquadro: q }]),
    ...lettura(stampe.filter((s) => valida(s) && s.riquadro === undefined)).map((stampa) => ({ stampa })),
  ];
}

/** Le stampe di tutta la parete: i riquadri in ordine di lettura, di ognuno la serie, poi le sparse. */
export const inParete = (disposta) => ordineTab(disposta).flatMap((v) => (v.stampa ? [v.stampa] : []));

/** Le stampe fra cui girano le frecce della foto grande: la serie della stampa, o le sparse. */
export function vicine(disposta, id) {
  const riquadro = disposta.stampe.find((s) => s.id === id)?.riquadro;
  return inParete(disposta).filter((s) => s.riquadro === riquadro);
}

/** Il nome del riquadro in file e cartella: la regola di `nomePulito` in motore/esporta.go. */
export function nomePulito(nome) {
  let pulito = nome.normalize("NFC").replace(/[/:]|(?!\p{White_Space})\p{Cc}/gu, "")
    .split(/\p{White_Space}+/u).filter(Boolean).join("-").toLowerCase().replace(/^\.+/, "");
  while (new TextEncoder().encode(pulito).length > 200) pulito = [...pulito].slice(0, -1).join("");
  return pulito || "serie";
}

/** Le cartelle di «Esporta tutti», nell'ordine dei riquadri: due nomi uguali una volta puliti
 * escono come `mare` e `mare 2` (motore/esporta.go). */
export function cartelle(nomi) {
  const prese = new Set();
  return nomi.map((nome) => {
    const stem = nomePulito(nome);
    let cartella = stem;
    for (let n = 2; prese.has(cartella); n++) cartella = `${stem} ${n}`;
    prese.add(cartella);
    return cartella;
  });
}

/** Il nome con cui la stampa esce; senza `file` è il JPEG, altrimenti la copia identica. */
export function nomeUscita(nomeRiquadro, i, totale, file) {
  const stem = nomePulito(nomeRiquadro);
  const cifre = totale <= 99 ? 2 : totale <= 999 ? 3 : 4;
  return `${stem}-${String(i + 1).padStart(cifre, "0")}.${/\.([^.]+)$/.exec(file ?? "")?.[1] ?? "jpg"}`;
}

// ---------- cosa cambia nei dati ----------

const riquadro = (dati, id) => dati.riquadri.find((q) => q?.id === id);
const formato = (dati, id) => disposte(dati).riquadri.find((q) => q.id === id);

function togliDalleSerie(dati, ids) {
  for (const q of dati.riquadri) if (Array.isArray(q?.serie)) q.serie = q.serie.filter((id) => !ids.has(id));
}

/** Due riquadri della stessa parete non hanno lo stesso nome: il secondo diventa «mare 2». */
export function nomeUnico(dati, nome, escluso) {
  const presi = new Set(lista(dati.riquadri).filter((q) => q && q.id !== escluso).map((q) => String(q.nome).toLocaleLowerCase("it")));
  let candidato = nome;
  for (let n = 2; presi.has(candidato.toLocaleLowerCase("it")); n++) candidato = `${nome} ${n}`;
  return candidato;
}

/** Vero se cambia qualcosa; un nome vuoto non vale. */
export function rinomina(dati, id, testo) {
  const q = riquadro(dati, id);
  const nome = testo.replace(/\p{Cc}/gu, " ").trim().slice(0, NOME_MAX).trim();
  if (!q || !nome || nome === q.nome) return false;
  q.nome = nomeUnico(dati, nome, id);
  return true;
}

export function colora(dati, id, colore) {
  const q = riquadro(dati, id);
  if (q) q.colore = colore;
}

export function misura(dati, id, nuova) {
  const q = riquadro(dati, id);
  if (q) q.misura = nuova;
}

export const sovrapposto = (r, altri) => altri.some((o) => toccano(r, o));

/**
 * Dove va il rettangolo {x, y, w, h} per non stare sopra gli `altri`: dov'è se è libero, altrimenti
 * nel posto libero più vicino fra quelli a 20 punti da uno di loro.
 */
export function accanto(r, altri) {
  const sopra = (x, y) => sovrapposto({ ...r, x, y }, altri);
  if (!sopra(r.x, r.y)) return { x: r.x, y: r.y };
  const xs = new Set([r.x, ...altri.flatMap((o) => [o.x - r.w - VIA, o.x + o.w + VIA])]);
  const ys = new Set([r.y, ...altri.flatMap((o) => [o.y - r.h - VIA, o.y + o.h + VIA])]);
  let meglio = null, distanza = Infinity;
  for (const x of xs) {
    if (Math.abs(x - r.x) >= distanza) continue;
    // Contro questa colonna di posti contano solo quelli che la attraversano.
    const striscia = altri.filter((o) => x < o.x + o.w && o.x < x + r.w);
    for (const y of ys) {
      const d = Math.hypot(x - r.x, y - r.y);
      if (d < distanza && !sovrapposto({ ...r, x, y }, striscia)) [meglio, distanza] = [{ x: cento(x), y: cento(y) }, d];
    }
  }
  return meglio; // a destra di quello più a destra è sempre libero
}

/**
 * Un riquadro nuovo, col bordo alto a sinistra in (x, y): nome e colore liberi. Le sparse col centro
 * nel rettangolo disegnato (alto `h`) ci entrano, in ordine di lettura (35). Rende il suo id.
 */
export function nuovoRiquadro(dati, { x, y, w, h = 0 }) {
  const { stampe, riquadri: presenti } = disposte(dati);
  const larga = cento(Math.max(LARGHEZZA_MIN, w));
  const dentro = (s) => s.x + s.w / 2 >= x && s.x + s.w / 2 <= x + larga && s.y + s.h / 2 >= y && s.y + s.h / 2 <= y + h;
  const serie = lettura(stampe.filter((s) => valida(s) && s.riquadro === undefined && dentro(s))).map((s) => s.id);
  const id = dati.riquadri.reduce((m, q) => Math.max(m, Number.isInteger(q?.id) ? q.id : 0), 0) + 1;
  let n = 1;
  while (nomeUnico(dati, `Serie ${n}`) !== `Serie ${n}`) n++;
  const colore = COLORI.find((c) => !presenti.some((q) => q.colore === c.chiave))?.chiave ?? COLORI[(id - 1) % COLORI.length].chiave;
  const contenuto = cento(altezza(serie.length, colonne(larga, "medie"), "medie"));
  const alta = Math.max(contenuto, cento(h));
  const dove = accanto({ x: cento(x), y: cento(y), w: larga, h: alta }, presenti);
  togliDalleSerie(dati, new Set(serie)); // un id rimasto in una serie rovinata
  dati.riquadri.push({ id, nome: `Serie ${n}`, colore, ...dove, w: larga, ...(alta > contenuto && { h: alta }), misura: "medie", serie });
  return id;
}

/** Via il riquadro: le sue stampe restano dove si vedono, sparse, con la misura di fuori. */
export function eliminaRiquadro(dati, id) {
  const { stampe } = disposte(dati);
  for (const vista of stampe.filter((s) => s.riquadro === id)) {
    const s = dati.stampe.find((q) => q.id === vista.id);
    Object.assign(s, { x: cento(vista.x + (vista.w - s.w) / 2), y: cento(vista.y + (vista.h - s.h) / 2) });
  }
  dati.riquadri = dati.riquadri.filter((q) => q?.id !== id);
}

/** ⌫ sulle stampe: via dalla parete e dalle serie. */
export function togliStampe(dati, ids) {
  dati.stampe = dati.stampe.filter((s) => !ids.has(s.id));
  togliDalleSerie(dati, ids);
}

/**
 * ⌘D: le copie sono sparse, subito a destra del riquadro o (le sparse) delle stampe. Le aggiunge
 * in cima e ne rende gli id.
 */
export function duplica(dati, ids, caso = Math.random) {
  const { stampe, riquadri } = disposte(dati);
  const gruppi = new Map(); // riquadro (o undefined) → stampe con la misura di fuori, dove si vedono
  for (const vista of stampe.filter((s) => ids.has(s.id))) {
    const s = dati.stampe.find((q) => q.id === vista.id);
    const qui = vista.riquadro === undefined ? s : { ...s, x: cento(vista.x + (vista.w - s.w) / 2), y: cento(vista.y + (vista.h - s.h) / 2) };
    gruppi.set(vista.riquadro, [...(gruppi.get(vista.riquadro) ?? []), qui]);
  }
  const copie = [...gruppi].flatMap(([idRiquadro, gruppo]) => {
    const nuove = duplicate(gruppo, ids, caso);
    const q = riquadri.find((r) => r.id === idRiquadro);
    if (q) {
      const sporge = q.x + q.w - Math.max(...gruppo.map((s) => s.x + s.w));
      for (const c of nuove) c.x = cento(c.x + sporge);
    }
    return nuove;
  });
  let id = ultimoId(dati.stampe, dati.riquadri);
  for (const c of copie) c.id = ++id;
  dati.stampe.push(...copie);
  return copie.map((c) => c.id);
}

/**
 * Il riquadro in cui sta entrando ciò che si trascina, col posto, o null. Lo decide il centro
 * della stampa presa, alla misura che avrebbe lì; il posto lo decide il puntatore. `presa` è
 * {s: la stampa, fx, fy: dove la si è presa, da 0 a 1}. Un riquadro pieno arriva fino alla riga
 * che si aprirebbe, altrimenti in fondo alla serie non si potrebbe mai entrare.
 */
export function destinazione(riquadri, ids, presa, punto) {
  // Prima i riquadri come si vedono: la riga in più di uno pieno non passa davanti a quello sotto.
  for (const oltre of [false, true]) {
    for (let i = riquadri.length - 1; i >= 0; i--) {
      const q = riquadri[i];
      const { w, h } = inMisura(presa.s, q.misura);
      const cx = punto.x + (0.5 - presa.fx) * w, cy = punto.y + (0.5 - presa.fy) * h;
      const resto = q.serie.filter((id) => !ids.has(id));
      const alto = oltre ? altezza(Math.max(q.serie.length, resto.length + 1), q.col, q.misura) : q.h;
      if (cx >= q.x && cx <= q.x + q.w && cy >= q.y && cy <= q.y + alto) {
        return { id: q.id, posto: posto(punto.x - q.x, punto.y - q.y, q.col, q.misura, resto.length) };
      }
    }
  }
  return null;
}

/** Le trascinate nell'ordine in cui prendono i posti: prima quelle in serie, per numero. */
export function inOrdine(dati, ids) {
  const d = disposte(dati);
  return ordineTab(d).flatMap((v) => (v.stampa && ids.has(v.stampa.id) ? [v.stampa.id] : []));
}

/** Le stampe `ids`, in quest'ordine, al posto `i` del riquadro `id`. Falso se il riquadro non c'è. */
export function inserisci(dati, id, ids, i) {
  const q = formato(dati, id);
  if (!q) return false;
  togliDalleSerie(dati, new Set(ids));
  riquadro(dati, id).serie = sposta(q.serie, ids, i);
  return true;
}

/**
 * «Sposta in riquadro…» (SPEC §10): le `ids`, nell'ordine in cui sono, in fondo alla serie di `dest`;
 * con `dest` null fuori, in un posto libero vicino al riquadro. Chi è già lì resta. Rende quante.
 */
export function spostaIn(dati, ids, dest) {
  const { stampe, riquadri } = disposte(dati);
  const dentro = new Map(stampe.map((s) => [s.id, s.riquadro]));
  const mosse = inOrdine(dati, ids).filter((id) => dentro.get(id) !== (dest ?? undefined));
  if (!mosse.length) return 0;
  if (dest !== null) return inserisci(dati, dest, mosse, Infinity) ? mosse.length : 0;
  const origine = riquadri.find((q) => q.id === dentro.get(mosse[0]));
  togliDalleSerie(dati, new Set(mosse));
  const gruppo = mosse.map((id) => dati.stampe.find((s) => s.id === id));
  const col = Math.min(origine.col, gruppo.length), righe = Math.ceil(gruppo.length / col);
  const w = Math.max(...gruppo.map((s) => s.w)), h = Math.max(...gruppo.map((s) => s.h));
  const dopo = disposte(dati);
  const ostacoli = [...dopo.riquadri, ...dopo.stampe.filter((s) => valida(s) && s.riquadro === undefined && !mosse.includes(s.id))];
  const p = accanto({ x: origine.x + origine.w + VIA, y: origine.y, w: col * (w + VIA) - VIA, h: righe * (h + VIA) - VIA }, ostacoli);
  gruppo.forEach((s, i) => Object.assign(s, {
    x: cento(p.x + (i % col) * (w + VIA) + (w - s.w) / 2),
    y: cento(p.y + Math.floor(i / col) * (h + VIA) + (h - s.h) / 2),
  }));
  dati.stampe = [...dati.stampe.filter((s) => !mosse.includes(s.id)), ...gruppo]; // in cima alle altre
  return mosse.length;
}

/** La parete com'è mentre le `ids` sono in mano: via dalle serie e, con `dest` {id, posto}, dentro lì. */
export function provvisoria(dati, ids, dest) {
  const copia = { stampe: dati.stampe, riquadri: dati.riquadri.map((q) => q && { ...q }) };
  if (!(dest && inserisci(copia, dest.id, inOrdine(dati, ids), dest.posto))) togliDalleSerie(copia, ids);
  return copia;
}

/**
 * Lasciate le stampe `ids`: in `dest` {id, posto} entrano nella serie; con `dest` null escono, vanno
 * dove dice `posizioni` (id → {x, y}) e in cima alle altre, nell'ordine che avevano.
 */
export function rilascia(dati, ids, dest, posizioni) {
  if (dest && inserisci(dati, dest.id, inOrdine(dati, ids), dest.posto)) return;
  togliDalleSerie(dati, ids);
  const mosse = dati.stampe.filter((s) => ids.has(s.id));
  for (const s of mosse) {
    const p = posizioni.get(s.id);
    if (p) Object.assign(s, { x: cento(p.x), y: cento(p.y) });
  }
  dati.stampe = [...dati.stampe.filter((s) => !ids.has(s.id)), ...mosse];
}

/** Il riquadro lasciato spostato di (dx, dy): sopra un altro si ferma accanto. Le serie vanno con lui. */
export function spostaRiquadro(dati, id, dx, dy) {
  const { riquadri } = disposte(dati);
  const q = riquadri.find((r) => r.id === id);
  if (q) Object.assign(riquadro(dati, id), accanto({ ...q, x: cento(q.x + dx), y: cento(q.y + dy) }, riquadri.filter((r) => r !== q)));
}

/**
 * Spazio intorno (38): il riquadro che rispetto a `prima` (i riquadri disposti prima della modifica)
 * è cresciuto, è stato spostato o è nuovo spinge gli altri riquadri e le sparse. Stringendosi non
 * muove nessuno.
 * shortcut: mentre si tira la maniglia tela.js la chiama anche sulle copie dell'anteprima; spostando
 * un riquadro o le stampe gli altri si scansano solo al rilascio. Se disturba, va chiamata anche lì.
 */
export function faiSpazio(prima, dati) {
  const era = new Map(prima.map((q) => [q.id, q]));
  const fermo = (q, p) => p && q.x === p.x && q.y === p.y && q.w <= p.w && q.h <= p.h;
  for (const { id } of disposte(dati).riquadri.filter((q) => !fermo(q, era.get(q.id)))) {
    const { stampe, riquadri } = disposte(dati);
    const fonte = riquadri.find((q) => q.id === id);
    const vicini = riquadri.filter((q) => q !== fonte);
    const altri = [...vicini, ...stampe.filter((s) => valida(s) && s.riquadro === undefined)];
    spingi(fonte, altri).forEach((dove, i) => {
      // Le sparse disposte sono quelle dei dati; di un riquadro si scrive il suo.
      if (dove.x !== altri[i].x || dove.y !== altri[i].y) Object.assign(i < vicini.length ? riquadro(dati, altri[i].id) : altri[i], dove);
    });
  }
}

/** La serie del riquadro riordinata per «data» o «nome», o null se è già così. `scheda(foto)` come in tela.js. */
export function riordinata(dati, id, modo, scheda) {
  const q = formato(dati, id);
  if (!q) return null;
  const foto = new Map(dati.stampe.map((s) => [s.id, s.foto]));
  const nuova = riordina(q.serie.map((stampa) => ({ stampa, ...scheda(foto.get(stampa)) })), modo).map((v) => v.stampa);
  return nuova.some((stampa, i) => stampa !== q.serie[i]) ? nuova : null;
}

/**
 * La maniglia: larghezza `w` e altezza `h` (senza, resta quella scritta). `h` si scrive solo se supera
 * il contenuto con le nuove colonne; altrimenti il riquadro torna a seguirlo.
 */
export function allarga(dati, id, w, h) {
  const q = riquadro(dati, id);
  if (!q) return;
  const alta = h ?? q.h;
  q.w = cento(Math.max(LARGHEZZA_MIN, w));
  delete q.h;
  if (Number.isFinite(alta) && cento(alta) > cento(formato(dati, id).h)) q.h = cento(alta);
}

/** Le frecce sulla stampa `id` in serie: ← → un posto, ↑ ↓ una riga. */
export function spostaDi(dati, id, dx, dy) {
  const q = disposte(dati).riquadri.find((r) => r.serie.includes(id));
  if (!q) return;
  const k = q.serie.indexOf(id), riga = Math.floor(k / q.col);
  if ((dy < 0 && riga === 0) || (dy > 0 && riga === Math.floor((q.serie.length - 1) / q.col))) return;
  const i = Math.max(0, Math.min(q.serie.length - 1, k + dx + dy * q.col));
  riquadro(dati, q.id).serie = sposta(q.serie, [id], i);
}
