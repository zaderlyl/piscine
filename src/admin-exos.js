// Panneau admin, onglet Exos : la liste des exos, lue dans exos/index.json (les exos restent des fichiers
// Markdown relus par PR : cet onglet ne modifie rien). Les titres sont lus dans l'en-tête de chaque fichier.
import { lireTitre } from "./exo.js";

// ["html/vanilla/00", "html/vanilla/01", "html/projet/01"] → [{ nom: "html/vanilla", exos: [{ id, numero }] }]
// Les ressources gardent l'ordre de index.json (c'est l'ordre du parcours).
export function grouperExos(ids) {
  const groupes = new Map();
  for (const id of ids) {
    const morceaux = id.split("/");
    const numero = morceaux.pop();
    const nom = morceaux.join("/");
    if (!groupes.has(nom)) groupes.set(nom, []);
    groupes.get(nom).push({ id, numero });
  }
  return [...groupes].map(([nom, exos]) => ({ nom, exos }));
}

// Où ouvrir un exo : sa page côté élève, et son fichier dans l'éditeur de GitHub (qui propose ensuite une PR).
const DEPOT = "https://github.com/zaderlyl/piscine";
export function liensExo(id) {
  return {
    page: `index.html?${new URLSearchParams({ exo: id, entrainement: "oui" })}`,
    github: `${DEPOT}/edit/main/exos/${id}.md`,
  };
}

// textContent : un titre d'exo ne peut jamais être interprété comme du HTML
function el(balise, texte = "", classe = "") {
  const element = document.createElement(balise);
  element.textContent = texte;
  if (classe) element.className = classe;
  return element;
}

async function lireJson(url) {
  const reponse = await fetch(url);
  if (!reponse.ok) throw new Error(String(reponse.status));
  return reponse.json();
}

// Le texte Markdown d'un exo, ou null s'il est illisible
async function texteDe(id) {
  try {
    const reponse = await fetch(`../exos/${id}.md`);
    return reponse.ok ? await reponse.text() : null;
  } catch {
    return null;
  }
}

// Une ligne : numéro, titre et un bouton « Voir » qui déplie le Markdown (lecture seule) et les liens
function ligneExo(id, numero, texte) {
  const ligne = el("li");
  const bouton = el("button", "Voir", "secondaire");
  bouton.type = "button";
  bouton.setAttribute("aria-expanded", "false");
  ligne.append(el("strong", numero), " ", el("span", (texte && lireTitre(texte)) || "(sans titre)"), " ", bouton);
  let detail = null;
  bouton.addEventListener("click", () => {
    if (!detail) {
      detail = el("div", "", "detail-exo");
      const liens = liensExo(id);
      const page = el("a", "Ouvrir l'exo", "secondaire");
      page.href = liens.page;
      const github = el("a", "Modifier sur GitHub", "secondaire");
      github.href = liens.github;
      github.target = "_blank";
      github.rel = "noopener noreferrer";
      detail.append(page, " ", github, el("pre", texte ?? "Fichier illisible.", "source-exo"));
      ligne.append(detail);
    }
    const ouvert = bouton.getAttribute("aria-expanded") !== "true";
    bouton.setAttribute("aria-expanded", String(ouvert));
    bouton.textContent = ouvert ? "Masquer" : "Voir";
    detail.hidden = !ouvert;
  });
  return ligne;
}

export function brancherExos() {
  const onglet = document.getElementById("onglet-exos");
  const retour = document.getElementById("exos-retour");
  const conteneur = document.getElementById("liste-exos-admin");
  let charge = false;

  async function charger() {
    if (charge) return;
    charge = true;
    retour.textContent = "Chargement des exos…";
    let ids;
    try {
      ids = await lireJson("../exos/index.json");
    } catch {
      charge = false;
      retour.textContent = "La liste des exos est introuvable. Recharge la page dans un instant.";
      return;
    }
    const textes = new Map(await Promise.all(ids.map(async (id) => [id, await texteDe(id)])));
    conteneur.replaceChildren(
      ...grouperExos(ids).flatMap(({ nom, exos }) => [
        el("h3", `${nom} (${exos.length})`),
        (() => {
          const liste = el("ul", "", "liste-admin");
          for (const { id, numero } of exos) {
            liste.append(ligneExo(id, numero, textes.get(id)));
          }
          return liste;
        })(),
      ]),
    );
    retour.textContent = `${ids.length} exos. « Modifier sur GitHub » ouvre le fichier dans l'éditeur de GitHub, qui propose ensuite une PR.`;
  }

  // Chargé au premier affichage de l'onglet seulement (une centaine de petits fichiers)
  const siAffiche = () => {
    if (!onglet.hidden && location.hash === "#exos") charger();
  };
  onglet.addEventListener("click", charger);
  window.addEventListener("hashchange", siAffiche);
  window.addEventListener("onglets-modifies", siAffiche);
}
