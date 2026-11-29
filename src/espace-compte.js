// Range les données du navigateur séparément pour chaque compte : progression, brouillons et
// raccourcis Emmet. Sur un poste partagé, chacun ne voit que les siennes.
// Sans compte, on garde les clés d'origine : c'est la réserve « sans compte ».

const CLE_COMPTE = "piscine-compte-courant";

function stockageNavigateur() {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null; // stockage bloqué par le navigateur
  }
}

// Le dernier compte connecté sur ce navigateur (identifiant en texte), ou null. Il reste connu
// quand les comptes ne répondent pas, pour que l'élève retrouve ses données.
export function lireCompteCourant(stockage = stockageNavigateur()) {
  try {
    const valeur = stockage?.getItem(CLE_COMPTE);
    return /^\d+$/.test(valeur ?? "") ? valeur : null;
  } catch {
    return null;
  }
}

// id : identifiant du compte connecté, ou null après une déconnexion.
// Renvoie true si le compte courant a vraiment changé.
export function definirCompteCourant(id, stockage = stockageNavigateur()) {
  const avant = lireCompteCourant(stockage);
  try {
    if (id === null) stockage?.removeItem(CLE_COMPTE);
    else stockage?.setItem(CLE_COMPTE, String(id));
  } catch {
    return false;
  }
  return lireCompteCourant(stockage) !== avant;
}

// Le compte est lu une seule fois par page. Si un autre onglet en change, cette page continue
// d'écrire au bon endroit jusqu'à son rechargement.
const COMPTE_DE_LA_PAGE = lireCompteCourant();

// La clé sous laquelle ranger « nom » pour un compte (null : réserve sans compte)
export function cleLocale(nom, compte = COMPTE_DE_LA_PAGE) {
  return compte === null ? nom : `piscine-compte:${compte}:${nom}`;
}

// Vrai si l'événement « storage » signale un changement de compte fait dans un autre onglet
export function estChangementDeCompte(evenement) {
  return evenement.key === CLE_COMPTE && lireCompteCourant() !== COMPTE_DE_LA_PAGE;
}
