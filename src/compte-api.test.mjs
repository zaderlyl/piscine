import test from "node:test";
import assert from "node:assert/strict";
import {
  quiEstConnecte,
  seConnecter,
  creerCompte,
  seDeconnecter,
  recupererCompte,
  demanderNouveauCode,
  changerClasse,
  appelerSeance,
  appelerComptes,
  lireHistoriquePtp,
  lirePseudoGithub,
  enregistrerPseudoGithub,
  verifierConfirmation,
  pageRetour,
} from "./compte-api.js";

// Faux serveur : une réponse [statut, corps] par appel, et la liste des appels reçus.
// Un corps texte imite une réponse qui n'est pas du JSON.
function fauxServeur(...reponses) {
  const appels = [];
  const fetcher = async (url, options) => {
    appels.push({ url, options });
    const [statut, corps] = reponses.shift();
    return {
      status: statut,
      json: async () => (typeof corps === "string" ? JSON.parse(corps) : corps),
    };
  };
  return { fetcher, appels };
}
const sansReseau = async () => {
  throw new TypeError("fetch failed");
};

// L'API est dans le dossier voisin de src/
const adresseApi = (script) => new URL(`../api/${script}`, import.meta.url).href;

const lea = { id: 1, prenom: "Léa", nom: "Test", role: "eleve" };
const champs = {
  email: "lea@exemple.fr",
  prenom: "Léa",
  nom: "Test",
  mot_de_passe: "motdepasse123",
  code: "code-test",
};

test("quiEstConnecte : connecté, pas connecté", async () => {
  const oui = fauxServeur([200, { utilisateur: lea }]);
  assert.deepEqual(await quiEstConnecte(oui.fetcher), { disponible: true, utilisateur: lea });
  assert.equal(oui.appels[0].url, adresseApi("moi.php"));

  const non = fauxServeur([401, { erreur: "Tu n'es pas connecté." }]);
  assert.deepEqual(await quiEstConnecte(non.fetcher), { disponible: true, utilisateur: null });
});

test("quiEstConnecte : comptes indisponibles sans API, sans PHP ou en panne", async () => {
  const indisponible = { disponible: false, utilisateur: null };
  assert.deepEqual(await quiEstConnecte(sansReseau), indisponible);
  assert.deepEqual(await quiEstConnecte(fauxServeur([404, "<html>404</html>"]).fetcher), indisponible);
  assert.deepEqual(await quiEstConnecte(fauxServeur([200, "<?php declare…"]).fetcher), indisponible);
  assert.deepEqual(await quiEstConnecte(fauxServeur([500, { erreur: "Erreur" }]).fetcher), indisponible);
  assert.deepEqual(await quiEstConnecte(fauxServeur([200, {}]).fetcher), indisponible);
});

test("seConnecter : envoie les champs en JSON et renvoie l'utilisateur", async () => {
  const serveur = fauxServeur([200, { ok: true, utilisateur: lea }]);
  const resultat = await seConnecter("lea@exemple.fr", "motdepasse123", serveur.fetcher);
  assert.deepEqual(resultat, { ok: true, utilisateur: lea });
  const [{ url, options }] = serveur.appels;
  assert.equal(url, adresseApi("connexion.php"));
  assert.equal(options.method, "POST");
  assert.deepEqual(JSON.parse(options.body), { email: "lea@exemple.fr", mot_de_passe: "motdepasse123" });
});

test("seConnecter : reprend les messages du serveur", async () => {
  const message = "Mot de passe incorrect.";
  const refus = fauxServeur([401, { erreur: message, erreurs: { mot_de_passe: message } }]);
  assert.deepEqual(await seConnecter("a@b.fr", "x", refus.fetcher), {
    ok: false,
    erreur: message,
    erreurs: { mot_de_passe: message },
  });

  const bloque = fauxServeur([429, { erreur: "Trop d'essais. Réessaie dans 15 min." }]);
  const resultat = await seConnecter("a@b.fr", "x", bloque.fetcher);
  assert.equal(resultat.erreur, "Trop d'essais. Réessaie dans 15 min.");
  assert.deepEqual(resultat.erreurs, {});

  const coupe = await seConnecter("a@b.fr", "x", sansReseau);
  assert.equal(coupe.ok, false);
  assert.equal(coupe.erreur, "Les comptes ne sont pas disponibles ici.");
});

