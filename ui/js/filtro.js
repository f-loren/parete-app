// Il filtro (SPEC §6): una parola o un colore alla volta. Le stampe che non corrispondono si attenuano
// (una classe sulla parete e una su quelle che restano); «Seleziona simili» sceglie le altre.
import { piega, numero } from "./elenco.js";
import { diStampa, nodo } from "./etichette.js";

const SUGGERITE = 6;

/** `filtro` è {colore: 1..6} o {parola}. */
export const corrisponde = (s, parole, filtro) =>
  filtro.colore ? diStampa(s) === filtro.colore : parole.includes(filtro.parola);

/** Le parole delle stampe, ognuna col numero di stampe che l'hanno: la più usata per prima. */
export function paroleDelle(stampe, paroleDi) {
  const conti = new Map();
  for (const s of stampe) for (const p of new Set(paroleDi(s.foto))) conti.set(p, (conti.get(p) ?? 0) + 1);
  return [...conti].sort(([a, n], [b, m]) => m - n || a.localeCompare(b, "it"));
}

/** Le voci che contengono il testo, senza maiuscole né accenti; prima quelle che cominciano così. */
export function suggerisci(voci, testo) {
  const cercato = piega(testo.trim());
  const dove = (p) => piega(p).indexOf(cercato);
  return voci.filter(([p]) => dove(p) >= 0).sort(([a], [b]) => Math.sign(dove(a)) - Math.sign(dove(b))).slice(0, SUGGERITE);
}

/**
 * `stampe()` sono quelle della parete aperta, `paroleDi(foto)` le loro parole. `suCambia()`: le stampe
 * vanno riguardate. `suSimili(ids)` le sceglie.
 */
