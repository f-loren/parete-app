// L'avviso in basso sulla tela: una frase, al più un'azione («Annulla»), via dopo 6 secondi. Lo usa
// Riordina; serve anche dopo un'esportazione.
const DURATA = 6000;

/** `el` ha dentro un <span role="status"> e un <button>. */
export function creaAvvisi(el) {
  const testo = el.querySelector("span"), pulsante = el.querySelector("button");
  let timer, fai;
  function chiudi() {
    clearTimeout(timer);
    if (el.contains(document.activeElement)) document.activeElement.blur();
    el.classList.remove("aperto");
  }
  pulsante.addEventListener("click", () => {
    const azione = fai;
    chiudi();
    azione();
  });
  return {
    chiudi,
    /** `azione` è {nome, fai}, o niente. */
    mostra(frase, azione) {
      chiudi();
      testo.textContent = frase;
      pulsante.hidden = !azione;
      pulsante.textContent = azione?.nome ?? "";
      fai = azione?.fai;
      el.classList.add("aperto");
      timer = setTimeout(chiudi, DURATA);
    },
  };
}
