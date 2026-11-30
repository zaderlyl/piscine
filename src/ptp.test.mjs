import test from "node:test";
import assert from "node:assert/strict";
import { lirePtp } from "./exo.js";
import { creerPtp, decrireEcran, DELAI_ECHANGE, DELAI_REPOS, DELAI_PANNE } from "./ptp.js";

const EXO = "html/vanilla/05";
const LIBRE = { etat: "libre", bloque: null, a_refaire: null, message: "" };

const reponse = (moi = {}, echange = null, autres = {}) => ({
  statut: 200,
  donnees: { ok: true, raison: null, actif: true, maintenant: 5000, moi: { ...LIBRE, ...moi }, echange, dernier_avis: null, ...autres },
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
    ["eleve", "en_cours", "eleve-explique"],
    ["eleve", "appel_prof", "appel-prof"],
    ["correcteur", "verification", "correcteur-appel"],
    ["correcteur", "confirme", "correcteur-code"],
    ["correcteur", "en_cours", "correcteur-avis"],
    ["correcteur", "appel_prof", "appel-prof"],
  ];
  for (const [role, etat, type] of cas) {
    assert.deepEqual(decrireEcran(reponse({}, { role, etat }).donnees), { type, bloquant: true }, `${role} ${etat}`);
  }
  assert.deepEqual(decrireEcran(reponse({ bloque: EXO }).donnees), { type: "relance", bloquant: false });
  assert.deepEqual(decrireEcran(reponse({ a_refaire: EXO }).donnees), { type: "a-refaire", bloquant: false });
  assert.equal(decrireEcran(reponse().donnees), null);
  assert.equal(decrireEcran(null), null);
});

test("une nouvelle réussite est envoyée une seule fois, avec la copie", async () => {
  const { ptp, envois } = monter();
  await ptp.demarrer();
  await ptp.reussite({ copie: { "index.html": "a" }, nouvelle: true });
  await ptp.reussite({ copie: { "index.html": "ab" }, nouvelle: false });
  await ptp.signaler();
  const validations = envois.filter((e) => e.action === "valider");
  assert.deepEqual(validations, [{ action: "valider", exo: EXO, copie: { "index.html": "a" } }]);
});

test("un exo déjà réussi n'est pas envoyé", async () => {
  const { ptp, envois } = monter();
  await ptp.demarrer();
  await ptp.reussite({ copie: {}, nouvelle: false });
  await ptp.signaler();
  assert.deepEqual(actions(envois), ["signal", "signal"]);
});

test("un correcteur réservé : sa réussite part quand il est de nouveau libre", async () => {
  let occupe = true;
  const { ptp, envois } = monter(() =>
    occupe ? reponse({ etat: "reserve" }, { role: "correcteur", etat: "verification" }) : reponse());
  await ptp.reussite({ copie: {}, nouvelle: true });
  await ptp.signaler();
  assert.ok(!actions(envois).includes("valider"));
  occupe = false;
  await ptp.signaler();
  await ptp.signaler();
  assert.equal(actions(envois).filter((a) => a === "valider").length, 1);
});

test("une réussite refusée ou perdue est renvoyée, une réussite mal formée est abandonnée", async () => {
  for (const [premiere, attendu] of [
    [null, 2],
    [{ statut: 500, donnees: { erreur: "panne" } }, 2],
    [reponse({}, null, { ok: false, raison: "non" }), 2],
    [{ statut: 400, donnees: { erreur: "Exo inconnu." } }, 1],
  ]) {
    let essais = 0;
    const { ptp, envois } = monter((corps) => (corps.action === "valider" && ++essais === 1 ? premiere : reponse()));
    await ptp.reussite({ copie: {}, nouvelle: true });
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
  const envoi = ptp.reussite({ copie: {}, nouvelle: true });
  assert.equal(ptp.bloqueSuivant(), true);
  await envoi;
  assert.equal(ptp.bloqueSuivant(), true);
});

test("sans serveur : rien ne bloque et rien ne s'affiche", async () => {
  const { ptp, delais } = monter(() => null);
  await ptp.demarrer();
  await ptp.reussite({ copie: {}, nouvelle: true });
  assert.equal(ptp.bloqueSuivant(), false);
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

test("refaire : seulement sur l'exo concerné et après des tests réussis", async () => {
  const { ptp, envois } = monter(() => reponse({ a_refaire: EXO }));
  await ptp.demarrer();
  assert.equal(ptp.peutRefaire(), false);
  await ptp.refaire();
  await ptp.reussite({ copie: { "index.html": "corrigé" }, nouvelle: false });
  assert.equal(ptp.peutRefaire(), true);
  assert.ok(!actions(envois).includes("valider"));
  await ptp.refaire();
  assert.deepEqual(envois.at(-1), { action: "valider", exo: EXO, copie: { "index.html": "corrigé" } });

  const ailleurs = monter(() => reponse({ a_refaire: "html/vanilla/01" }));
  await ailleurs.ptp.demarrer();
  await ailleurs.ptp.reussite({ copie: {}, nouvelle: false });
  assert.equal(ailleurs.ptp.peutRefaire(), false);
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
