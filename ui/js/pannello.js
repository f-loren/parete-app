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
  let dati = null; // quelli della parete aperta: sempre lo stesso oggetto (STATO.md)
  let daTasto = false; // da tastiera niente scivola (DESIGN.md)
  let pressione = 0; // un tasto tenuto sullo slider è un passo solo di Annulla, come le frecce sulla parete
  const aperte = {}; // «Dettagli» e «Scorciatoie» restano come le si è lasciate finché l'app è aperta
  pannello.addEventListener("keydown", (e) => { daTasto = true; if (!e.repeat) pressione++; }, true);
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
  /** La posizione nella serie: slider e campo dicono lo stesso numero; si scrive a numero scelto, non mentre si trascina. */
  function posto(s, q) {
    // Riletti ogni volta: i dati possono cambiare senza che il pannello si rifaccia, mentre si scrive o si preme.
    const adesso = () => {
      const serie = disposte(dati).riquadri.find((r) => r.serie.includes(s.id))?.serie ?? q.serie;
      return { n: serie.length, ora: Math.max(0, serie.indexOf(s.id)) + 1 };
    };
    const riga = $(".posto"), campo = $("[data-chiave=posto-campo]"), slider = $("[data-chiave=posto]");
    riga.classList.add(`c-${q.colore}`);
    const nome = $('[data-dato="riquadro"]');
    nome.textContent = nome.title = q.nome;
    const mostra = (a, { n } = adesso()) => {
      $('[data-dato="di"]').textContent = `di ${numero.format(n)}`;
      campo.max = slider.max = n;
      campo.disabled = slider.disabled = n === 1;
      slider.style.setProperty("--p", n > 1 ? (a - 1) / (n - 1) : 0);
      slider.setAttribute("aria-valuetext", `${a} di ${n}`);
    };
    const scrivi = (a) => {
      // `defaultValue` è il numero scritto nei dati: se il campo è diverso, lo si sta scrivendo.
      mostra(a); // prima il massimo, se no lo slider taglia il numero
      campo.value = campo.defaultValue = slider.value = a;
    };
    scrivi(adesso().ora);
    /** `dopo`: dal campo il fuoco può stare passando al controllo seguente, che non va tolto di sotto. */
    const vai = (voluto, dopo) => {
      const { n, ora } = adesso();
      const a = Number.isNaN(voluto) ? ora : Math.min(n, Math.max(1, Math.round(voluto)));
      scrivi(a);
      if (a === ora) return;
      suCambia((d) => spostaDi(d, s.id, a - ora, 0), { dopo, scivola: !daTasto, gruppo: daTasto ? `posto-${pressione}` : undefined });
      annuncia(`Riquadro ${q.nome}, foto ${a} di ${n}`);
    };
    slider.addEventListener("input", () => { campo.value = campo.defaultValue = slider.value; mostra(Number(slider.value)); });
    slider.addEventListener("change", () => vai(Number(slider.value)));
    campo.addEventListener("change", () => vai(campo.value === "" ? NaN : Number(campo.value), true));
    campo.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      scrivi(adesso().ora);
      campo.blur();
    });
    // Un campo lasciato vuoto non sempre dice «change»: torna comunque al numero che vale.
    campo.addEventListener("blur", () => { if (campo.value === "") scrivi(adesso().ora); });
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
      if (f.w && f.h) img.style.setProperty("--r", f.w / f.h); // il posto c'è prima che arrivi: lo slider sotto non salta
      img.src = indirizzo(f, "miniatura");
    } else $(".anteprima-cornice").hidden = true;
    $("[data-chiave=grande]").addEventListener("click", () => suGrande(s.id));
    testo("file", f?.nome ?? "Foto");
    if (q) {
      posto(s, q);
      testo("uscita", nomeUscita(q.nome, s.posto, q.serie.length, f?.nome));
    } else testo("riquadro", "Nessuno, è sparsa");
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
      dati = stato?.dati ?? null;
      const d = stato && disposte(dati);
      const scelte = d ? d.stampe.filter((s) => stato.stampe.has(s.id)) : [];
      const scelto = d?.riquadri.find((q) => q.id === stato.riquadro);
      let nuova = "";
      if (scelto) nuova = `riquadro-${scelto.id}`;
      else if (scelte.length === 1) nuova = `stampa-${scelte[0].id}`;
      else if (scelte.length) nuova = "molte";
      else if (d?.riquadri.length) nuova = "tutti";
      const attivo = pannello.contains(document.activeElement) ? document.activeElement : null;
      // Chi sta scrivendo il nome o la posizione non si trova il campo rifatto sotto le dita.
      const scrive = attivo?.dataset.chiave?.startsWith("nome") || (attivo?.type === "number" && attivo.value !== attivo.defaultValue);
      if (scrive && nuova === vista) return;
      const chiave = attivo?.dataset.chiave;
      vista = nuova;
      turno++;
      for (const d of pannello.querySelectorAll("details[data-sezione]")) aperte[d.dataset.sezione] = d.open;
      pannello.replaceChildren();
      pannello.hidden = !nuova;
      if (scelto) riquadro(scelto);
      else if (scelte.length === 1) stampa(scelte[0], d.riquadri.find((q) => q.id === scelte[0].riquadro));
      else if (scelte.length) {
        pannello.append(clona("t-p-molte"));
        $("h2").textContent = `${numero.format(scelte.length)} stampe selezionate`;
      } else if (nuova) tutti(d.riquadri);
      if (!scelto && scelte.length) suStampe(pannello, scelte);
      const aiuti = pannello.querySelectorAll(".suggerimento");
      if (aiuti.length) {
        pannello.append(clona("t-scorciatoie"));
        $("[data-sezione=scorciatoie] .sezione-c").append(...aiuti);
      }
      for (const d of pannello.querySelectorAll("details[data-sezione]")) d.open = Boolean(aperte[d.dataset.sezione]);
      if (chiave) $(`[data-chiave="${chiave}"]`)?.focus();
    },
  };
}
