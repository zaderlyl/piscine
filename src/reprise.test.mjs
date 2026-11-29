import test from "node:test";
import assert from "node:assert/strict";
import { repriseAProposer, refuserReprise, reprendre } from "./reprise.js";

function fauxStockage(initial = {}) {
  const table = new Map(Object.entries(initial).map(([k, v]) => [k, JSON.stringify(v)]));
  return {
    getItem: (k) => table.get(k) ?? null,
    setItem: (k, v) => table.set(k, String(v)),
    removeItem: (k) => table.delete(k),
    key: (i) => [...table.keys()][i] ?? null,
    get length() {
      return table.size;
    },
    lire: (k) => JSON.parse(table.get(k) ?? "null"),
  };
}
const reussi = (date) => ({ reussi: true, date });
const reserve = () => ({
  "piscine-progression": { "a/1": reussi("2026-01-01"), "a/2": reussi("2026-01-02") },
  "piscine-brouillon:a/1": { "index.html": "sans compte 1" },
  "piscine-brouillon:a/3": { "index.html": "sans compte 3" },
  "piscine-emmet": ["!", "ul>li"],
});

test("rien à proposer : réserve vide, ou seulement les données d'un autre compte", () => {
  assert.equal(repriseAProposer("3", fauxStockage()), null);
  const autre = fauxStockage({
    "piscine-compte:4:piscine-progression": { "a/1": reussi() },
    "piscine-compte:4:piscine-brouillon:a/1": {},
    "piscine-emmet": ["!"],
  });
  assert.equal(repriseAProposer("3", autre), null);
});

test("propose le nombre d'exos réussis et de brouillons", () => {
  assert.deepEqual(repriseAProposer("3", fauxStockage(reserve())), { nbReussis: 2, nbBrouillons: 2 });
});

test("Non : rien ne bouge, plus de question pour ce compte, mais pour le suivant", () => {
  const s = fauxStockage(reserve());
  refuserReprise("3", s);
  assert.equal(repriseAProposer("3", s), null);
  assert.ok(repriseAProposer("4", s));
  assert.equal(s.lire("piscine-compte:3:piscine-progression"), null);
  assert.ok(s.lire("piscine-progression"));
  s.setItem("piscine-brouillon:a/9", "{}");
  assert.ok(repriseAProposer("3", s), "du nouveau travail sans compte : on redemande");
});

test("Oui : tout passe sur le compte, sans rien remplacer, et la réserve est vidée", () => {
  const s = fauxStockage({
    ...reserve(),
    "piscine-compte:3:piscine-progression": { "a/2": reussi("2026-05-05") },
    "piscine-compte:3:piscine-brouillon:a/1": { "index.html": "du compte" },
    "piscine-compte:3:piscine-emmet": ["!", "lorem"],
  });
  reprendre("3", s);
  assert.deepEqual(s.lire("piscine-compte:3:piscine-progression"), {
    "a/1": reussi("2026-01-01"),
    "a/2": reussi("2026-05-05"),
  });
  assert.equal(s.lire("piscine-compte:3:piscine-brouillon:a/1")["index.html"], "du compte");
  assert.equal(s.lire("piscine-compte:3:piscine-brouillon-sans-compte:a/1")["index.html"], "sans compte 1");
  assert.equal(s.lire("piscine-compte:3:piscine-brouillon:a/3")["index.html"], "sans compte 3");
  assert.deepEqual(s.lire("piscine-compte:3:piscine-emmet"), ["!", "lorem", "ul>li"]);
  for (const cle of Object.keys(reserve())) assert.equal(s.getItem(cle), null, cle);
  assert.equal(repriseAProposer("4", s), null);
});

test("Oui avec un stockage plein : erreur, et la réserve reste entière", () => {
  const s = fauxStockage(reserve());
  s.setItem = () => {
    throw new Error("plein");
  };
  assert.throws(() => reprendre("3", s), /plein/);
  for (const cle of Object.keys(reserve())) assert.ok(s.getItem(cle), cle);
});
