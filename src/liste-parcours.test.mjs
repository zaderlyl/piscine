import test from "node:test";
import assert from "node:assert/strict";
import { lignesParcours } from "./liste-parcours.js";

const liste = ["html/vanilla/00", "html/vanilla/01", "html/vanilla/02", "css/vanilla/00"];

test("lignesParcours : seulement les exos du module de l'exo courant", () => {
  const lignes = lignesParcours({ exoCourant: "html/vanilla/01", listeExos: liste, progression: { "html/vanilla/00": { reussi: true } } });
  assert.deepEqual(lignes.map((l) => l.id), ["html/vanilla/00", "html/vanilla/01", "html/vanilla/02"]);
});

test("lignesParcours : états, exo actif et accès", () => {
  const lignes = lignesParcours({ exoCourant: "html/vanilla/01", listeExos: liste, progression: { "html/vanilla/00": { reussi: true } } });
  assert.deepEqual(lignes.map((l) => l.etat), ["valide", "courant", "verrouille"]);
  assert.deepEqual(lignes.map((l) => l.accessible), [true, true, false]);
  assert.deepEqual(lignes.map((l) => l.actif), [false, true, false]);
  assert.equal(lignes[1].numero, "01");
});

test("lignesParcours : un exo non validé reste accessible et libellé", () => {
  const lignes = lignesParcours({ exoCourant: "html/vanilla/02", listeExos: liste, nonValides: ["html/vanilla/00"], progression: { "html/vanilla/01": { reussi: true } } });
  assert.equal(lignes[0].etat, "non-valide");
  assert.equal(lignes[0].libelle, "Non validé");
  assert.equal(lignes[0].accessible, true);
});

test("lignesParcours : en entraînement, aucun exo n'est « en cours »", () => {
  const lignes = lignesParcours({ exoCourant: "html/vanilla/00", listeExos: liste, nonValides: ["html/vanilla/00"], entrainement: true });
  assert.ok(lignes.every((l) => l.etat !== "courant"));
  assert.equal(lignes[0].actif, true);
});
