import test from "node:test";
import assert from "node:assert/strict";
import { cellule, heure, construireCsv, nomFichier } from "./feuille-appel.js";

const entree = new Date(2026, 11, 7, 9, 5).getTime();

test("une cellule simple reste telle quelle", () => {
  assert.equal(cellule("Martin"), "Martin");
  assert.equal(cellule(null), "");
});

test("une cellule avec ; ou guillemets est entourée, les guillemets sont doublés", () => {
  assert.equal(cellule("a;b"), '"a;b"');
  assert.equal(cellule('dit "oui"'), '"dit ""oui"""');
});

test("une cellule qui commence comme une formule est neutralisée", () => {
  assert.equal(cellule("=1+1"), "'=1+1");
  assert.equal(cellule("+33"), "'+33");
  assert.equal(cellule("-x"), "'-x");
  assert.equal(cellule("@a"), "'@a");
});

test("l'heure est en heures et minutes sur deux chiffres", () => {
  assert.equal(heure(entree), "09:05");
});

test("le CSV a un BOM, un en-tête, et que les élèves", () => {
  const csv = construireCsv([
    { prenom: "Alice", nom: "Martin", classe: "MMI1-A1", role: "eleve", entree },
    { prenom: "Prof", nom: "Roux", classe: null, role: "prof", entree },
    { prenom: "Bob", nom: "Durand", classe: null, role: "eleve", entree: 0 },
  ]);
  assert.equal(
    csv,
    "﻿Nom;Prénom;Classe;Heure d'entrée\r\nMartin;Alice;MMI1-A1;09:05\r\nDurand;Bob;;\r\n",
  );
});

test("sans élève, il reste l'en-tête", () => {
  assert.equal(construireCsv([]), "﻿Nom;Prénom;Classe;Heure d'entrée\r\n");
});

test("le nom du fichier porte la date et la salle nettoyée", () => {
  const jour = new Date(2026, 11, 7);
  assert.equal(nomFichier(jour, "A102"), "appel-2026-12-07-A102.csv");
  assert.equal(nomFichier(jour, "../b 2/x"), "appel-2026-12-07-b2x.csv");
  assert.equal(nomFichier(jour, null), "appel-2026-12-07.csv");
  assert.equal(nomFichier(jour, "  "), "appel-2026-12-07.csv");
});
