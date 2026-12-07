import { cleLocale, lireCompteCourant } from "./espace-compte.js";
import { appelerPtp } from "./compte-api.js";
import { chargerExo } from "./exo.js";
import { creerMenuNavigation, determinerEtatExo } from "./navigation.js";
import { creerListeParcours } from "./liste-parcours.js";
import { brancherBoutonParcours } from "./parcours-replie.js";
import { chargerTitre } from "./parcours-commun.js";
import { demarrerChrono } from "./chrono.js";
import { attendrePremiereSynchro } from "./premiere-synchro.js";
import { monterPanneauCours } from "./panneaux/cours.js";
import { monterPanneauDepotExo } from "./panneaux/depot.js";
import { monterPanneauSchemaExo } from "./panneaux/schema.js";
import { monterPanneauSqlExo } from "./panneaux/sql.js";
import { monterPanneauClassique } from "./panneaux/classique.js";

import { glissable } from "./redimensionner.js";
import {
  marquerReussi,
  estReussi,
  lireProgression,
  chargerListeExos,
  exoSuivant,
  exoParDefaut,
} from "./progression.js";
import { creerPtp, exoImpose } from "./ptp.js";
import { creerPtpUi } from "./ptp-ui.js";

const apercu = document.getElementById("apercu");
const onglets = document.getElementById("onglets");
const zones = document.getElementById("zones");
const panneauResultats = document.getElementById("resultat");

// Pastille de l'en-tête « Console · Tests » : compte les lignes d'échec et de réussite (voir resultats.js)
const pastilleTests = document.getElementById("pastille-tests");
new MutationObserver(() => {
  const echecs = panneauResultats.querySelectorAll(".test-echec").length;
  pastilleTests.hidden = !echecs && !panneauResultats.querySelector(".test-ok");
  pastilleTests.classList.toggle("reussi", !echecs);
  pastilleTests.textContent = echecs
    ? `${echecs} test${echecs > 1 ? "s" : ""} à corriger`
    : "Tous les tests passent";
}).observe(panneauResultats, { childList: true, characterData: true, subtree: true });
// Boutons de la carte « Résultat » : recharger l'aperçu (même adresse, la page repart de zéro) et plein écran
document.getElementById("btn-recharger").addEventListener("click", () => {
  if (apercu.src) apercu.src = apercu.src;
});
// On passe en plein écran l'enveloppe (aperçu + en-tête) et non l'iframe seule : le même bouton sert à sortir
const carteApercu = document.getElementById("carte-apercu");
const btnPleinEcran = document.getElementById("btn-plein-ecran");
btnPleinEcran.addEventListener("click", () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else carteApercu.requestFullscreen?.();
});
document.addEventListener("fullscreenchange", () => {
  const dedans = document.fullscreenElement === carteApercu;
  const libelle = dedans ? "Quitter le plein écran (Échap)" : "Aperçu en plein écran (Échap pour en sortir)";
  btnPleinEcran.title = libelle;
  btnPleinEcran.setAttribute("aria-label", libelle);
});
const panneauEnonce = document.getElementById("enonce");
const docOnglet = document.getElementById("doc-onglet");

const listeExos = await chargerListeExos();

// Les exos « non validés » après un échange, et ceux réussis depuis en entraînement. Le serveur les
// donne ; on en garde une copie pour que le menu soit juste dès l'ouverture.
const CLE_ECHECS = cleLocale("piscine-ptp-echecs");
function lireEchecs() {
  try {
    const { nonValides, entraines } = JSON.parse(localStorage.getItem(CLE_ECHECS));
    if (Array.isArray(nonValides) && Array.isArray(entraines)) return { nonValides, entraines };
  } catch {
    // rien d'enregistré ou stockage bloqué
  }
  return { nonValides: [], entraines: [] };
}
let echecs = lireEchecs();

// Ouvert depuis « Entraînement » : éditeur à part, et rien ne change dans le parcours principal
const ENTRAINEMENT = new URLSearchParams(location.search).has("entrainement");

