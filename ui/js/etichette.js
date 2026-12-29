// Le etichette (SPEC §6): sei colori col nome che scegli, coi tasti 1-6 e 0 sulle stampe scelte, più le
// parole di Archivista in sola lettura. I nomi entrano nella pagina solo come testo.
import * as ponte from "./ponte.js";

const DI_PARTENZA = ["rosso", "arancione", "giallo", "verde", "blu", "viola"];
export const COLORI = [1, 2, 3, 4, 5, 6];
const NOME_MAX = 120; // come nomeMax in motore/db.go

/** L'etichetta della stampa, da 1 a 6, o 0. */
export const diStampa = (s) => (COLORI.includes(s?.etichetta) ? s.etichetta : 0);

/** Dà l'etichetta `n` alle stampe `ids`, o con 0 la toglie. Vero se è cambiato qualcosa. */
export function etichetta(dati, ids, n) {
  let cambiato = false;
  for (const s of dati.stampe) {
    if (!ids.has(s.id) || diStampa(s) === n) continue;
    if (n) s.etichetta = n;
    else delete s.etichetta;
    cambiato = true;
  }
  return cambiato;
}

export const nodo = (tag, classe, testo) => Object.assign(document.createElement(tag), { className: classe, textContent: testo ?? "" });

/**
 * `dati()` è la parete aperta, `scelte()` le stampe che i tasti possono etichettare (o null), `cambia`
 * come in pareti.js. `suNomi()`: un nome è cambiato. `suPannello()`: il pannello va rifatto.
 */
