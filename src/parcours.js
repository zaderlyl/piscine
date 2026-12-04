// Page Exos : la frise de cartes du parcours. Une carte par exo du module en cours, avec son numéro,
// son titre et son état. Les titres viennent de l'en-tête de chaque exo.
import { cleLocale } from "./espace-compte.js";
import { lireTitre } from "./exo.js";
import { determinerEtatExo } from "./navigation.js";
import { chargerListeExos, exoParDefaut, lireProgression } from "./progression.js";

const frise = document.getElementById("frise");
const recherche = document.getElementById("recherche-exo");
const resumeModule = document.getElementById("resume-module");
const messageVide = document.getElementById("aucun-resultat");

// Les exos « non validés » après un échange (copie gardée par la page d'un exo)
function lireNonValides() {
  try {
    const { nonValides } = JSON.parse(localStorage.getItem(cleLocale("piscine-ptp-echecs")));
    if (Array.isArray(nonValides)) return nonValides;
  } catch {
    // rien d'enregistré ou stockage bloqué
  }
  return [];
}

// Le titre d'un exo, ou une chaîne vide si son fichier ne répond pas
async function chargerTitre(id) {
  try {
    const reponse = await fetch(`../exos/${id}.md`);
    return reponse.ok ? lireTitre(await reponse.text()) : "";
  } catch {
    return "";
  }
}

// Module et ressource d'un exo : « html/vanilla/05 » -> « html/vanilla »
const groupe = (id) => id.split("/").slice(0, 2).join("/");

// Nom affiché d'un groupe : « html/vanilla » -> « HTML », « js/dom » -> « JS DOM »
function nomGroupe(cle) {
  const [module, ressource] = cle.split("/");
  return module.toUpperCase() + (ressource === "vanilla" ? "" : " " + ressource.toUpperCase());
}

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
  return element;
}

// Séparateur entre deux modules : un trait vertical et son étiquette
function creerSeparateur(cle) {
  const element = document.createElement("li");
  element.className = "separateur-module";
  const etiquette = document.createElement("span");
  etiquette.textContent = `Module ${nomGroupe(cle)}`;
  element.append(etiquette);
  return element;
}

// Pastille du module en cours, avec son nombre d'exos terminés et sa barre de progression
function afficherResume(cle, exos, progression) {
  const faits = exos.filter((id) => progression[id]?.reussi).length;
  resumeModule.querySelector(".nom-module").textContent = nomGroupe(cle);
  resumeModule.querySelector(".compte-module").textContent =
    `${faits} exo${faits > 1 ? "s" : ""} terminé${faits > 1 ? "s" : ""} sur ${exos.length}`;
  resumeModule.querySelector(".barre-module span").style.width = `${exos.length ? (faits / exos.length) * 100 : 0}%`;
  resumeModule.hidden = false;
}

// Filtre les cartes selon le champ de recherche (les séparateurs disparaissent pendant une recherche)
function filtrer() {
  const requete = simplifier(recherche.value.trim());
  let trouves = 0;
  for (const carte of frise.querySelectorAll(".carte-exo")) {
    const visible = !requete || carte.dataset.recherche.includes(requete);
    carte.hidden = !visible;
    if (visible) trouves += 1;
  }
  for (const separateur of frise.querySelectorAll(".separateur-module")) separateur.hidden = Boolean(requete);
  messageVide.hidden = trouves > 0;
  frise.classList.toggle("en-recherche", Boolean(requete));
}
recherche.addEventListener("input", filtrer);

let titres = null;

async function afficher() {
  const liste = await chargerListeExos();
  if (!liste.length) {
    frise.textContent = "La liste des exos est introuvable.";
    return;
  }
  const progression = lireProgression();
  const nonValides = lireNonValides();
  const courant = exoParDefaut(liste, progression, nonValides);
  afficherResume(groupe(courant), liste.filter((id) => groupe(id) === groupe(courant)), progression);

  titres ??= await Promise.all(liste.map(chargerTitre));

  const ligne = document.createElement("ol");
  ligne.className = "ligne-exos";
  liste.forEach((id, i) => {
    if (i > 0 && groupe(id) !== groupe(liste[i - 1])) ligne.append(creerSeparateur(groupe(id)));
    const { etat, accessible } = determinerEtatExo({ id, exoCourant: courant, listeExos: liste, progression, nonValides });
    ligne.append(creerCarte(id, titres[i], etat, accessible));
  });
  frise.replaceChildren(ligne);
  filtrer();
  // « instant » : le défilement fluide des flèches ne doit pas jouer à l'ouverture
  ligne.querySelector(".etat-courant")?.scrollIntoView({ inline: "center", block: "nearest", behavior: "instant" });
}

// Flèches ‹ › : une page de cartes à la fois
for (const bouton of document.querySelectorAll(".fleche-frise")) {
  bouton.addEventListener("click", () => {
    const ligne = frise.querySelector(".ligne-exos");
    const sens = bouton.dataset.sens === "suivant" ? 1 : -1;
    ligne?.scrollBy({ left: sens * ligne.clientWidth * 0.7, behavior: "smooth" });
  });
}

afficher();
// Des réussites arrivent du serveur (compte-exos.js) : la frise se met à jour
window.addEventListener("piscine:progression-recue", afficher);
