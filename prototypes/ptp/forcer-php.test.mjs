// L'échange forcé par la personne qui gère la session (ptpForcerEchange dans api/ptp-logique.php).
// Sans PHP sur la machine, ces tests sont sautés. Lancer : node --test prototypes/ptp/forcer-php.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as P from "./ptp-logique.js";

const OUTIL = fileURLToPath(new URL("./rejouer-ptp.php", import.meta.url));
const SANS_PHP = spawnSync("php", ["-v"]).status !== 0 && "PHP n'est pas installé";
const T0 = 1_000_000;

function enPhp(etat, actions) {
  const r = spawnSync("php", [OUTIL], {
    input: JSON.stringify({ etat, tirages: [0.5, 0.5, 0.5], actions }),
    encoding: "utf8",
  });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  return JSON.parse(r.stdout);
}

// Trois élèves : A attend un échange (exo bloqué), B et C sont libres.
function monter(retouche = () => {}) {
  const s = P.nouvelEtat();
  for (const id of ["A", "B", "C"]) P.rejoindre(s, { id, prenom: id, annee: 1, classe: "MMI1-A" }, T0);
  s.eleves.A.exoEnAttente = true;
  s.eleves.A.exoPtp = "html/vanilla/05";
  retouche(s);
  delete s.journal;
  return s;
}

const present = (...ids) => ids.map((id) => ["battement", id, T0]);

test("forcer : l'échange démarre à « vérification » avec le correcteur choisi", { skip: SANS_PHP }, () => {
  const { etat, retours } = enPhp(monter(), [...present("A", "B"), ["forcer", "A", "B", T0]]);
  assert.equal(retours[2].ok, true);
  const ech = Object.values(etat.echanges)[0];
  assert.equal(ech.etat, "verification");
  assert.equal(ech.eleve, "A");
  assert.equal(ech.correcteur, "B");
  assert.equal(ech.exo, "html/vanilla/05");
  assert.equal(etat.eleves.A.etat, "en_recherche");
  assert.equal(etat.eleves.B.etat, "reserve");
  assert.equal(etat.eleves.C.etat, "libre");
});

test("forcer : le correcteur confirme ensuite comme pour un tirage", { skip: SANS_PHP }, () => {
  const { etat, retours } = enPhp(monter(), [
    ...present("A", "B"), ["forcer", "A", "B", T0], ["confirmer", "B", T0 + 1000],
  ]);
  assert.equal(retours[3].ok, true);
  assert.equal(Object.values(etat.echanges)[0].etat, "confirme");
  assert.equal(etat.eleves.A.etat, "en_echange");
});

test("forcer : la limite de corrections est ignorée", { skip: SANS_PHP }, () => {
  const s = monter((e) => { e.eleves.B.corrections = 3; });
  const { retours } = enPhp(s, [...present("A", "B"), ["forcer", "A", "B", T0]]);
  assert.equal(retours[2].ok, true);
});

test("forcer : refusé si l'élève corrigé n'attend pas d'échange", { skip: SANS_PHP }, () => {
  const { etat, retours } = enPhp(monter(), [...present("B", "C"), ["forcer", "B", "C", T0]]);
  assert.equal(retours[2].ok, false);
  assert.deepEqual(etat.echanges, {});
});

test("forcer : refusé si le correcteur est déjà occupé", { skip: SANS_PHP }, () => {
  const s = monter((e) => { e.eleves.B.etat = "en_echange"; });
  const { retours } = enPhp(s, [...present("A", "B"), ["forcer", "A", "B", T0]]);
  assert.equal(retours[2].ok, false);
});

test("forcer : refusé si le correcteur n'est pas connecté", { skip: SANS_PHP }, () => {
  const tard = T0 + 10 * 60000;    // A est encore là, B n'a rien signalé depuis 10 min
  const { retours } = enPhp(monter(), [["battement", "A", tard], ["forcer", "A", "B", tard]]);
  assert.equal(retours[1].ok, false);
});

test("forcer : refusé si l'élève est son propre correcteur", { skip: SANS_PHP }, () => {
  const { retours } = enPhp(monter(), [...present("A"), ["forcer", "A", "A", T0]]);
  assert.equal(retours[1].ok, false);
});
