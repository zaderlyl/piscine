// Page d'accueil (index.html à la racine) : connexion, création de compte et déconnexion.
import {
  quiEstConnecte,
  seConnecter,
  creerCompte,
  seDeconnecter,
  recupererCompte,
  connexionsProposees,
  verifierConfirmation,
  pageRetour,
  changerClasse,
  appelerSeance,
} from "./compte-api.js";
import { definirCompteCourant } from "./espace-compte.js";
import { repriseAProposer, reprendre, refuserReprise } from "./reprise.js";
import { libelleAnnee, doitChoisirClasse, remplirListeClasses } from "./classes.js";
import { estLocal } from "./verrou.js";
import { estPersonnel } from "./roles.js";
import { afficherReprise } from "./accueil-parcours.js";
import { monterBanniere } from "./banniere-session.js";
import { afficherPastilleSession } from "./pastille-session.js";
import { creerIllustration } from "./illustration.js";
import "./bandeau-hors-ligne.js";

// L'exo demandé par l'élève, par exemple index.html?exo=html/vanilla/04
const retour = pageRetour(new URLSearchParams(location.search).get("exo"));
for (const lien of document.querySelectorAll("a[data-retour]")) lien.href = retour;
document.getElementById("btn-reessayer").addEventListener("click", () => location.reload());

const formConnexion = document.getElementById("form-connexion");
const formInscription = document.getElementById("form-inscription");
const formRecuperation = document.getElementById("form-recuperation");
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
  if (etat !== "connecte") arreterBanniere();
  // Connecté : la page prend la mise en page de l'application (menu latéral, barre du haut)
  document.body.classList.toggle("app-connectee", etat === "connecte");
}

// La bannière de session (src/banniere-session.js) : sans session ouverte, l'accueil reste accessible.
// À SUPPRIMER APRÈS LE PROTOTYPE.
const exoDemande = new URLSearchParams(location.search).has("exo");
let banniere = null;

function arreterBanniere() {
  banniere?.arreter();
  banniere = null;
}

// La pastille « Session ouverte » de la barre du haut n'apparaît que dans la session
function afficherPastille(dedans, salle = null) {
  afficherPastilleSession(dedans, salle);
}

function monterBanniereAccueil(utilisateur) {
  arreterBanniere();
  afficherPastille(false);
  const conteneur = document.getElementById("banniere-session");
  conteneur.hidden = true;
  // Un prof ou l'admin n'a pas de session à rejoindre
  if (estPersonnel(utilisateur)) return;
  banniere = monterBanniere({
    conteneur,
    utilisateur,
    exoDemande,
    quandDeconnecte: revenirALaConnexion,
    auChangement({ dedans, etaitDehors, salle }) {
      afficherPastille(dedans, salle);
      // Le code vient d'être entré : on propose la reprise du travail, puis on ouvre l'exo demandé
      if (dedans && etaitDehors) allerAuxExos(utilisateur, apresCode(utilisateur));
    },
  });
}

// Après le code : l'exo demandé s'ouvre ; sans exo demandé, l'élève reste sur l'accueil
const apresCode = (utilisateur) => () => (exoDemande ? location.assign(retour) : afficherConnecte(utilisateur));

let utilisateurAffiche = null;

function afficherConnecte(utilisateur) {
  utilisateurAffiche = utilisateur;
  document.getElementById("prenom-utilisateur").textContent = utilisateur.prenom;
  document.getElementById("menu-profil").textContent = utilisateur.prenom.charAt(0).toUpperCase();
  afficherReprise(utilisateur);
  const ligne = document.getElementById("classe-actuelle");
  // « 1re année · Piscine MMI » (la classe complète est sur la page Compte)
  ligne.textContent = [libelleAnnee(utilisateur.classe), "Piscine MMI"].filter(Boolean).join(" · ");
  ligne.hidden = false;
  document.getElementById("lien-admin").hidden = !estPersonnel(utilisateur);
  afficherEtat("connecte");
  monterBanniereAccueil(utilisateur);
}

