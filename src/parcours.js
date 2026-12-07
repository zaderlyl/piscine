// Page Exos : la grille du parcours. Une case par exo, groupées par module, avec son numéro,
// son titre et son état. Les titres viennent de l'en-tête de chaque exo.
import { determinerEtatExo } from "./navigation.js";
import { chargerTitre, groupe, lireNonValides, nomGroupe } from "./parcours-commun.js";
import { chargerListeExos, exoParDefaut, lireProgression } from "./progression.js";

const grille = document.getElementById("grille");
const recherche = document.getElementById("recherche-exo");
const resumeModule = document.getElementById("resume-module");
const messageVide = document.getElementById("aucun-resultat");

// Sans accents ni majuscules, pour que « formulaires » trouve « Formulaires »
const simplifier = (texte) => texte.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// Libellés de la maquette
const LIBELLES = {
  valide: "Fait",
  courant: "En cours",
  accessible: "À faire",
  verrouille: "À faire",
  "non-valide": "Non validé",
};

function creerCarte(id, titre, etat, accessible) {
  const element = document.createElement("li");
  element.className = `carte-exo etat-${etat}`;
  element.dataset.recherche = simplifier(`${id} ${titre}`);
  element.dataset.groupe = groupe(id);

  const contenu = document.createElement(accessible ? "a" : "div");
  contenu.className = "contenu-carte";
  if (accessible) contenu.href = `index.html?${new URLSearchParams({ exo: id })}`;

  const numero = document.createElement("span");
  numero.className = "numero-exo";
  numero.textContent = id.split("/").at(-1);

  const badge = document.createElement("span");
  badge.className = `badge-etat-exo etat-${etat}`;
  badge.textContent = LIBELLES[etat];

  const nom = document.createElement("span");
  nom.className = "titre-exo-carte";
  nom.textContent = titre || id;

  contenu.append(numero, badge, nom);
  if (etat === "courant") {
    const continuer = document.createElement("span");
    continuer.className = "continuer";
    continuer.textContent = "Continuer →";
    contenu.append(continuer);
  }
  element.append(contenu);
  // Un exo non validé se refait en entraînement, sans changer la progression (lien à côté de la carte :
  // un lien ne se met pas dans un autre lien)
  if (etat === "non-valide") {
    const refaire = document.createElement("a");
    refaire.className = "refaire-carte";
    refaire.href = `index.html?${new URLSearchParams({ exo: id, entrainement: "oui" })}`;
    refaire.textContent = "Refaire en entraînement";
    refaire.setAttribute("aria-label", `Refaire ${titre || id} en entraînement`);
    element.append(refaire);
  }
  return element;
}

// Titre d'un module : une ligne pleine largeur avant ses cases
function creerSeparateur(cle) {
  const element = document.createElement("li");
  element.className = "separateur-module";
  const etiquette = document.createElement("span");
  etiquette.textContent = `Module ${nomGroupe(cle)}`;
  element.append(etiquette);
  return element;
}

// Pastille d'un module, avec son nombre d'exos terminés et sa barre de progression
function afficherResume(cle, exos, progression) {
  const faits = exos.filter((id) => progression[id]?.reussi).length;
  resumeModule.querySelector(".nom-module").textContent = nomGroupe(cle);
  resumeModule.querySelector(".compte-module").textContent =
    `${faits} exo${faits > 1 ? "s" : ""} terminé${faits > 1 ? "s" : ""} sur ${exos.length}`;
  resumeModule.querySelector(".barre-module span").style.width = `${exos.length ? (faits / exos.length) * 100 : 0}%`;
  resumeModule.hidden = false;
}

// Ce que la grille affichée utilise pour recalculer la pastille (liste des exos, progression, exo courant)
let contexte = null;

// La pastille montre le module de l'exo en cours ; elle disparaît pendant une recherche
function majResume() {
  if (!contexte || recherche.value.trim()) {
    resumeModule.hidden = true;
    return;
  }
  const cle = groupe(contexte.courant);
  afficherResume(cle, contexte.liste.filter((id) => groupe(id) === cle), contexte.progression);
}

// Filtre les cartes selon le champ de recherche (les séparateurs disparaissent pendant une recherche)
function filtrer() {
  const requete = simplifier(recherche.value.trim());
  let trouves = 0;
  for (const carte of grille.querySelectorAll(".carte-exo")) {
    const visible = !requete || carte.dataset.recherche.includes(requete);
    carte.hidden = !visible;
    if (visible) trouves += 1;
  }
  for (const separateur of grille.querySelectorAll(".separateur-module")) separateur.hidden = Boolean(requete);
  messageVide.hidden = trouves > 0;
  grille.classList.toggle("en-recherche", Boolean(requete));
  majResume();
}
recherche.addEventListener("input", filtrer);

let titres = null;

async function afficher() {
  const liste = await chargerListeExos();
  if (!liste.length) {
    grille.textContent = "La liste des exos est introuvable.";
    return;
  }
  const progression = lireProgression();
  const nonValides = lireNonValides();
  const courant = exoParDefaut(liste, progression, nonValides);
  afficherResume(groupe(courant), liste.filter((id) => groupe(id) === groupe(courant)), progression);

  titres ??= await Promise.all(liste.map((id) => chargerTitre(id)));

  const ligne = document.createElement("ol");
  ligne.className = "ligne-exos";
  liste.forEach((id, i) => {
    if (i > 0 && groupe(id) !== groupe(liste[i - 1])) ligne.append(creerSeparateur(groupe(id)));
    const { etat, accessible } = determinerEtatExo({ id, exoCourant: courant, listeExos: liste, progression, nonValides });
    ligne.append(creerCarte(id, titres[i], etat, accessible));
  });
  grille.replaceChildren(ligne);
  contexte = { liste, progression, courant };
  filtrer();
}

afficher();
// Des réussites arrivent du serveur (compte-exos.js) : la grille se met à jour
window.addEventListener("piscine:progression-recue", afficher);
