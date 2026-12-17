// Page Compte (src/compte.html) : ce que l'élève peut faire de son compte, à un seul endroit.
// La vérification de l'accès (verrou) est faite par compte-exos.js, comme sur les autres pages.
import {
  quiEstConnecte,
  changerClasse,
  modifierProfil,
  changerMotDePasse,
  supprimerMonCompte,
  verifierConfirmation,
  demanderNouveauCode,
  seDeconnecter,
} from "./compte-api.js";
import { definirCompteCourant } from "./espace-compte.js";
import { libelleClasse, remplirListeClasses } from "./classes.js";
import { monterProgressionUi } from "./progression-ui.js";
import { retirerEmmet, effacerBrouillons } from "./progression.js";
import { monterEchanges } from "./mes-echanges.js";
import { estPersonnel } from "./roles.js";
import { monterPseudoGithub } from "./mon-pseudo-github.js";

const ACCUEIL = "../index.html";
const message = document.getElementById("message");
const formClasse = document.getElementById("form-classe");
const formIdentite = document.getElementById("form-identite");
const formMotDePasse = document.getElementById("form-mot-de-passe");
const formSuppression = document.getElementById("form-suppression");
const formNouveauCode = document.getElementById("form-nouveau-code");
remplirListeClasses(formClasse.elements.classe);

// Petite confirmation sous les réglages, qui disparaît seule
const msgReglages = document.getElementById("msg-reglages");
let minuteurReglages = null;
function annoncerReglage(texte) {
  msgReglages.textContent = texte;
  msgReglages.classList.remove("cache");
  clearTimeout(minuteurReglages);
  minuteurReglages = setTimeout(() => msgReglages.classList.add("cache"), 4000);
}

document.getElementById("btn-retirer-emmet").addEventListener("click", () => {
  if (!confirm("Retirer les raccourcis Emmet débloqués ?")) return;
  const nombre = retirerEmmet();
  annoncerReglage(nombre ? `${nombre} raccourci(s) Emmet retiré(s).` : "Aucun raccourci Emmet n'était débloqué.");
});

document.getElementById("btn-effacer-brouillons").addEventListener("click", () => {
  if (!confirm("Effacer tous tes brouillons ? Cette action est définitive. Ta progression est gardée.")) return;
  const nombre = effacerBrouillons();
  annoncerReglage(nombre ? `${nombre} brouillon(s) effacé(s).` : "Aucun brouillon à effacer.");
});

// Thème : « auto » suit le système ; sinon « sombre » ou « clair » (appliqué par theme-init.js)
const choixTheme = document.getElementById("choix-theme");
choixTheme.value = document.documentElement.dataset.theme ?? "auto";
choixTheme.addEventListener("change", () => {
  const theme = choixTheme.value;
  try {
    if (theme === "auto") localStorage.removeItem("piscine-theme");
    else localStorage.setItem("piscine-theme", theme);
  } catch {
    // stockage bloqué : le choix vaut pour cette page seulement
  }
  if (theme === "auto") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
});

// Taille du texte de l'éditeur : « normale » (celle de la page), « petite », « grande » ou « tres-grande »
const choixTaille = document.getElementById("choix-taille-code");
choixTaille.value = document.documentElement.dataset.tailleCode ?? "normale";
choixTaille.addEventListener("change", () => {
  const taille = choixTaille.value;
  try {
    if (taille === "normale") localStorage.removeItem("piscine-taille-code");
    else localStorage.setItem("piscine-taille-code", taille);
  } catch {
    // stockage bloqué : le choix ne sera pas gardé
  }
  if (taille === "normale") delete document.documentElement.dataset.tailleCode;
  else document.documentElement.dataset.tailleCode = taille;
});

// Les messages sont toujours écrits avec textContent : jamais de HTML venant du serveur ou du compte.
function afficherMessage(texte = "") {
  message.textContent = texte;
  message.hidden = texte === "";
}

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

function afficherInfos(utilisateur) {
  // textContent : un nom ne peut jamais être interprété comme du HTML
  document.getElementById("compte-initiale").textContent = utilisateur.prenom.charAt(0).toUpperCase();
  document.getElementById("compte-nom-complet").textContent = `${utilisateur.prenom} ${utilisateur.nom}`;
  // Sans e-mail dans la réponse (serveur pas encore à jour), la ligne reste vide
  document.getElementById("compte-email").textContent = utilisateur.email ?? "";
  const etiquetteClasse = document.getElementById("compte-classe");
  etiquetteClasse.textContent = utilisateur.classe ? libelleClasse(utilisateur.classe) : "";
  etiquetteClasse.hidden = !utilisateur.classe;
  // La classe ne concerne que les élèves
  document.getElementById("section-classe").hidden = utilisateur.role !== "eleve";
  // Les comptes prof et admin ne se suppriment pas d'ici
  document.getElementById("section-suppression").hidden = estPersonnel(utilisateur);
  formClasse.elements.classe.value = utilisateur.classe ?? "";
  const moodle = utilisateur.moodle === true;
  document.getElementById("section-moodle").hidden = !moodle;
  if (moodle) {
    for (const id of ["section-identite", "section-mot-de-passe", "section-code", "section-suppression"]) {
      document.getElementById(id).hidden = true;
    }
    if (utilisateur.classe) document.getElementById("section-classe").hidden = true;
  }
  document.getElementById("menu-profil").textContent = utilisateur.prenom.charAt(0).toUpperCase();
  remplirIdentite(utilisateur);
}

