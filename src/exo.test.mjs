import test from "node:test";
import assert from "node:assert/strict";
import { lireType, lireAnnee, lireNotions } from "./exo.js";

test("lireType : lit le type de l'en-tête, « classique » par défaut", () => {
  assert.equal(lireType("---\ntype: cours\ntitre: Les conflits\n---\n"), "cours");
  assert.equal(lireType("---\ntype: palier\n---\n"), "palier");
  assert.equal(lireType("# Sans en-tête"), "classique");
});

test("lireAnnee et lireNotions : lisent l'en-tête, vides s'il manque", () => {
  const entete = "---\ntype: classique\nannee: 2\nnotions: [h1, h2,  h3]\n---\n";
  assert.equal(lireAnnee(entete), 2);
  assert.deepEqual(lireNotions(entete), ["h1", "h2", "h3"]);
  assert.equal(lireAnnee("# Sans en-tête"), null);
  assert.deepEqual(lireNotions("# Sans en-tête"), []);
});

test("lireExo : un sous-titre ### reste dans sa section", async () => {
  const { lireExo } = await import("./exo.js");
  const sections = lireExo("## Cours\nIntro\n### Partie\nSuite\n## Énoncé\nTexte\n");
  assert.deepEqual(Object.keys(sections), ["Cours", "Énoncé"]);
  assert.match(sections["Cours"], /### Partie/);
});
