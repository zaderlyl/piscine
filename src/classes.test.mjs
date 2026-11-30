import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CLASSES, libelleClasse, doitChoisirClasse } from "./classes.js";

test("12 classes, les mêmes que le serveur", () => {
  const php = readFileSync(new URL("../api/classes.php", import.meta.url), "utf8");
  const liste = php.slice(php.indexOf("const CLASSES = ["), php.indexOf("];"));
  assert.equal(CLASSES.length, 12);
  assert.deepEqual([...liste.matchAll(/'(MMI[^']+)'/g)].map((m) => m[1]), CLASSES);
});

test("le libellé donne la promo, le TD et le TP", () => {
  assert.equal(libelleClasse("MMI2-B1"), "MMI2 · TD B · TP B1");
  assert.equal(libelleClasse("MMI1-A2"), "MMI1 · TD A · TP A2");
});

test("seul un élève sans classe doit la choisir", () => {
  assert.equal(doitChoisirClasse({ role: "eleve", classe: null }), true);
  assert.equal(doitChoisirClasse({ role: "eleve", classe: "MMI1-A1" }), false);
  assert.equal(doitChoisirClasse({ role: "prof", classe: null }), false);
  assert.equal(doitChoisirClasse({ role: "eleve" }), false);
  assert.equal(doitChoisirClasse(null), false);
});
