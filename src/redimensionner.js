// Barre à glisser pour agrandir ou réduire un panneau.
// Glisser la barre change une variable CSS sur <html>, par exemple --h-variables.
// axe "x" : largeur, axe "y" : hauteur.
// sens : 1 si glisser vers la droite ou le bas agrandit le panneau, -1 sinon.
// min : taille minimale en px. max : taille maximale en px, ou une fonction qui la calcule
// (utile quand la fenêtre change de taille). Sans max, le panneau peut sortir de l'écran.
// La barre s'utilise aussi au clavier : Tab pour la atteindre, puis les flèches (Maj pour aller plus vite).
export function glissable(barre, panneau, { axe, variable, sens = 1, min = 60, max = Infinity }) {
  const limiter = (valeur) => Math.max(min, Math.min(typeof max === "function" ? max() : max, valeur));

  // Quand la fenêtre rétrécit, ramène le panneau à sa limite (sinon il sort de l'écran)
  window.addEventListener("resize", () => {
    const actuelle = parseFloat(document.documentElement.style.getPropertyValue(variable));
    if (Number.isNaN(actuelle)) return;
    const limitee = limiter(actuelle);
    if (limitee !== actuelle) document.documentElement.style.setProperty(variable, limitee + "px");
  });

  // Accessibilité : la barre est un séparateur qu'on peut atteindre avec Tab et déplacer avec les flèches
  barre.tabIndex = 0;
  barre.setAttribute("role", "separator");
  barre.setAttribute("aria-orientation", axe === "x" ? "vertical" : "horizontal");
  if (barre.title) barre.setAttribute("aria-label", barre.title);
  const [moins, plus] = axe === "x" ? ["ArrowLeft", "ArrowRight"] : ["ArrowUp", "ArrowDown"];
  barre.addEventListener("keydown", (e) => {
    if (e.key !== moins && e.key !== plus) return;
    e.preventDefault();
    const rect = panneau.getBoundingClientRect();
    const taille = axe === "x" ? rect.width : rect.height;
    const pas = (e.shiftKey ? 80 : 20) * (e.key === plus ? 1 : -1) * sens;
    document.documentElement.style.setProperty(variable, limiter(taille + pas) + "px");
  });

  barre.addEventListener("pointerdown", (depart) => {
    depart.preventDefault();
    barre.setPointerCapture(depart.pointerId);

    const rect = panneau.getBoundingClientRect();
    const taille = axe === "x" ? rect.width : rect.height;
    const origine = axe === "x" ? depart.clientX : depart.clientY;

    const bouger = (e) => {
      const position = axe === "x" ? e.clientX : e.clientY;
      const nouvelle = limiter(taille + (position - origine) * sens);
      document.documentElement.style.setProperty(variable, nouvelle + "px");
    };

    const relacher = () => {
      barre.removeEventListener("pointermove", bouger);
      barre.removeEventListener("pointerup", relacher);
    };

    barre.addEventListener("pointermove", bouger);
    barre.addEventListener("pointerup", relacher);
  });
}
