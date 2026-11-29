import test from "node:test";
import assert from "node:assert/strict";
import { creerSynchro } from "./synchro.js";
import { lireProgression, marquerReussi } from "./progression.js";

function fauxStockage(initial = {}) {
  const table = new Map(Object.entries(initial));
  return { getItem: (k) => table.get(k) ?? null, setItem: (k, v) => table.set(k, String(v)), removeItem: (k) => table.delete(k) };
}
const reussi = (date = "2026-11-01T10:00:00Z") => ({ reussi: true, date });
const local = (progression) => fauxStockage({ "piscine-progression": JSON.stringify(progression) });

// Imite api/progression.php. « pannes » : méthodes qui échouent.
function fauxServeur(initial = {}, { utilisateur = 3, pannes = [] } = {}) {
  const base = { ...initial };
  const envois = [];
  const fetcher = async (url, options) => {
    if (pannes.includes(options.method)) return { status: 500, json: async () => ({ erreur: "Erreur" }) };
    if (options.method === "POST") {
      const corps = JSON.parse(options.body);
      envois.push(corps);
      if (corps.utilisateur !== utilisateur) return { status: 409, json: async () => ({ erreur: "Autre compte" }) };
      for (const [exo, info] of Object.entries(corps.progression)) base[exo] ??= info;
    }
    return { status: 200, json: async () => ({ ok: true, utilisateur, progression: { ...base } }) };
  };
  return { fetcher, base, envois, pannes };
}

test("reçoit ce que le serveur connaît et envoie ce qui lui manque", async () => {
  const serveur = fauxServeur({ "a/serveur": reussi(), "a/commun": reussi() });
  const stockage = local({ "a/local": reussi(), "a/commun": reussi("2026-11-05T00:00:00Z") });
  assert.deepEqual(await creerSynchro("3", { fetcher: serveur.fetcher, stockage })(), { ok: true, ajoutes: 1 });
  assert.deepEqual(Object.keys(lireProgression(stockage)).sort(), ["a/commun", "a/local", "a/serveur"]);
  assert.deepEqual(serveur.envois, [{ utilisateur: 3, progression: { "a/local": reussi() } }]);
  assert.equal(lireProgression(stockage)["a/commun"].date, "2026-11-05T00:00:00Z", "rien n'est écrasé");
});

test("rien à envoyer : aucun POST", async () => {
  const serveur = fauxServeur({ "a/1": reussi() });
  await creerSynchro("3", { fetcher: serveur.fetcher, stockage: local({ "a/1": reussi() }) })();
  assert.equal(serveur.envois.length, 0);
});

test("la session est celle d'un autre compte : rien n'est reçu ni envoyé", async () => {
  const serveur = fauxServeur({ "a/autre": reussi() }, { utilisateur: 4 });
  const stockage = local({ "a/moi": reussi() });
  assert.deepEqual(await creerSynchro("3", { fetcher: serveur.fetcher, stockage })(), { ok: false, ajoutes: 0 });
  assert.deepEqual(Object.keys(lireProgression(stockage)), ["a/moi"]);
  assert.equal(serveur.envois.length, 0);
});

test("panne : la progression locale reste, et repart à la synchronisation suivante", async () => {
  const serveur = fauxServeur({}, { pannes: ["POST"] });
  const stockage = local({ "a/1": reussi() });
  const synchroniser = creerSynchro("3", { fetcher: serveur.fetcher, stockage });
  assert.equal((await synchroniser()).ok, false);
  assert.ok(lireProgression(stockage)["a/1"]);
  serveur.pannes.length = 0;
  assert.equal((await synchroniser()).ok, true);
  assert.ok(serveur.base["a/1"]);
});

test("plus de 500 exos : plusieurs envois", async () => {
  const serveur = fauxServeur();
  const tout = Object.fromEntries(Array.from({ length: 1201 }, (_, i) => [`a/${i}`, reussi()]));
  await creerSynchro("3", { fetcher: serveur.fetcher, stockage: local(tout) })();
  assert.deepEqual(serveur.envois.map((e) => Object.keys(e.progression).length), [500, 500, 201]);
});

test("réussite pendant une synchronisation : envoyée au passage suivant, sans passages parallèles", async () => {
  const serveur = fauxServeur();
  const stockage = local({ "a/1": reussi() });
  const synchroniser = creerSynchro("3", { fetcher: serveur.fetcher, stockage });
  const premier = synchroniser();
  marquerReussi("a/2", stockage);
  const second = synchroniser();
  assert.equal(premier, second);
  await premier;
  assert.deepEqual(Object.keys(serveur.base).sort(), ["a/1", "a/2"]);
});
