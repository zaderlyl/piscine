// Les règles des badges (api/badges-logique.php). Sans PHP sur la machine, ces tests sont sautés.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const OUTIL = fileURLToPath(new URL("../scripts/rejouer-badges.php", import.meta.url));
const SANS_PHP = spawnSync("php", ["-v"]).status !== 0 && "PHP n'est pas installé";
const LUNDI = Date.UTC(2026, 11, 7, 9) / 1000;
const JOUR = 86400;

const exos = {
  "html/vanilla/01": "classique", "html/vanilla/02": "classique",
  "html/vanilla/03": "classique", "html/vanilla/10": "palier",
};

function badges(donnees = {}) {
  const d = { exos, reussis: {}, seances: 0, entrainements: 0, echanges: [], ...donnees };
  const r = spawnSync("php", [OUTIL], { input: JSON.stringify(d), encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  return JSON.parse(r.stdout);
}
const obtenus = (d) => badges(d).filter((b) => b.obtenu).map((b) => b.id);
const echange = (role, verdict, fin, autre = 2) => ({ role, verdict, fin, autre });

test("sans rien, aucun badge", { skip: SANS_PHP }, () => {
  assert.deepEqual(obtenus(), []);
});

test("les paliers d'un module : un quart, puis 60 %, puis tout", { skip: SANS_PHP }, () => {
  assert.deepEqual(obtenus({ reussis: { "html/vanilla/01": LUNDI } }), ["orteil", "bouee-html"]);
  const tout = Object.fromEntries(Object.keys(exos).map((id) => [id, LUNDI]));
  const ids = obtenus({ reussis: tout });
  for (const id of ["brasse-html", "crawl-html", "plongeoir", "ocean"]) assert.ok(ids.includes(id), id);
  assert.ok(!ids.includes("triathlon"));
});

test("un exo sorti du catalogue ne compte pas", { skip: SANS_PHP }, () => {
  assert.deepEqual(obtenus({ reussis: { "html/vanilla/99": LUNDI } }), []);
});

test("l'assiduité suit le nombre de séances", { skip: SANS_PHP }, () => {
  assert.deepEqual(obtenus({ seances: 5 }), ["longueur", "aller-retour"]);
});

test("contre le courant : un « pas bon » puis un « bon »", { skip: SANS_PHP }, () => {
  assert.ok(!obtenus({ echanges: [echange("eleve", "bon", 1), echange("eleve", "erreur", 2)] }).includes("courant"));
  assert.ok(obtenus({ echanges: [echange("eleve", "bon", 2), echange("eleve", "erreur", 1)] }).includes("courant"));
});

test("équipage : 5 élèves différents, pas 5 fois le même", { skip: SANS_PHP }, () => {
  const fois = (autre) => Array.from({ length: 5 }, (_, i) => echange("correcteur", "bon", i, autre(i)));
  assert.ok(!obtenus({ echanges: fois(() => 2) }).includes("equipage"));
  assert.ok(obtenus({ echanges: fois((i) => i + 2) }).includes("equipage"));
});

test("un secret non gagné ne dit ni son nom ni sa condition", { skip: SANS_PHP }, () => {
  const secrets = badges().filter((b) => b.secret);
  assert.equal(secrets.length, 3);
  for (const b of secrets) {
    assert.equal(b.nom, "???");
    assert.equal(b.condition, null);
    assert.match(b.id, /^secret-/);
  }
});

test("les secrets : revenir après une semaine, travailler un week-end", { skip: SANS_PHP }, () => {
  const retour = obtenus({ reussis: { "html/vanilla/01": LUNDI, "html/vanilla/02": LUNDI + 8 * JOUR } });
  assert.ok(retour.includes("bouteille"));
  assert.ok(!retour.includes("maree-basse"));
  assert.ok(obtenus({ reussis: { "html/vanilla/01": LUNDI + 5 * JOUR } }).includes("maree-basse"));
});

test("maillot sec : 5 « bon » de suite", { skip: SANS_PHP }, () => {
  const suite = (verdicts) => ({ echanges: verdicts.map((v, i) => echange("eleve", v, i)) });
  assert.ok(obtenus(suite(["bon", "bon", "bon", "bon", "bon"])).includes("maillot-sec"));
  assert.ok(!obtenus(suite(["bon", "bon", "erreur", "bon", "bon"])).includes("maillot-sec"));
});

test("entraide : des élèves différents qui ont trouvé l'explication utile", { skip: SANS_PHP }, () => {
  const aides = (autres, utile = 1) => ({
    echanges: autres.map((autre, i) => ({ ...echange("correcteur", "bon", i, autre), utile })),
  });
  assert.ok(obtenus(aides([2, 3, 4])).includes("brassard"));
  assert.ok(!obtenus(aides([2, 2, 2])).includes("brassard"));
  assert.ok(!obtenus(aides([2, 3, 4], 0)).includes("brassard"));
  assert.ok(!obtenus(aides([2, 3, 4], null)).includes("brassard"));
  assert.ok(obtenus(aides([2, 3, 4, 5, 6, 7, 8, 9])).includes("perche"));
});
