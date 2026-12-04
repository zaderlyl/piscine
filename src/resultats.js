// Carte « Console · Tests » : écrit les résultats ligne par ligne.
// Une ligne « ❌ message » devient un échec (croix rouge), « ✅ message » une réussite ; le reste est du texte brut.
export function afficherResultats(conteneur, texte, { rappel = false } = {}) {
  const lignes = texte.split("\n").map((ligne) => {
    const element = document.createElement("div");
    element.className = "ligne-resultat";
    const marque = ligne.startsWith("❌ ") ? "echec" : ligne.startsWith("✅ ") ? "ok" : null;
    if (marque) {
      element.classList.add(`test-${marque}`);
      const symbole = document.createElement("span");
      symbole.className = "marque-test";
      symbole.textContent = marque === "echec" ? "✕" : "✓";
      element.append(symbole, ligne.slice(2));
    } else {
      element.textContent = ligne;
    }
    return element;
  });
  if (rappel) {
    const note = document.createElement("div");
    note.className = "ligne-resultat rappel-tests";
    note.textContent = "Les tests repassent à chaque frappe.";
    lignes.push(note);
  }
  conteneur.replaceChildren(...lignes);
}
