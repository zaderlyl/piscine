// Ce que partagent la page Exos (parcours.js) et l'accueil (accueil-parcours.js) pour décrire le parcours.
import { cleLocale } from "./espace-compte.js";
import { lireTitre } from "./exo.js";
import { nomRessource } from "./navigation.js";

// Module et ressource d'un exo : « html/vanilla/05 » -> « html/vanilla »
export const groupe = (id) => id.split("/").slice(0, 2).join("/");

// Nom affiché d'un groupe : « html/vanilla » -> « HTML », « js/dom » -> « JS DOM »
export function nomGroupe(cle) {
  const [module, ressource] = cle.split("/");
  return module.toUpperCase() + (ressource === "vanilla" ? "" : " " + nomRessource(ressource));
}

// Les modules du programme, dans l'ordre conseillé (README, §Modules). « dossier » : le premier
// dossier des exos de ce module dans exos/ ; sans lui, le module n'a pas encore d'exos.
export const MODULES = [
  { nom: "HTML", ressources: "vanilla", dossier: "html" },
  { nom: "CSS", ressources: "vanilla · Bootstrap" },
  { nom: "Algorithmique", ressources: "pseudo-code, puis JS" },
  { nom: "JS", ressources: "vanilla · Alpine.js · Chart.js · Phaser", dossier: "js" },
  { nom: "SVG", ressources: "vanilla · SMIL" },
  { nom: "Git", ressources: "ligne de commande", dossier: "git" },
  { nom: "Bash", ressources: "vanilla" },
  { nom: "PHP", ressources: "vanilla", dossier: "php" },
  { nom: "MySQL", ressources: "SQL · phpMyAdmin", dossier: "sql" },
];

// Les exos « non validés' après un échange (copie gardée par la page d'un exo).
// compte : le compte dont on lit les données (sans lui, celui de la page).
export function lireNonValides(compte) {
  try {
    const { nonValides } = JSON.parse(localStorage.getItem(cleLocale("piscine-ptp-echecs", compte)));
    if (Array.isArray(nonValides)) return nonValides;
  } catch {
    // rien d'enregistré ou stockage bloqué
  }
  return [];
}

// Les exos « non validés » déjà refaits avec succès en entraînement (même copie que ci-dessus).
export function lireEntraines(compte) {
  try {
    const { entraines } = JSON.parse(localStorage.getItem(cleLocale("piscine-ptp-echecs", compte)));
    if (Array.isArray(entraines)) return entraines;
  } catch {
    // rien d'enregistré ou stockage bloqué
  }
  return [];
}

// Le titre d'un exo, ou une chaîne vide si son fichier ne répond pas
export async function chargerTitre(id, chemin = "../exos") {
  try {
    const reponse = await fetch(`${chemin}/${id}.md`);
    return reponse.ok ? lireTitre(await reponse.text()) : "";
  } catch {
    return "";
  }
}
