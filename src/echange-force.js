// Lancer un échange PTP à la main depuis le panneau (voir api/seance.php, action lancer_echange).
// Fonctions pures (testées) : qui attend un correcteur, et qui peut corriger. La liste vient de
// seance.entres ; le serveur revérifie tout.

const nomComplet = (compte) => `${compte.prenom} ${compte.nom}`;

// Les élèves dont l'exo est bloqué faute d'échange : ils ne peuvent plus avancer (échange annulé, ou
// correcteur pas venu). « bloque » : l'exo en attente ; « etat_ptp » libre : aucun échange en cours.
export function elevesBloques(entres) {
  return (entres ?? []).filter(
    (e) => e.role === "eleve" && typeof e.bloque === "string" && e.bloque !== "" && e.etat_ptp === "libre",
  );
}

// Ceux qui peuvent corriger $eleve : un autre élève, libre, avec la page des exos ouverte.
export function correcteursPossibles(entres, eleve) {
  return (entres ?? []).filter(
    (e) => e.role === "eleve" && e.id !== eleve.id && e.present === true && e.etat_ptp === "libre",
  );
}

// La phrase de confirmation, avec les deux noms et l'exo
export function phraseConfirmation(eleve, correcteur) {
  return `Lancer l'échange pour ${eleve.bloque} : ${nomComplet(eleve)} sera corrigé par ${nomComplet(correcteur)} ?`;
}
