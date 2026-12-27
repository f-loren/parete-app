// Muove la vista con eventi finti, un fotogramma alla volta, e conta i fotogrammi del browser.
import { creaTela } from "./js/tela.js";

const di = (t) => fetch("/", { method: "POST", body: t });
addEventListener("error", (e) => di(`ERRORE ${e.message}: i numeri qui sotto non valgono`));
addEventListener("unhandledrejection", (e) => di(`ERRORE ${e.reason}`).then(() => di("FINE")));
// La parete, il menu e il modello del riquadro sono quelli dell'app: copiati qui invecchierebbero.
const app = new DOMParser().parseFromString(await (await fetch("/index.html")).text(), "text/html");
document.querySelector(".window").append(...["parete", "menu-riordina", "t-riquadro"].map((id) => document.adoptNode(app.getElementById(id))));
document.getElementById("invito").remove();

const parete = document.getElementById("parete"), mondo = parete.querySelector(".mondo");
// Sul Mac (22/12) le foto costano se lo sfondo della tela non è un'immagine e, se non sono su canvas.
// «com'è» torna alla fine, per vedere se il risultato dipende dall'ordine.
const VARIANTI = {
  "com'è (1)": "",
  "senza canvas": ".mat canvas { display: none !important; } .mat img[hidden] { display: block !important; }",
  "com'è (2)": "",
};
const solo = new URLSearchParams(location.search).get("solo");
const stile = document.head.appendChild(document.createElement("style"));
parete.setPointerCapture = parete.releasePointerCapture = () => {}; // il puntatore finto non si cattura
parete.hasPointerCapture = () => false;
const stampe = Array.from({ length: 500 }, (_, i) => ({
  id: i + 1, foto: i + 1, x: (i % 28) * 166, y: Math.floor(i / 28) * 128, w: 142, h: 98, angolo: ((i * 37) % 60) / 10 - 3,
}));
const tela = creaTela(parete, { scheda: (id) => ({ id, nome: String(id), chiave: "1" }), suScelta() {}, suSposta() {} });
tela.mostra({ stampe, riquadri: [] });

const raf = () => new Promise((ok) => requestAnimationFrame(ok));
const attendi = (ms) => new Promise((ok) => setTimeout(ok, ms));
const scala = () => new DOMMatrix(mondo.style.transform).a;
const zona = parete.getBoundingClientRect(), cx = zona.left + zona.width / 2, cy = zona.top + zona.height / 2;
const rotella = (deltaX, deltaY, ctrlKey = false) =>
  parete.dispatchEvent(new WheelEvent("wheel", { deltaX, deltaY, ctrlKey, clientX: cx, clientY: cy, bubbles: true, cancelable: true }));
const punta = (tipo, x, y) =>
  (tipo === "pointerdown" ? document.elementFromPoint(x, y) ?? parete : parete)
    .dispatchEvent(new PointerEvent(tipo, { pointerId: 1, button: 0, clientX: x, clientY: y, bubbles: true, cancelable: true }));

/** Fotogrammi al secondo in 1,2 s: media e, dal fotogramma più lungo, il peggiore. */
async function misura(passo) {
  await raf();
  const inizio = performance.now();
  let prima = inizio, n = 0, lungo = 0;
  while (performance.now() - inizio < 1200) {
    passo(n++);
    await raf();
    const t = performance.now();
    lungo = Math.max(lungo, t - prima);
    prima = t;
  }
  return `${Math.round(n / (prima - inizio) * 1000)} (${Math.round(lungo)} ms)`;
}
async function vai(z) {
  tasto("0", true);
  await raf(); await raf();
  for (let i = 0; i < 3; i++) { rotella(0, -Math.log(z / scala()) / 0.01, true); await raf(); await raf(); }
  await attendi(500);
}

const tasto = (key, metaKey = false) => document.body.dispatchEvent(new KeyboardEvent("keydown", { key, metaKey, bubbles: true, cancelable: true })); // dal body, come nell'app
await attendi(1500);
await di(`${navigator.userAgent}\nfinestra ${innerWidth}×${innerHeight} @${devicePixelRatio} · fermo: ${await misura(() => {})}`);
for (const [nome, css] of Object.entries(VARIANTI)) {
  if (solo && nome !== solo) continue;
  stile.textContent = css;
  for (const z of [0.31, 0.39, 0.61]) {
    await vai(z);
    const onda = (n) => (Math.floor(n / 20) % 2 ? 1 : -1);
    const sposto = await misura((n) => rotella(onda(n) * 12, onda(n) * 6));
    await attendi(300);
    const zoom = await misura((n) => rotella(0, onda(n) * 1.5, true));
    await vai(z); // la prova di zoom ha cambiato la scala
    tasto("a", true);
    const s = [...mondo.children].map((e) => e.getBoundingClientRect()).find((r) => r.left > cx - 100 && r.top > cy - 80);
    const [x, y] = [s.left + s.width / 2, s.top + s.height / 2];
    const presa = document.elementFromPoint(x, y).closest(".stampa"), dove = presa.style.transform;
    punta("pointerdown", x, y);
    const tutte = await misura((n) => punta("pointermove", x + 5 + (n % 40) * 3, y + 5 + (n % 40) * 2));
    if (presa.style.transform === dove) await di("ERRORE: nessuna stampa si è mossa, il trascinamento non vale");
    punta("pointercancel", x, y);
    tasto("Escape");
    await di(`${nome.padEnd(26)} ${Math.round(z * 100)}%  sposto ${sposto.padEnd(14)} zoom ${zoom.padEnd(14)} trascino tutte ${tutte}`);
  }
}
document.title = "Finito";
await di("FINE");
