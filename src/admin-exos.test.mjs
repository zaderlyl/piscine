import test from "node:test";
import assert from "node:assert/strict";
import { grouperExos } from "./admin-exos.js";

test("les exos sont groupés par ressource, dans l'ordre de index.json", () => {
  const groupes = grouperExos(["html/vanilla/00", "html/vanilla/01", "html/projet/01", "js/vanilla/00"]);
  assert.deepEqual(
    groupes.map((g) => [g.nom, g.exos.map((e) => e.numero)]),
    [["html/vanilla", ["00", "01"]], ["html/projet", ["01"]], ["js/vanilla", ["00"]]],
  );
  assert.equal(groupes[0].exos[1].id, "html/vanilla/01");
});

test("une liste vide ne donne aucun groupe", () => {
  assert.deepEqual(grouperExos([]), []);
});
