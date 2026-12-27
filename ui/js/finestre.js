// Le finestre modali della pagina. Due possono stare aperte insieme (l'esito di Esporta e «Esiste già…»),
// e l'ordine nella pagina non dice quale sta sopra.

/** La finestra in cima: il suo sfondo copre la pagina, e al punto in alto a sinistra risponde lei. */
export const inCima = () => document.elementFromPoint(1, 1)?.closest("dialog[open]")
  ?? [...document.querySelectorAll("dialog[open]")].at(-1);
