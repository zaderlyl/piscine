// Compte sur les pages du site. Le compte est obligatoire partout ; la session de cours seulement
// sur la page d'un exo (<body data-session="requise">). Les autres pages s'ouvrent sans session,
// la pastille « Session ouverte » indique juste si on y est.
// Personne de connecté, ou pas entré dans la session sur la page d'un exo : retour à l'accueil.
// La page reste masquée tant que ce n'est pas vérifié. Comptes en panne : la page reste masquée aussi, sauf sur son
// propre ordinateur (voir verrou.js). Le verrou est à supprimer après le prototype.
// Ce n'est pas une protection : les exos sont des fichiers publics.
import { quiEstConnecte, seDeconnecter, appelerSeance } from "./compte-api.js";
import { estLocal } from "./verrou.js";
import { definirCompteCourant, estChangementDeCompte } from "./espace-compte.js";
import { creerSynchro } from "./synchro.js";
import { signalerPremiereSynchro } from "./premiere-synchro.js";
import { doitChoisirClasse } from "./classes.js";
import { estPersonnel } from "./roles.js";
import { monterBanniere } from "./banniere-session.js";
import { afficherPastilleSession } from "./pastille-session.js";
import { creerIllustration } from "./illustration.js";
import "./bandeau-hors-ligne.js";

const ACCUEIL = "../index.html";
const zone = document.getElementById("zone-compte");
const DELAI_ALERTE = 8000; // « Comptes indisponibles » reste affiché ce temps, puis disparaît
const DELAI_SESSION = 10000; // la session se ferme : retour à l'accueil sans recharger
const SESSION_REQUISE = document.body.dataset.session === "requise";

function deverrouiller() {
  document.body.classList.remove("verrouille");
}

// La page reste masquée, avec une explication et un bouton pour réessayer
function resterVerrouille(texte) {
  const verrou = document.getElementById("verrou");
  // Une illustration au-dessus du texte, une seule même si la page est revérifiée
  if (!verrou.querySelector(".illustration")) verrou.prepend(creerIllustration());
  document.getElementById("verrou-texte").textContent = texte;
  document.getElementById("verrou-actions").hidden = false;
}

// Revérifie l'accès tant que la page est ouverte. Sur une panne passagère, on ne coupe pas
// un élève au travail : seule une réponse claire du serveur le renvoie à l'accueil.
// Sur une page sans session obligatoire, on met seulement la pastille à jour.
function surveillerSession(id) {
  setTimeout(async () => {
    const resultat = await appelerSeance(id, "etat");
    if (resultat.autreCompte) {
      location.reload();
      return;
    }
    if (resultat.deconnecte || (SESSION_REQUISE && resultat.ok && !resultat.acces)) {
      location.replace(accueilAvecRetour());
      return;
    }
    if (resultat.ok) afficherPastille(resultat.acces, resultat.salle);
    surveillerSession(id);
  }, DELAI_SESSION);
}

function afficherPastille(dansLaSession, salle = null) {
  afficherPastilleSession(dansLaSession, salle);
}

async function ouvrirSiDansLaSession(utilisateur) {
  const resultat = await appelerSeance(utilisateur.id, "etat");
  if (resultat.autreCompte) {
    location.reload();
  } else if (resultat.deconnecte || (SESSION_REQUISE && resultat.ok && !resultat.acces)) {
    location.replace(accueilAvecRetour()); // le code se saisit sur l'accueil
  } else if (SESSION_REQUISE && !resultat.ok) {
    resterVerrouille(`Impossible de vérifier la session. ${resultat.erreur}`);
  } else {
    // Session ouverte, ou page qui n'en demande pas (même si la vérification a échoué)
    deverrouiller();
    afficherPastille(resultat.ok && resultat.acces, resultat.salle);
    afficherCompte(utilisateur);
    demarrerSynchro(utilisateur);
    surveillerSession(utilisateur.id);
    monterBanniereDeLaPage(utilisateur);
  }
}

// La page Exos rappelle l'état de la session et laisse entrer le code (les autres pages n'ont pas de bannière)
function monterBanniereDeLaPage(utilisateur) {
  const conteneur = document.getElementById("banniere-session");
  if (!conteneur || estPersonnel(utilisateur)) return;
  monterBanniere({
    conteneur,
    utilisateur,
    auChangement: ({ dedans, salle }) => afficherPastille(dedans, salle),
    quandDeconnecte: () => location.replace(accueilAvecRetour()),
  });
}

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
  const profil = document.getElementById("menu-profil");
  profil.textContent = utilisateur.prenom.charAt(0).toUpperCase();
  profil.title = utilisateur.prenom;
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
    ouvrirSiDansLaSession(utilisateur);
  }
} else if (disponible) {
  definirCompteCourant(null);
  // replace : « Précédent » ne ramène pas sur une page qui renverrait aussitôt ici
  location.replace(accueilAvecRetour());
} else if (estLocal(location.hostname)) {
  deverrouiller();
  signalerPremiereSynchro(); // pas de comptes : inutile de faire attendre
  const alerte = ajouterTexte("⚠ Comptes indisponibles : ta progression reste seulement dans ce navigateur.");
  alerte.className = "alerte-compte";
  // Un avertissement qui ne part jamais finit par ne plus être lu : il disparaît après quelques secondes
  setTimeout(() => alerte.remove(), DELAI_ALERTE);
} else {
  resterVerrouille("Les comptes ne répondent pas pour le moment. Réessaie dans quelques minutes ; si ça dure, préviens ton prof.");
}
