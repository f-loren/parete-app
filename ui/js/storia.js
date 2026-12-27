// La storia di una parete per Annulla e Ripeti (SPEC §9): copie della parete in JSON, finché resta
// aperta. Nessun DOM: si prova con `node --test`.
const TETTO = 200; // passi: oltre, si dimentica il più vecchio

export function creaStoria(dati) {
  const passati = [], futuri = [];
  let ora = JSON.stringify(dati), ultimo;

  function passo(da, a) {
    ultimo = undefined;
    if (!da.length) return null;
    a.push(ora);
    ora = da.pop();
    return JSON.parse(ora);
  }

  return {
    /** Dopo una modifica. Lo stesso `gruppo` dell'ultima (freccia tenuta, foto di un rilascio) resta un passo solo. */
    segna(dati, gruppo) {
      const nuovo = JSON.stringify(dati);
      if (nuovo === ora) return;
      if (gruppo === undefined || gruppo !== ultimo) {
        passati.push(ora);
        if (passati.length > TETTO) passati.shift();
      }
      ora = nuovo;
      ultimo = gruppo;
      futuri.length = 0;
    },
    annulla: () => passo(passati, futuri),
    ripeti: () => passo(futuri, passati),
  };
}