let apresClasse = null; // quoi faire une fois la classe enregistrée

// Un élève qui n'a pas encore de classe doit la choisir (la modifier se fait sur la page Compte)
function afficherChoixClasse(utilisateur, { suite }) {
  utilisateurAffiche = utilisateur;
  apresClasse = suite;
  formClasse.reset();
  afficherErreurs(formClasse);
  formClasse.elements.classe.value = utilisateur.classe ?? "";
  document.getElementById("choix-classe-texte").textContent = `${utilisateur.prenom}, choisis ta classe pour continuer.`;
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
  // Un prof ou l'admin arrive sur son panneau
  if (estPersonnel(utilisateur)) {
    location.assign("src/admin.html");
    return;
  }
  if (doitChoisirClasse(utilisateur)) {
    afficherChoixClasse(utilisateur, { suite: entrer });
    return;
  }
  continuerApresConnexion(utilisateur);
}

// Dans la session, on ouvre les exos ; sans session, l'accueil s'affiche avec sa bannière
async function continuerApresConnexion(utilisateur) {
  const resultat = await appelerSeance(utilisateur.id, "etat");
  if (resultat.autreCompte) location.reload();
  else if (resultat.ok && resultat.acces) allerAuxExos(utilisateur, () => location.assign(retour));
  else allerAuxExos(utilisateur, () => afficherConnecte(utilisateur));
}

// Propose de reprendre le travail fait sans compte, puis fait « suite »
function allerAuxExos(utilisateur, suite) {
  const compte = String(utilisateur.id);
  const reprise = repriseAProposer(compte);
  if (!reprise) {
    suite();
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
      suite();
    } catch {
      afficherMessage("Impossible de reprendre ce travail : le stockage du navigateur est plein ou bloqué.");
    }
  };
  document.getElementById("btn-reprise-non").onclick = () => {
    refuserReprise(compte);
    suite();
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

document.getElementById("btn-classe-deconnexion").addEventListener("click", deconnecter);

const MESSAGES_MOODLE = {
  erreur: "La connexion avec Moodle a échoué. Réessaie ; si ça dure, préviens ton prof.",
  refus: "Ce compte ne peut pas être relié automatiquement à Moodle. Préviens ton prof.",
};

async function proposerMoodle() {
  const lien = document.getElementById("lien-moodle");
  const exo = new URLSearchParams(location.search).get("exo");
  if (exo) lien.search = new URLSearchParams({ exo }).toString();
  const { moodle, motDePasse } = await connexionsProposees();
  lien.hidden = !moodle;
  document.getElementById("formulaires").classList.toggle("sans-mot-de-passe", !motDePasse);
}

const { disponible, utilisateur } = await quiEstConnecte();
if (!disponible) {
  const local = estLocal(location.hostname);
  document.getElementById("indisponible-local").hidden = !local;
  document.getElementById("indisponible-bloque").hidden = local;
  document.getElementById("indisponible").prepend(creerIllustration());
  afficherEtat("indisponible");
} else {
  // Le serveur a répondu : on sait qui est connecté, ou que personne ne l'est
  definirCompteCourant(utilisateur?.id ?? null);
  // Au retour de Moodle, on fait comme après une connexion. Un élève déjà connecté mais sans classe
  // la choisit, puis continue vers les exos.
  const moodle = new URLSearchParams(location.search).get("moodle");
  if (utilisateur && (moodle === "ok" || doitChoisirClasse(utilisateur))) entrer(utilisateur);
  else if (utilisateur) afficherConnecte(utilisateur);
  else {
    afficherEtat("formulaires");
    if (MESSAGES_MOODLE[moodle]) afficherMessage(MESSAGES_MOODLE[moodle]);
  }
  proposerMoodle(); // aussi quand on est connecté : après une déconnexion, les formulaires reviennent
}