// exo choisi dans l'adresse, par exemple ?exo=html/vanilla/04 (sinon : le premier non réussi)
async function choisirExo() {
  const params = new URLSearchParams(location.search);
  const demande = params.get("exo");
  if (/^[\w/-]+$/.test(demande || "")) return demande;

  // Sur un nouveau poste, les réussites sont d'abord sur le serveur
  await attendrePremiereSynchro();
  const choisi = exoParDefaut(listeExos, lireProgression(), echecs.nonValides);
  // L'adresse précise ensuite l'exo : recharger la page après une réussite n'en change pas
  params.set("exo", choisi);
  history.replaceState(null, "", `?${params}${location.hash}`);
  return choisi;
}
const EXO = await choisirExo();

// Temps actif de l'élève sur cet exo (enregistré dans le localStorage, rien n'est affiché)
demarrerChrono(EXO);

// En entraînement, l'élève repart d'un éditeur vide : son code du parcours principal reste à part
const CLE_BROUILLON = cleLocale((ENTRAINEMENT ? "piscine-entrainement:" : "piscine-brouillon:") + EXO);

const FICHIER_EXO = `../exos/${EXO}.md`;

let panneau = null; // ce que renvoie le panneau monté : { lireCopie, enregistrerBrouillon? }

// boutons « Précédent » et « Suivant » (en bas de la colonne de gauche)
const boutonSuivant = document.getElementById("btn-suivant");
const boutonPrecedent = document.getElementById("btn-precedent");

const suivant = exoSuivant(EXO, listeExos);

// Sur un exo PHP, et sur l'exo juste avant le module PHP, on télécharge PHP en tâche de fond :
// la première exécution de l'élève n'attend plus. Les autres exos ne chargent rien de PHP.
if (EXO.startsWith("php/") || suivant?.startsWith("php/")) {
  const precharger = () => import("./php.js?v=2").then((php) => php.prechargerPhp());
  (window.requestIdleCallback ?? setTimeout)(precharger);
}
const positionExo = listeExos.indexOf(EXO);
const precedent = positionExo > 0 ? listeExos[positionExo - 1] : null;

// menu de navigation entre les exos
const menuNavigation = creerMenuNavigation({
  conteneur: document.getElementById("navigation-exos"),
  exoCourant: EXO,
  listeExos,
  lireProgressionFn: lireProgression,
  lireEchecsFn: () => echecs,
  entrainement: ENTRAINEMENT,
  estAuteur: new URLSearchParams(location.search).has("auteur"),
  chargerTitreFn: (id) => chargerTitre(id),
});

// Liste du parcours (colonne de gauche) : elle suit le menu du haut
const listeParcours = creerListeParcours({
  conteneur: document.getElementById("liste-parcours"),
  exoCourant: EXO,
  listeExos,
  lireProgressionFn: lireProgression,
  lireEchecsFn: () => echecs,
  entrainement: ENTRAINEMENT,
  estAuteur: new URLSearchParams(location.search).has("auteur"),
  chargerTitreFn: (id) => chargerTitre(id),
});

brancherBoutonParcours({ bouton: document.getElementById("btn-parcours"), corps: document.body });

function mettreAJourNavigation() {
  menuNavigation.mettreAJour();
  listeParcours?.mettreAJour();
}

// Échanges PTP (src/ptp.js) : seulement avec un compte. Sans serveur, rien ne s'affiche.
const compte = lireCompteCourant();
let ptpUi = null;
const ptp = compte === null ? null : creerPtp({
  exo: EXO,
  envoyer: (corps) => appelerPtp({ utilisateur: Number(compte), ...corps }),
  onValidation: () => ptpUi?.oublierMessageLu(),
  onChangement: () => suivrePtp(),
});

// Le serveur dit ce qui est validé : rien n'est coché pendant un échange
function suivrePtp() {
  const { vue } = ptp.etat();
  const autreExo = exoImpose(vue, EXO);
  if (autreExo) {
    location.search = new URLSearchParams({ exo: autreExo }).toString();
    return;
  }
  if (vue) {
    echecs = { nonValides: vue.non_valides, entraines: vue.entraines };
    try {
      localStorage.setItem(CLE_ECHECS, JSON.stringify(echecs));
    } catch {
      // stockage bloqué : le menu attendra la réponse du serveur
    }
  }
  for (const nom of vue?.valides ?? []) {
    if (!estReussi(nom)) marquerReussi(nom);
  }
  ptpUi?.afficher();
  mettreAJourNavigation();
  afficherSuivant();
  afficherValider();
}

