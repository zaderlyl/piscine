// Compte sur la page des exos : le compte est obligatoire.
// Personne de connecté : retour à l'accueil. Comptes en panne (ou site servi sans PHP) :
// les exos restent accessibles, avec un avertissement, pour ne pas bloquer une séance.
// Ce n'est pas une protection : les exos sont des fichiers publics.
import { quiEstConnecte, seDeconnecter } from "./compte-api.js";

const ACCUEIL = "../index.html";
const zone = document.getElementById("zone-compte");

// L'accueil, en gardant l'exo demandé pour y revenir après la connexion
function accueilAvecRetour() {
  const exo = new URLSearchParams(location.search).get("exo");
  return exo ? `${ACCUEIL}?${new URLSearchParams({ exo })}` : ACCUEIL;
}

// textContent : un prénom ne peut jamais être interprété comme du HTML
function ajouterTexte(texte) {
  const element = document.createElement("span");
  element.textContent = texte;
  zone.append(element);
  return element;
}

function afficherCompte(utilisateur) {
  ajouterTexte(utilisateur.prenom);
  const bouton = document.createElement("button");
  bouton.type = "button";
  bouton.textContent = "Se déconnecter";
  bouton.addEventListener("click", async () => {
    bouton.disabled = true;
    const resultat = await seDeconnecter();
    if (resultat.ok) {
      location.assign(ACCUEIL);
    } else {
      bouton.disabled = false;
      bouton.textContent = "Déconnexion impossible, réessayer";
    }
  });
  zone.append(bouton);
}

// Une page reprise par le bouton « Précédent » est revérifiée (par exemple après une déconnexion)
window.addEventListener("pageshow", (evenement) => {
  if (evenement.persisted) location.reload();
});

const { disponible, utilisateur } = await quiEstConnecte();
if (utilisateur) {
  afficherCompte(utilisateur);
} else if (disponible) {
  // replace : « Précédent » ne ramène pas sur une page qui renverrait aussitôt ici
  location.replace(accueilAvecRetour());
} else {
  ajouterTexte("⚠ Comptes indisponibles : ta progression reste seulement dans ce navigateur.").className =
    "alerte-compte";
}
