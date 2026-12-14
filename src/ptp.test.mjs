import test from "node:test";
import assert from "node:assert/strict";
import { lirePtp } from "./exo.js";
import { creerPtp, decrireEcran, aExpliquer, exoImpose, DELAI_ECHANGE, DELAI_REPOS, DELAI_PANNE } from "./ptp.js";

const EXO = "html/vanilla/05";
const LIBRE = { etat: "libre", bloque: null, message: "" };

const reponse = (moi = {}, echange = null, autres = {}) => ({
  statut: 200,
  donnees: { ok: true, raison: null, actif: true, maintenant: 5000, moi: { ...LIBRE, ...moi }, echange, valides: [], non_valides: [], entraines: [], ...autres },
});

// Un faux serveur : « repondre » choisit la réponse à chaque appel
function monter(repondre = () => reponse()) {
  const envois = [];
  const delais = [];
  let local = 100;
  const ptp = creerPtp({
    exo: EXO,
    envoyer: async (corps) => { envois.push(corps); return repondre(corps, envois.length); },
    programmer: (_, delai) => delais.push(delai),
    deprogrammer: () => {},
    horloge: () => local,
  });
  return { ptp, envois, delais, avancer: (ms) => { local += ms; } };
}

const actions = (envois) => envois.map((e) => e.action);

test("lirePtp : extrait la configuration PTP de l'en-tête de l'exo", () => {
  assert.equal(lirePtp("# Titre\nÉnoncé sans PTP"), "oui");
  assert.equal(lirePtp("ptp: non\n# Titre"), "non");
  assert.equal(lirePtp("ptp: simple\n# Titre"), "simple");
  assert.equal(lirePtp("ptp: riche\n# Titre"), "riche");
  assert.equal(lirePtp("ptp: oui\n# Titre"), "oui");
});

test("decrireEcran : un écran par état, bloquant pendant un échange", () => {
  const cas = [
    ["eleve", "recherche", "recherche"],
    ["eleve", "verification", "recherche"],
    ["eleve", "confirme", "eleve-code"],
    ["correcteur", "verification", "correcteur-appel"],
    ["correcteur", "confirme", "correcteur-code"],
    ["correcteur", "en_cours", "correcteur-attente"],
  ];
  for (const [role, etat, type] of cas) {
    assert.deepEqual(decrireEcran(reponse({}, { role, etat }).donnees), { type, bloquant: true }, `${role} ${etat}`);
  }
  assert.deepEqual(decrireEcran(reponse({ bloque: EXO }).donnees), { type: "relance", bloquant: false });
  // une fois le code saisi, l'élève corrigé retrouve son éditeur
  assert.deepEqual(decrireEcran(reponse({}, { role: "eleve", etat: "en_cours" }).donnees), { type: "eleve-correction", bloquant: false });
  assert.equal(decrireEcran(reponse().donnees), null);
  assert.equal(decrireEcran(null), null);
});

test("après « Pas bon » : l'explication de l'exo ouvert, tant qu'elle n'est pas lue", () => {
  const vue = reponse({}, null, { non_valides: [EXO] }).donnees;
  assert.equal(aExpliquer(vue, EXO, null), true);
  assert.equal(aExpliquer(vue, EXO, "oui"), false);
  assert.equal(aExpliquer(vue, "html/vanilla/01", null), false);
  assert.equal(aExpliquer(reponse().donnees, EXO, null), false);
  assert.equal(aExpliquer(null, EXO, null), false);
});

test("pendant la correction, l'élève corrigé est ramené sur l'exo de l'échange", () => {
  const vue = (role, etat) => reponse({}, { role, etat, exo: EXO }).donnees;
  assert.equal(exoImpose(vue("eleve", "en_cours"), "html/vanilla/01"), EXO);
  assert.equal(exoImpose(vue("eleve", "en_cours"), EXO), null);
  assert.equal(exoImpose(vue("eleve", "confirme"), "html/vanilla/01"), null);
  assert.equal(exoImpose(vue("correcteur", "en_cours"), "html/vanilla/01"), null);
  assert.equal(exoImpose(null, EXO), null);
});

test("une validation est envoyée une seule fois, avec la copie", async () => {
  const { ptp, envois } = monter();
  await ptp.demarrer();
  assert.ok(!actions(envois).includes("valider"));
  await ptp.valider({ "index.html": "a" });
  await ptp.signaler();
  const validations = envois.filter((e) => e.action === "valider");
  assert.deepEqual(validations, [{ action: "valider", exo: EXO, copie: { "index.html": "a" } }]);
  assert.equal(ptp.enAttente(), false);
});

test("un correcteur réservé : sa validation part quand il est de nouveau libre", async () => {
  let occupe = true;
  const { ptp, envois } = monter(() =>
    occupe ? reponse({ etat: "reserve" }, { role: "correcteur", etat: "verification" }) : reponse());
  await ptp.valider({});
  await ptp.signaler();
  assert.ok(!actions(envois).includes("valider"));
  assert.equal(ptp.enAttente(), true);
  occupe = false;
  await ptp.signaler();
  await ptp.signaler();
  assert.equal(actions(envois).filter((a) => a === "valider").length, 1);
});

