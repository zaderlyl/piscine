// Onglet « Badges » de la page Compte (voir api/badges.php). Les profs et l'admin n'en ont pas.
// Tout le texte venu du serveur passe par textContent.
import { chargerBadges } from "./compte-api.js";
import { regrouperBadges, compterBadges } from "./badges.js";
import { estPersonnel } from "./roles.js";

function noeud(balise, classe, texte) {
  const element = document.createElement(balise);
  if (classe) element.className = classe;
  if (texte !== undefined) element.textContent = texte;
  return element;
}

function creerCarte(badge) {
  const carte = noeud("li", badge.obtenu ? "badge-carte obtenu" : "badge-carte");
  carte.append(
    noeud("strong", "", badge.nom),
    noeud("span", "", badge.condition ?? "Secret à découvrir."),
    // dit en toutes lettres : la bordure seule ne suffit pas
    noeud("span", "", badge.obtenu ? "Obtenu" : "Pas encore"),
  );
  return carte;
}

function creerFamille({ titre, badges }) {
  const bloc = noeud("div", "famille-badges");
  const liste = noeud("ul", "liste-badges");
  liste.append(...badges.map(creerCarte));
  bloc.append(noeud("h3", "", titre), liste);
  return bloc;
}

export async function monterBadges({ utilisateur, quandDeconnecte }) {
  if (estPersonnel(utilisateur)) {
    document.getElementById("onglet-badges").hidden = true;
    window.dispatchEvent(new Event("onglets-modifies"));
    return;
  }
  const etat = document.getElementById("badges-etat");
  const resultat = await chargerBadges();
  if (resultat.deconnecte) return quandDeconnecte();
  if (!resultat.ok) {
    etat.textContent = resultat.erreur;
    return;
  }
  etat.textContent = compterBadges(resultat.badges);
  document.getElementById("badges-familles").replaceChildren(...regrouperBadges(resultat.badges).map(creerFamille));
}
