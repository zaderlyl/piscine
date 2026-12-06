import { marked } from "https://esm.sh/marked@12.0.2";
import { brancherCases } from "./cases-exo.js";

const SECTION_DOC = ["Énoncé", "Cours"];
// Sections de l'énoncé affichées à la suite, sous l'énoncé lui-même
const SECTIONS_ENONCE = ["Méthode", "Résultat"];

export function afficherPanneauDoc(exo, panneau, barreOnglets, sectionInitiale = "Énoncé")
{
  const boutonsDoc = {};

  // Titre de l'exo et étiquettes (année, type, notions), au-dessus de l'énoncé
  function creerEnTete() {
    const fragment = document.createDocumentFragment();
    if (!exo.titre) return fragment;
    const titre = document.createElement("h2");
    titre.className = "titre-enonce";
    titre.textContent = exo.titre;
    const etiquettes = document.createElement("p");
    etiquettes.className = "etiquettes-exo";
    const textes = [
      exo.annee ? `Année ${exo.annee}` : "",
      exo.type ? exo.type[0].toUpperCase() + exo.type.slice(1) : "",
      exo.notions.join(" · "),
    ];
    for (const texte of textes.filter(Boolean)) {
      const etiquette = document.createElement("span");
      etiquette.textContent = texte;
      etiquettes.append(etiquette);
    }
    fragment.append(titre, etiquettes);
    return fragment;
  }

  function afficherDoc(nom) {
    panneau.innerHTML = marked.parse((exo[nom] || "").trim());
    if (nom === "Énoncé") {
      for (const section of SECTIONS_ENONCE) {
        if (!exo[section]) continue;
        const titre = document.createElement("h3");
        titre.textContent = section;
        const contenu = document.createElement("div");
        contenu.innerHTML = marked.parse(exo[section].trim());
        panneau.append(titre, contenu);
      }
      if (exo["Indice"]) {
        // Repliable : l'élève ne le voit que s'il l'ouvre
        const indice = document.createElement("details");
        indice.className = "indice-exo";
        const resume = document.createElement("summary");
        resume.textContent = "Indice";
        const contenu = document.createElement("div");
        contenu.innerHTML = marked.parse(exo["Indice"].trim());
        indice.append(resume, contenu);
        panneau.append(indice);
      }
      panneau.prepend(creerEnTete());
      brancherCases(panneau, new URLSearchParams(location.search).get("exo"));
    }
    for (const [n, bouton] of Object.entries(boutonsDoc)) {
      bouton.classList.toggle("actif", n === nom);
    }
  }

  for (const nom of SECTION_DOC) {
    if (!exo[nom]) continue;
    const bouton = document.createElement("button");
    bouton.textContent = nom;
    bouton.addEventListener("click", () => afficherDoc(nom));
    barreOnglets.append(bouton);
    boutonsDoc[nom] = bouton;
  }

  afficherDoc(sectionInitiale);
}