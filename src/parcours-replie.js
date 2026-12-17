// Bouton pour replier la liste du parcours (page d'un exo). Le choix est gardé dans le navigateur ;
// sans choix, la liste est repliée sur un écran étroit, pour laisser la place à l'éditeur.
const CLE = "piscine-parcours-replie";
const LARGEUR_MINI = 1200;

// enregistre : « oui », « non » ou rien. Un choix enregistré l'emporte sur la largeur de l'écran.
export function estReplie(enregistre, largeur) {
  if (enregistre === "oui") return true;
  if (enregistre === "non") return false;
  return largeur < LARGEUR_MINI;
}

export function brancherBoutonParcours({ bouton, corps, stockage = null }) {
  if (!bouton) return;
  const s = stockage ?? (typeof localStorage !== "undefined" ? localStorage : null);
  const lire = () => {
    try {
      return s?.getItem(CLE) ?? null;
    } catch {
      return null; // stockage bloqué : on suit la largeur de l'écran
    }
  };
  const afficher = (replie) => {
    corps.classList.toggle("parcours-replie", replie);
    bouton.setAttribute("aria-expanded", String(!replie));
    bouton.title = replie ? "Afficher le parcours" : "Replier le parcours";
    bouton.setAttribute("aria-label", bouton.title);
  };
  afficher(estReplie(lire(), window.innerWidth));
  bouton.addEventListener("click", () => {
    const replie = !corps.classList.contains("parcours-replie");
    afficher(replie);
    try {
      s?.setItem(CLE, replie ? "oui" : "non");
    } catch {
      // stockage bloqué : le choix vaut pour cette page seulement
    }
  });
}