const nonValide = () => echecs.nonValides.includes(EXO);

function afficherSuivant() {
  const bloquePtp = ptp?.bloqueSuivant() ?? false;
  // Après « Pas bon », l'élève peut aussi passer à la suite
  const fait = estReussi(EXO) || nonValide();
  boutonSuivant.disabled = !(suivant && fait && !bloquePtp && !ENTRAINEMENT);
  // Un bouton grisé sans explication déroute : l'info-bulle dit pourquoi
  boutonSuivant.title = !boutonSuivant.disabled ? ""
    : !suivant ? "C'est le dernier exo"
    : ENTRAINEMENT ? "En entraînement, le parcours ne change pas"
    : bloquePtp ? "L'échange avec ton binôme n'est pas terminé"
    : "Valide cet exo pour ouvrir le suivant";
  // Le précédent est toujours déjà passé (réussi ou « non validé »), sauf en entraînement
  boutonPrecedent.disabled = !(precedent && !ENTRAINEMENT);
}

// Exo avec PTP : c'est l'élève qui valide, avec ce bouton ; les tests ne décident plus.
// Exo « ptp: non » : les tests le valident tout seuls.
const boutonValider = document.createElement("button");
boutonValider.type = "button";
boutonValider.className = "valider-exo cache";
onglets.append(boutonValider);
let avecBouton = false; // connu une fois l'exo chargé

let reussiIci = false; // les tests viennent de passer en entraînement

function afficherValider() {
  boutonValider.classList.toggle("cache", !avecBouton && !ENTRAINEMENT);
  const attente = ptp && (ptp.enAttente() || ptp.etat().vue?.moi.bloque === EXO);
  const texte = ENTRAINEMENT
    ? (reussiIci || echecs.entraines.includes(EXO) ? "Réussi en entraînement ✓" : "Entraînement")
    : nonValide() ? "Exo non validé"
    : estReussi(EXO) ? "Exo validé ✓"
    : attente ? "Échange en attente…"
    : "Valider mon exo";
  boutonValider.textContent = texte;
  boutonValider.disabled = texte !== "Valider mon exo";
  boutonValider.classList.toggle("non-valide", texte === "Exo non validé");
}

boutonValider.addEventListener("click", async () => {
  const copie = panneau?.lireCopie?.() ?? {};
  if (!ptp) return validerExo(copie);
  const envoi = ptp.valider(copie);
  afficherValider();
  await envoi;
  // Pas de PTP ici (serveur absent, compte prof) : l'exo est validé tout de suite
  if (!ptp.etat().vue) validerExo(copie);
});

// Des réussites sont arrivées du serveur (compte-exos.js)
window.addEventListener("piscine:progression-recue", () => {
  mettreAJourNavigation();
  afficherSuivant();
  afficherValider();
});

boutonSuivant.addEventListener("click", () => {
  const params = new URLSearchParams(location.search);
  params.set("exo", suivant);
  params.delete("entrainement");
  location.search = params.toString();
});

boutonPrecedent.addEventListener("click", () => {
  const params = new URLSearchParams(location.search);
  params.set("exo", precedent);
  params.delete("entrainement");
  location.search = params.toString();
});

const exo = await chargerExo(FICHIER_EXO);
if (!exo) {
  // Exo inexistant : la page n'affiche que le message (voir style.css) et le reste du script n'a rien à monter
  document.body.classList.add("exo-introuvable");
  await new Promise(() => {});
}

// Exo pas encore débloqué (adresse tapée à la main) : seul le mode auteur l'ouvre. L'état se calcule sans
// « exo courant », sinon l'exo ouvert serait toujours « en cours ». La progression du serveur peut débloquer
// l'exo sur un nouveau poste : on la laisse arriver avant de refuser.
const EST_AUTEUR = new URLSearchParams(location.search).has("auteur");
const estVerrouille = () =>
  listeExos.includes(EXO) &&
  !EST_AUTEUR &&
  determinerEtatExo({ id: EXO, exoCourant: null, listeExos, progression: lireProgression(), nonValides: echecs.nonValides }).etat === "verrouille";
