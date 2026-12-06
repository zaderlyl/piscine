// Section « Mes échanges » de la page Compte : l'historique des échanges PTP de l'élève
// (voir api/ptp-historique.php). L'autre personne n'est jamais nommée.
// Tout le texte venu du serveur ou des fichiers d'exos passe par textContent.
import { lireHistoriquePtp } from "./compte-api.js";
import { chargerTitre } from "./parcours-commun.js";
import { trierEchanges, libelleEchange, formaterDate } from "./historique-ptp.js";
import { creerIllustration } from "./illustration.js";

function noeud(balise, classe, texte) {
  const element = document.createElement(balise);
  if (classe) element.className = classe;
  if (texte !== undefined) element.textContent = texte;
  return element;
}

function creerLigne(echange, titre) {
  const { titre: phrase, resultat, valide } = libelleEchange(echange);
  const ligne = noeud("li", "echange");

  const exo = noeud("span", "echange-exo");
  exo.append(noeud("span", "echange-numero", echange.exo.split("/").at(-1)), noeud("span", "echange-nom", titre || echange.exo));

  ligne.append(exo, noeud("span", "echange-phrase", phrase));
  if (resultat) {
    ligne.append(noeud("span", `echange-resultat ${valide === true ? "valide" : valide === false ? "pas-valide" : ""}`.trim(), resultat));
  }
  const date = formaterDate(echange.termine_le);
  if (date) {
    const heure = noeud("time", "echange-date", date);
    heure.dateTime = new Date(echange.termine_le).toISOString();
    ligne.append(heure);
  }
  return ligne;
}

// utilisateur : le compte connecté. quandDeconnecte() : la session n'existe plus.
// Renvoie la fonction qui recharge la liste.
export function monterEchanges({ utilisateur, quandDeconnecte }) {
  const section = document.getElementById("section-echanges");
  const chargement = document.getElementById("echanges-chargement");
  const liste = document.getElementById("liste-echanges");
  const vide = document.getElementById("echanges-vide");
  const erreur = document.getElementById("echanges-erreur");
  const texteErreur = document.getElementById("echanges-erreur-texte");
  const reessayer = document.getElementById("btn-echanges-reessayer");

  // Seuls les élèves ont des échanges
  section.hidden = utilisateur.role !== "eleve";
  if (section.hidden) return () => {};

  function montrer(quoi) {
    chargement.hidden = quoi !== "chargement";
    liste.hidden = quoi !== "liste";
    vide.hidden = quoi !== "vide";
    erreur.hidden = quoi !== "erreur";
  }

  async function charger() {
    montrer("chargement");
    const resultat = await lireHistoriquePtp(utilisateur.id);
    if (resultat.autreCompte) {
      location.reload();
      return;
    }
    if (resultat.deconnecte) {
      quandDeconnecte();
      return;
    }
    if (!resultat.ok) {
      texteErreur.textContent = "Impossible de charger tes échanges pour le moment.";
      montrer("erreur");
      return;
    }
    if (!resultat.echanges.length) {
      if (!vide.querySelector(".illustration")) vide.prepend(creerIllustration());
      montrer("vide");
      return;
    }
    const echanges = trierEchanges(resultat.echanges);
    const titres = await Promise.all(echanges.map((e) => chargerTitre(e.exo)));
    liste.replaceChildren(...echanges.map((e, i) => creerLigne(e, titres[i])));
    montrer("liste");
  }

  reessayer.addEventListener("click", charger);
  charger();
  return charger;
}
