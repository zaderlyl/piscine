// Page Exos : la frise de cartes du parcours. Une carte par exo du module en cours, avec son numéro,
// son titre et son état. Les titres viennent de l'en-tête de chaque exo.
import { cleLocale } from "./espace-compte.js";
import { lireTitre } from "./exo.js";
import { determinerEtatExo } from "./navigation.js";
import { chargerListeExos, exoParDefaut, lireProgression } from "./progression.js";

const frise = document.getElementById("frise");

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
  const exosDuGroupe = liste.filter((id) => groupe(id) === groupe(courant));

  titres ??= await Promise.all(exosDuGroupe.map(chargerTitre));

  const ligne = document.createElement("ol");
  ligne.className = "ligne-exos";
  exosDuGroupe.forEach((id, i) => {
    const { etat, accessible } = determinerEtatExo({ id, exoCourant: courant, listeExos: liste, progression, nonValides });
    ligne.append(creerCarte(id, titres[i], etat, accessible));
  });
  frise.replaceChildren(ligne);
  ligne.querySelector(".etat-courant")?.scrollIntoView({ inline: "center", block: "nearest" });
}

afficher();
// Des réussites arrivent du serveur (compte-exos.js) : la frise se met à jour
window.addEventListener("piscine:progression-recue", afficher);
