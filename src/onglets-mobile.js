// Petit écran : un seul panneau visible à la fois (énoncé, code ou résultat).
// Le CSS lit l'attribut data-panneau du <body> ; sur grand écran, la barre d'onglets est cachée.
const boutons = document.querySelectorAll("#onglets-mobile button");

function choisir(panneau) {
  document.body.dataset.panneau = panneau;
  for (const bouton of boutons) {
    bouton.setAttribute("aria-pressed", String(bouton.dataset.panneau === panneau));
  }
}

for (const bouton of boutons) {
  bouton.addEventListener("click", () => choisir(bouton.dataset.panneau));
}

choisir("enonce");
