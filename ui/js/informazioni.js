// La finestra «Informazioni»: la versione in uso e quella nuova da installare. Cercare, scaricare e
// riavviare è dell'app (motore/aggiornamento.go).
import * as ponte from "./ponte.js";

const NON_AVVIATA = "Installazione non avviata:";

/** `salva()` è falso se la parete non si scrive; `impedita()` dice perché ora non si installa, o nulla. */
export function creaInformazioni(finestra, { salva, impedita }) {
  const $ = (quale) => finestra.querySelector(quale);
  const chiudi = $("[data-chiudi]"), azione = $("[data-azione]");
  let fase; // "ricerca", "niente", "nuova", "scaricamento", "riavvio", "errore"
  let rifai; // ciò che fa il pulsante, se c'è
  let turno = 0; // l'ultima ricerca vince

  const occupata = () => fase === "scaricamento" || fase === "riavvio";

  function mostra(quale, testo, fai) {
    fase = quale;
    rifai = fai;
    $("[data-stato]").textContent = testo;
    $("[data-percento]").textContent = "";
    chiudi.disabled = occupata();
    azione.hidden = !fai;
    azione.textContent = quale === "nuova" ? "Installa" : "Riprova";
  }

  const percento = (n) => { $("[data-percento]").textContent = `, ${n}%`; };
  const fallita = (testo) => mostra("errore", testo, installa);

  async function cerca() {
    const mio = ++turno;
    mostra("ricerca", "Ricerca aggiornamenti in corso");
    try {
      const nuova = await ponte.cercaVersione();
      if (mio !== turno) return;
      if (nuova) mostra("nuova", `Versione ${nuova.versione} disponibile`, installa);
      else mostra("niente", "Nessun aggiornamento disponibile");
    } catch {
      if (mio === turno) mostra("errore", "Ricerca non riuscita", cerca);
    }
  }

  async function installa() {
    mostra("scaricamento", "Scaricamento in corso"); // subito: un secondo clic non parte
    const perche = (await salva()) ? impedita() : "salvataggio non riuscito";
    if (perche) return fallita(`${NON_AVVIATA} ${perche}`);
    percento(0);
    try {
      await ponte.installaVersione();
      // L'app può aver già chiesto di uscire ed essere stata rifiutata.
      if (fase === "scaricamento") mostra("riavvio", "Riavvio in corso");
    } catch (e) {
      fallita(String(e).replace(/\.$/, ""));
    }
  }

  azione.addEventListener("click", () => rifai?.());
  // Esc: js/pareti.js chiude le finestre passando da qui.
  finestra.addEventListener("cancel", (e) => { if (occupata()) e.preventDefault(); });

  return {
    get occupata() { return occupata(); },
    apri() {
      ponte.versione().then((v) => { $("[data-versione]").textContent = v && `Versione ${v}`; }).catch(() => {});
      finestra.showModal();
      cerca();
    },
    avanzamento(n) {
      if (fase === "scaricamento") percento(n);
    },
    /** La pagina ha detto di no all'uscita: la finestra torna usabile. */
    rifiutata(perche) {
      if (occupata()) fallita(`${NON_AVVIATA} ${perche}`);
    },
  };
}
