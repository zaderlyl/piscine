// Le rendez-vous entre compte-exos.js, qui synchronise la progression, et script.js, qui doit
// connaître celle du serveur pour choisir l'exo à ouvrir quand l'adresse n'en précise aucun.
const DELAI_MAX = 3000; // au-delà, on choisit avec la progression du navigateur

let terminer;
const terminee = new Promise((resoudre) => (terminer = resoudre));

// La première synchronisation est finie (réussie ou non), ou il n'y en aura pas
export function signalerPremiereSynchro() {
  terminer();
}

export async function attendrePremiereSynchro(delaiMax = DELAI_MAX) {
  let minuteur;
  const delai = new Promise((resoudre) => (minuteur = setTimeout(resoudre, delaiMax)));
  await Promise.race([terminee, delai]);
  clearTimeout(minuteur);
}
