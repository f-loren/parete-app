// La coda di ciò che va scritto: una scrittura alla volta, nell'ordine in cui è stata chiesta.
// Ogni voce ha una chiave: una modifica nuova sostituisce quella che aspettava con la stessa chiave.
// Ciò che fallisce resta in attesa, si segnala e si ritenta.

export function salvataggio({ attesa = 500, riprova = 5000, esito = () => {} } = {}) {
  const inAttesa = new Map(); // chiave → funzione che scrive
  let timer;
  let catena = Promise.resolve(true);

  function programma(ms) {
    clearTimeout(timer);
    timer = setTimeout(salvaOra, ms);
  }

  async function scriviTutto() {
    let errore = null;
    for (const [chiave, scrivi] of [...inAttesa]) {
      if (inAttesa.get(chiave) !== scrivi) continue; // superata o scordata
      try {
        await scrivi();
        if (inAttesa.get(chiave) === scrivi) inAttesa.delete(chiave);
      } catch (e) {
        errore = String(e);
      }
    }
    if (errore) programma(riprova);
    esito(errore);
    return !errore;
  }

  /** Scrive subito tutto ciò che aspetta. Vero se non è rimasto nulla di fallito. */
  function salvaOra() {
    clearTimeout(timer);
    catena = catena.then(scriviTutto);
    return catena;
  }

  return {
    /** Mette in attesa: si scrive mezzo secondo dopo l'ultima modifica. */
    cambiato(chiave, scrivi) {
      inAttesa.set(chiave, scrivi);
      programma(attesa);
    },
    scorda: (chiave) => inAttesa.delete(chiave),
    salvaOra,
  };
}
