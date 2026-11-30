// Les écrans des échanges PTP. Tout ce qui vient d'un autre élève (nom, code, commentaire)
// est affiché avec textContent : rien ne peut être interprété comme du HTML.
import { marked } from "https://esm.sh/marked@12.0.2";
import { chargerExo } from "./exo.js";
import { cleLocale } from "./espace-compte.js";
import { decrireEcran } from "./ptp.js";

const CLE_AVIS_LU = cleLocale("piscine-ptp-avis-lu");
const CLE_MESSAGE_LU = cleLocale("piscine-ptp-message-lu");

const VERDICTS = {
  bon: "Ça me paraît bon",
  erreur: "Je pense qu'il y a une erreur",
  doute: "Je ne suis pas sûr",
};

const PENSE_BETE = [
  "Que fait ton code, dans l'ordre ?",
  "Pourquoi l'as-tu écrit comme ça ?",
  "Qu'est-ce qui t'a bloqué, et comment t'en es-tu sorti ?",
];

function el(balise, texte = "", classe = "") {
  const element = document.createElement(balise);
  if (texte) element.textContent = texte;
  if (classe) element.className = classe;
  return element;
}

function bouton(texte, action, classe = "") {
  const element = el("button", texte, classe);
  element.type = "button";
  element.addEventListener("click", action);
  return element;
}

const nomDe = (personne, defaut) => (personne ? `${personne.prenom} ${personne.nom}` : defaut);

// Ce que l'élève a déjà lu, gardé d'une page à l'autre
function lire(cle) {
  try {
    return localStorage.getItem(cle);
  } catch {
    return null;
  }
}

function noter(cle, valeur) {
  try {
    localStorage.setItem(cle, valeur);
  } catch {
    // stockage bloqué : le message réapparaîtra
  }
}

function blocAvis(avis) {
  const bloc = el("div", "", "ptp-avis");
  bloc.append(el("p", `Avis de ${avis.prenom ? nomDe(avis, "") : "ton correcteur"} : ${VERDICTS[avis.verdict] ?? avis.verdict}`));
  if (avis.commentaire) bloc.append(el("blockquote", avis.commentaire));
  return bloc;
}

function penseBete() {
  const bloc = el("div");
  const liste = el("ul");
  for (const ligne of PENSE_BETE) liste.append(el("li", ligne));
  bloc.append(el("p", "En attendant, prépare ton explication :"), liste);
  return bloc;
}

// Pour le correcteur : l'énoncé et la copie du code de l'élève
function dossierDeCorrection(echange) {
  const dossier = el("div", "", "ptp-dossier");

  const enonce = el("div", "Chargement de l'énoncé…", "ptp-enonce");
  chargerExo(`../exos/${echange.exo}.md`)
    .then((exo) => {
      // l'énoncé vient du dépôt du projet, pas d'un élève
      enonce.innerHTML = marked.parse((exo["Énoncé"] ?? "").trim());
    })
    .catch(() => { enonce.textContent = "Énoncé indisponible."; });

  const copie = el("div", "", "ptp-copie");
  const fichiers = Object.entries(echange.copie ?? {}).filter(([, contenu]) => contenu.trim() !== "");
  if (!fichiers.length) copie.append(el("p", "Pas de copie : regarde le code sur son ordinateur."));
  for (const [nom, contenu] of fichiers) copie.append(el("h4", nom), el("pre", contenu));

  dossier.append(enonce, copie);
  return dossier;
}

function formulaireAvis(ptp) {
  const formulaire = el("form", "", "ptp-formulaire");
  const choix = el("fieldset");
  choix.append(el("legend", "Ton avis"));
  for (const [valeur, texte] of Object.entries(VERDICTS)) {
    const ligne = el("label");
    const radio = el("input");
    radio.type = "radio";
    radio.name = "verdict";
    radio.value = valeur;
    radio.required = true;
    ligne.append(radio, ` ${texte}`);
    choix.append(ligne);
  }
  const commentaire = el("textarea");
  commentaire.rows = 3;
  commentaire.maxLength = 1500;
  commentaire.placeholder = "Un conseil, une question, ce qui est bien fait…";
  commentaire.setAttribute("aria-label", "Commentaire");
  const envoyer = el("button", "Envoyer mon avis", "principal");
  envoyer.type = "submit";
  formulaire.append(choix, commentaire, envoyer);
  formulaire.addEventListener("submit", (e) => {
    e.preventDefault();
    const verdict = new FormData(formulaire).get("verdict");
    if (verdict) ptp.agir("avis", { verdict, commentaire: commentaire.value });
  });
  return formulaire;
}