export function creaEtichette({ dati, scelte, scheda, cambia, annuncia, errore, suNomi, suPannello }) {
  const nomi = [...DI_PARTENZA];
  let rinomino = false, diChi = ""; // i nomi si scrivono finché le stampe scelte restano quelle
  const nome = (n) => nomi[n - 1] ?? "";

  async function carica() {
    try {
      for (const e of await ponte.etichette()) if (COLORI.includes(e.colore)) nomi[e.colore - 1] = e.nome;
      suNomi();
    } catch (e) {
      errore(String(e));
    }
  }

  function dai(ids, n) {
    const copia = { stampe: dati().stampe.map((s) => ({ ...s })) };
    if (!etichetta(copia, ids, n)) return; // niente da salvare: la data della parete resta
    cambia((d) => etichetta(d, ids, n));
    annuncia(n ? `Etichetta ${nome(n)}` : "Etichetta tolta");
  }

  addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || !/^[0-6]$/.test(e.key)) return;
    // Solo dalla parete, da una stampa o dal pannello: altrove un numero è un numero.
    if (e.target !== document.body && !e.target.closest("#parete, #pannello")) return;
    if (e.target.closest("input:not([type=radio], [type=range])")) return;
    const ids = scelte();
    if (!ids?.size) return;
    e.preventDefault();
    dai(ids, Number(e.key));
  });

  const pallino = () => nodo("span", "pallino-etichetta");

  /** La capsula bianca col pallino e il nome. */
  function capsula(n, classe = "capsula") {
    const el = nodo("span", classe);
    el.dataset.etichetta = n;
    el.append(pallino(), nodo("span", "capsula-nome", nome(n)));
    return el;
  }

  /** I sei colori a pulsanti: `premuto(n)` è true, false o "mixed"; `conto(n)`, se c'è, sta accanto al nome. */
  function griglia(chiave, premuto, suScelta, conto) {
    const el = nodo("div", "griglia-etichette");
    el.append(...COLORI.map((n) => {
      const b = nodo("button", "btn piccolo tasto-etichetta");
      b.type = "button";
      b.dataset.etichetta = n;
      b.dataset.chiave = `${chiave}-${n}`;
      b.title = `${nome(n)} (${n})`;
      b.setAttribute("aria-pressed", premuto(n));
      b.append(pallino(), nodo("span", "capsula-nome", nome(n)));
      if (conto) {
        b.append(nodo("span", "conto", conto(n)));
        b.disabled = !conto(n) && premuto(n) !== true;
      }
      b.addEventListener("click", () => suScelta(n));
      return b;
    }));
    return el;
  }

  async function rinomina(n, campo) {
    const nuovo = campo.value.trim();
    if (!nuovo || nuovo === nome(n)) return void (campo.value = nome(n));
    try {
      await ponte.rinominaEtichetta(n, nuovo);
      await carica();
    } catch (e) {
      campo.value = nome(n);
      errore(String(e));
    }
  }

  function campiNome() {
    const el = nodo("div", "nomi-etichette");
    el.append(...COLORI.map((n) => {
      const riga = nodo("label", "");
      riga.dataset.etichetta = n;
      const campo = document.createElement("input");
      Object.assign(campo, { className: "inp", value: nome(n), maxLength: NOME_MAX, spellcheck: false, autocomplete: "off" });
      campo.dataset.chiave = `nome-etichetta-${n}`;
      campo.setAttribute("aria-label", `Nome dell'etichetta ${n}, ${DI_PARTENZA[n - 1]}`);
      campo.addEventListener("change", () => rinomina(n, campo));
      campo.addEventListener("keydown", (e) => {
        if (e.isComposing || (e.key !== "Enter" && e.key !== "Escape")) return;
        e.preventDefault();
        if (e.key === "Escape") campo.value = nome(n);
        campo.blur();
      });
      riga.append(pallino(), campo);
      return riga;
    }));
    return el;
  }

  const chip = (parole) => parole.map((p) => nodo("span", "pill parola", p));

  return {
    carica,
    nome,
    dai,
    capsula,
    griglia,
    /** L'etichetta sopra la stampa; rende ciò che VoiceOver aggiunge al suo nome. */
    segna(el, s) {
      const mat = el.firstChild;
      const prima = mat.querySelector(".chip-stampa");
      const n = diStampa(s);
      if (!n) {
        prima?.remove();
        return "";
      }
      if (prima?.dataset.etichetta !== String(n) || prima.textContent !== nome(n)) {
        const nuova = capsula(n, "chip-stampa");
        nuova.setAttribute("aria-hidden", "true");
        if (prima) prima.replaceWith(nuova);
        else mat.append(nuova);
      }
      return `, etichetta ${nome(n)}`;
    },
    /** Nel pannello delle stampe scelte: le parole (una stampa sola) e i sei colori. */
    nelPannello(dove, stampe) {
      const quali = stampe.map((s) => s.id).join();
      if (quali !== diChi) rinomino = false;
      diChi = quali;
      const blocco = nodo("section", "blocco-etichette");
      const parole = stampe.length === 1 ? scheda(stampe[0].foto)?.parole ?? [] : [];
      if (parole.length) {
        const riga = nodo("div", "foto-parole");
        riga.append(...chip(parole));
        blocco.append(nodo("h3", "fld-l", "Parole"), riga);
      }
      const testa = nodo("div", "testa-etichette");
      const cambiaNomi = nodo("button", "link", rinomino ? "Fine" : "Rinomina");
      cambiaNomi.type = "button";
      cambiaNomi.dataset.chiave = "rinomina-etichette";
      cambiaNomi.setAttribute("aria-label", rinomino ? "Fine" : "Rinomina le etichette");
      cambiaNomi.addEventListener("click", () => {
        rinomino = !rinomino;
        suPannello();
        if (rinomino) dove.querySelector(".nomi-etichette input")?.select();
      });
      testa.append(nodo("h3", "fld-l", "Etichetta"), cambiaNomi);
      const ids = new Set(stampe.map((s) => s.id));
      const premuto = (n) => {
        const quante = stampe.filter((s) => diStampa(s) === n).length;
        return quante === stampe.length ? true : quante ? "mixed" : false;
      };
      blocco.append(testa, rinomino ? campiNome()
        : griglia("etichetta", premuto, (n) => dai(ids, premuto(n) === true ? 0 : n)));
      dove.querySelector("[data-innesto]").before(blocco);
      if (!rinomino) {
        const aiuto = nodo("p", "suggerimento hint");
        aiuto.append(nodo("kbd", "", "1"), "-", nodo("kbd", "", "6"), " etichetta, ", nodo("kbd", "", "0"), " toglie");
        const primo = dove.querySelector(".suggerimento"); // il primo delle «Scorciatoie»
        if (primo) primo.before(aiuto);
        else dove.append(aiuto);
      }
    },
    /** Le righe «Etichetta» e «Parole» della foto grande. */
    nellaGrande(finestra, stampa, foto) {
      const n = diStampa(stampa), parole = foto?.parole ?? [];
      for (const [quale, figli] of [["etichetta", n ? [capsula(n)] : []], ["parole", chip(parole)]]) {
        const dd = finestra.querySelector(`[data-dato="${quale}"]`);
        dd.replaceChildren(...figli);
        dd.parentElement.hidden = !figli.length;
      }
    },
  };
}
