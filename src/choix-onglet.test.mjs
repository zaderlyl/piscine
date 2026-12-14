import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { groupeDepuisAncre, groupeVoisin } from "./choix-onglet.js";

const GROUPES = ["profil", "reglages", "donnees", "securite"];

test("l'ancre de l'adresse choisit le groupe", () => {
  assert.equal(groupeDepuisAncre("#securite", GROUPES), "securite");
  assert.equal(groupeDepuisAncre("donnees", GROUPES), "donnees");
});

test("une ancre absente ou inconnue ouvre le groupe par défaut", () => {
  assert.equal(groupeDepuisAncre("", GROUPES), "profil");
  assert.equal(groupeDepuisAncre("#nimporte", GROUPES), "profil");
  assert.equal(groupeDepuisAncre(undefined, GROUPES), "profil");
  assert.equal(groupeDepuisAncre("#nimporte", GROUPES, "reglages"), "reglages");
});

test("les flèches font le tour des groupes", () => {
  assert.equal(groupeVoisin("ArrowRight", "profil", GROUPES), "reglages");
  assert.equal(groupeVoisin("ArrowRight", "securite", GROUPES), "profil");
  assert.equal(groupeVoisin("ArrowLeft", "profil", GROUPES), "securite");
  assert.equal(groupeVoisin("ArrowLeft", "donnees", GROUPES), "reglages");
});

test("Début et Fin vont aux extrémités", () => {
  assert.equal(groupeVoisin("Home", "donnees", GROUPES), "profil");
  assert.equal(groupeVoisin("End", "donnees", GROUPES), "securite");
});

test("une autre touche, ou un groupe inconnu, ne change rien", () => {
  assert.equal(groupeVoisin("Enter", "profil", GROUPES), null);
  assert.equal(groupeVoisin("ArrowRight", "inconnu", GROUPES), null);
});

test("chaque onglet de la page Compte a son groupe, et inversement", () => {
  const html = readFileSync(new URL("./compte.html", import.meta.url), "utf8");
  const onglets = [...html.matchAll(/data-groupe="([^"]+)"/g)].map((m) => m[1]);
  const groupes = [...html.matchAll(/id="groupe-([^"]+)" class="groupe-compte"/g)].map((m) => m[1]);
  const attendus = ["profil", "badges", "reglages", "donnees", "securite"];
  assert.deepEqual(onglets, attendus);
  assert.deepEqual(groupes, attendus);
});

test("chaque onglet du panneau admin a son groupe, et inversement", () => {
  const html = readFileSync(new URL("./admin.html", import.meta.url), "utf8");
  const onglets = [...html.matchAll(/data-groupe="([^"]+)"/g)].map((m) => m[1]);
  const groupes = [...html.matchAll(/id="groupe-([^"]+)" class="groupe-compte"/g)].map((m) => m[1]);
  assert.deepEqual(onglets, ["session", "seance", "comptes", "exos"]);
  assert.deepEqual(groupes, onglets);
});

test("le panneau admin laisse la page décider de montrer sa barre d'onglets", () => {
  const html = readFileSync(new URL("./admin.html", import.meta.url), "utf8");
  const js = readFileSync(new URL("./onglets-compte.js", import.meta.url), "utf8");
  assert.match(html, /data-barre-geree-par-la-page/);
  assert.match(js, /barreGereeParLaPage/);
});