// Le contenu de chaque écran. « minuteur » reçoit le temps restant.
const ECRANS = {
  recherche: ({ vue }, ptp) => [
    el("h3", "Recherche d'un correcteur…"),
    el("p", "Ton code est enregistré. Un camarade va venir te demander de l'expliquer."),
    penseBete(),
    bouton("Annuler", () => ptp.agir("annuler")),
  ],

  "correcteur-appel": (_, ptp, minuteur) => [
    el("h3", "Un camarade a besoin d'un avis"),
    el("p", "Confirme que tu es là. Ton travail en cours est conservé."),
    minuteur,
    bouton("Je suis là", () => ptp.agir("confirmer"), "principal"),
  ],

  "eleve-code": ({ vue }, ptp) => {
    const saisie = el("form", "", "ptp-formulaire");
    const champ = el("input");
    champ.type = "text";
    champ.inputMode = "numeric";
    champ.autocomplete = "off";
    champ.maxLength = 6;
    champ.pattern = "\\d{6}";
    champ.required = true;
    champ.placeholder = "000000";
    champ.setAttribute("aria-label", "Code à 6 chiffres");
    const valider = el("button", "Valider le code", "principal");
    valider.type = "submit";
    saisie.append(champ, valider);
    saisie.addEventListener("submit", (e) => {
      e.preventDefault();
      ptp.agir("code", { code: champ.value.trim() });
    });
    return [
      el("h3", `${nomDe(vue.echange.partenaire, "Ton correcteur")} vient te voir`),
      el("p", "À son arrivée, saisis ici le code à 6 chiffres affiché sur son ordinateur."),
      saisie,
      el("p", `Essais restants : ${vue.echange.essais_restants}`),
      penseBete(),
      bouton("Annuler", () => ptp.agir("annuler")),
    ];
  },

  "correcteur-code": ({ vue }) => [
    el("h3", `Va voir ${nomDe(vue.echange.partenaire, "ton camarade")}`),
    el("p", `Exo : ${vue.echange.exo}`),
    el("p", "Sur son ordinateur, fais saisir ce code :"),
    el("div", vue.echange.code, "ptp-code"),
    el("p", "Ton exo reste en pause jusqu'à ton avis. Rien n'est perdu."),
  ],

  "eleve-explique": ({ vue }) => [
    el("h3", "Explique ton code"),
    el("p", `Explique à voix haute à ${nomDe(vue.echange.partenaire, "ton correcteur")} ce que tu as fait. L'écran se débloque avec son avis.`),
    penseBete(),
  ],

  "correcteur-avis": ({ vue }, ptp) => [
    el("h3", `Correction : ${nomDe(vue.echange.partenaire, "ton camarade")} (${vue.echange.exo})`),
    el("p", "Écoute son explication. Ton rôle est de comprendre, pas de juger. Les tests automatiques passaient au moment de la copie."),
    dossierDeCorrection(vue.echange),
    formulaireAvis(ptp),
  ],

  "appel-prof": () => [
    el("h3", "Appelle le prof"),
    el("p", "Le correcteur n'est pas venu à temps. Préviens le prof."),
  ],

  relance: ({ vue }, ptp) => [
    el("h3", "Échange à faire"),
    el("p", vue.moi.message || "L'échange n'a pas encore eu lieu : l'exo suivant reste bloqué."),
    bouton("Relancer la recherche", () => ptp.agir("relancer"), "principal"),
  ],

  "a-refaire": ({ vue, exo }, ptp) => {
    const contenu = [el("h3", "Exo à reprendre")];
    if (vue.dernier_avis) contenu.push(blocAvis(vue.dernier_avis));
    if (vue.moi.a_refaire === exo) {
      const refait = bouton("C'est refait", () => ptp.refaire(), "principal");
      refait.disabled = !ptp.peutRefaire();
      contenu.push(el("p", "Reprends ton code avec ces conseils, puis fais passer les tests."), refait);
    } else {
      const lien = el("a", `Retourner à l'exo ${vue.moi.a_refaire}`);
      lien.href = `?${new URLSearchParams({ exo: vue.moi.a_refaire })}`;
      contenu.push(lien);
    }
    return contenu;
  },
};

