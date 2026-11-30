// La version PHP du tirage (api/ptp-logique.php) doit se comporter comme ptp-logique.js :
// mêmes cas de test (cas-de-test.json), et mêmes états après des séances tirées au hasard.
// Sans PHP sur la machine, ces tests sont sautés. Lancer : node --test prototypes/ptp/ptp-php.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as P from "./ptp-logique.js";

const { cas } = JSON.parse(readFileSync(new URL("./cas-de-test.json", import.meta.url), "utf8"));
const OUTIL = fileURLToPath(new URL("./rejouer-ptp.php", import.meta.url));
const SANS_PHP = spawnSync("php", ["-v"]).status !== 0 && "PHP n'est pas installé";
const T0 = 1_000_000;

function enPhp(etat, tirages, actions) {
  const r = spawnSync("php", [OUTIL], {
    input: JSON.stringify({ etat, tirages, actions }),
    encoding: "utf8",
    maxBuffer: 20 * 1024 * 1024,
  });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  return JSON.parse(r.stdout);
}

// Ce que les deux versions n'ont pas en commun : le journal (JS), les tirages, l'exo et la copie (PHP).
function commun(s) {
  const { journal, tirages, config, echanges, eleves, ...reste } = JSON.parse(JSON.stringify(s));
  for (const e of Object.values(echanges)) { delete e.exo; delete e.copie; }
  for (const e of Object.values(eleves)) delete e.exoPtp;
  return { ...reste, echanges, eleves };
}

function monter(c) {
  const s = P.nouvelEtat();
  Object.assign(s.config, c.config || {});
  const ids = typeof c.eleves === "number" ? Array.from({ length: c.eleves }, (_, i) => "P" + i) : c.eleves;
  for (const id of ids) P.rejoindre(s, { id, prenom: id, annee: 1, classe: "MMI1-A" }, T0);
  for (const id of ids) s.eleves[id].exoPtp = null;
  for (const id of c.absentsDepuis || []) s.eleves[id].dernierSignal = T0 - 10 * 60000;
  for (const [id, etat] of Object.entries(c.etatInitial || {})) {
    const { echangeActif, ...champs } = etat;
    Object.assign(s.eleves[id], champs);
    if (echangeActif) s.echanges["X" + id] = { id: "X" + id, eleve: id, correcteur: null, etat: "en_cours" };
  }
  for (const [k, v] of Object.entries(c.pairesDernier || {})) { s.pairesDernier[k] = T0 + v; s.paires.push(k); }
  delete s.journal;
  return { s, ids, absents: c.absentsDepuis || [] };
}

for (const c of cas) {
  test(`cas JSON en PHP : ${c.nom}`, { skip: SANS_PHP }, () => {
    const { s, ids, absents } = monter(c);
    const actions = [];
    for (const a of c.actions || []) {
      const now = T0 + a.t;
      for (const id of ids) if (!absents.includes(id)) actions.push(["battement", id, now]);
      if (a.valider) actions.push(["valider", a.valider, now]);
      if (a.tick) actions.push(["tick", now]);
    }
    const att = c.attendu;
    const questions = [];
    if (att.plafond != null) questions.push(["plafond", T0]);
    for (const m of att.malusPaire || []) questions.push(["malus", m.a, m.b, T0 + m.t]);
    const { etat, retours } = enPhp(s, Array(200).fill(0.5), [...actions, ...questions]);
    const reponses = retours.slice(actions.length);

    if (att.plafond != null) assert.equal(reponses.shift(), att.plafond);
    for (const m of att.malusPaire || []) assert.ok(Math.abs(reponses.shift() - m.valeur) < 1e-9, `malus ${m.a}|${m.b}`);
    for (const [id, champs] of Object.entries(att.eleves || {}))
      for (const [k, v] of Object.entries(champs)) assert.equal(etat.eleves[id][k], v, `${id}.${k}`);
    if (att.echanges) {
      const reels = Object.values(etat.echanges).filter((e) => !e.id.startsWith("X"));
      assert.equal(reels.length, att.echanges.length, "nombre d'échanges");
      att.echanges.forEach((e, i) => { for (const [k, v] of Object.entries(e)) assert.equal(reels[i][k], v, `échange ${i}.${k}`); });
    }
  });
}

