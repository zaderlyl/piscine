import test from "node:test";
import assert from "node:assert/strict";
import { lireCases, enregistrerCases } from "./cases-exo.js";

function fauxStockage(initial = {}) {
  const table = new Map(Object.entries(initial));
  return { getItem: (k) => table.get(k) ?? null, setItem: (k, v) => table.set(k, String(v)) };
}

test("lireCases : rien d'enregistré, ou données abîmées, donne une liste vide", () => {
  assert.deepEqual(lireCases("html/vanilla/03", fauxStockage(), "k"), []);
  assert.deepEqual(lireCases("html/vanilla/03", fauxStockage({ k: "pas du json" }), "k"), []);
  assert.deepEqual(lireCases("html/vanilla/03", fauxStockage({ k: "[1,2]" }), "k"), []);
  assert.deepEqual(lireCases("a", fauxStockage({ k: '{"a":"oups"}' }), "k"), []);
});

test("enregistrerCases : une liste par exo, sans toucher aux autres", () => {
  const s = fauxStockage();
  enregistrerCases("a", [0, 2], s, "k");
  enregistrerCases("b", [1], s, "k");
  assert.deepEqual(lireCases("a", s, "k"), [0, 2]);
  assert.deepEqual(lireCases("b", s, "k"), [1]);
  enregistrerCases("a", [], s, "k");
  assert.deepEqual(lireCases("a", s, "k"), []);
  assert.deepEqual(lireCases("b", s, "k"), [1]);
});

test("lireCases : ignore les positions invalides", () => {
  const s = fauxStockage({ k: '{"a":[0,-1,"x",1.5,3]}' });
  assert.deepEqual(lireCases("a", s, "k"), [0, 3]);
});

test("sans stockage, rien ne plante", () => {
  assert.deepEqual(lireCases("a", null, "k"), []);
  enregistrerCases("a", [0], null, "k");
});
