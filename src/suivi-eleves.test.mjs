import test from "node:test";
import assert from "node:assert/strict";
import { libelleProgression, pourcentage } from "./suivi-eleves.js";

test("le libellé : réussis sur total", () => {
  assert.equal(libelleProgression(12, 151), "12 / 151");
  assert.equal(libelleProgression(0, 151), "0 / 151");
});

test("le libellé plafonne au total, jamais de 152 / 151", () => {
  assert.equal(libelleProgression(152, 151), "151 / 151");
});

test("sans total, le libellé n'a pas de barre et s'accorde", () => {
  assert.equal(libelleProgression(12, null), "12 réussis");
  assert.equal(libelleProgression(1, 0), "1 réussi");
  assert.equal(libelleProgression(0, null), "0 réussi");
});

test("le pourcentage est entier, plafonné, et absent sans total", () => {
  assert.equal(pourcentage(0, 151), 0);
  assert.equal(pourcentage(151, 151), 100);
  assert.equal(pourcentage(300, 151), 100);
  assert.equal(pourcentage(1, 3), 33);
  assert.equal(pourcentage(5, null), null);
  assert.equal(pourcentage(5, 0), null);
});

test("une valeur inattendue compte pour zéro", () => {
  assert.equal(libelleProgression(undefined, 10), "0 / 10");
  assert.equal(pourcentage(-4, 10), 0);
});
