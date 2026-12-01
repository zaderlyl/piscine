// Page d'accueil (index.html à la racine) : connexion, création de compte et déconnexion.
import {
  quiEstConnecte,
  seConnecter,
  creerCompte,
  seDeconnecter,
  recupererCompte,
  demanderNouveauCode,
  verifierConfirmation,
  pageRetour,
  changerClasse,
} from "./compte-api.js";
import { definirCompteCourant } from "./espace-compte.js";
import { repriseAProposer, reprendre, refuserReprise } from "./reprise.js";
import { libelleClasse, doitChoisirClasse, remplirListeClasses } from "./classes.js";

// L'exo demandé par l'élève, par exemple index.html?exo=html/vanilla/04
const retour = pageRetour(new URLSearchParams(location.search).get("exo"));
for (const lien of document.querySelectorAll("a[data-retour]")) lien.href = retour;

const formConnexion = document.getElementById("form-connexion");
const formInscription = document.getElementById("form-inscription");
const formRecuperation = document.getElementById("form-recuperation");
const formNouveauCode = document.getElementById("form-nouveau-code");
const btnNouveauCode = document.getElementById("btn-nouveau-code");
const message = document.getElementById("message");
const formClasse = document.getElementById("form-classe");
for (const formulaire of [formInscription, formClasse]) remplirListeClasses(formulaire.elements.classe);

// Les messages sont toujours écrits avec textContent : jamais de HTML venant du serveur ou du compte.
function afficherMessage(texte = "") {
  message.textContent = texte;
  message.hidden = texte === "";
}

// Affiche un seul des états (une section de index.html)
function afficherEtat(etat) {
  document.getElementById("chargement").hidden = true;
  for (const id of ["indisponible", "connecte", "formulaires", "code-recuperation", "reprise", "choix-classe"]) {
    document.getElementById(id).hidden = id !== etat;
  }
}

// Montre ou referme le formulaire d'un nouveau code, toujours vide
function ouvrirNouveauCode(ouvert) {
  formNouveauCode.reset();
  afficherErreurs(formNouveauCode);
  formNouveauCode.hidden = !ouvert;
  btnNouveauCode.setAttribute("aria-expanded", String(ouvert));
  if (ouvert) formNouveauCode.elements.mot_de_passe.focus();
}

let utilisateurAffiche = null;

function afficherConnecte(utilisateur) {
  utilisateurAffiche = utilisateur;
  ouvrirNouveauCode(false);
  document.getElementById("nom-utilisateur").textContent = `${utilisateur.prenom} ${utilisateur.nom}`;
  const ligne = document.getElementById("classe-actuelle");
  ligne.textContent = utilisateur.classe ? `Classe : ${libelleClasse(utilisateur.classe)}` : "";
  ligne.hidden = !utilisateur.classe;
  document.getElementById("btn-modifier-classe").hidden = utilisateur.role !== "eleve";
  document.getElementById("lien-admin").hidden = utilisateur.role !== "admin";
  afficherEtat("connecte");
}

let apresClasse = null; // quoi faire une fois la classe enregistrée

// obligatoire : un élève qui n'a pas encore de classe ; sinon il la modifie, et peut annuler
function afficherChoixClasse(utilisateur, { obligatoire, suite }) {
  utilisateurAffiche = utilisateur;
  apresClasse = suite;
  formClasse.reset();
  afficherErreurs(formClasse);
  formClasse.elements.classe.value = utilisateur.classe ?? "";
  document.getElementById("choix-classe-texte").textContent = obligatoire
    ? `${utilisateur.prenom}, choisis ta classe pour continuer.`
    : "Choisis ta nouvelle classe.";
  document.getElementById("btn-classe-annuler").hidden = obligatoire;
  // Sur un poste partagé : pouvoir sortir du compte d'un autre sans choisir à sa place
  document.getElementById("btn-classe-deconnexion").hidden = !obligatoire;
  afficherEtat("choix-classe");
}

