// «Sposta in riquadro…» (SPEC §10): i riquadri della parete e «Fuori dai riquadri». Frecce, Invio
// ed Esc li danno il browser e il <dialog>. I nomi entrano solo come testo.
import { numero } from "./elenco.js";
import { nodo } from "./etichette.js";

/** `suScelta(ids, dest)`: `dest` è l'id di un riquadro, o null per fuori. */
export function creaSposta(finestra, suScelta) {
  const modulo = finestra.querySelector("form"), elenco = finestra.querySelector("fieldset");
  const vuoto = finestra.querySelector("p"), conferma = finestra.querySelector("[type=submit]");
  let ids, da;

  function voce([valore, nome, colore, quante], spenta) {
    const riga = nodo("label", colore ? `opt c-${colore}` : "opt");
    const testo = nodo("span", "voce"); // la struttura di .opt: nome in <strong>, sotto il conto
    const input = Object.assign(document.createElement("input"), { type: "radio", name: "dove", value: valore, disabled: spenta });
    riga.append(input, testo);
    if (colore) testo.before(nodo("span", "swatch"));
    testo.append(nodo("strong", "nome", nome));
    if (quante !== undefined) testo.append(nodo("span", "quante", `${numero.format(quante)} foto`));
    riga.title = nome;
    return riga;
  }

  modulo.addEventListener("submit", (e) => {
    e.preventDefault();
    const valore = new FormData(modulo).get("dove");
    finestra.close();
    if (valore !== null) suScelta(ids, valore === "" ? null : Number(valore));
  });
  finestra.querySelector("[data-chiudi]").addEventListener("click", () => finestra.close());
  finestra.addEventListener("close", () => {
    // Il fuoco torna dov'era; il pannello si rifà, e allora va alla parete.
    if (da?.isConnected) da.focus({ preventScroll: true });
    else document.getElementById("parete").focus();
  });

  return {
    /** `scelte` sono le stampe disposte: una voce in cui stanno già tutte è spenta. */
    apri(quali, riquadri, scelte) {
      ids = quali;
      da = document.activeElement;
      const giaLi = (id) => scelte.every((s) => s.riquadro === id);
      const voci = riquadri.map((q) => voce([q.id, q.nome, q.colore, q.serie.length], giaLi(q.id)));
      if (voci.length) voci.push(voce(["", "Fuori dai riquadri"], giaLi(undefined)));
      elenco.replaceChildren(...voci);
      elenco.hidden = !voci.length;
      vuoto.hidden = voci.length > 0;
      const prima = elenco.querySelector("input:not(:disabled)");
      if (prima) prima.checked = prima.autofocus = true;
      conferma.disabled = !prima;
      finestra.showModal();
      (prima ?? finestra.querySelector("[data-chiudi]")).focus();
    },
  };
}