// Générateur reproductible (mulberry32)
function generateur(graine) {
  return () => {
    let t = (graine += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Joue une séance au hasard en JavaScript et note les actions et les nombres utilisés.
function seance(graine) {
  const alea = generateur(graine);
  const choisir = (liste) => liste[Math.floor(alea() * liste.length)];
  const tirages = [];
  const rng = () => { const x = alea(); tirages.push(x); return x; };

  const s = P.nouvelEtat();
  Object.assign(s.config, { toujours: graine % 2 === 0, diviseurPlafond: choisir([1, 2, 5]) });
  const nombre = 2 + Math.floor(alea() * 11);
  const ids = Array.from({ length: nombre }, (_, i) => "P" + i);
  for (const id of ids) {
    P.rejoindre(s, { id, prenom: id, annee: 1 + Math.floor(alea() * 3) }, T0);
    s.eleves[id].exoPtp = null;
  }
  const depart = JSON.parse(JSON.stringify(s));
  delete depart.journal;

  const actions = [];
  const retours = [];
  const partis = new Set();
  let now = T0;
  const faire = (action, effet) => { actions.push(action); retours.push(effet() ?? null); };

  for (let tour = 0; tour < 600; tour++) {
    now += choisir([1000, 5000, 15000, 31000, 61000]) * (alea() < 0.01 ? 12 : 1);
    if (alea() < 0.03) { const id = choisir(ids); partis.has(id) ? partis.delete(id) : partis.add(id); }
    for (const id of ids) if (!partis.has(id)) faire(["battement", id, now], () => P.battement(s, id, now));

    const id = choisir(ids);
    const e = s.eleves[id];
    const ech = e.echangeId ? s.echanges[e.echangeId] : null;
    if (e.etat === "reserve" && alea() < 0.7) faire(["confirmer", id, now], () => P.confirmer(s, id, now, rng));
    else if (ech?.etat === "confirme" && ech.eleve === id && ech.id.at(-1) !== "3") {
      // (les échanges en « 3 » ne reçoivent jamais de code : le correcteur n'y vient pas)
      if (alea() < 0.05) faire(["annuler", id], () => P.annuler(s, id, now));
      else {
        const code = alea() < 0.6 ? ech.code : "abc";
        faire(["code", id, code], () => P.saisirCode(s, id, code, now));
      }
    } else if (ech?.etat === "en_cours" && ech.correcteur === id) {
      const verdict = choisir(["bon", "bon", "erreur"]);
      faire(["avis", id, verdict, "ok", now], () => P.donnerAvis(s, id, verdict, "ok", now));
    } else if (e.etat === "en_recherche" && alea() < 0.05) faire(["annuler", id], () => P.annuler(s, id, now));
    else if (e.etat === "libre" && e.exoEnAttente) faire(["relancer", id, now], () => P.relancer(s, id, now, rng));
    else if (e.etat === "libre") {
      const eligible = alea() < 0.8;
      faire(["valider", id, now, eligible], () => P.validerExo(s, id, now, rng, eligible));
    }
    faire(["tick", now], () => P.tick(s, now, rng));
  }
  return { s, depart, tirages, actions, retours };
}

test("séances au hasard : PHP et JavaScript donnent les mêmes états", { skip: SANS_PHP }, () => {
  const vus = new Set();
  for (let graine = 1; graine <= 60; graine++) {
    const js = seance(graine);
    const php = enPhp(js.depart, js.tirages, js.actions);
    assert.ok(php.etat, "état PHP");
    for (const e of Object.values(js.s.echanges)) {
      vus.add(e.etat);
      if (e.etat === "expire" && e.tentatives.includes(e.correcteur)) vus.add("pas venu");
    }
    js.retours.forEach((r, i) => {
      if (js.actions[i][0] === "battement" || js.actions[i][0] === "tick") return;
      assert.deepEqual(php.retours[i], r, `graine ${graine}, action ${i} : ${js.actions[i]}`);
    });
    assert.deepEqual(commun(php.etat), commun(js.s), `graine ${graine}`);
  }
  for (const etat of ["termine", "reporte", "perdu", "annule", "expire", "pas venu"])
    assert.ok(vus.has(etat), `les séances doivent passer par « ${etat} »`);
});

// Un échange entre A et B jusqu'à la saisie du code (nombres aléatoires fixés à 0,5 : code 500000)
function echangeJusquAuCode(suite) {
  const s = P.nouvelEtat();
  s.config.toujours = true;
  for (const id of ["A", "B"]) {
    P.rejoindre(s, { id, prenom: id, annee: 1 }, T0);
    s.eleves[id].exoPtp = null;
  }
  delete s.journal;
  const debut = [["valider", "A", T0, true, "html/vanilla/05", "<p>copie</p>"], ["confirmer", "B", T0]];
  return enPhp(s, Array(50).fill(0.5), [...debut, ...suite]);
}

test("PHP : l'échange garde l'exo et la copie, même après une annulation", { skip: SANS_PHP }, () => {
  const { etat } = echangeJusquAuCode([["annuler", "A"], ["relancer", "A", T0]]);
  const [premier, second] = Object.values(etat.echanges);
  assert.equal(premier.etat, "annule");
  assert.equal(second.exo, "html/vanilla/05");
  assert.equal(second.copie, "<p>copie</p>");
});

test("PHP : après « Pas bon », rien ne reste bloqué", { skip: SANS_PHP }, () => {
  const { etat, retours } = echangeJusquAuCode([
    ["code", "A", " 500000 "],
    ["avis", "B", "erreur", "", T0],
    ["valider", "A", T0, true, "html/vanilla/06", ""],
  ]);
  assert.deepEqual(retours.slice(2).map((r) => r.ok), [true, true, true]);
  assert.equal(etat.eleves.A.valides, 2);
});

test("PHP : mauvais rôle, mauvais code et avis inconnu sont refusés", { skip: SANS_PHP }, () => {
  const faux = Array(5).fill(["code", "A", "000000"]);
  const { retours, etat } = echangeJusquAuCode([
    ["code", "B", "500000"],
    ["avis", "B", "bon", "", T0],
    ...faux,
    ["code", "A", "500000"],
  ]);
  assert.ok(retours.slice(2).every((r) => r.ok === false));
  assert.equal(retours.at(-1).raison, "Trop d'essais : attends un nouveau code.");
  assert.equal(Object.values(etat.echanges)[0].etat, "confirme");
  const refus = echangeJusquAuCode([["code", "A", "500000"], ["avis", "A", "bon", "", T0], ["avis", "B", "super", "", T0]]);
  assert.deepEqual(refus.retours.slice(3).map((r) => r.ok), [false, false]);
});

test("PHP : correcteur pas venu en 10 min : tout le monde est libéré, il est écarté de la relance", { skip: SANS_PHP }, () => {
  const s = P.nouvelEtat();
  s.config.toujours = true;
  for (const id of ["A", "B", "C"]) {
    P.rejoindre(s, { id, prenom: id, annee: 1 }, T0);
    s.eleves[id].exoPtp = null;
  }
  delete s.journal;
  const tard = T0 + 601000;
  const presents = (t) => ["A", "B", "C"].map((id) => ["battement", id, t]);
  const { etat } = enPhp(s, Array(50).fill(0), [
    ["valider", "A", T0, true, "html/vanilla/05", "<p>copie</p>"], ["confirmer", "B", T0],
    ...presents(tard), ["tick", tard], ["relancer", "A", tard],
  ]);
  const [premier, second] = Object.values(etat.echanges);
  assert.equal(premier.etat, "expire");
  assert.equal(premier.correcteur, "B");
  assert.equal(second.correcteur, "C");
  assert.deepEqual(second.tentatives, ["B"]);
  assert.equal(second.copie, "<p>copie</p>");
  assert.equal(etat.eleves.B.etat, "libre");
  assert.match(etat.eleves.B.message, /pas venu à temps/);
});

test("PHP : après une annulation, relancer sans correcteur ne valide pas l'exo", { skip: SANS_PHP }, () => {
  const tard = T0 + 200000; // B n'est plus connecté
  const { etat } = echangeJusquAuCode([
    ["annuler", "A"], ["battement", "A", tard], ["relancer", "A", tard], ["relancer", "A", tard],
  ]);
  assert.equal(etat.eleves.A.exoEnAttente, true);
  assert.equal(etat.eleves.A.exoPtp, "html/vanilla/05");
  assert.match(etat.eleves.A.message, /reste bloqué/);
});

test("PHP : correcteur disparu après le code : l'élève peut conclure", { skip: SANS_PHP }, () => {
  const tard = T0 + 200000;
  const { etat, retours } = echangeJusquAuCode([
    ["code", "A", "500000"], ["battement", "A", tard], ["tick", tard], ["avis", "B", "bon", "", tard],
  ]);
  assert.equal(retours.at(-1).ok, true);
  assert.equal(Object.values(etat.echanges)[0].etat, "termine");
});

// Les séances reçoivent les réglages de JavaScript : ceux par défaut se comparent à part.
test("PHP : mêmes réglages par défaut qu'en JavaScript", { skip: SANS_PHP }, () => {
  assert.deepEqual(enPhp({}, [], []).etat.config, P.CONFIG_DEFAUT);
});
