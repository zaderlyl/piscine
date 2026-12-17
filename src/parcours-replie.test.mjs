import test from "node:test";
import assert from "node:assert/strict";
import { estReplie } from "./parcours-replie.js";

test("estReplie : sans choix, la liste est repliée sur un écran étroit seulement", () => {
  assert.equal(estReplie(null, 1000), true);
  assert.equal(estReplie(null, 1400), false);
});

test("estReplie : un choix enregistré l'emporte sur la largeur", () => {
  assert.equal(estReplie("non", 800), false);
  assert.equal(estReplie("oui", 1800), true);
});

test("estReplie : une valeur inconnue est ignorée", () => {
  assert.equal(estReplie("peut-être", 1000), true);
  assert.equal(estReplie("peut-être", 1500), false);
});