test("creerCompte : inscrit puis connecte", async () => {
  const inscription = { ok: true, id: 1, code_recuperation: "ABCD-EFGH-JKMN" };
  const serveur = fauxServeur([201, inscription], [200, { ok: true, utilisateur: lea }]);
  assert.deepEqual(await creerCompte(champs, serveur.fetcher), {
    ok: true,
    utilisateur: lea,
    compteCree: true,
    codeRecuperation: "ABCD-EFGH-JKMN",
  });
  assert.deepEqual(serveur.appels.map((a) => a.url), ["inscription.php", "connexion.php"].map(adresseApi));
});

test("creerCompte : inscription refusée, pas de tentative de connexion", async () => {
  const erreurs = { email: "Un compte existe déjà avec cet e-mail." };
  const serveur = fauxServeur([409, { erreur: "Certains champs sont incorrects.", erreurs }]);
  const resultat = await creerCompte(champs, serveur.fetcher);
  assert.equal(resultat.ok, false);
  assert.equal(resultat.compteCree, false);
  assert.deepEqual(resultat.erreurs, erreurs);
  assert.equal(serveur.appels.length, 1);
});

test("creerCompte : compte créé mais connexion en échec", async () => {
  const inscription = { ok: true, id: 1, code_recuperation: "ABCD-EFGH-JKMN" };
  const serveur = fauxServeur([201, inscription], [500, { erreur: "Erreur du serveur." }]);
  const resultat = await creerCompte(champs, serveur.fetcher);
  assert.equal(resultat.ok, false);
  assert.equal(resultat.compteCree, true);
  assert.equal(resultat.codeRecuperation, "ABCD-EFGH-JKMN", "le compte existe : le code reste à noter");
});

test("recupererCompte : envoie e-mail, code et nouveau mot de passe", async () => {
  const serveur = fauxServeur([200, { ok: true, utilisateur: lea, code_recuperation: "ABCD-EFGH-JKMN" }]);
  assert.deepEqual(await recupererCompte("lea@exemple.fr", "abcd", "nouveau123", serveur.fetcher), {
    ok: true,
    utilisateur: lea,
    codeRecuperation: "ABCD-EFGH-JKMN",
  });
  const [{ url, options }] = serveur.appels;
  assert.equal(url, adresseApi("recuperation.php"));
  assert.deepEqual(JSON.parse(options.body), { email: "lea@exemple.fr", code: "abcd", mot_de_passe: "nouveau123" });

  const erreurs = { code: "Code de récupération incorrect." };
  const refus = fauxServeur([401, { erreur: erreurs.code, erreurs }]);
  const resultat = await recupererCompte("a@b.fr", "x", "y", refus.fetcher);
  assert.equal(resultat.ok, false);
  assert.deepEqual(resultat.erreurs, erreurs);
});

test("demanderNouveauCode : code, mot de passe refusé, session perdue", async () => {
  const oui = fauxServeur([200, { ok: true, code_recuperation: "ABCD-EFGH-JKMN" }]);
  assert.deepEqual(await demanderNouveauCode("motdepasse123", oui.fetcher), {
    ok: true,
    codeRecuperation: "ABCD-EFGH-JKMN",
  });
  assert.equal(oui.appels[0].url, adresseApi("nouveau-code.php"));

  const faux = fauxServeur([403, { erreur: "Mot de passe incorrect." }]);
  assert.equal((await demanderNouveauCode("x", faux.fetcher)).deconnecte, false);
  const perdu = fauxServeur([401, { erreur: "Tu n'es pas connecté." }]);
  assert.equal((await demanderNouveauCode("x", perdu.fetcher)).deconnecte, true);
  assert.equal((await demanderNouveauCode("x", sansReseau)).ok, false);
});

test("seDeconnecter", async () => {
  const serveur = fauxServeur([200, { ok: true }]);
  assert.deepEqual(await seDeconnecter(serveur.fetcher), { ok: true });
  assert.equal(serveur.appels[0].options.method, "POST");
  assert.equal((await seDeconnecter(sansReseau)).ok, false);
});

test("verifierConfirmation", () => {
  assert.deepEqual(verifierConfirmation("abc", "abc"), {});
  assert.ok(verifierConfirmation("abc", "abd").confirmation);
});

test("pageRetour : seulement un identifiant d'exo", () => {
  assert.equal(pageRetour("html/vanilla/04"), "src/index.html?exo=html/vanilla/04");
  for (const piege of [null, "", "https://mechant.fr", "//mechant.fr", "javascript:alert(1)", "a/../b", "a/b?x=1", "html"]) {
    assert.equal(pageRetour(piege), "src/index.html", String(piege));
  }
});

