// Cases à cocher de la Méthode et du Résultat : un simple repère personnel de l'élève.
// Elles restent dans ce navigateur, par compte et par exo ; elles n'ont aucun lien avec les tests,
// le PTP ni la validation de l'exo.
import { cleLocale } from "./espace-compte.js";

const NOM = "piscine-cases-exo";

function stockageNavigateur() {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null; // stockage bloqué par le navigateur
  }
}

function lireTout(stockage, cle) {
  try {
    const donnees = JSON.parse(stockage?.getItem(cle) ?? "{}");
    return donnees && typeof donnees === "object" && !Array.isArray(donnees) ? donnees : {};
  } catch {
    return {};
  }
}

// Les positions des cases cochées pour cet exo (liste d'entiers)
export function lireCases(exoId, stockage = stockageNavigateur(), cle = cleLocale(NOM)) {
  const cochees = lireTout(stockage, cle)[exoId];
  return Array.isArray(cochees) ? cochees.filter((n) => Number.isInteger(n) && n >= 0) : [];
}

// Enregistre les cases cochées de cet exo. Une liste vide efface l'entrée.
export function enregistrerCases(exoId, positions, stockage = stockageNavigateur(), cle = cleLocale(NOM)) {
  const donnees = lireTout(stockage, cle);
  if (positions.length) donnees[exoId] = positions;
  else delete donnees[exoId];
  try {
    stockage?.setItem(cle, JSON.stringify(donnees));
  } catch {
    // stockage plein ou bloqué : les cases ne sont simplement pas mémorisées
  }
}

// Rend cliquables les cases du conteneur (marked les crée désactivées) et les relie au stockage
export function brancherCases(conteneur, exoId) {
  if (!exoId) return;
  const cases = [...conteneur.querySelectorAll('input[type="checkbox"]')];
  const cochees = new Set(lireCases(exoId));
  cases.forEach((caseACocher, position) => {
    caseACocher.disabled = false;
    caseACocher.checked = cochees.has(position);
    caseACocher.addEventListener("change", () => {
      enregistrerCases(exoId, cases.flatMap((c, i) => (c.checked ? [i] : [])));
    });
  });
}
