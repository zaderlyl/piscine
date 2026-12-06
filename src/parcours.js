// Page Exos : la frise de cartes du parcours. Une carte par exo du module en cours, avec son numéro,
// son titre et son état. Les titres viennent de l'en-tête de chaque exo.
import { determinerEtatExo } from "./navigation.js";
import { chargerTitre, groupe, lireNonValides, nomGroupe } from "./parcours-commun.js";
import { chargerListeExos, exoParDefaut, lireProgression } from "./progression.js";

const frise = document.getElementById("frise");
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

// Séparateur entre deux modules : un trait vertical et son étiquette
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

// Ce que la frise affichée utilise pour recalculer la pastille (liste des exos et progression)
let contexte = null;

// La pastille suit le module au centre de la frise ; elle disparaît pendant une recherche
function majResume() {
  const ligne = frise.querySelector(".ligne-exos");
  if (!contexte || !ligne || recherche.value.trim()) {
    resumeModule.hidden = true;
    return;
  }
  const rect = ligne.getBoundingClientRect();
  const centre = rect.left + rect.width / 2;
  const cartes = [...ligne.querySelectorAll(".carte-exo")];
  const carte = cartes.find((c) => c.getBoundingClientRect().right >= centre) ?? cartes.at(-1);
  if (!carte) return;
  const cle = carte.dataset.groupe;
  afficherResume(cle, contexte.liste.filter((id) => groupe(id) === cle), contexte.progression);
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
  majResume();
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

  titres ??= await Promise.all(liste.map((id) => chargerTitre(id)));

  const ligne = document.createElement("ol");
  ligne.className = "ligne-exos";
  liste.forEach((id, i) => {
    if (i > 0 && groupe(id) !== groupe(liste[i - 1])) ligne.append(creerSeparateur(groupe(id)));
    const { etat, accessible } = determinerEtatExo({ id, exoCourant: courant, listeExos: liste, progression, nonValides });
    ligne.append(creerCarte(id, titres[i], etat, accessible));
  });
  frise.replaceChildren(ligne);
  contexte = { liste, progression };
  let attente = false;
  ligne.addEventListener("scroll", () => {
    if (attente) return;
    attente = true;
    requestAnimationFrame(() => {
      attente = false;
      majResume();
    });
  });
  filtrer();
  // Centre la carte courante en réglant scrollLeft : scrollIntoView déplacerait le point de départ de
  // Tab sur la carte, et le menu serait sauté. Pas de défilement fluide non plus à l'ouverture.
  const courante = ligne.querySelector(".etat-courant");
  if (courante) {
    const boite = courante.getBoundingClientRect();
    const cadre = ligne.getBoundingClientRect();
    ligne.scrollLeft += boite.left - cadre.left - (cadre.width - boite.width) / 2;
  }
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
