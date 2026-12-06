// Illustration tirée au hasard pour les pages et messages « indisponibles » (404, hors ligne, comptes
// qui ne répondent pas). Les images sont dans assets/illustrations/ : pour en ajouter ou en remplacer,
// déposer un SVG là-bas et l'ajouter à la liste ci-dessous.

export const ILLUSTRATIONS = [
  { fichier: "bouee.svg", texte: "Une bouée" },
  { fichier: "plongeoir.svg", texte: "Un plongeoir" },
  { fichier: "vagues.svg", texte: "Des vagues" },
  { fichier: "palmes.svg", texte: "Une paire de palmes" },
  { fichier: "lunettes.svg", texte: "Des lunettes de piscine" },
];

const CLE_DERNIERE = "piscine-derniere-illustration";

// Choisit une illustration au hasard, différente de la précédente quand il y a le choix.
// alea : fonction qui renvoie un nombre dans [0, 1[ (Math.random par défaut, injectable pour les tests)
export function tirerIllustration(derniere = null, alea = Math.random, liste = ILLUSTRATIONS) {
  const choix = liste.length > 1 ? liste.filter((i) => i.fichier !== derniere) : liste;
  return choix[Math.min(Math.floor(alea() * choix.length), choix.length - 1)];
}

function stockageSession() {
  try {
    return typeof sessionStorage !== "undefined" ? sessionStorage : null;
  } catch {
    return null; // stockage bloqué par le navigateur
  }
}

// Une image <img> prête à insérer. Elle est décorative : la phrase d'à côté dit déjà l'essentiel.
export function creerIllustration(stockage = stockageSession(), alea = Math.random) {
  let derniere = null;
  try {
    derniere = stockage?.getItem(CLE_DERNIERE) ?? null;
  } catch {
    // tant pis : on pourra retomber sur la même
  }
  const choisie = tirerIllustration(derniere, alea);
  try {
    stockage?.setItem(CLE_DERNIERE, choisie.fichier);
  } catch {
    // stockage plein ou bloqué
  }
  const image = document.createElement("img");
  image.className = "illustration";
  image.src = new URL(`../assets/illustrations/${choisie.fichier}`, import.meta.url).href;
  image.alt = "";
  image.width = 240;
  image.height = 160;
  return image;
}
