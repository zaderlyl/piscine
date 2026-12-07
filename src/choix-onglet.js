// Logique des onglets de la page Compte, sans le DOM (pour pouvoir la tester).

// Le groupe demandé par l'adresse (« #securite »), ou le groupe par défaut si l'ancre est inconnue ou absente
export function groupeDepuisAncre(ancre, groupes, defaut = groupes[0]) {
  const nom = String(ancre ?? "").replace(/^#/, "");
  return groupes.includes(nom) ? nom : defaut;
}

// Le groupe atteint avec une flèche, Début ou Fin ; null pour toute autre touche. La navigation fait le tour.
export function groupeVoisin(touche, courant, groupes) {
  const position = groupes.indexOf(courant);
  if (position === -1) return null;
  if (touche === "ArrowRight") return groupes[(position + 1) % groupes.length];
  if (touche === "ArrowLeft") return groupes[(position - 1 + groupes.length) % groupes.length];
  if (touche === "Home") return groupes[0];
  if (touche === "End") return groupes[groupes.length - 1];
  return null;
}
