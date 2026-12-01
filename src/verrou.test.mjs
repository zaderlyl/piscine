import test from "node:test";
import assert from "node:assert/strict";
import { estLocal } from "./verrou.js";

test("estLocal : seulement son propre ordinateur", () => {
  for (const hote of ["localhost", "127.0.0.1", "0.0.0.0", "[::1]", "[::]"]) assert.equal(estLocal(hote), true, hote);
  for (const hote of ["web-mmi2.iutbeziers.fr", "localhost.exemple.fr", "127.0.0.1.exemple.fr", "192.168.1.10", ""]) {
    assert.equal(estLocal(hote), false, hote);
  }
});
