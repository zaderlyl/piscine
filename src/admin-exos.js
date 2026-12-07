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

async function titreDe(id) {
  try {
    const reponse = await fetch(`../exos/${id}.md`);
    return reponse.ok ? lireTitre(await reponse.text()) : "";
  } catch {
    return "";
  }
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
    const titres = new Map(await Promise.all(ids.map(async (id) => [id, await titreDe(id)])));
    conteneur.replaceChildren(
      ...grouperExos(ids).flatMap(({ nom, exos }) => [
        el("h3", `${nom} (${exos.length})`),
        (() => {
          const liste = el("ul", "", "liste-admin");
          for (const { id, numero } of exos) {
            const ligne = el("li");
            ligne.append(el("strong", numero), " ", el("span", titres.get(id) || "(sans titre)"));
            liste.append(ligne);
          }
          return liste;
        })(),
      ]),
    );
    retour.textContent = `${ids.length} exos. Pour modifier un exo, passer par une PR sur le dépôt (voir docs/ecrire-un-exo.md).`;
  }

  // Chargé au premier affichage de l'onglet seulement (une centaine de petits fichiers)
  const siAffiche = () => {
    if (!onglet.hidden && location.hash === "#exos") charger();
  };
  onglet.addEventListener("click", charger);
  window.addEventListener("hashchange", siAffiche);
  window.addEventListener("onglets-modifies", siAffiche);
}
