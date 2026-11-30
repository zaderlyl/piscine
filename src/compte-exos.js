// Compte sur la page des exos : le compte est obligatoire.
// Personne de connecté : retour à l'accueil. Comptes en panne (ou site servi sans PHP) :
// les exos restent accessibles, avec un avertissement, pour ne pas bloquer une séance.
// Ce n'est pas une protection : les exos sont des fichiers publics.
import { quiEstConnecte, seDeconnecter } from "./compte-api.js";
import { definirCompteCourant, estChangementDeCompte } from "./espace-compte.js";
import { creerSynchro } from "./synchro.js";
import { signalerPremiereSynchro } from "./premiere-synchro.js";
import { doitChoisirClasse } from "./classes.js";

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
      definirCompteCourant(null);
      location.assign(ACCUEIL);
    } else {
      bouton.disabled = false;
      bouton.textContent = "Déconnexion impossible, réessayer";
    }
  });
  zone.append(bouton);
}

// Envoie les réussites au serveur et récupère les siennes : à l'ouverture, puis à chaque réussite
function demarrerSynchro(utilisateur) {
  const synchroniser = creerSynchro(utilisateur.id);
  const lancer = async () => {
    const { ajoutes } = await synchroniser();
    // script.js met alors à jour le menu et le bouton « Exo suivant »
    if (ajoutes) window.dispatchEvent(new Event("piscine:progression-recue"));
  };
  window.addEventListener("piscine:reussite", lancer);
  lancer().finally(signalerPremiereSynchro);
}

// Une page reprise par le bouton « Précédent » est revérifiée (par exemple après une déconnexion)
window.addEventListener("pageshow", (evenement) => {
  if (evenement.persisted) location.reload();
});

// Un autre onglet a changé de compte : cette page affiche encore les données de l'ancien
window.addEventListener("storage", (evenement) => {
  if (estChangementDeCompte(evenement)) location.reload();
});

const { disponible, utilisateur } = await quiEstConnecte();
if (utilisateur) {
  // La page a été chargée avec les données d'un autre compte : on la recharge avec les bonnes
  if (definirCompteCourant(utilisateur.id)) {
    location.reload();
  } else if (doitChoisirClasse(utilisateur)) {
    location.replace(accueilAvecRetour()); // la classe se choisit sur l'accueil
  } else {
    afficherCompte(utilisateur);
    demarrerSynchro(utilisateur);
  }
} else if (disponible) {
  definirCompteCourant(null);
  // replace : « Précédent » ne ramène pas sur une page qui renverrait aussitôt ici
  location.replace(accueilAvecRetour());
} else {
  signalerPremiereSynchro(); // pas de comptes : inutile de faire attendre
  ajouterTexte("⚠ Comptes indisponibles : ta progression reste seulement dans ce navigateur.").className =
    "alerte-compte";
}
