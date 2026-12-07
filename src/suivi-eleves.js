// Suivi des élèves dans le panneau : le compteur d'exos réussis. Fonctions pures (testées).
// Le total vient de exos/index.json ; il peut manquer (fichier illisible), le compteur reste alors sans barre.

// Un exo retiré de index.json peut rester réussi dans la base : on plafonne au total.
function plafonner(reussis, total) {
  const nombre = Math.max(0, Number(reussis) || 0);
  return total > 0 ? Math.min(nombre, total) : nombre;
}

// 12, 151 → « 12 / 151 » ; 12, null → « 12 réussis » ; 1, null → « 1 réussi »
export function libelleProgression(reussis, total) {
  const nombre = plafonner(reussis, total);
  if (!(total > 0)) return `${nombre} ${nombre > 1 ? "réussis" : "réussi"}`;
  return `${nombre} / ${total}`;
}

// Le pourcentage de la barre (0 à 100, entier), ou null sans total
export function pourcentage(reussis, total) {
  if (!(total > 0)) return null;
  return Math.round((plafonner(reussis, total) / total) * 100);
}
