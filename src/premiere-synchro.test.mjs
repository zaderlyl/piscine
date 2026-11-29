import test from "node:test";
import assert from "node:assert/strict";
import { attendrePremiereSynchro, signalerPremiereSynchro } from "./premiere-synchro.js";

// L'ordre des tests compte : le signal ne se donne qu'une fois par page.
test("sans signal, l'attente s'arrête au délai maximum", async () => {
  const debut = Date.now();
  await attendrePremiereSynchro(50);
  assert.ok(Date.now() - debut >= 45);
});

test("le signal met fin à l'attente, même donné avant qu'on attende", async () => {
  const attente = attendrePremiereSynchro(60000);
  signalerPremiereSynchro();
  await attente;
  await attendrePremiereSynchro(60000);
});
