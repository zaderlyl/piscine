// Page Practice : les exos « non validés » après un échange, à refaire en entraînement.
// La liste vient de la copie gardée par la page d'un exo (piscine-ptp-echecs). Refaire un exo ici
// ne change pas la progression.
import { chargerTitre, lireEntraines, lireNonValides } from "./parcours-commun.js";
import { chargerListeExos } from "./progression.js";

const liste = document.getElementById("liste-a-refaire");
const vide = document.getElementById("rien-a-refaire");

function creerLigne(id, titre, refait) {
  const element = document.createElement("li");
  element.className = "exo-a-refaire";

  const numero = document.createElement("span");
  numero.className = "numero-a-refaire";
  numero.textContent = id.split("/").at(-1);

  const nom = document.createElement("span");
  nom.className = "titre-a-refaire";
  // textContent : le titre vient d'un fichier d'exo
  nom.textContent = titre || id;

  const etat = document.createElement("span");
  etat.className = "etat-a-refaire";
  etat.textContent = refait ? "Réussi en entraînement ✓" : "";

  const lien = document.createElement("a");
  lien.className = "bouton-refaire";
  lien.href = `index.html?${new URLSearchParams({ exo: id, entrainement: "oui" })}`;
  lien.textContent = "Refaire";
  lien.setAttribute("aria-label", `Refaire ${titre || id} en entraînement`);

  element.append(numero, nom, etat, lien);
  return element;
}

async function afficher() {
  const nonValides = lireNonValides();
  const entraines = lireEntraines();
  // Dans l'ordre du programme quand la liste des exos répond
  const ordre = await chargerListeExos();
  const ids = ordre.length ? ordre.filter((id) => nonValides.includes(id)) : nonValides;
  const titres = await Promise.all(ids.map((id) => chargerTitre(id)));
  liste.replaceChildren(...ids.map((id, i) => creerLigne(id, titres[i], entraines.includes(id))));
  vide.hidden = ids.length > 0;
}

afficher();
