import { cleLocale, lireCompteCourant } from "./espace-compte.js";
import { appelerPtp } from "./compte-api.js";
import { chargerExo } from "./exo.js";
import { creerMenuNavigation } from "./navigation.js";
import { demarrerChrono } from "./chrono.js";
import { attendrePremiereSynchro } from "./premiere-synchro.js";
import { monterProgressionUi } from "./progression-ui.js";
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
import { creerPtp } from "./ptp.js";
import { creerPtpUi } from "./ptp-ui.js";

const apercu = document.getElementById("apercu");
const onglets = document.getElementById("onglets");
const zones = document.getElementById("zones");
const panneauResultats = document.getElementById("resultat");
const panneauEnonce = document.getElementById("enonce");
const docOnglet = document.getElementById("doc-onglet");

const listeExos = await chargerListeExos();

// exo choisi dans l'adresse, par exemple ?exo=html/vanilla/04 (sinon : le premier non réussi)
async function choisirExo() {
  const params = new URLSearchParams(location.search);
  const demande = params.get("exo");
  if (/^[\w/-]+$/.test(demande || "")) return demande;

  // Sur un nouveau poste, les réussites sont d'abord sur le serveur
  await attendrePremiereSynchro();
  const choisi = exoParDefaut(listeExos, lireProgression());
  // L'adresse précise ensuite l'exo : recharger la page après une réussite n'en change pas
  params.set("exo", choisi);
  history.replaceState(null, "", `?${params}${location.hash}`);
  return choisi;
}
const EXO = await choisirExo();

// Temps actif de l'élève sur cet exo (enregistré dans le localStorage, rien n'est affiché)
demarrerChrono(EXO);

const CLE_BROUILLON = cleLocale("piscine-brouillon:" + EXO);

const FICHIER_EXO = `../exos/${EXO}.md`;

let panneau = null; // ce que renvoie le panneau monté : { lireCopie, enregistrerBrouillon? }

// Export et import de la progression (src/progression-ui.js)
monterProgressionUi({ avantExport: () => panneau?.enregistrerBrouillon?.() });

// bouton "suivant"
const boutonSuivant = document.createElement("button");
boutonSuivant.textContent = "Exo suivant →";
boutonSuivant.classList.add("cache");
onglets.append(boutonSuivant);

const suivant = exoSuivant(EXO, listeExos);

// menu de navigation entre les exos
const menuNavigation = creerMenuNavigation({
  conteneur: document.getElementById("navigation-exos"),
  exoCourant: EXO,
  listeExos,
  lireProgressionFn: lireProgression,
  estAuteur: new URLSearchParams(location.search).has("auteur"),
});

// Échanges PTP (src/ptp.js) : seulement avec un compte. Sans serveur, rien ne s'affiche.
const compte = lireCompteCourant();
let ptpUi = null;
const ptp = compte === null ? null : creerPtp({
  exo: EXO,
  envoyer: (corps) => appelerPtp({ utilisateur: Number(compte), ...corps }),
  onValidation: () => ptpUi?.oublierMessageLu(),
  onChangement: () => {
    ptpUi?.afficher();
    afficherSuivant();
  },
});

function afficherSuivant() {
  const bloquePtp = ptp?.bloqueSuivant() ?? false;
  boutonSuivant.classList.toggle("cache", !(suivant && estReussi(EXO) && !bloquePtp));
}

// Exo avec PTP : c'est l'élève qui valide, avec ce bouton ; les tests ne décident plus.
// Exo « ptp: non » : les tests le valident tout seuls.
const boutonValider = document.createElement("button");
boutonValider.type = "button";
boutonValider.className = "valider-exo cache";
onglets.append(boutonValider);
let avecBouton = false; // connu une fois l'exo chargé

function afficherValider() {
  const fait = estReussi(EXO);
  boutonValider.classList.toggle("cache", !avecBouton);
  boutonValider.disabled = fait;
  boutonValider.textContent = fait ? "Exo validé ✓" : "Valider mon exo";
}

boutonValider.addEventListener("click", () => validerExo(panneau?.lireCopie?.() ?? {}));

// Des réussites sont arrivées du serveur (compte-exos.js)
window.addEventListener("piscine:progression-recue", () => {
  menuNavigation.mettreAJour();
  afficherSuivant();
  afficherValider();
});

boutonSuivant.addEventListener("click", () => {
  const params = new URLSearchParams(location.search);
  params.set("exo", suivant);
  location.search = params.toString();
});

const exo = await chargerExo(FICHIER_EXO);
avecBouton = exo.ptp !== "non" && exo.type !== "cours";
afficherValider();

// validation + exo suivant + tirage PTP
// copie : le travail de l'élève ({ fichier: contenu }), montré au correcteur en cas d'échange
function validerExo(copie) {
  // Une réussite reçue du serveur depuis l'ouverture de la page n'est pas une nouvelle réussite
  const dejaReussi = estReussi(EXO);
  marquerReussi(EXO);
  ptp?.reussite({ copie, nouvelle: !dejaReussi });
  afficherSuivant();
  menuNavigation.mettreAJour();
  afficherValider();
}

// Appelé par les panneaux quand les tests passent
function testsReussis(copie) {
  if (!avecBouton) validerExo(copie);
  // Avec le bouton, la réussite des tests ne sert plus qu'à « C'est refait » (src/ptp.js)
  else ptp?.reussite({ copie, nouvelle: false });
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
      menuNavigation.mettreAJour();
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
  ptpUi = creerPtpUi(ptp);
  ptp.demarrer();
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) ptp.signaler();
  });
}
