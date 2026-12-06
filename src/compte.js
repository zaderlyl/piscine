// Page d'accueil (index.html à la racine) : connexion, création de compte et déconnexion.
import {
  quiEstConnecte,
  seConnecter,
  creerCompte,
  seDeconnecter,
  recupererCompte,
  verifierConfirmation,
  pageRetour,
  changerClasse,
  appelerSeance,
} from "./compte-api.js";
import { definirCompteCourant } from "./espace-compte.js";
import { repriseAProposer, reprendre, refuserReprise } from "./reprise.js";
import { libelleAnnee, doitChoisirClasse, remplirListeClasses } from "./classes.js";
import { estLocal } from "./verrou.js";
import { afficherReprise } from "./accueil-parcours.js";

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
  for (const id of ["indisponible", "connecte", "formulaires", "code-recuperation", "reprise", "choix-classe", "acces-session"]) {
    document.getElementById(id).hidden = id !== etat;
  }
  if (etat !== "acces-session") arreterAttente();
  // Connecté : la page prend la mise en page de l'application (menu latéral, barre du haut)
  document.body.classList.toggle("app-connectee", etat === "connecte");
}

// La fenêtre du code de session. À SUPPRIMER APRÈS LE PROTOTYPE.
const DELAI_SESSION = 5000; // pour voir la session s'ouvrir sans recharger
const formCode = document.getElementById("form-code");
let attente = null; // { utilisateur, siDejaEntre, apresCode, affichee, panne, minuteur }

function arreterAttente() {
  if (attente) clearTimeout(attente.minuteur);
  attente = null;
}

// siDejaEntre : le compte est déjà dans la session ; apresCode : il vient d'y entrer
function demanderCode(utilisateur, { siDejaEntre, apresCode = siDejaEntre }) {
  arreterAttente();
  utilisateurAffiche = utilisateur;
  formCode.reset();
  afficherErreurs(formCode);
  attente = { utilisateur, siDejaEntre, apresCode, affichee: false, panne: false, minuteur: null };
  suivreSession(attente);
}

function entrerDansLaSession(demande) {
  arreterAttente();
  formCode.reset();
  afficherMessage();
  (demande.affichee ? demande.apresCode : demande.siDejaEntre)(demande.utilisateur);
}

// Traite les réponses qui font quitter la fenêtre. Renvoie true dans ce cas.
function sortDeLaFenetre(demande, resultat) {
  if (resultat.ok && resultat.acces) entrerDansLaSession(demande);
  else if (resultat.deconnecte) revenirALaConnexion();
  else if (resultat.autreCompte) location.reload();
  else return false;
  return true;
}

async function suivreSession(demande) {
  clearTimeout(demande.minuteur);
  const resultat = await appelerSeance(demande.utilisateur.id, "etat");
  if (attente !== demande || sortDeLaFenetre(demande, resultat)) return;

  const [titre, texte] = !resultat.ok
    ? ["Vérification impossible", "Impossible de vérifier la session. Nouvel essai dans quelques secondes."]
    : resultat.ouverte
      ? ["Entre le code de la session", "Le code est donné au début de la session, pour accéder aux exos."]
      : ["Aucune session ouverte pour le moment", "Les exos s'ouvriront avec le code donné au début de la session. Cette page se met à jour toute seule."];
  document.getElementById("acces-titre").textContent = titre;
  document.getElementById("acces-texte").textContent = texte;
  document.getElementById("acces-etat").hidden = !(resultat.ok && !resultat.ouverte);
  formCode.hidden = !(resultat.ok && resultat.ouverte);
  if (!resultat.ok) afficherMessage(resultat.erreur);
  else if (demande.panne) afficherMessage();
  demande.panne = !resultat.ok;

  if (!demande.affichee) {
    demande.affichee = true;
    afficherMessage(resultat.ok ? "" : resultat.erreur);
    afficherEtat("acces-session");
  }
  clearTimeout(demande.minuteur);
  demande.minuteur = setTimeout(() => suivreSession(demande), DELAI_SESSION);
}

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
  document.getElementById("lien-admin").hidden = utilisateur.role !== "admin";
  // L'élève n'arrive ici que dans la session ; l'admin n'a pas de session à rejoindre
  document.getElementById("pastille-session").hidden = utilisateur.role === "admin";
  afficherEtat("connecte");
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
  // L'admin arrive sur son panneau
  if (utilisateur.role === "admin") {
    location.assign("src/admin.html");
    return;
  }
  if (doitChoisirClasse(utilisateur)) {
    afficherChoixClasse(utilisateur, { suite: entrer });
    return;
  }
  demanderCode(utilisateur, { siDejaEntre: allerAuxExos });
}

function allerAuxExos(utilisateur) {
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

surEnvoi(formCode, async ({ code }) => {
  const demande = attente;
  if (!demande) return;
  const resultat = await appelerSeance(demande.utilisateur.id, "rejoindre", { code });
  if (attente !== demande || sortDeLaFenetre(demande, resultat)) return;
  afficherErreurs(formCode, { code: resultat.erreur });
});

for (const id of ["btn-classe-deconnexion", "btn-acces-deconnexion"]) {
  document.getElementById(id).addEventListener("click", deconnecter);
}

const { disponible, utilisateur } = await quiEstConnecte();
if (!disponible) {
  const local = estLocal(location.hostname);
  document.getElementById("indisponible-local").hidden = !local;
  document.getElementById("indisponible-bloque").hidden = local;
  afficherEtat("indisponible");
} else {
  // Le serveur a répondu : on sait qui est connecté, ou que personne ne l'est
  definirCompteCourant(utilisateur?.id ?? null);
  // Un élève déjà connecté mais sans classe la choisit, puis continue vers les exos
  if (doitChoisirClasse(utilisateur)) entrer(utilisateur);
  else if (utilisateur?.role === "admin") afficherConnecte(utilisateur);
  else if (utilisateur) demanderCode(utilisateur, { siDejaEntre: afficherConnecte, apresCode: allerAuxExos });
  else afficherEtat("formulaires");
}