if (estVerrouille()) {
  await attendrePremiereSynchro();
  if (estVerrouille()) {
    const enCours = exoParDefaut(listeExos, lireProgression(), echecs.nonValides);
    document.getElementById("lien-exo-en-cours").href = `?${new URLSearchParams({ exo: enCours })}`;
    document.body.classList.add("exo-verrouille");
    await new Promise(() => {});
  }
}
avecBouton = exo.ptp !== "non" && exo.type !== "cours";
// Exo avec échange PTP : c'est le correcteur qui valide, la console des tests disparaît (sauf en entraînement,
// où les tests restent le seul retour de l'élève)
document.body.classList.toggle("sans-console", avecBouton && !ENTRAINEMENT);
afficherValider();
// Fil d'Ariane : « HTML / Exo 05 · Titres h1 à h6 » (le module est le menu des exos, voir navigation.js)
const numeroExo = EXO.split("/").at(-1);
document.getElementById("titre-exo").textContent = /^\d+$/.test(numeroExo)
  ? `Exo ${numeroExo} · ${exo.titre}`
  : exo.titre;

// Coche l'exo sur cette page
function validerExo() {
  marquerReussi(EXO);
  afficherSuivant();
  mettreAJourNavigation();
  afficherValider();
}

// Appelé par les panneaux quand les tests passent : ils ne décident que pour les exos « ptp: non »
function testsReussis(copie) {
  if (ENTRAINEMENT) {
    reussiIci = true;
    ptp?.entrainer();
    afficherValider();
    return;
  }
  if (avecBouton) return;
  // Une réussite reçue du serveur depuis l'ouverture de la page n'est pas une nouvelle réussite
  const nouvelle = !estReussi(EXO);
  validerExo();
  if (nouvelle) ptp?.valider(copie);
}

// Barres pour agrandir ou réduire les colonnes
glissable(document.getElementById("separateur-v"), document.getElementById("editeur"), {
  axe: "x",
  variable: "--largeur-gauche",
  min: 200,
  max: () => window.innerWidth - 200,
});

const panneaux = exo.panneaux || ["enonce", "editeur", "apercu"];

if (exo.type === "cours") {
  // Cours seul (src/panneaux/cours.js)
  monterPanneauCours({
    exo,
    nomExo: EXO,
    panneauEnonce,
    docOnglet,
    zones,
    onOuvert: () => {
      afficherSuivant();
      mettreAJourNavigation();
    },
  });
} else if (panneaux.includes("depot")) {
  // Dépôt Git (src/panneaux/depot.js)
  panneau = monterPanneauDepotExo({
    exo,
    nomExo: EXO,
    apercu,
    docOnglet,
    panneauEnonce,
    zones,
    panneauResultats,
    onSucces: testsReussis,
    onOuvert: afficherSuivant,
  });
} else if (panneaux.includes("schema")) {
  // Schéma de base de données (src/panneaux/schema.js)
  panneau = monterPanneauSchemaExo({
    exo,
    apercu,
    docOnglet,
    panneauEnonce,
    zones,
    panneauResultats,
    onSucces: testsReussis,
    onOuvert: afficherSuivant,
  });
} else if (panneaux.includes("sql")) {
  // Requêtes SQL (src/panneaux/sql.js)
  panneau = monterPanneauSqlExo({
    exo,
    cleBrouillon: CLE_BROUILLON,
    apercu,
    docOnglet,
    panneauEnonce,
    zones,
    panneauResultats,
    onSucces: testsReussis,
    onOuvert: afficherSuivant,
  });
} else {
  // HTML / CSS / JS / PHP classique (src/panneaux/classique.js)
  panneau = monterPanneauClassique({
    exo,
    nomExo: EXO,
    cleBrouillon: CLE_BROUILLON,
    apercu,
    onglets,
    zones,
    panneauResultats,
    panneauEnonce,
    docOnglet,
    onSucces: testsReussis,
    onOuvert: afficherSuivant,
  });
}

// Premier signal au serveur PTP, puis un autre dès que l'onglet redevient visible
if (ptp) {
  ptpUi = creerPtpUi(ptp, {
    texte: exo["Explication"] ?? "",
    sansExplication: ENTRAINEMENT, // l'élève l'a lue après la correction
    suivant: suivant ? () => boutonSuivant.click() : null,
  });
  ptp.demarrer();
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) ptp.signaler();
  });
}
