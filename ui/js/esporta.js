// La finestra Esporta (SPEC §7, e §16 per tutti i riquadri): le scelte, l'avanzamento, l'esito. Il lavoro è dell'app
// (motore/esportazione.go). I nomi entrano nella pagina solo come testo.
import * as ponte from "./ponte.js";
import { numero, quante } from "./elenco.js";
import { cartelle, nomePulito, nomeUscita } from "./riquadri.js";
import { nodo } from "./etichette.js";
import { inCima } from "./finestre.js";

const PER_PAGINA = 20; // miniature per pagina del foglio provini (motore/provini.go)
const TUTTI = "Esporta tutti i riquadri";

const piene = (parete) => parete.riquadri.filter((q) => q.foto.length);
const elenca = (nomi) => (nomi.length > 1 ? `${nomi.slice(0, -1).join(", ")} e ${nomi.at(-1)}` : nomi[0]);

/** `serie(id)` è il riquadro com'è ora, {nome, colore, foto: [{id, scheda}]}; con `id` null è la parete,
 * {nome, riquadri: [come sopra]}. `salva()` scrive la parete. */
export function creaEsporta(finestra, { serie, salva }) {
  const $ = (quale) => finestra.querySelector(quale);
  const form = $("form");
  const campi = form.elements;
  // Le stesse per un riquadro e per tutti. La posizione GPS non si ricorda (decisione 56).
  const scelte = { modo: "jpeg", lato: 2048, togliGps: true, provini: true };
  let cartella = "Immagini/Parete";
  ponte.scelte().then(({ cartella: nome, ...ricordate }) => {
    Object.assign(scelte, ricordate);
    if (nome) cartella = nome;
  }).catch(() => {}); // restano quelle di partenza
  let riquadro = null; // l'id di quello che si esporta; null: tutti
  let lavoro = null; // {richiesta, fatte} dell'esportazione in corso
  let ultima = null; // ciò che «Riprova» rimanda: la parete sotto può essere un'altra

  const errore = (testo) => {
    $(".e-errore").textContent = testo;
    $(".e-errore").hidden = !testo;
  };

  const principale = () => [...finestra.querySelectorAll("footer button")].findLast((b) => !b.hidden);

  /** Lo stato a video: di ogni parte dice `data-in`. Il fuoco va all'ultimo pulsante, il principale. */
  function vista(quale, titolo, sotto, righe = []) {
    finestra.dataset.vista = quale;
    for (const el of finestra.querySelectorAll("[data-in]")) el.hidden = !el.dataset.in.split(" ").includes(quale);
    $("h2").textContent = titolo;
    $("[data-sotto]").textContent = sotto;
    errore("");
    // Si annuncia solo l'esito: scelte e avanzamento cambiano di continuo.
    $("[data-esito]").textContent = ["fatta", "errori", "mancanti"].includes(quale) ? `${titolo}. ${sotto}` : "";
    $(".e-elenco").replaceChildren(...righe.map(([nome, motivo]) => {
      const li = nodo("li", "");
      li.append(nodo("span", "esce", nome), nodo("span", "da", motivo));
      return li;
    }));
    if (!finestra.open) finestra.showModal();
    principale().focus();
  }

  const copertina = (scheda) => scheda
    ? Object.assign(nodo("img", "e-foto"), { src: ponte.indirizzo(scheda, "piccola"), alt: "", loading: "lazy" })
    : nodo("span", "e-foto");

  function riga(figura, esce, da) {
    const li = nodo("li", "");
    const nomi = nodo("span", "e-nomi");
    nomi.append(nodo("span", "esce", esce), nodo("span", "da", da));
    li.append(figura, nomi);
    return li;
  }

  /** I file di un riquadro, foglio provini compreso. */
  function file(q, jpeg) {
    const n = q.foto.length, pagine = Math.ceil(n / PER_PAGINA);
    const righe = q.foto.map((f, i) => riga(
      copertina(f.scheda), nomeUscita(q.nome, i, n, jpeg ? undefined : f.scheda?.nome), f.scheda?.nome ?? "Foto",
    ));
    if (campi.provini.checked) {
      righe.push(riga(nodo("span", "e-foto", "PDF"), `${nomePulito(q.nome)}-provini.pdf`, `${pagine} ${pagine === 1 ? "pagina" : "pagine"} A4`));
    }
    return righe;
  }

  /** In «tutti», sopra i file di un riquadro: il colore, la cartella che nascerà, quante foto. */
  function testa(q, nome) {
    const li = nodo("li", `e-testa c-${q.colore}`);
    const colore = nodo("span", "swatch");
    colore.setAttribute("aria-hidden", "true");
    li.append(colore, nodo("h3", "", nome), nodo("span", "quante", quante(q.foto.length)));
    return li;
  }

  /** Ciò che dipende dalle scelte e dalla parete: campi spenti, file che escono, conti (mentre la
   * finestra è aperta possono entrare altre foto). */
  function segna() {
    const jpeg = campi.modo.value === "jpeg";
    campi.lato.disabled = campi.gps.disabled = !jpeg;
    campi.gps.checked = jpeg && scelte.togliGps; // la copia identica resta com'è l'originale
    const s = serie(riquadro);
    const stem = nomePulito(s.nome);
    if (riquadro !== null) {
      $(".e-file").replaceChildren(...file(s, jpeg));
      $("[data-sotto]").textContent = quante(s.foto.length);
      $("[data-nuova-cartella]").textContent = `Nuova cartella «${stem}»; se c'è già, «${stem} 2»`;
      return;
    }
    const escono = piene(s), nomi = cartelle(escono.map((q) => q.nome));
    $(".e-file").replaceChildren(...escono.flatMap((q, i) => [testa(q, nomi[i]), ...file(q, jpeg)]));
    const totale = escono.reduce((n, q) => n + q.foto.length, 0);
    $("[data-sotto]").textContent = `${numero.format(escono.length)} ${escono.length === 1 ? "riquadro" : "riquadri"}, ${quante(totale)}`;
    const vuoti = s.riquadri.filter((q) => !q.foto.length).map((q) => `«${q.nome}»`);
    const nonEsce = vuoti.length > 1 ? "sono vuoti e non escono" : "è vuoto e non esce";
    $("[data-nuova-cartella]").textContent = `Nuova cartella «${stem}», con dentro una cartella per riquadro.`
      + (vuoti.length ? ` ${elenca(vuoti)} ${nonEsce}.` : "");
  }

  /** Ciò che può uscire di `s`: il riquadro, o quelli non vuoti della parete. */
  const daEsportare = (s) => (!s ? [] : riquadro === null ? piene(s) : s.foto.length ? [s] : []);

  function scegli(id) {
    riquadro = id;
    const s = serie(id);
    if (!daEsportare(s).length) return;
    campi.modo.value = scelte.modo;
    campi.lato.value = scelte.lato;
    campi.provini.checked = scelte.provini;
    $("[data-cartella]").textContent = cartella;
    vista("scelte", id === null ? TUTTI : `Esporta «${s.nome}»`, "");
    segna(); // dopo `vista`, che svuota il sottotitolo
    $(".e-scelte").scrollTop = $(".e-anteprima").scrollTop = 0;
  }

  function avanti() {
    const { foto, riquadri } = lavoro.richiesta;
    const totale = foto?.length ?? riquadri.reduce((n, q) => n + q.foto.length, 0);
    Object.assign($("progress"), { max: totale, value: lavoro.fatte });
    $("[data-sotto]").textContent = `${numero.format(lavoro.fatte)} di ${numero.format(totale)}`;
  }

  function corso() {
    vista("corso", lavoro.richiesta.riquadri ? TUTTI : `Esporta «${lavoro.richiesta.nome}»`, "");
    avanti();
  }

  async function parti(richiesta) {
    ultima = richiesta;
    lavoro = { richiesta, fatte: 0 };
    corso();
    await salva();
    try {
      await ponte.esporta(richiesta);
    } catch (e) {
      lavoro = null;
      vista("errori", "Non esportato", String(e));
    }
  }

  /** Chi chiude la finestra lascia finire l'esportazione: alla prossima uscita lo si ridice. */
  function lasciata() {
    if (lavoro) lavoro.avvisato = false;
  }

  form.addEventListener("change", (e) => {
    if (e.target === campi.gps) scelte.togliGps = campi.gps.checked;
    if (campi.lato.validity.valid && !campi.lato.disabled) scelte.lato = campi.lato.valueAsNumber;
    scelte.modo = campi.modo.value;
    scelte.provini = campi.provini.checked;
    // Subito, anche se poi non si esporta. Se non si salva vale fino alla chiusura.
    const { togliGps, ...daRicordare } = scelte;
    ponte.ricordaScelte(daRicordare).catch(() => {});
    segna();
  });
  // Invio in un campo o su «Esporta»; un lato fuori misura lo ferma il modulo.
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const s = serie(riquadro);
    const escono = daEsportare(s);
    if (!escono.length) return finestra.close();
    const jpeg = scelte.modo === "jpeg";
    if (jpeg) scelte.lato = campi.lato.valueAsNumber;
    const ids = (q) => q.foto.map((f) => f.id);
    parti({
      nome: s.nome, modo: scelte.modo, lato: scelte.lato, togliGps: jpeg && scelte.togliGps, provini: scelte.provini,
      ...(riquadro === null ? { riquadri: escono.map((q) => ({ nome: q.nome, foto: ids(q) })) } : { foto: ids(s) }),
    });
  });
  for (const b of finestra.querySelectorAll("[data-chiudi]")) b.addEventListener("click", () => { lasciata(); finestra.close(); });
  finestra.addEventListener("cancel", lasciata);
  $("[data-riprova]").addEventListener("click", () => parti(ultima));
  $("[data-scegli]").addEventListener("click", () => ponte.scegliCartella().catch((e) => errore(String(e))));
  $("[data-finder]").addEventListener("click", () => ponte.mostraNelFinder().then(() => finestra.close(), (e) => errore(String(e))));

  // Su document: in WebKit dopo un clic su «Scegli» o su un pallino il fuoco va al body, fuori dalla finestra.
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || inCima() !== finestra) return;
    if (e.repeat) return e.preventDefault(); // tenuto, premerebbe il pulsante che ora ha il fuoco («Nascondi»)
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.isComposing || e.defaultPrevented) return;
    if (e.target.closest("button, input, select")) return;
    e.preventDefault();
    principale().click();
  });

  // Giro Tab pulito dentro il dialogo (anche su document, per lo stesso motivo): evita i passaggi intermedi invisibili di WebKit su body/dialog.
  const FUOCO = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex="0"]';
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Tab" || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || inCima() !== finestra) return;
    const voci = [...finestra.querySelectorAll(FUOCO)].filter((el) => {
      if (el.closest("[hidden]") || el.offsetParent === null) return false;
      if (el.type === "radio" && !el.checked && form.elements[el.name]?.value) return false;
      return true;
    });
    if (!voci.length) return;
    const i = voci.indexOf(document.activeElement);
    const passo = e.shiftKey ? -1 : 1;
    const prossimo = i < 0 ? (e.shiftKey ? voci.at(-1) : voci[0]) : voci[(i + passo + voci.length) % voci.length];
    e.preventDefault();
    prossimo.focus();
  });

  return {
    /** Le scelte per il riquadro `id`, o per tutti con null; se si sta già esportando, a che punto è. */
    apri: (id) => (lavoro ? corso() : scegli(id)),
    /** Sono entrate foto, o ne è cambiata una, mentre si sceglie. */
    rinfresca() {
      if (finestra.open && finestra.dataset.vista === "scelte") segna();
    },
    /** La chiude l'app (uscita, altra parete): l'esportazione va avanti e l'esito la riapre. */
    chiudi: () => finestra.close(),
    get inCorso() { return Boolean(lavoro); },
    /** L'app sta uscendo: la prima volta lo si dice e vero, poi falso e si annulla uscendo. */
    trattieni() {
      if (!lavoro || lavoro.avvisato) return false;
      lavoro.avvisato = true;
      corso();
      errore("Esportazione in corso. Esci di nuovo per annullarla.");
      return true;
    },
    avanzamento({ fatte }) {
      if (!lavoro) return;
      lavoro.fatte = fatte;
      if (finestra.dataset.vista === "corso") avanti();
    },
    esito({ cartella: dove, quante: n, errori, mancanti }) {
      lavoro = null;
      if (mancanti.length) {
        const titolo = mancanti.length === 1 ? "Manca 1 foto" : `Mancano ${numero.format(mancanti.length)} foto`;
        vista("mancanti", titolo, "Collega il disco delle foto e riprova", mancanti.map((nome) => [nome]));
      } else if (dove) vista("fatta", `${quante(n)} ${n === 1 ? "esportata" : "esportate"}`, `in ${dove}`);
      else vista("errori", "Non esportato", "Nessuna cartella creata", errori.map((f) => [f.nome, f.motivo]));
    },
    cartellaScelta(nome) {
      cartella = nome;
      $("[data-cartella]").textContent = nome;
    },
  };
}
