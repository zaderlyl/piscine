import test from "node:test";
import assert from "node:assert/strict";
import { elevesBloques, correcteursPossibles, phraseConfirmation } from "./echange-force.js";

const alice = { id: 1, prenom: "Alice", nom: "Martin", role: "eleve", present: true, etat_ptp: "libre", bloque: "html/vanilla/05" };
const bob = { id: 2, prenom: "Bob", nom: "Durand", role: "eleve", present: true, etat_ptp: "libre", bloque: null };
const chloe = { id: 3, prenom: "Chloé", nom: "Petit", role: "eleve", present: false, etat_ptp: "libre", bloque: null };
const dina = { id: 4, prenom: "Dina", nom: "Roux", role: "eleve", present: true, etat_ptp: "en_echange", bloque: null };
const prof = { id: 9, prenom: "Paul", nom: "Prof", role: "prof", present: false, etat_ptp: null, bloque: null };

test("seul un élève libre dont l'exo est bloqué attend un correcteur", () => {
  const pendant = { ...alice, id: 5, etat_ptp: "en_recherche" };
  assert.deepEqual(elevesBloques([alice, bob, pendant, prof]), [alice]);
});

test("sans liste, personne n'est bloqué", () => {
  assert.deepEqual(elevesBloques(undefined), []);
  assert.deepEqual(elevesBloques([]), []);
});

test("un correcteur est un autre élève, libre, sur les exos", () => {
  assert.deepEqual(correcteursPossibles([alice, bob, chloe, dina, prof], alice), [bob]);
});

test("un élève ne peut pas se corriger lui-même", () => {
  assert.deepEqual(correcteursPossibles([alice], alice), []);
});

test("la confirmation nomme les deux élèves et l'exo", () => {
  assert.equal(
    phraseConfirmation(alice, bob),
    "Lancer l'échange pour html/vanilla/05 : Alice Martin sera corrigé par Bob Durand ?",
  );
});
