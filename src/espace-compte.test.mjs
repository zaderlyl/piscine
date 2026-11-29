import test from "node:test";
import assert from "node:assert/strict";

function fauxStockage(initial = {}) {
  const table = new Map(Object.entries(initial));
  return {
    getItem: (k) => table.get(k) ?? null,
    setItem: (k, v) => table.set(k, String(v)),
    removeItem: (k) => table.delete(k),
    key: (i) => [...table.keys()][i] ?? null,
    get length() {
      return table.size;
    },
  };
}

// Le compte de la page est lu au chargement : le faux localStorage doit exister avant l'import.
globalThis.localStorage = fauxStockage({ "piscine-compte-courant": "3" });
const { lireCompteCourant, definirCompteCourant, cleLocale, estChangementDeCompte } = await import(
  "./espace-compte.js"
);
const { lireProgression, marquerReussi, construireExport, fusionnerProgression } = await import(
  "./progression.js"
);

test("cleLocale : réserve sans compte inchangée, une clé par compte", () => {
  assert.equal(cleLocale("piscine-progression", null), "piscine-progression");
  assert.equal(cleLocale("piscine-progression", "7"), "piscine-compte:7:piscine-progression");
  assert.equal(cleLocale("piscine-emmet"), "piscine-compte:3:piscine-emmet");
});

test("compte courant : définir, relire, effacer, signaler les changements", () => {
  const s = fauxStockage();
  assert.equal(lireCompteCourant(s), null);
  assert.equal(definirCompteCourant(5, s), true);
  assert.equal(definirCompteCourant(5, s), false);
  assert.equal(lireCompteCourant(s), "5");
  assert.equal(definirCompteCourant(null, s), true);
  assert.equal(lireCompteCourant(s), null);
  assert.equal(lireCompteCourant(fauxStockage({ "piscine-compte-courant": "../1" })), null);
});

test("compte courant : stockage bloqué, aucune erreur", () => {
  const bloque = {
    getItem: () => null,
    setItem: () => {
      throw new Error("bloqué");
    },
    removeItem: () => {
      throw new Error("bloqué");
    },
  };
  assert.equal(definirCompteCourant(5, bloque), false);
  assert.equal(definirCompteCourant(null, bloque), false);
});

test("un autre onglet change de compte", () => {
  assert.equal(estChangementDeCompte({ key: "piscine-compte-courant" }), false);
  localStorage.setItem("piscine-compte-courant", "4");
  assert.equal(estChangementDeCompte({ key: "piscine-compte-courant" }), true);
  assert.equal(estChangementDeCompte({ key: "autre" }), false);
  assert.equal(cleLocale("x"), "piscine-compte:3:x", "la page reste sur son compte");
  localStorage.setItem("piscine-compte-courant", "3");
});

test("progression, export et import ne touchent que le compte de la page", () => {
  const s = fauxStockage({
    "piscine-progression": JSON.stringify({ "sans/compte": { reussi: true } }),
    "piscine-brouillon:sans/compte": JSON.stringify({ "index.html": "secret" }),
    "piscine-emmet": JSON.stringify(["!"]),
    "piscine-compte:4:piscine-progression": JSON.stringify({ "autre/eleve": { reussi: true } }),
    "piscine-compte:4:piscine-brouillon:autre/eleve": JSON.stringify({ "index.html": "à l'autre" }),
    "piscine-compte:3:piscine-brouillon:a/moi": JSON.stringify({ "index.html": "à moi" }),
  });
  assert.deepEqual(lireProgression(s), {});
  marquerReussi("a/moi", s);
  assert.deepEqual(Object.keys(lireProgression(s)), ["a/moi"]);

  const exporte = construireExport(s);
  assert.deepEqual(Object.keys(exporte.progression), ["a/moi"]);
  assert.deepEqual(Object.keys(exporte.brouillons), ["a/moi"]);
  assert.deepEqual(exporte.emmet, []);

  fusionnerProgression(
    { version: 1, progression: { "b/importe": { reussi: true } }, brouillons: { "b/importe": { "a.js": "1" } }, emmet: ["ul>li"] },
    s,
  );
  assert.ok(s.getItem("piscine-compte:3:piscine-brouillon:b/importe"));
  assert.deepEqual(JSON.parse(s.getItem("piscine-compte:3:piscine-emmet")), ["ul>li"]);
  assert.deepEqual(Object.keys(JSON.parse(s.getItem("piscine-progression"))), ["sans/compte"]);
  assert.deepEqual(JSON.parse(s.getItem("piscine-emmet")), ["!"]);
});