export function creaFiltro({ parete, barra, foglio, stampe, paroleDi, etichette, suCambia, suSimili }) {
  const apri = barra.querySelector(".filtro-apri"), togli = barra.querySelector(".filtro-togli");
  const nomeAttivo = barra.querySelector(".filtro-nome"), pallino = barra.querySelector(".pallino-etichetta");
  const campo = foglio.querySelector("input"), lista = foglio.querySelector("[role=listbox]");
  const niente = foglio.querySelector(".filtro-niente"), senza = foglio.querySelector(".filtro-vuoto"), simili = foglio.querySelector("[data-simili]");
  let filtro = null, voci = [], attiva = -1;

  const uguali = () => stampe().filter((s) => filtro && corrisponde(s, paroleDi(s.foto), filtro));

  function disegnaBarra() {
    const testo = filtro ? filtro.parola ?? etichette.nome(filtro.colore) : "Filtra";
    nomeAttivo.textContent = testo;
    barra.classList.toggle("attivo", Boolean(filtro));
    // col filtro scelto il pulsante è la tendina accesa della libreria
    apri.classList.toggle("btn", !filtro);
    apri.classList.toggle("tendina", Boolean(filtro));
    apri.classList.toggle("on", Boolean(filtro));
    apri.setAttribute("aria-label", filtro ? `Filtro: ${testo}` : "Filtra");
    apri.title = filtro ? testo : "Filtra";
    pallino.hidden = !filtro?.colore;
    if (filtro?.colore) pallino.dataset.etichetta = filtro.colore;
    togli.hidden = !filtro;
  }

  function disegnaFoglio() {
    if (foglio.hidden) return;
    const chiave = foglio.contains(document.activeElement) ? document.activeElement.dataset.chiave : null;
    const qui = stampe();
    foglio.querySelector(".filtro-colori").replaceChildren(etichette.griglia(
      "filtro", (n) => filtro?.colore === n,
      (n) => imposta(filtro?.colore === n ? null : { colore: n }),
      (n) => qui.filter((s) => diStampa(s) === n).length,
    ));
    const ci = paroleDelle(qui, paroleDi).length > 0;
    campo.disabled = campo.hidden = !ci;
    senza.hidden = ci;
    const quante = uguali().length;
    simili.disabled = !quante;
    simili.textContent = quante ? `Seleziona simili (${numero.format(quante)})` : "Seleziona simili";
    if (chiave) foglio.querySelector(`[data-chiave="${chiave}"]`)?.focus();
  }

  function imposta(nuovo) {
    filtro = nuovo;
    parete.classList.toggle("filtrata", Boolean(filtro));
    disegnaBarra();
    disegnaFoglio();
    suCambia();
  }

  // ---------- le parole ----------

  function chiudiLista() {
    lista.hidden = niente.hidden = true;
    attiva = -1;
    campo.setAttribute("aria-expanded", "false");
    campo.removeAttribute("aria-activedescendant");
  }

  function evidenzia(i) {
    attiva = i;
    [...lista.children].forEach((li, j) => li.setAttribute("aria-selected", j === i));
    if (i < 0) return campo.removeAttribute("aria-activedescendant");
    campo.setAttribute("aria-activedescendant", lista.children[i].id);
  }

  function mostraLista() {
    voci = suggerisci(paroleDelle(stampe(), paroleDi), campo.value);
    lista.replaceChildren(...voci.map(([parola, quante], i) => {
      const li = nodo("li", "menu-v");
      li.id = `parola-${i}`;
      li.setAttribute("role", "option");
      li.append(nodo("span", "capsula-nome", parola), nodo("span", "conto", numero.format(quante)));
      // Sulla pressione: il campo non deve perdere il fuoco prima.
      li.addEventListener("pointerdown", (e) => e.preventDefault());
      li.addEventListener("click", () => scegliParola(i));
      return li;
    }));
    lista.hidden = !voci.length;
    niente.hidden = Boolean(voci.length);
    campo.setAttribute("aria-expanded", voci.length > 0);
    evidenzia(voci.length && campo.value.trim() ? 0 : -1);
  }

  function scegliParola(i) {
    const parola = voci[i]?.[0];
    if (parola === undefined) return;
    campo.value = "";
    chiudiLista();
    imposta({ parola });
  }

  campo.addEventListener("input", mostraLista);
  campo.addEventListener("keydown", (e) => {
    if (e.isComposing) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (lista.hidden) mostraLista();
      if (voci.length) evidenzia((attiva + (e.key === "ArrowDown" ? 1 : attiva < 0 ? 0 : -1) + voci.length) % voci.length);
    } else if (e.key === "Enter") scegliParola(attiva);
    else if (e.key === "Escape" && (!lista.hidden || campo.value)) {
      campo.value = "";
      chiudiLista();
      e.stopPropagation(); // il primo Esc chiude i suggerimenti, il secondo il filtro
    } else return;
    e.preventDefault();
  });

  // ---------- il foglio ----------

  function chiudi(ridaiFuoco) {
    if (foglio.hidden) return;
    foglio.hidden = true;
    apri.setAttribute("aria-expanded", "false");
    if (ridaiFuoco) apri.focus();
  }

  apri.addEventListener("click", () => {
    if (!foglio.hidden) return chiudi(true);
    foglio.hidden = false;
    apri.setAttribute("aria-expanded", "true");
    campo.value = "";
    chiudiLista();
    disegnaFoglio();
    // Sotto il suo pulsante, dentro la finestra.
    const c = foglio.parentElement.getBoundingClientRect(), b = barra.getBoundingClientRect();
    foglio.style.left = `${Math.max(0, Math.min(b.left - c.left, c.width - foglio.offsetWidth))}px`;
    if (campo.disabled) foglio.querySelector("button:not(:disabled)")?.focus();
    else campo.focus();
  });
  togli.addEventListener("click", (e) => {
    imposta(null);
    chiudi();
    if (e.detail === 0) apri.focus(); // col puntatore il fuoco resta dov'è: i tasti 1-6 valgono ancora
  });
  simili.addEventListener("click", () => {
    const ids = uguali().map((s) => s.id);
    chiudi();
    suSimili(new Set(ids));
  });
  // Su document: in Safari un clic su un colore lascia il fuoco al body. Prima della tela, che toglierebbe la scelta.
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || foglio.hidden) return;
    e.preventDefault();
    e.stopPropagation();
    chiudi(true);
  });
  // Un clic altrove, o il fuoco che se ne va con Tab, lo chiude.
  const fuori = (el) => el && !foglio.contains(el) && !barra.contains(el);
  document.addEventListener("pointerdown", (e) => { if (fuori(e.target)) chiudi(); }, true);
  foglio.addEventListener("focusout", (e) => { if (fuori(e.relatedTarget)) chiudi(); });
  addEventListener("resize", () => chiudi()); // il suo posto è calcolato all'apertura

  disegnaBarra();
  return {
    /** Un'altra parete: niente filtro. */
    azzera() {
      filtro = null;
      parete.classList.remove("filtrata");
      chiudi();
      disegnaBarra();
    },
    /** Stampe, parole o nomi sono cambiati. */
    disegna() {
      disegnaBarra();
      disegnaFoglio();
    },
    /** La stampa resta chiara se corrisponde. */
    segna(el, s) {
      el.classList.toggle("resta", Boolean(filtro) && corrisponde(s, paroleDi(s.foto), filtro));
      return "";
    },
  };
}
