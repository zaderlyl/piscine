// Feuille d'appel : la liste des élèves entrés dans la session, en CSV (ouvert par Excel ou LibreOffice).
// Les fonctions sont pures (testées) ; le téléchargement est fait par admin.js.

const COLONNES = ["Nom", "Prénom", "Classe", "Heure d'entrée"];

const deux = (n) => String(n).padStart(2, "0");

// Une cellule qui commence par = + - @ serait lue comme une formule par un tableur : on la neutralise
// avec une apostrophe. Les guillemets sont doublés et la cellule est entourée si besoin.
export function cellule(valeur) {
  let texte = String(valeur ?? "");
  if (/^[=+\-@\t\r]/.test(texte)) texte = `'${texte}`;
  return /[;"\n\r]/.test(texte) ? `"${texte.replaceAll('"', '""')}"` : texte;
}

// 1733562000000 → « 09:40 » (heure locale)
export function heure(ms) {
  const date = new Date(ms);
  return `${deux(date.getHours())}:${deux(date.getMinutes())}`;
}

// Que les élèves (pas les profs), dans l'ordre reçu. Séparateur « ; » et BOM : Excel en français l'ouvre bien.
export function construireCsv(entres) {
  const lignes = entres
    .filter((e) => e.role === "eleve")
    .map((e) => [e.nom, e.prenom, e.classe ?? "", e.entree ? heure(e.entree) : ""]);
  return "﻿" + [COLONNES, ...lignes].map((ligne) => ligne.map(cellule).join(";")).join("\r\n") + "\r\n";
}

// appel-2026-12-07-A102.csv ; la salle est facultative et nettoyée (aucun caractère gênant dans un nom de fichier)
export function nomFichier(date, salle) {
  const jour = `${date.getFullYear()}-${deux(date.getMonth() + 1)}-${deux(date.getDate())}`;
  const propre = (salle ?? "").replace(/[^A-Za-z0-9-]/g, "");
  return propre ? `appel-${jour}-${propre}.csv` : `appel-${jour}.csv`;
}
