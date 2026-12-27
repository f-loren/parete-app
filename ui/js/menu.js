// I menu che si aprono da un pulsante: Riordina, uno per tutti i riquadri (decisione 34), e le pareti (61).

/** La coordinata `v` di un menu largo `misura`, tenuta a 8 punti dai bordi di `spazio`. */
export const dentro = (v, misura, spazio) => Math.max(8, Math.min(v, spazio - misura - 8));

/** `suScelta(la voce, il pulsante che ha aperto il menu, col puntatore)`. */
export function creaMenu(menu, suScelta) {
  let da = null; // il pulsante che l'ha aperto
  const voci = () => [...menu.querySelectorAll("button:not(:disabled)")];

  function chiudi(ridaiFuoco = false) {
    if (!da) return;
    menu.hidden = true;
    da.setAttribute("aria-expanded", "false");
    if (ridaiFuoco) da.focus({ preventScroll: true });
    da = null;
  }

  menu.addEventListener("click", (e) => {
    const voce = e.target.closest("button");
    if (!voce || !da) return;
    const chi = da;
    chiudi(true);
    suScelta(voce, chi, e.detail > 0); // da tastiera il clic ha detail 0
  });
  menu.addEventListener("keydown", (e) => {
    const tutte = voci(), i = tutte.indexOf(document.activeElement), n = tutte.length;
    const vai = { ArrowDown: i + 1, ArrowUp: i + n - 1, Home: 0, End: n - 1 }[e.key];
    if (vai !== undefined) tutte[vai % n].focus();
    else if (e.key === "Escape" || e.key === "Tab") chiudi(true);
    else return;
    e.preventDefault();
  });
  // Un clic altrove, o la vista che si muove sotto il menu, lo chiudono. La rotella sul menu lo scorre.
  document.addEventListener("pointerdown", (e) => {
    if (da && !menu.contains(e.target) && !da.contains(e.target)) chiudi();
  }, true);
  for (const tipo of ["wheel", "gesturestart", "resize"]) {
    addEventListener(tipo, (e) => { if (!(e.target instanceof Node && menu.contains(e.target))) chiudi(); }, { capture: true, passive: true });
  }

  return {
    chiudi,
    /** Apre sotto il pulsante (sopra, se sotto non ci sta), col bordo sinistro di `allineato`; sullo stesso pulsante richiude. */
    apri(pulsante, allineato = pulsante) {
      const stesso = da === pulsante;
      chiudi(stesso);
      if (stesso) return;
      da = pulsante;
      da.setAttribute("aria-expanded", "true");
      menu.hidden = false;
      const zona = menu.offsetParent.getBoundingClientRect(), b = da.getBoundingClientRect();
      const sotto = b.bottom - zona.top + 4;
      const y = sotto + menu.offsetHeight + 8 > zona.height ? b.top - zona.top - menu.offsetHeight - 4 : sotto;
      menu.style.left = `${dentro(allineato.getBoundingClientRect().left - zona.left, menu.offsetWidth, zona.width)}px`;
      menu.style.top = `${dentro(y, menu.offsetHeight, zona.height)}px`;
      const prima = menu.querySelector("[aria-current]") ?? voci()[0];
      prima.focus({ preventScroll: true });
      prima.scrollIntoView({ block: "nearest" });
    },
  };
}
