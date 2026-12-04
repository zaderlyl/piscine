import { marked } from "https://esm.sh/marked@12.0.2";

const SECTION_DOC = ["Énoncé", "Cours", "Méthode", "Indice"];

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
    if (nom === "Énoncé") panneau.prepend(creerEnTete());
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