test("changerClasse : envoie le compte et la classe, signale la session perdue ou changée", async () => {
  const modifie = { ...lea, classe: "MMI2-B1" };
  const oui = fauxServeur([200, { ok: true, utilisateur: modifie }]);
  assert.deepEqual(await changerClasse(1, "MMI2-B1", oui.fetcher), { ok: true, utilisateur: modifie });
  assert.equal(oui.appels[0].url, adresseApi("classe.php"));
  assert.deepEqual(JSON.parse(oui.appels[0].options.body), { utilisateur: 1, classe: "MMI2-B1" });

  for (const [statut, deconnecte, autreCompte] of [[401, true, false], [409, false, true], [400, false, false]]) {
    const r = await changerClasse(1, "x", fauxServeur([statut, { erreur: "Non." }]).fetcher);
    assert.deepEqual([r.ok, r.erreur, r.deconnecte, r.autreCompte], [false, "Non.", deconnecte, autreCompte]);
  }
});

test("appelerSeance : état reçu, et les refus sont distingués", async () => {
  const etat = { ok: true, acces: true, ouverte: true, salle: "A102", seance: null };
  const serveur = fauxServeur([200, etat]);
  // Un élève n'a pas de liste d'autres sessions : tableau vide
  assert.deepEqual(await appelerSeance(1, "rejoindre", { code: "ABC234" }, serveur.fetcher), { ...etat, autres: [] });
  // Un serveur pas encore à jour ne donne pas de salle ni d'autres sessions : null et [], sans erreur
  const ancien = await appelerSeance(1, "etat", {}, fauxServeur([200, { ok: true, acces: true, ouverte: true, seance: null }]).fetcher);
  assert.equal(ancien.salle, null);
  assert.deepEqual(ancien.autres, []);
  // Un admin reçoit les sessions des autres profs
  const autres = [{ prof: "Alice Martin", salle: "B201", ouverte_le: 1000, participants: 3 }];
  const admin = await appelerSeance(1, "etat", {}, fauxServeur([200, { ok: true, acces: true, ouverte: true, seance: null, autres }]).fetcher);
  assert.deepEqual(admin.autres, autres);
  // Une valeur qui n'est pas une liste est écartée
  const bizarre = await appelerSeance(1, "etat", {}, fauxServeur([200, { ok: true, acces: true, ouverte: true, seance: null, autres: "non" }]).fetcher);
  assert.deepEqual(bizarre.autres, []);
  assert.equal(serveur.appels[0].url, adresseApi("seance.php"));
  assert.deepEqual(JSON.parse(serveur.appels[0].options.body), { utilisateur: 1, action: "rejoindre", code: "ABC234" });

  for (const [statut, drapeau] of [[401, "deconnecte"], [403, "interdit"], [409, "autreCompte"]]) {
    const refus = await appelerSeance(1, "ouvrir", {}, fauxServeur([statut, { erreur: "Non." }]).fetcher);
    assert.equal(refus.ok, false);
    assert.equal(refus.erreur, "Non.");
    assert.deepEqual(
      ["deconnecte", "interdit", "autreCompte"].filter((d) => refus[d]),
      [drapeau],
    );
  }
  assert.equal((await appelerSeance(1, "etat", {}, sansReseau)).ok, false);
});

test("appelerComptes : la liste, et un mot de passe refusé n'est pas un accès interdit", async () => {
  const comptes = [{ id: 2 }];
  const serveur = fauxServeur([200, { ok: true, comptes }]);
  const extra = { compte: 2, mot_de_passe: "m" };
  assert.deepEqual(await appelerComptes(1, "supprimer", extra, serveur.fetcher), { ok: true, comptes });
  assert.equal(serveur.appels[0].url, adresseApi("comptes.php"));
  assert.deepEqual(JSON.parse(serveur.appels[0].options.body), { utilisateur: 1, action: "supprimer", ...extra });

  const refus = (statut, corps) => appelerComptes(1, "liste", {}, fauxServeur([statut, corps]).fetcher);
  assert.equal((await refus(403, { erreur: "Réservé." })).interdit, true);
  const mauvais = await refus(403, { erreur: "Non.", erreurs: { mot_de_passe: "Non." } });
  assert.equal(mauvais.interdit, false);
  assert.equal(mauvais.erreur, "Non.");
  assert.equal((await refus(401, { erreur: "x" })).deconnecte, true);
  assert.equal((await refus(404, { erreur: "Ce compte n'existe plus." })).disparu, true);
});

