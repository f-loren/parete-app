// Le foto che non si trovano (SPEC §8): il segno sulla stampa, l'avviso con «Ritrova cartella». Lo stato
// lo dà l'app con `mancanti`; qui si tiene per foto, e vale per tutte le pareti.
import * as ponte from "./ponte.js";
import { numero } from "./elenco.js";
import { nodo } from "./etichette.js";

/** Per le foto controllate vale lo stato nuovo, le altre restano com'erano. */
export function stato(via, { foto, mancanti }) {
  for (const id of foto) via.delete(id);
  for (const id of mancanti) via.add(id);
  return via;
}

export const testoMancanti = (n) => (n === 1 ? "1 foto non si trova" : `${numero.format(n)} foto non si trovano`);

export function testoRitrovate({ trovate, mancanti }) {
  const frasi = [trovate === 1 ? "1 foto ritrovata." : trovate ? `${numero.format(trovate)} foto ritrovate.` : "Nessuna foto ritrovata."];
  if (mancanti) frasi.push(`${testoMancanti(mancanti)}.`);
  return frasi.join(" ");
}

/** `stampe()` sono quelle della parete aperta (o nessuna), `avvisa` come in pareti.js. */
export function creaMancanti({ barra, stampe, avvisa, errore, suCambia }) {
  const via = new Set(); // id delle foto
  const testo = barra.querySelector("[role=status]");
  let chiuso = ""; // l'avviso chiuso con «Chiudi»: torna se cambiano le mancanti

  const qui = () => [...new Set(stampe().map((s) => s.foto).filter((id) => via.has(id)))].sort((a, b) => a - b);
  const ritrova = () => ponte.ritrovaCartella().catch((e) => errore(String(e)));

  function disegna() {
    const ids = qui();
    barra.hidden = !ids.length || ids.join() === chiuso;
    const frase = ids.length ? testoMancanti(ids.length) : "";
    if (testo.textContent !== frase) testo.textContent = frase; // VoiceOver la dice solo quando cambia
  }
  barra.querySelector("[data-ritrova]").addEventListener("click", ritrova);
  barra.querySelector("[data-chiudi]").addEventListener("click", () => {
    chiuso = qui().join();
    disegna();
  });

  return {
    disegna,
    ritrova,
    manca: (foto) => via.has(foto),
    /** Un'altra parete: l'avviso torna. */
    azzera() { chiuso = ""; },
    mancanti(dato) {
      const prima = [...via].sort().join();
      stato(via, dato);
      if ([...via].sort().join() !== prima) suCambia(); // l'app lo manda a ogni ritorno in primo piano
    },
    // Con la cartella sbagliata l'esito copre l'avviso: il pulsante per riprovare sta anche lì.
    ritrovate: (conto) => avvisa(testoRitrovate(conto), conto.mancanti > 0 && qui().length > 0),
    /** Foto appena entrate: ci sono. */
    presenti(ids) {
      if (ids.filter((id) => via.delete(id)).length) suCambia();
    },
    /** Il segno nell'angolo della stampa; rende ciò che VoiceOver aggiunge al suo nome. */
    segna(el, s) {
      const mat = el.firstChild;
      const prima = mat.querySelector(".segno-manca");
      if (!via.has(s.foto)) {
        prima?.remove();
        return "";
      }
      if (!prima) {
        const segno = nodo("span", "segno-manca");
        segno.setAttribute("aria-hidden", "true");
        segno.innerHTML = '<svg class="ic"><use href="#i-manca"/></svg>';
        mat.append(segno);
      }
      return ", originale non trovato";
    },
    /** Nel pannello di una stampa che manca. */
    nelPannello(dove, scelte) {
      if (scelte.length !== 1 || !via.has(scelte[0].foto)) return;
      const gruppo = nodo("dl", "gruppo");
      const riga = nodo("div", "riga");
      riga.append(nodo("dt", "", "Originale"), nodo("dd", "non-trovato", "Non trovato"));
      gruppo.append(riga);
      const b = nodo("button", "btn nudo");
      b.innerHTML = '<svg class="ic ic-piccola" aria-hidden="true"><use href="pindot/icone.svg#folder"/></svg>Ritrova cartella';
      b.type = "button";
      b.dataset.chiave = "ritrova";
      b.addEventListener("click", ritrova);
      const comandi = nodo("div", "comandi");
      comandi.append(b);
      const prima = dove.querySelector(".suggerimento");
      if (prima) prima.before(gruppo, comandi);
      else dove.append(gruppo, comandi);
    },
  };
}
