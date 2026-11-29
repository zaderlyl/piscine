// Page d'accueil (index.html à la racine) : connexion, création de compte et déconnexion.
import {
  quiEstConnecte,
  seConnecter,
  creerCompte,
  seDeconnecter,
  verifierConfirmation,
  pageRetour,
} from "./compte-api.js";
import { definirCompteCourant } from "./espace-compte.js";

// L'exo demandé par l'élève, par exemple index.html?exo=html/vanilla/04
const retour = pageRetour(new URLSearchParams(location.search).get("exo"));
for (const lien of document.querySelectorAll("a[data-retour]")) lien.href = retour;

const formConnexion = document.getElementById("form-connexion");
const formInscription = document.getElementById("form-inscription");
const message = document.getElementById("message");

// Les messages sont toujours écrits avec textContent : jamais de HTML venant du serveur ou du compte.
function afficherMessage(texte = "") {
  message.textContent = texte;
  message.hidden = texte === "";
}

// Affiche un seul des trois états : « indisponible », « connecte » ou « formulaires »
function afficherEtat(etat) {
  document.getElementById("chargement").hidden = true;
  for (const id of ["indisponible", "connecte", "formulaires"]) {
    document.getElementById(id).hidden = id !== etat;
  }
}

function afficherConnecte(utilisateur) {
  document.getElementById("nom-utilisateur").textContent = `${utilisateur.prenom} ${utilisateur.nom}`;
  afficherEtat("connecte");
}

// Place chaque erreur sous son champ. Renvoie false si aucune n'a trouvé sa place.
function afficherErreurs(formulaire, erreurs = {}) {
  let placee = false;
  let premierChamp = null;
  for (const zone of formulaire.querySelectorAll(".erreur-champ")) {
    const texte = erreurs[zone.dataset.champ];
    const champ = formulaire.elements[zone.dataset.champ];
    zone.textContent = texte ?? "";
    zone.hidden = !texte;
    champ.setAttribute("aria-invalid", texte ? "true" : "false");
    if (texte) {
      placee = true;
      premierChamp ??= champ;
    }
  }
  premierChamp?.focus();
  return placee;
}

function choisirFormulaire(id) {
  for (const bouton of document.querySelectorAll(".choix-formulaire button")) {
    bouton.setAttribute("aria-pressed", String(bouton.dataset.formulaire === id));
  }
  for (const formulaire of [formConnexion, formInscription]) {
    formulaire.hidden = formulaire.id !== id;
  }
  afficherMessage();
}

for (const bouton of document.querySelectorAll(".choix-formulaire button")) {
  bouton.addEventListener("click", () => choisirFormulaire(bouton.dataset.formulaire));
}

// Branche un formulaire : le bouton est bloqué pendant l'envoi pour éviter les doublons.
function surEnvoi(formulaire, envoyer) {
  formulaire.addEventListener("submit", async (evenement) => {
    evenement.preventDefault();
    const bouton = formulaire.querySelector("button[type=submit]");
    if (bouton.disabled) return;
    bouton.disabled = true;
    afficherMessage();
    afficherErreurs(formulaire);
    try {
      await envoyer(Object.fromEntries(new FormData(formulaire)));
    } finally {
      bouton.disabled = false;
    }
  });
}

surEnvoi(formConnexion, async ({ email, mot_de_passe }) => {
  const resultat = await seConnecter(email, mot_de_passe);
  if (resultat.ok) {
    definirCompteCourant(resultat.utilisateur.id);
    location.assign(retour);
  } else if (!afficherErreurs(formConnexion, resultat.erreurs)) {
    afficherMessage(resultat.erreur);
  }
});

surEnvoi(formInscription, async ({ confirmation, ...champs }) => {
  const differences = verifierConfirmation(champs.mot_de_passe, confirmation);
  if (differences.confirmation) {
    afficherErreurs(formInscription, differences);
    return;
  }
  const resultat = await creerCompte(champs);
  if (resultat.ok) {
    definirCompteCourant(resultat.utilisateur.id);
    location.assign(retour);
  } else if (resultat.compteCree) {
    // Le compte existe : inutile de le recréer, on bascule sur la connexion.
    formInscription.reset();
    choisirFormulaire("form-connexion");
    formConnexion.elements.email.value = champs.email;
    afficherMessage(`Ton compte est créé, mais la connexion a échoué. ${resultat.erreur}`);
  } else if (!afficherErreurs(formInscription, resultat.erreurs)) {
    afficherMessage(resultat.erreur);
  }
});

document.getElementById("btn-deconnexion").addEventListener("click", async () => {
  const resultat = await seDeconnecter();
  if (resultat.ok) {
    definirCompteCourant(null);
    formConnexion.reset();
    formInscription.reset();
    choisirFormulaire("form-connexion");
    afficherEtat("formulaires");
  } else {
    afficherMessage(resultat.erreur);
  }
});

const { disponible, utilisateur } = await quiEstConnecte();
if (!disponible) {
  afficherEtat("indisponible");
} else {
  // Le serveur a répondu : on sait qui est connecté, ou que personne ne l'est
  definirCompteCourant(utilisateur?.id ?? null);
  if (utilisateur) afficherConnecte(utilisateur);
  else afficherEtat("formulaires");
}