// Montre le code de récupération, puis fait « suite » quand l'élève dit l'avoir noté
function afficherCode(contexte, code, suite) {
  document.getElementById("code-contexte").textContent = contexte;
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
  // L'admin arrive sur son panneau
  if (utilisateur.role === "admin") {
    location.assign("src/admin.html");
    return;
  }
  if (doitChoisirClasse(utilisateur)) {
    afficherChoixClasse(utilisateur, { obligatoire: true, suite: entrer });
    return;
  }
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
  for (const formulaire of [formConnexion, formInscription, formRecuperation]) {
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
  if (resultat.codeRecuperation) afficherCode("Ton compte est créé.", resultat.codeRecuperation, suite);
  else suite();
});

document.getElementById("btn-oubli").addEventListener("click", () => {
  choisirFormulaire("form-recuperation");
  formRecuperation.elements.email.value = formConnexion.elements.email.value;
  formRecuperation.elements[formRecuperation.elements.email.value ? "code" : "email"].focus();
});

surEnvoi(formRecuperation, async ({ email, code, mot_de_passe, confirmation }) => {
  const differences = verifierConfirmation(mot_de_passe, confirmation);
  if (differences.confirmation) {
    afficherErreurs(formRecuperation, differences);
    return;
  }
  const resultat = await recupererCompte(email, code, mot_de_passe);
  if (resultat.ok) {
    formRecuperation.reset();
    formConnexion.reset();
    afficherCode("Ton mot de passe est changé, et ton ancien code ne marche plus.", resultat.codeRecuperation, () =>
      entrer(resultat.utilisateur),
    );
  } else if (!afficherErreurs(formRecuperation, resultat.erreurs)) {
    afficherMessage(resultat.erreur);
  }
});

function revenirALaConnexion() {
  definirCompteCourant(null);
  afficherEtat("formulaires");
  choisirFormulaire("form-connexion");
  afficherMessage("Tu n'es plus connecté. Reconnecte-toi.");
}

btnNouveauCode.addEventListener("click", () => {
  afficherMessage();
  ouvrirNouveauCode(formNouveauCode.hidden);
});

surEnvoi(formNouveauCode, async ({ mot_de_passe }) => {
  const resultat = await demanderNouveauCode(mot_de_passe);
  if (resultat.ok) {
    ouvrirNouveauCode(false);
    afficherCode("Ton ancien code ne marche plus.", resultat.codeRecuperation, () =>
      afficherConnecte(utilisateurAffiche),
    );
  } else if (resultat.deconnecte) {
    revenirALaConnexion();
  } else if (!afficherErreurs(formNouveauCode, resultat.erreurs)) {
    afficherMessage(resultat.erreur);
  }
});

document.getElementById("btn-modifier-classe").addEventListener("click", () => {
  afficherMessage();
  afficherChoixClasse(utilisateurAffiche, { obligatoire: false, suite: afficherConnecte });
});

document.getElementById("btn-classe-annuler").addEventListener("click", () => {
  afficherMessage();
  afficherConnecte(utilisateurAffiche);
});

surEnvoi(formClasse, async ({ classe }) => {
  const resultat = await changerClasse(utilisateurAffiche.id, classe);
  if (resultat.ok) {
    apresClasse(resultat.utilisateur);
  } else if (resultat.autreCompte) {
    location.reload();
  } else if (resultat.deconnecte) {
    revenirALaConnexion();
  } else if (!afficherErreurs(formClasse, resultat.erreurs)) {
    afficherMessage(resultat.erreur);
  }
});

// Le compte existe mais la connexion a échoué : inutile de le recréer, on bascule sur la connexion.
function reprendreParConnexion(email, { erreur }) {
  formInscription.reset();
  afficherEtat("formulaires");
  choisirFormulaire("form-connexion");
  formConnexion.elements.email.value = email;
  afficherMessage(`Ton compte est créé, mais la connexion a échoué. ${erreur}`);
}

async function deconnecter() {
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
}

for (const id of ["btn-deconnexion", "btn-classe-deconnexion"]) {
  document.getElementById(id).addEventListener("click", deconnecter);
}

const { disponible, utilisateur } = await quiEstConnecte();
if (!disponible) {
  afficherEtat("indisponible");
} else {
  // Le serveur a répondu : on sait qui est connecté, ou que personne ne l'est
  definirCompteCourant(utilisateur?.id ?? null);
  // Un élève déjà connecté mais sans classe la choisit, puis continue vers les exos
  if (doitChoisirClasse(utilisateur)) entrer(utilisateur);
  else if (utilisateur) afficherConnecte(utilisateur);
  else afficherEtat("formulaires");
}
