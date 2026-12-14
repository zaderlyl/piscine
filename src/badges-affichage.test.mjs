import test from "node:test";
import assert from "node:assert/strict";
import { regrouperBadges, compterBadges, nomModule } from "./badges.js";

const badge = (id, famille, module = null, obtenu = false) => ({ id, famille, module, obtenu });

test("la progression est rangée par module, après les badges généraux", () => {
  const groupes = regrouperBadges([
    badge("orteil", "debuts"),
    badge("bouee-html", "progression", "html"),
    badge("bouee-js", "progression", "js"),
    badge("ocean", "progression"),
    badge("secret-1", "secret"),
  ]);
  assert.deepEqual(
    groupes.map((g) => g.titre),
    ["Premiers pas", "Progression", "Progression HTML", "Progression JavaScript", "Secrets"],
  );
});

test("un module inconnu garde son nom", () => {
  assert.equal(nomModule("rust"), "rust");
});

test("le compte des badges s'accorde", () => {
  assert.equal(compterBadges([badge("a", "debuts", null, true), badge("b", "debuts")]), "1 badge obtenu sur 2");
  assert.equal(compterBadges([badge("a", "debuts", null, true), badge("b", "debuts", null, true)]), "2 badges obtenus sur 2");
});