export function creerPtpUi(ptp, conteneur = document.body) {
  const fenetre = el("div", "", "cache");
  fenetre.id = "ptp-modal";
  conteneur.append(fenetre);

  const titreOriginal = document.title;
  let signature = null;
  let minuteur = null;
  let retour = null;
  let panne = null;

  function bloquerLaPage(bloque) {
    for (const element of conteneur.children) {
      if (element !== fenetre && element.tagName !== "SCRIPT") element.inert = bloque;
    }
  }

  // Les messages d'après échange : à montrer tant que l'élève ne les a pas lus
  function information(vue) {
    const avis = vue.dernier_avis;
    if (avis && avis.verdict === "bon" && String(avis.termine_le) !== lire(CLE_AVIS_LU)) {
      return { type: "avis", bloquant: false, avis };
    }
    if (vue.moi.message && vue.moi.message !== lire(CLE_MESSAGE_LU)) return { type: "message", bloquant: false };
    return null;
  }

  function fermerInformation(ecran, message) {
    if (ecran.avis) noter(CLE_AVIS_LU, String(ecran.avis.termine_le));
    noter(CLE_MESSAGE_LU, message);
    afficher();
  }

  function construire(ecran, etat) {
    if (ECRANS[ecran.type]) return ECRANS[ecran.type](etat, ptp, minuteur);
    const message = etat.vue.moi.message;
    return [
      el("h3", "Échange entre pairs"),
      ...(ecran.avis ? [blocAvis(ecran.avis)] : []),
      el("p", message),
      bouton("J'ai compris", () => fermerInformation(ecran, message), "principal"),
    ];
  }

  function afficher() {
    const etat = ptp.etat();
    const ecran = etat.vue ? decrireEcran(etat.vue) ?? information(etat.vue) : null;

    document.title = ecran?.type === "correcteur-appel" ? "🔔 On a besoin de toi !" : titreOriginal;
    bloquerLaPage(Boolean(ecran?.bloquant));
    if (!ecran) {
      fenetre.className = "cache";
      fenetre.replaceChildren();
      signature = null;
      return;
    }

    // On ne reconstruit que si l'écran change, sinon la saisie en cours serait effacée.
    const { vue } = etat;
    const nouvelle = JSON.stringify([
      ecran.type, vue.moi, vue.echange?.code, vue.echange?.essais_restants, vue.echange?.partenaire,
      vue.dernier_avis, ptp.peutRefaire(),
    ]);
    if (nouvelle !== signature) {
      signature = nouvelle;
      minuteur = el("p", "", "ptp-minuteur");
      retour = el("p", "", "ptp-retour");
      retour.setAttribute("role", "alert");
      panne = el("p", "", "ptp-retour");

      const boite = el("div", "", "ptp-boite");
      boite.setAttribute("role", "dialog");
      boite.setAttribute("aria-label", "Échange entre pairs");
      if (ecran.bloquant) boite.setAttribute("aria-modal", "true");
      boite.append(...construire(ecran, etat), retour, panne);

      fenetre.className = ecran.bloquant ? "bloquant" : "";
      if (ecran.type === "correcteur-avis") fenetre.classList.add("large");
      fenetre.replaceChildren(boite);
    }

    retour.textContent = etat.raison ?? "";
    panne.textContent = etat.horsLigne ? "Connexion au serveur perdue, nouvel essai…" : "";
    afficherMinuteur();
  }

  function afficherMinuteur() {
    const secondes = ptp.secondesRestantes();
    if (minuteur) minuteur.textContent = secondes === null ? "" : `Encore ${secondes} s pour répondre`;
  }

  setInterval(afficherMinuteur, 1000);

  // Un nouvel exo part au serveur : un message identique au précédent devra être montré
  return { afficher, oublierMessageLu: () => noter(CLE_MESSAGE_LU, "") };
}