test("lireHistoriquePtp : liste les échanges, écarte les lignes cassées", async () => {
  const bonne = { exo: "html/vanilla/05", role: "corrige", verdict: "erreur", termine_le: 1000 };
  const { fetcher, appels } = fauxServeur([200, {
    utilisateur: 1,
    echanges: [
      bonne,
      { exo: "html/vanilla/06", role: "correcteur", verdict: null, termine_le: null },
      { exo: "../secret", role: "corrige", verdict: "bon", termine_le: 1 },
      { exo: "html/vanilla/07", role: "inconnu", verdict: "bon", termine_le: 1 },
      { exo: "html/vanilla/08", role: "corrige", verdict: "doute", termine_le: 1 },
      { exo: "html/vanilla/09", role: "corrige", verdict: "bon", termine_le: "hier" },
      null,
    ],
  }]);
  const resultat = await lireHistoriquePtp(1, fetcher);
  assert.equal(resultat.ok, true);
  assert.deepEqual(resultat.echanges.map((e) => e.exo), ["html/vanilla/05", "html/vanilla/06"]);
  assert.equal(appels[0].url, adresseApi("ptp-historique.php?utilisateur=1"));
  assert.equal(appels[0].options.method, "GET");
});

test("lireHistoriquePtp : déconnecté, autre compte, panne et sans réseau", async () => {
  assert.equal((await lireHistoriquePtp(1, fauxServeur([401, { erreur: "Non." }]).fetcher)).deconnecte, true);
  assert.equal((await lireHistoriquePtp(1, fauxServeur([409, { erreur: "Autre." }]).fetcher)).autreCompte, true);
  const panne = await lireHistoriquePtp(1, fauxServeur([500, { erreur: "Panne." }]).fetcher);
  assert.equal(panne.ok, false);
  assert.equal(panne.erreur, "Panne.");
  const rien = await lireHistoriquePtp(1, sansReseau);
  assert.equal(rien.ok, false);
  assert.equal(rien.deconnecte, false);
  // une réponse 200 sans liste n'est pas une liste vide
  assert.equal((await lireHistoriquePtp(1, fauxServeur([200, { utilisateur: 1 }]).fetcher)).ok, false);
});

test("lirePseudoGithub : le pseudo, ou null, demandé pour le bon compte", async () => {
  const { fetcher, appels } = fauxServeur([200, { utilisateur: 1, pseudo: "octocat" }], [200, { utilisateur: 1, pseudo: null }]);
  assert.deepEqual(await lirePseudoGithub(1, fetcher), { ok: true, pseudo: "octocat" });
  assert.equal(appels[0].url, adresseApi("github.php?utilisateur=1"));
  assert.equal(appels[0].options.method, "GET");
  assert.deepEqual(await lirePseudoGithub(1, fetcher), { ok: true, pseudo: null });
});

test("enregistrerPseudoGithub : envoie le pseudo, les erreurs du serveur sont gardées", async () => {
  const { fetcher, appels } = fauxServeur(
    [200, { utilisateur: 1, pseudo: "octocat" }],
    [400, { erreur: "Ce pseudo n'est pas valide.", erreurs: { pseudo: "Pseudo GitHub invalide." } }],
  );
  assert.deepEqual(await enregistrerPseudoGithub(1, "octocat", fetcher), { ok: true, pseudo: "octocat" });
  assert.equal(appels[0].url, adresseApi("github.php"));
  assert.equal(appels[0].options.method, "POST");
  assert.deepEqual(JSON.parse(appels[0].options.body), { utilisateur: 1, pseudo: "octocat" });
  const refus = await enregistrerPseudoGithub(1, "a--b", fetcher);
  assert.equal(refus.ok, false);
  assert.equal(refus.erreurs.pseudo, "Pseudo GitHub invalide.");
});

test("pseudo GitHub : déconnecté, autre compte, panne, sans réseau et réponse sans pseudo", async () => {
  assert.equal((await lirePseudoGithub(1, fauxServeur([401, { erreur: "Non." }]).fetcher)).deconnecte, true);
  assert.equal((await enregistrerPseudoGithub(1, "a", fauxServeur([409, { erreur: "Autre." }]).fetcher)).autreCompte, true);
  const panne = await lirePseudoGithub(1, fauxServeur([500, { erreur: "Panne." }]).fetcher);
  assert.equal(panne.ok, false);
  assert.equal(panne.erreur, "Panne.");
  const rien = await lirePseudoGithub(1, sansReseau);
  assert.equal(rien.ok, false);
  assert.equal(rien.deconnecte, false);
  // une réponse 200 sans le champ « pseudo » n'est pas « pas de pseudo »
  assert.equal((await lirePseudoGithub(1, fauxServeur([200, { utilisateur: 1 }]).fetcher)).ok, false);
});
