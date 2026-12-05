import { lireSquelette } from "./projet.js";

export function lireExo(texte) {
  const section = {};
  let courant = null;
  for (const ligne of texte.split("\n")) {
    const titre = ligne.match(/^##(?!#)\s*(.*)/);
    if (titre) {
      courant = titre[1].trim();
      section[courant] = "";
    } else if (courant) {
      section[courant] += ligne + "\n";
    }
  }
  return section;
}

export function lireCode(section) {
  const bloc = section.match(/```(?:\w+)?\n([\s\S]*?)```/);
  return bloc ? bloc[1] : "";
}

// Raccourcis Emmet débloqués à la réussite : `emmet_debloque: ["lorem"]` dans l'en-tête de l'exo.
export function lireEmmetExo(texte) {
  const ligne = texte.match(/^emmet_debloque:\s*(\[.*\])/m);
  try {
    return ligne ? JSON.parse(ligne[1]) : [];
  } catch {
    return [];
  }
}

// Panneaux déclarés dans l'en-tête : `panneaux: [enonce, depot]` ou `[enonce, editeur, apercu]`
export function lirePanneaux(texte) {
  const ligne = texte.match(/^panneaux:\s*\[(.*?)\]/m);
  if (!ligne) return ["enonce", "editeur", "apercu"];
  return ligne[1].split(",").map((s) => s.trim().replace(/^['"]|['"]$/g, ""));
}

// Propriété PTP dans l'en-tête : `ptp: oui | non | simple | riche` (défaut : oui)
export function lirePtp(texte) {
  const ligne = texte.match(/^ptp:\s*(oui|non|simple|riche)/m);
  return ligne ? ligne[1] : "oui";
}

// Mode de vérification d'un exo SQL dans l'en-tête : `verification: texte | resultat | etat | structure`
// (défaut : texte). « texte » compare la requête aux solutions, « resultat » compare le tableau obtenu,
// « etat » compare le contenu des tables après une requête d'écriture, « structure » compare la structure
// des tables créées (colonnes, types, clés).
export function lireVerification(texte) {
  const ligne = texte.match(/^verification:\s*(texte|resultat|etat|structure)/m);
  return ligne ? ligne[1] : "texte";
}

// Type de l'exo dans l'en-tête : `type: cours` désigne un cours seul, sans exercice (par exemple les exos 00).
export function lireType(texte) {
  const ligne = texte.match(/^type:\s*([\w-]+)/m);
  return ligne ? ligne[1] : "classique";
}

// Titre de l'exo dans l'en-tête : `titre: Titres h1 à h6`
export function lireTitre(texte) {
  const ligne = texte.match(/^titre:[ \t]*(.+)$/m);
  return ligne ? ligne[1].trim() : "";
}

// Année de l'exo dans l'en-tête : `annee: 1` (nombre, ou null s'il manque)
export function lireAnnee(texte) {
  const ligne = texte.match(/^annee:[ \t]*(\d+)/m);
  return ligne ? Number(ligne[1]) : null;
}

// Notions de l'exo dans l'en-tête : `notions: [h1, h2, h3]` (liste vide s'il n'y en a pas)
export function lireNotions(texte) {
  const ligne = texte.match(/^notions:[ \t]*\[(.*)\]/m);
  return ligne ? ligne[1].split(",").map((notion) => notion.trim()).filter(Boolean) : [];
}

export async function chargerExo(fichier) {
  const reponse = await fetch(fichier);
  if (reponse.status === 404) return null; // l'exo n'existe pas
  const texte = (await reponse.text()).replace(/\r\n/g, "\n");
  const exo = lireExo(texte);
  // propriétés non énumérables : ce ne sont pas des sections de l'exo
  Object.defineProperty(exo, "emmetDebloque", { value: lireEmmetExo(texte) });
  Object.defineProperty(exo, "panneaux", { value: lirePanneaux(texte) });
  Object.defineProperty(exo, "ptp", { value: lirePtp(texte) });
  Object.defineProperty(exo, "verification", { value: lireVerification(texte) });
  Object.defineProperty(exo, "type", { value: lireType(texte) });
  Object.defineProperty(exo, "titre", { value: lireTitre(texte) });
  Object.defineProperty(exo, "annee", { value: lireAnnee(texte) });
  Object.defineProperty(exo, "notions", { value: lireNotions(texte) });
  // page HTML cachée d'un exo JS DOM (section « Page »), vide si l'exo n'en a pas
  Object.defineProperty(exo, "page", { value: lireCode(exo["Page"] ?? "") });
  // fichiers de départ facultatifs d'un exo projet (section « Squelette »), objet vide sans squelette
  Object.defineProperty(exo, "squelette", { value: lireSquelette(exo["Squelette"]) });
  Object.defineProperty(exo, "texteBrut", { value: texte });
  return exo;
}