test("une validation refusée ou perdue est renvoyée, une validation mal formée est abandonnée", async () => {
  for (const [premiere, attendu] of [
    [null, 2],
    [{ statut: 500, donnees: { erreur: "panne" } }, 2],
    [reponse({}, null, { ok: false, raison: "non" }), 2],
    [{ statut: 400, donnees: { erreur: "Exo inconnu." } }, 1],
  ]) {
    let essais = 0;
    const { ptp, envois } = monter((corps) => (corps.action === "valider" && ++essais === 1 ? premiere : reponse()));
    await ptp.valider({});
    await ptp.signaler();
    await ptp.signaler();
    assert.equal(actions(envois).filter((a) => a === "valider").length, attendu);
  }
});

test("l'exo suivant est bloqué pendant l'envoi puis pendant l'échange", async () => {
  const { ptp } = monter((corps) =>
    corps.action === "valider" ? reponse({ etat: "en_recherche", bloque: EXO }, { role: "eleve", etat: "recherche" }) : reponse());
  await ptp.demarrer();
  assert.equal(ptp.bloqueSuivant(), false);
  const envoi = ptp.valider({});
  assert.equal(ptp.bloqueSuivant(), true);
  await envoi;
  assert.equal(ptp.bloqueSuivant(), true);
});

test("sans serveur : rien ne bloque et rien ne s'affiche", async () => {
  const { ptp, delais } = monter(() => null);
  await ptp.demarrer();
  await ptp.valider({});
  assert.equal(ptp.bloqueSuivant(), false);
  assert.equal(ptp.etat().vue, null); // la page valide alors l'exo elle-même
  assert.equal(decrireEcran(ptp.etat().vue), null);
  assert.equal(delais.at(-1), DELAI_REPOS);
});

test("rythme : rapide pendant un échange, l'écran est gardé si le serveur est perdu", async () => {
  let panne = false;
  const { ptp, delais } = monter(() =>
    panne ? null : reponse({ etat: "en_recherche" }, { role: "eleve", etat: "recherche" }));
  await ptp.demarrer();
  assert.equal(delais.at(-1), DELAI_ECHANGE);
  panne = true;
  await ptp.signaler();
  assert.equal(delais.at(-1), DELAI_PANNE);
  assert.equal(ptp.etat().horsLigne, true);
  assert.equal(decrireEcran(ptp.etat().vue).type, "recherche");
});

test("déconnecté, autre compte ou compte prof : la page arrête d'appeler", async () => {
  for (const fin of [
    { statut: 401, donnees: { erreur: "x" } },
    { statut: 409, donnees: { erreur: "x" } },
    { statut: 200, donnees: { ok: true, actif: false } },
  ]) {
    const { ptp, envois, delais } = monter(() => fin);
    await ptp.demarrer();
    await ptp.signaler();
    assert.equal(envois.length, 1);
    assert.equal(delais.length, 0);
    assert.equal(ptp.bloqueSuivant(), false);
  }
});

test("la raison d'un refus reste affichée jusqu'à l'action suivante", async () => {
  const { ptp } = monter((corps) =>
    corps.action === "code" ? reponse({}, null, { ok: false, raison: "Code faux." }) : reponse());
  await ptp.agir("code", { code: "000000" });
  await ptp.signaler();
  assert.equal(ptp.etat().raison, "Code faux.");
  await ptp.agir("relancer");
  assert.equal(ptp.etat().raison, null);
});

test("en entraînement : la réussite est envoyée une seule fois, même après une panne", async () => {
  let panne = true;
  const { ptp, envois } = monter((corps) => (corps.action === "entrainement" && panne ? null : reponse()));
  await ptp.entrainer();
  await ptp.entrainer();
  panne = false;
  await ptp.signaler();
  await ptp.signaler();
  await ptp.entrainer();
  assert.deepEqual(envois.filter((e) => e.action === "entrainement"), Array(2).fill({ action: "entrainement", exo: EXO }));
});

test("le temps restant suit l'horloge du serveur", async () => {
  const { ptp, avancer } = monter(() =>
    reponse({ etat: "reserve" }, { role: "correcteur", etat: "verification", echeance: 35000 }));
  assert.equal(ptp.secondesRestantes(), null);
  await ptp.demarrer();
  assert.equal(ptp.secondesRestantes(), 30);
  avancer(12000);
  assert.equal(ptp.secondesRestantes(), 18);
  avancer(60000);
  assert.equal(ptp.secondesRestantes(), 0);
});

test("decrireEcran : la note après un échange passe après tout ce qui bloque", () => {
  const vue = (moi = {}, echange = null, a_noter = true) => reponse(moi, echange, { a_noter }).donnees;
  assert.deepEqual(decrireEcran(vue()), { type: "note", bloquant: false });
  assert.equal(decrireEcran(vue({ bloque: EXO })).type, "relance");
  assert.equal(decrireEcran(vue({ etat: "reserve" }, { role: "correcteur", etat: "verification" })).type, "correcteur-appel");
  assert.equal(decrireEcran(vue({}, null, false)), null);
});
