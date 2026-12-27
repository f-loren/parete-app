// Contatore dei fotogrammi nell'angolo (Vista › Mostra fotogrammi): con questo si misura SPEC §13.2.
let tempi = [];
let campioni = [];
let ultimo = 0;
let inizio = 0;
let acceso = false;

const contatore = () => document.getElementById("fotogrammi");

function azzera() {
  tempi = [];
  campioni = [];
  ultimo = 0;
  inizio = performance.now();
}

function conta(t) {
  if (!acceso) return;
  tempi.push(t);
  while (tempi[0] < t - 1000) tempi.shift();
  if (t - ultimo >= 250) {
    ultimo = t;
    if (t - inizio >= 1000) {
      campioni.push({ t, fps: tempi.length });
      while (campioni[0].t < t - 10_000) campioni.shift();
    }
    const minimo = campioni.length ? Math.min(...campioni.map((c) => c.fps)) : tempi.length;
    contatore().textContent = `${tempi.length} fotogrammi/s · minimo ${minimo} (10 s)`;
  }
  requestAnimationFrame(conta);
}

export function mostraFotogrammi(si) {
  if (si === acceso) return;
  acceso = si;
  contatore().hidden = !si;
  if (si) {
    azzera();
    requestAnimationFrame(conta);
  }
}

// Finestra coperta o ridotta a icona: WebKit ferma i fotogrammi, e al ritorno segnerebbe «minimo 1».
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) azzera();
});
