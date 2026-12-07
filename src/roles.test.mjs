import test from "node:test";
import assert from "node:assert/strict";
import { estPersonnel, estAdmin, libelleRole } from "./roles.js";

test("prof et admin sont du personnel, pas l'élève ni un compte absent", () => {
  assert.equal(estPersonnel({ role: "prof" }), true);
  assert.equal(estPersonnel({ role: "admin" }), true);
  assert.equal(estPersonnel({ role: "eleve" }), false);
  assert.equal(estPersonnel(null), false);
  assert.equal(estPersonnel(undefined), false);
});

test("seul l'admin est admin", () => {
  assert.equal(estAdmin({ role: "admin" }), true);
  assert.equal(estAdmin({ role: "prof" }), false);
  assert.equal(estAdmin({ role: "eleve" }), false);
});

test("le libellé du rôle", () => {
  assert.equal(libelleRole({ role: "admin" }), "Admin");
  assert.equal(libelleRole({ role: "prof" }), "Prof");
});
