import test from "node:test";
import assert from "node:assert/strict";
import { ILLUSTRATIONS, tirerIllustration } from "./illustration.js";
import { existsSync } from "node:fs";

test("chaque illustration listée existe dans assets/illustrations", () => {
  for (const { fichier } of ILLUSTRATIONS) {
    assert.ok(existsSync(new URL(`../assets/illustrations/${fichier}`, import.meta.url)), fichier);
  }
});

test("tirerIllustration : ne ressert jamais la précédente quand il y a le choix", () => {
  for (const { fichier } of ILLUSTRATIONS) {
    for (const alea of [0, 0.25, 0.5, 0.75, 0.999999]) {
      assert.notEqual(tirerIllustration(fichier, () => alea).fichier, fichier);
    }
  }
});

test("tirerIllustration : toutes les images sortent, même avec une précédente inconnue", () => {
  const vues = new Set();
  for (let i = 0; i < ILLUSTRATIONS.length; i++) {
    vues.add(tirerIllustration(null, () => i / ILLUSTRATIONS.length).fichier);
  }
  assert.equal(vues.size, ILLUSTRATIONS.length);
});

test("tirerIllustration : avec une seule image, on la ressert", () => {
  const seule = [{ fichier: "a.svg", texte: "A" }];
  assert.equal(tirerIllustration("a.svg", () => 0.5, seule).fichier, "a.svg");
});
