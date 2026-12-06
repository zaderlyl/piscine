import test from "node:test";
import assert from "node:assert/strict";
import { trierEchanges, libelleEchange, formaterDate } from "./historique-ptp.js";

test("trierEchanges : du plus récent au plus ancien, sans date à la fin, sans toucher à l'original", () => {
  const original = [
    { exo: "a", termine_le: 100 },
    { exo: "b", termine_le: null },
    { exo: "c", termine_le: 300 },
    { exo: "d", termine_le: 200 },
  ];
  assert.deepEqual(trierEchanges(original).map((e) => e.exo), ["c", "d", "a", "b"]);
  assert.deepEqual(original.map((e) => e.exo), ["a", "b", "c", "d"]);
});

test("libelleEchange : l'élève corrigé", () => {
  assert.deepEqual(libelleEchange({ role: "corrige", verdict: "bon" }), {
    titre: "Un camarade a corrigé ton exo", resultat: "Exo validé", valide: true,
  });
  assert.deepEqual(libelleEchange({ role: "corrige", verdict: "erreur" }), {
    titre: "Un camarade a corrigé ton exo", resultat: "Exo non validé", valide: false,
  });
});

test("libelleEchange : l'élève correcteur", () => {
  assert.deepEqual(libelleEchange({ role: "correcteur", verdict: "bon" }), {
    titre: "Tu as corrigé un camarade", resultat: "Tu as validé son exo", valide: true,
  });
  assert.deepEqual(libelleEchange({ role: "correcteur", verdict: "erreur" }), {
    titre: "Tu as corrigé un camarade", resultat: "Tu as jugé son exo non validé", valide: false,
  });
});

test("libelleEchange : sans avis connu, pas de résultat inventé", () => {
  assert.equal(libelleEchange({ role: "corrige", verdict: null }).resultat, "");
  assert.equal(libelleEchange({ role: "corrige", verdict: null }).valide, null);
});

test("formaterDate : jour, mois court et heure ; vide sans date", () => {
  const texte = formaterDate(Date.UTC(2026, 11, 6, 21, 3), "UTC");
  assert.match(texte, /6/);
  assert.match(texte, /déc/);
  assert.match(texte, /21:03/);
  assert.equal(formaterDate(null), "");
  assert.equal(formaterDate(undefined), "");
  assert.equal(formaterDate(Number.NaN), "");
});
