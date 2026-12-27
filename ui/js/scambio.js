// «Esporta parete» e «Importa parete» (SPEC §3, decisione 45): i pannelli e il file sono dell'app
// (motore/scambio_app.go); qui si salva prima, si sceglie se il nome c'è già e si dice com'è andata.
import * as ponte from "./ponte.js";
import { numero } from "./elenco.js";

const senza = (n) => (n ? ` ${n === 1 ? "1 foto" : `${numero.format(n)} foto`} senza miniatura.` : "");

/**
 * `salva()` scrive ciò che è in sospeso ed è falso se non ci riesce, `chiudiParete()` torna all'elenco,
 * `apri(id)` apre, `occupata()` dice se stanno entrando foto.
 */
export function creaScambio(finestra, { salva, chiudiParete, apri, ricarica, avvisa, errore, occupata }) {
  let sostituendo = false; // fra «Sostituisci» e `importata` la parete di prima non si apre

  async function chiama(comando, ...argomenti) {
    try {
      await ponte[comando](...argomenti);
      return true;
    } catch (e) {
      sostituendo = false;
      errore(String(e));
      return false;
    }
  }

  const nonSalvato = () => errore("Prima serve salvare: il file delle pareti non si scrive.");

  finestra.addEventListener("close", async () => {
    let scelta = finestra.returnValue || "annulla";
    if (scelta !== "annulla") {
      // Un salvataggio in ritardo, ⌘Z o le foto in arrivo riscriverebbero la parete importata.
      if (occupata()) {
        errore("Le foto stanno ancora entrando: importa quando hanno finito.");
        scelta = "annulla";
      } else if (!(await salva())) {
        nonSalvato();
        scelta = "annulla";
      } else {
        sostituendo = scelta === "sostituisci";
        await chiudiParete();
      }
    }
    await chiama("importaConferma", scelta);
  });

  return {
    get inCorso() { return sostituendo; },
    async esporta(id) {
      if (!(await salva())) return nonSalvato();
      await chiama("esportaParete", id);
    },
    async importa() {
      if (occupata()) return errore("Le foto stanno ancora entrando: importa quando hanno finito.");
      if (!(await salva())) return nonSalvato();
      await chiama("importaParete");
    },
    pareteEsportata({ nome, senzaMiniatura, errore: perche }) {
      if (perche) return errore(perche);
      avvisa(`Parete esportata in «${nome}».${senza(senzaMiniatura)}`);
    },
    importaScelta({ nome }) {
      finestra.querySelector("h2").textContent = `Esiste già «${nome}»`;
      finestra.returnValue = "";
      finestra.showModal();
    },
    async importata({ id, nome, senzaMiniatura, errore: perche }) {
      sostituendo = false;
      if (perche) {
        errore(perche);
        return ricarica();
      }
      await ricarica();
      await apri(id);
      avvisa(`«${nome}» importata.${senza(senzaMiniatura)}`);
    },
  };
}
