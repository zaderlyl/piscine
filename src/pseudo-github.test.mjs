import test from "node:test";
import assert from "node:assert/strict";
import { nettoyerPseudo, pseudoValide, verifierPseudo, MESSAGE_PSEUDO_INVALIDE } from "./pseudo-github.js";

// Les mêmes cas que le test du format côté PHP (api/github-pseudo.php) : [saisie, nettoyé, valide]
const CAS = [
  ["octocat", "octocat", true],
  ["  @Octo-Cat ", "Octo-Cat", true],
  ["https://github.com/octocat", "octocat", true],
  ["github.com/octocat/", "octocat", true],
  ["http://www.github.com/a-b", "a-b", true],
  ["", "", false],
  ["-abc", "-abc", false],
  ["abc-", "abc-", false],
  ["a--b", "a--b", false],
  ["a_b", "a_b", false],
  ["a b", "a b", false],
  ["a".repeat(39), "a".repeat(39), true],
  ["a".repeat(40), "a".repeat(40), false],
  ["é", "é", false],
  ["https://github.com/a/b", "https://github.com/a/b", false],
  ["a\n", "a", true],
];

for (const [saisie, nettoye, valide] of CAS) {
  test(`pseudo GitHub ${JSON.stringify(saisie)}`, () => {
    const propre = nettoyerPseudo(saisie);
    assert.equal(propre, nettoye);
    assert.equal(propre !== "" && pseudoValide(propre), valide);
  });
}

test("verifierPseudo : vide = retirer le pseudo, sans erreur", () => {
  assert.deepEqual(verifierPseudo(""), { pseudo: "", erreur: null });
  assert.deepEqual(verifierPseudo("   "), { pseudo: "", erreur: null });
  assert.deepEqual(verifierPseudo(null), { pseudo: "", erreur: null });
});

test("verifierPseudo : pseudo propre ou message d'erreur", () => {
  assert.deepEqual(verifierPseudo(" @octocat "), { pseudo: "octocat", erreur: null });
  assert.equal(verifierPseudo("a--b").erreur, MESSAGE_PSEUDO_INVALIDE);
});