// Le formulaire reprend les valeurs du compte ; le mot de passe n'apparaît que si l'e-mail change
function remplirIdentite(utilisateur) {
  formIdentite.elements.prenom.value = utilisateur.prenom;
  formIdentite.elements.nom.value = utilisateur.nom;
  formIdentite.elements.email.value = utilisateur.email ?? "";
  formIdentite.elements.mot_de_passe.value = "";
  montrerMotDePasseIdentite();
}

function montrerMotDePasseIdentite() {
  const change = formIdentite.elements.email.value.trim().toLowerCase() !== (utilisateur.email ?? "").toLowerCase();
  document.getElementById("ligne-mdp-identite").hidden = !change;
}
formIdentite.elements.email.addEventListener("input", montrerMotDePasseIdentite);

const { utilisateur: depart } = await quiEstConnecte();
if (!depart) {
  // Pas connecté (ou serveur en panne) : tout se passe depuis l'accueil
  location.replace(ACCUEIL);
  await new Promise(() => {});
}
let utilisateur = depart;
afficherInfos(utilisateur);

function revenirALaConnexion() {
  definirCompteCourant(null);
  location.assign(ACCUEIL);
}

monterEchanges({ utilisateur, quandDeconnecte: revenirALaConnexion });
monterPseudoGithub({ utilisateur, quandDeconnecte: revenirALaConnexion });

surEnvoi(formIdentite, async (champs) => {
  const resultat = await modifierProfil(utilisateur.id, champs);
  if (resultat.ok) {
    utilisateur = resultat.utilisateur;
    afficherInfos(utilisateur);
    afficherMessage("Informations enregistrées.");
  } else if (resultat.autreCompte) {
    location.reload();
  } else if (resultat.deconnecte) {
    revenirALaConnexion();
  } else if (!afficherErreurs(formIdentite, resultat.erreurs)) {
    afficherMessage(resultat.erreur);
  }
});

surEnvoi(formMotDePasse, async ({ ancien_mot_de_passe, nouveau_mot_de_passe, confirmation }) => {
  const differences = verifierConfirmation(nouveau_mot_de_passe, confirmation);
  if (differences.confirmation) {
    afficherErreurs(formMotDePasse, differences);
    return;
  }
  const resultat = await changerMotDePasse(utilisateur.id, ancien_mot_de_passe, nouveau_mot_de_passe);
  if (resultat.ok) {
    formMotDePasse.reset();
    afficherMessage("Mot de passe changé.");
  } else if (resultat.autreCompte) {
    location.reload();
  } else if (resultat.deconnecte) {
    revenirALaConnexion();
  } else if (!afficherErreurs(formMotDePasse, resultat.erreurs)) {
    afficherMessage(resultat.erreur);
  }
});

surEnvoi(formSuppression, async ({ confirmation, mot_de_passe }) => {
  const resultat = await supprimerMonCompte(utilisateur.id, mot_de_passe, confirmation);
  if (resultat.ok) {
    revenirALaConnexion();
  } else if (resultat.autreCompte) {
    location.reload();
  } else if (resultat.deconnecte) {
    revenirALaConnexion();
  } else if (!afficherErreurs(formSuppression, resultat.erreurs)) {
    afficherMessage(resultat.erreur);
  }
});

surEnvoi(formClasse, async ({ classe }) => {
  const resultat = await changerClasse(utilisateur.id, classe);
  if (resultat.ok) {
    utilisateur = resultat.utilisateur;
    afficherInfos(utilisateur);
    afficherMessage("Classe enregistrée.");
  } else if (resultat.autreCompte) {
    location.reload();
  } else if (resultat.deconnecte) {
    revenirALaConnexion();
  } else if (!afficherErreurs(formClasse, resultat.erreurs)) {
    afficherMessage(resultat.erreur);
  }
});

// Le code n'est montré qu'une fois : « J'ai noté mon code » l'efface de la page
const codeAffiche = document.getElementById("code-affiche");
const codeValeur = document.getElementById("code-valeur");
surEnvoi(formNouveauCode, async ({ mot_de_passe }) => {
  const resultat = await demanderNouveauCode(mot_de_passe);
  if (resultat.ok) {
    formNouveauCode.reset();
    formNouveauCode.hidden = true;
    codeValeur.textContent = resultat.codeRecuperation;
    codeAffiche.hidden = false;
    document.activeElement?.blur();
  } else if (resultat.deconnecte) {
    revenirALaConnexion();
  } else if (!afficherErreurs(formNouveauCode, resultat.erreurs)) {
    afficherMessage(resultat.erreur);
  }
});

document.getElementById("btn-code-note").addEventListener("click", () => {
  codeValeur.textContent = "";
  codeAffiche.hidden = true;
  formNouveauCode.hidden = false;
});

// Export et import de la progression (src/progression-ui.js)
monterProgressionUi();

const boutonDeconnexion = document.getElementById("btn-deconnexion");
boutonDeconnexion.addEventListener("click", async () => {
  boutonDeconnexion.disabled = true;
  const resultat = await seDeconnecter();
  if (resultat.ok) {
    revenirALaConnexion();
  } else {
    boutonDeconnexion.disabled = false;
    afficherMessage(resultat.erreur ?? "Déconnexion impossible, réessaie.");
  }
});
