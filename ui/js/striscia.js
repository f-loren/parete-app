// La striscia sotto la foto grande: le miniature dell'ambito, nel suo ordine (SPEC §17). Una sola
// fermata di Tab: le frecce restano della finestra. I nomi solo come testo.
import { indirizzo } from "./ponte.js";

function elemento(tipo, classe, testo) {
  const el = document.createElement(tipo);
  el.className = classe;
  if (testo !== undefined) el.textContent = testo;
  return el;
}

/** `scheda(foto)` come in tela.js; `suScelta(id)` quando si preme una miniatura. */
export function creaStriscia(striscia, { scheda, suScelta }) {
  let voci = new Map(); // id della stampa → {b, img, url}
  let corrente = null, firma = "", colFuoco = false;
  striscia.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (b) suScelta(Number(b.dataset.id));
  });

  /** Anche di nuovo: l'app risponde vuoto a ciò che non è in vista. */
  const chiedi = (v) => { if (v.url && !v.img.hasAttribute("src")) v.img.src = v.url; };

  function miniatura(s, i, totale) {
    const f = scheda(s.foto);
    const b = elemento("button", "");
    b.type = "button";
    b.tabIndex = -1;
    b.dataset.id = s.id;
    b.setAttribute("aria-label", `${f?.nome ?? "Foto"}, foto ${i + 1} di ${totale}`);
    // Larga quanto la foto già prima che arrivi: la corrente resta al centro.
    if (f?.w && f?.h) b.style.setProperty("--ar", f.w / f.h);
    const img = new Image();
    Object.assign(img, { alt: "", loading: "lazy", decoding: "async", draggable: false });
    img.addEventListener("error", () => img.removeAttribute("src")); // niente icona rotta
    b.append(img);
    const v = { b, img, url: f && indirizzo(f, "miniatura") };
    voci.set(s.id, v);
    chiedi(v);
    return b;
  }

  /** Le stampe di un riquadro (o le sparse) di seguito; `q` manca per le sparse. */
  function blocco(q, conNome) {
    const el = elemento("div", q ? `blocco c-${q.colore}` : "blocco");
    if (conNome) {
      const nome = q ? q.nome : "Fuori dai riquadri";
      el.setAttribute("role", "group");
      el.setAttribute("aria-label", nome);
      const riga = elemento("p", "nome-gruppo"), dentro = elemento("span", "");
      riga.title = nome;
      if (q) dentro.append(elemento("span", "swatch"));
      dentro.append(elemento("span", "nome", nome));
      riga.append(dentro);
      el.append(riga);
    }
    el.append(elemento("div", "fila"));
    return el;
  }

  function centra() {
    const v = voci.get(corrente);
    if (!v) return;
    const b = v.b.getBoundingClientRect(), s = striscia.getBoundingClientRect();
    striscia.scrollLeft += b.x + b.width / 2 - s.x - s.width / 2; // di scatto: niente scorrimento animato
  }

  return {
    centra,
    /** Si rifà solo se cambiano ambito, ordine, chiavi o nomi. Con `perGruppi` ogni riquadro ha il nome. */
    disegna(ordine, riquadri, perGruppi) {
      const nuova = JSON.stringify([
        perGruppi,
        ordine.map((s) => {
          const f = scheda(s.foto);
          return [s.id, s.riquadro, f?.chiave, f?.nome, f?.w, f?.h];
        }),
        riquadri.map((q) => [q.id, q.nome, q.colore]),
      ]);
      if (nuova === firma) return;
      firma = nuova;
      colFuoco = striscia.contains(document.activeElement);
      voci = new Map();
      corrente = null;
      const blocchi = [];
      ordine.forEach((s, i) => {
        if (!i || s.riquadro !== ordine[i - 1].riquadro) blocchi.push(blocco(riquadri.find((q) => q.id === s.riquadro), perGruppi));
        blocchi.at(-1).lastChild.append(miniatura(s, i, ordine.length));
      });
      striscia.replaceChildren(...blocchi);
    },
    /** La stampa a video: contornata, al centro, unica fermata di Tab. */
    segna(id) {
      const v = voci.get(id);
      if (!v) return;
      const prima = voci.get(corrente);
      if (prima) {
        prima.b.removeAttribute("aria-current");
        prima.b.tabIndex = -1;
      }
      corrente = id;
      v.b.setAttribute("aria-current", "true");
      v.b.tabIndex = 0;
      chiedi(v);
      if (colFuoco || striscia.contains(document.activeElement)) v.b.focus({ preventScroll: true });
      colFuoco = false;
      centra();
    },
    /** Chi non è arrivata si richiede. */
    ritenta() {
      for (const v of voci.values()) chiedi(v);
    },
    svuota() {
      voci = new Map();
      corrente = null;
      firma = "";
      striscia.replaceChildren();
    },
  };
}
