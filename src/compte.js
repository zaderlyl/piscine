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
import { repriseAProposer, reprendre, refuserReprise } from "./reprise.js";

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

// Affiche un seul des états (une section de index.html)
function afficherEtat(etat) {
  document.getElementById("chargement").hidden = true;
  for (const id of ["indisponible", "connecte", "formulaires", "code-recuperation", "reprise"]) {
    document.getElementById(id).hidden = id !== etat;
  }
}

function afficherConnecte(utilisateur) {
  document.getElementById("nom-utilisateur").textContent = `${utilisateur.prenom} ${utilisateur.nom}`;
  afficherEtat("connecte");
}

// Montre le code de récupération, puis fait « suite » quand l'élève dit l'avoir noté
function afficherCode(code, suite) {
  const zone = document.getElementById("code-valeur");
  zone.textContent = code;
  document.getElementById("btn-code-note").onclick = () => {
    zone.textContent = ""; // « Précédent » ne doit pas le montrer à quelqu'un d'autre
    suite();
  };
  // Une touche Entrée de trop ne doit pas faire disparaître le code
  document.activeElement?.blur();
  afficherEtat("code-recuperation");
}

const pluriel = (nombre, un, plusieurs) => `${nombre} ${nombre > 1 ? plusieurs : un}`;

// Après la connexion : on va aux exos, après avoir demandé quoi faire du travail sans compte.
function entrer(utilisateur) {
  definirCompteCourant(utilisateur.id);
  const compte = String(utilisateur.id);
  const reprise = repriseAProposer(compte);
  if (!reprise) {
    location.assign(retour);
    return;
  }
  document.getElementById("reprise-texte").textContent =
    "Ce navigateur contient du travail fait sans compte : " +
    `${pluriel(reprise.nbReussis, "exo réussi", "exos réussis")} et ` +
    `${pluriel(reprise.nbBrouillons, "brouillon", "brouillons")}.`;

  // Pas de bouton sélectionné d'office : une touche Entrée de trop ne doit pas répondre
  document.getElementById("btn-reprise-oui").onclick = () => {
    try {
      reprendre(compte);
      location.assign(retour);
    } catch {
      afficherMessage("Impossible de reprendre ce travail : le stockage du navigateur est plein ou bloqué.");
    }
  };
  document.getElementById("btn-reprise-non").onclick = () => {
    refuserReprise(compte);
    location.assign(retour);
  };
  document.activeElement?.blur();
  afficherEtat("reprise");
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
    entrer(resultat.utilisateur);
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
  if (!resultat.compteCree) {
    if (!afficherErreurs(formInscription, resultat.erreurs)) afficherMessage(resultat.erreur);
    return;
  }
  const suite = () => (resultat.ok ? entrer(resultat.utilisateur) : reprendreParConnexion(champs.email, resultat));
  if (resultat.codeRecuperation) afficherCode(resultat.codeRecuperation, suite);
  else suite();
});

// Le compte existe mais la connexion a échoué : inutile de le recréer, on bascule sur la connexion.
function reprendreParConnexion(email, { erreur }) {
  formInscription.reset();
  afficherEtat("formulaires");
  choisirFormulaire("form-connexion");
  formConnexion.elements.email.value = email;
  afficherMessage(`Ton compte est créé, mais la connexion a échoué. ${erreur}`);
}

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
