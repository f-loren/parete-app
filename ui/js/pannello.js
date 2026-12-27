// Il pannello a destra: la stampa scelta, quante sono, il riquadro scelto o, senza scelta, una riga per
// riquadro con nome, foto e misura delle stampe (SPEC §5, decisione 63). Se non c'è nulla da dire non c'è. I nomi solo come testo.
import { dettagli, indirizzo } from "./ponte.js";
import { formatoFoto, numero, scattata } from "./elenco.js";
import { COLORI, NOMI_MISURA, colora, disposte, misura, nomeUscita, rinomina, spostaDi } from "./riquadri.js";

const clona = (id) => document.getElementById(id).content.cloneNode(true);

/**
 * `suCambia` e `scheda(foto)` come in tela.js; `suScegli(id)` sceglie un riquadro, `suEsporta(id)` lo esporta
 * (con null, tutti); `suGrande(stampa)` apre la foto grande, `suSfoglia(riquadro)` la sua serie;
 * `suStampe(pannello, stampe)` aggiunge ciò che riguarda le stampe scelte (etichette, mancanti).
 */
export function creaPannello(pannello, { scheda, suCambia, suScegli, suEsporta, suGrande, suSfoglia, suStampe = () => {}, annuncia = () => {} }) {
  const $ = (quale) => pannello.querySelector(quale);
  let vista = "", turno = 0;
  let daTasto = false; // da tastiera niente scivola (DESIGN.md)
  pannello.addEventListener("keydown", () => { daTasto = true; }, true);
  pannello.addEventListener("pointerdown", () => { daTasto = false; }, true);

  /** Un gruppo di scelte esclusive: pallini veri, così frecce e VoiceOver vengono da sé. */
  function pallini(dove, nome, voci, scelta, classe, suScelta) {
    dove.append(...voci.map(([valore, testo]) => {
      const etichetta = document.createElement("label");
      etichetta.className = classe(valore);
      const input = document.createElement("input");
      Object.assign(input, { type: "radio", name: nome, value: valore, checked: valore === scelta });
      input.dataset.chiave = `${nome}-${valore}`;
      input.addEventListener("change", () => suScelta(valore));
      const span = document.createElement("span");
      span.textContent = testo;
      etichetta.title = testo;
      etichetta.append(input, span);
      return etichetta;
    }));
  }
  const testo = (nome, valore) => {
    const el = $(`[data-dato="${nome}"]`);
    el.textContent = valore ?? "";
    el.closest(".riga").hidden = !valore;
  };

  function stampa(s, q) {
    pannello.append(clona("t-p-stampa"));
    for (const el of pannello.querySelectorAll(q ? "[data-sparsa]" : "[data-in-serie]")) el.remove();
    const f = scheda(s.foto);
    const img = $(".anteprima");
    if (f) {
      img.alt = `Anteprima di ${f.nome}`;
      img.src = indirizzo(f, "miniatura");
    } else $(".anteprima-cornice").hidden = true;
    $("[data-chiave=grande]").addEventListener("click", () => suGrande(s.id));
    testo("file", f?.nome ?? "Foto");
    testo("riquadro", q ? q.nome : "Nessuno, è sparsa");
    if (q) {
      const el = $('[data-dato="riquadro"]');
      const pallino = document.createElement("span");
      pallino.className = "swatch";
      el.classList.add(`c-${q.colore}`);
      el.prepend(pallino);
      testo("posizione", `${s.posto + 1} di ${q.serie.length}`);
      testo("uscita", nomeUscita(q.nome, s.posto, q.serie.length, f?.nome));
      for (const b of pannello.querySelectorAll("[data-passo]")) {
        const passo = Number(b.dataset.passo);
        b.disabled = !q.serie[s.posto + passo];
        b.addEventListener("click", () => {
          suCambia((d) => spostaDi(d, s.id, passo, 0));
          annuncia(`Riquadro ${q.nome}, foto ${s.posto + passo + 1} di ${q.serie.length}`);
        });
      }
    }
    testo("scatto", "");
    testo("formato", "");
    const mio = turno;
    dettagli(s.foto).then((d) => {
      if (mio !== turno || !d) return;
      testo("scatto", scattata(d.scatto));
      testo("formato", formatoFoto(d));
    }).catch(() => {}); // restano il file e il posto
  }

  function riquadro(q) {
    pannello.append(clona("t-p-riquadro"));
    const campo = $("[data-chiave=nome]");
    campo.value = q.nome;
    campo.addEventListener("change", () => {
      // `dopo`: con Tab il fuoco sta passando al controllo seguente, che non va tolto di sotto.
      if (!suCambia((d) => rinomina(d, q.id, campo.value), { dopo: true })) campo.value = q.nome; // vuoto: resta quello
    });
    campo.addEventListener("keydown", (e) => {
      if (e.isComposing || (e.key !== "Enter" && e.key !== "Escape")) return;
      e.preventDefault();
      if (e.key === "Escape") campo.value = q.nome;
      campo.blur();
    });
    pallini($(".colori"), "colore", COLORI.map((c) => [c.chiave, c.nome]), q.colore, (c) => `campione c-${c}`,
      (c) => suCambia((d) => colora(d, q.id, c)));
    pallini($(".misure .choice"), `misura-${q.id}`, Object.entries(NOMI_MISURA), q.misura, () => "",
      (m) => suCambia((d) => misura(d, q.id, m), { scivola: !daTasto }));
    const sfoglia = $("[data-chiave=sfoglia]");
    sfoglia.disabled = !q.serie.length;
    sfoglia.addEventListener("click", () => suSfoglia(q.id));
    const esporta = $("[data-chiave=esporta]");
    esporta.disabled = !q.serie.length;
    esporta.addEventListener("click", () => suEsporta(q.id));
  }

  function tutti(riquadri) {
    pannello.append(clona("t-p-tutti"));
    const esporta = $("[data-chiave=tutti]");
    esporta.disabled = !riquadri.some((q) => q.serie.length);
    esporta.addEventListener("click", () => suEsporta(null));
    $("tbody").append(...riquadri.map((q) => {
      const riga = clona("t-p-quadro").firstElementChild;
      riga.classList.add(`c-${q.colore}`);
      const nome = riga.querySelector("button");
      nome.querySelector(".nome").textContent = q.nome;
      nome.title = `Scegli il riquadro ${q.nome}`;
      nome.dataset.chiave = `riquadro-${q.id}`;
      nome.addEventListener("click", () => {
        suScegli(q.id);
        $("input[name=colore]:checked")?.focus();
      });
      riga.querySelector(".quante").textContent = numero.format(q.serie.length);
      const menu = riga.querySelector("select");
      menu.append(...Object.entries(NOMI_MISURA).map(([valore, testo]) => new Option(testo, valore)));
      menu.value = q.misura;
      menu.dataset.chiave = `misura-${q.id}`;
      menu.setAttribute("aria-label", `Misura delle stampe di ${q.nome}`);
      menu.addEventListener("change", () => suCambia((d) => misura(d, q.id, menu.value), { scivola: !daTasto }));
      const sfoglia = riga.querySelector(".sfoglia");
      sfoglia.dataset.chiave = `sfoglia-${q.id}`;
      sfoglia.setAttribute("aria-label", `Sfoglia ${q.nome}`);
      sfoglia.disabled = !q.serie.length;
      sfoglia.addEventListener("click", () => suSfoglia(q.id));
      return riga;
    }));
  }

  return {
    /** `stato` è {dati, stampe: gli id scelti, riquadro: quello scelto}, o null fuori da una parete. */
    mostra(stato) {
      const d = stato && disposte(stato.dati);
      const scelte = d ? d.stampe.filter((s) => stato.stampe.has(s.id)) : [];
      const scelto = d?.riquadri.find((q) => q.id === stato.riquadro);
      let nuova = "";
      if (scelto) nuova = `riquadro-${scelto.id}`;
      else if (scelte.length === 1) nuova = `stampa-${scelte[0].id}`;
      else if (scelte.length) nuova = "molte";
      else if (d?.riquadri.length) nuova = "tutti";
      const attivo = pannello.contains(document.activeElement) ? document.activeElement : null;
      // Chi sta scrivendo il nome non si trova il campo rifatto sotto le dita.
      if (attivo?.dataset.chiave?.startsWith("nome") && nuova === vista) return;
      const chiave = attivo?.dataset.chiave;
      vista = nuova;
      turno++;
      pannello.replaceChildren();
      pannello.hidden = !nuova;
      if (scelto) riquadro(scelto);
      else if (scelte.length === 1) stampa(scelte[0], d.riquadri.find((q) => q.id === scelte[0].riquadro));
      else if (scelte.length) {
        pannello.append(clona("t-p-molte"));
        $("h2").textContent = `${numero.format(scelte.length)} stampe selezionate`;
      } else if (nuova) tutti(d.riquadri);
      if (!scelto && scelte.length) suStampe(pannello, scelte);
      if (!chiave) return;
      const dopo = $(`[data-chiave="${chiave}"]`);
      (dopo?.disabled ? $(".passi button:not(:disabled)") : dopo)?.focus();
    },
  };
}
