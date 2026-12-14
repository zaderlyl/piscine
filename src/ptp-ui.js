// Les écrans des échanges PTP. Tout ce qui vient d'un autre élève (nom, code, commentaire)
// est affiché avec textContent : rien ne peut être interprété comme du HTML.
import { marked } from "https://esm.sh/marked@12.0.2";
import { cleLocale } from "./espace-compte.js";
import { decrireEcran, aExpliquer } from "./ptp.js";

const CLE_MESSAGE_LU = cleLocale("piscine-ptp-message-lu");
const cleExplicationLue = (exo) => cleLocale("piscine-ptp-explication-lue:" + exo);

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

function penseBete() {
  const bloc = el("div");
  const liste = el("ul");
  for (const ligne of PENSE_BETE) liste.append(el("li", ligne));
  bloc.append(el("p", "En attendant, prépare ton explication :"), liste);
  return bloc;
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
      el("p", "À son arrivée, laisse-lui saisir ici le code à 6 chiffres affiché sur son ordinateur."),
      saisie,
      el("p", `Essais restants : ${vue.echange.essais_restants}`),
      penseBete(),
      bouton("Annuler", () => ptp.agir("annuler")),
    ];
  },

  "correcteur-code": ({ vue }) => [
    el("h3", `Va voir ${nomDe(vue.echange.partenaire, "ton camarade")}`),
    el("p", `Exo : ${vue.echange.exo}`),
    el("p", "Retiens ce code et saisis-le toi-même sur son ordinateur :"),
    el("div", vue.echange.code, "ptp-code"),
    el("p", "Ton exo reste en pause pendant la correction. Rien n'est perdu."),
  ],

  "correcteur-attente": ({ vue }) => [
    el("h3", `Correction en cours chez ${nomDe(vue.echange.partenaire, "ton camarade")}`),
    el("p", "Tout se passe sur son ordinateur. Le tien se débloquera tout seul à la fin."),
  ],

  "eleve-correction": ({ vue }, ptp) => [
    el("h3", `Correction avec ${nomDe(vue.echange.partenaire, "ton correcteur")}`),
    el("p", "Explique ton code, puis vérifiez-le ensemble. Vous pouvez le modifier ici."),
    el("p", "Quand vous êtes d'accord sur le code final :"),
    bouton("C'est bon", () => ptp.agir("avis", { verdict: "bon" }), "principal"),
    bouton("Pas bon", () => ptp.agir("avis", { verdict: "erreur" })),
  ],

  note: (_, ptp, __, passer) => [
    el("h3", "L'explication t'a aidé ?"),
    el("p", "Ta réponse est anonyme."),
    bouton("Oui", () => ptp.agir("note", { utile: true }), "principal"),
    bouton("Non", () => ptp.agir("note", { utile: false })),
    bouton("Passer", passer),
  ],

  relance: ({ vue }, ptp) => [
    el("h3", "Échange à faire"),
    el("p", vue.moi.message || "L'échange n'a pas encore eu lieu : l'exo suivant reste bloqué."),
    bouton("Relancer la recherche", () => ptp.agir("relancer"), "principal"),
  ],

};

// texte : la section « Explication » de l'exo ouvert (vide si elle n'est pas encore écrite)
// suivant : ouvre l'exo suivant, ou null s'il n'y en a pas
export function creerPtpUi(ptp, { texte = "", suivant = null, sansExplication = false } = {}, conteneur = document.body) {
  const fenetre = el("div", "", "cache");
  fenetre.id = "ptp-modal";
  conteneur.append(fenetre);

  const titreOriginal = document.title;
  let signature = null;
  let minuteur = null;
  let retour = null;
  let panne = null;
  let notePassee = false;    // « Passer » : la question ne revient pas tant que la page reste ouverte

  const passerLaNote = () => {
    notePassee = true;
    afficher();
  };

  function bloquerLaPage(bloque) {
    for (const element of conteneur.children) {
      if (element !== fenetre && element.tagName !== "SCRIPT") element.inert = bloque;
    }
  }

  // Les messages du serveur : à montrer tant que l'élève ne les a pas lus
  function information(vue) {
    if (vue.moi.message && vue.moi.message !== lire(CLE_MESSAGE_LU)) return { type: "message", bloquant: false };
    return null;
  }

  function explication(exo) {
    const bloc = el("div", "", "ptp-explication");
    // le texte vient du dépôt du projet, pas d'un élève
    if (texte.trim()) bloc.innerHTML = marked.parse(texte.trim());
    else bloc.textContent = "L'explication de cet exo n'est pas encore écrite.";

    const fermer = () => {
      noter(cleExplicationLue(exo), "oui");
      noter(CLE_MESSAGE_LU, ptp.etat().vue.moi.message);
      afficher();
    };
    return [
      el("h3", "Exo non validé : l'explication"),
      bloc,
      el("p", "Cet exo est rangé dans « Entraînement ». Tu pourras le refaire si tu veux."),
      // dernier exo du parcours : il n'y a pas de suivant, on ferme seulement
      bouton(suivant ? "Exo suivant →" : "J'ai compris", () => {
        fermer();
        suivant?.();
      }, "principal"),
    ];
  }

  function construire(ecran, etat) {
    if (ecran.type === "explication") return explication(etat.exo);
    if (ECRANS[ecran.type]) return ECRANS[ecran.type](etat, ptp, minuteur, passerLaNote);
    const message = etat.vue.moi.message;
    return [
      el("h3", "Échange entre pairs"),
      el("p", message),
      bouton("J'ai compris", () => {
        noter(CLE_MESSAGE_LU, message);
        afficher();
      }, "principal"),
    ];
  }

  function afficher() {
    const etat = ptp.etat();
    let ecran = etat.vue ? decrireEcran(etat.vue) : null;
    if (etat.vue && !etat.vue.a_noter) notePassee = false; // le prochain échange sera demandé
    if (ecran?.type === "note" && notePassee) ecran = null;
    // L'échange en cours passe d'abord, puis l'explication, puis les messages
    if (!ecran && etat.vue) {
      ecran = !sansExplication && aExpliquer(etat.vue, etat.exo, lire(cleExplicationLue(etat.exo)))
        ? { type: "explication", bloquant: true }
        : information(etat.vue);
    }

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
