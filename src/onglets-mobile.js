// Petit écran : un seul panneau visible à la fois (énoncé, code ou résultat).
// Le CSS lit l'attribut data-panneau du <body> ; sur grand écran, la barre d'onglets est cachée.
const boutons = document.querySelectorAll("#onglets-mobile button");

function choisir(panneau, manuel = false) {
  document.body.dataset.panneau = panneau;
  if (manuel) document.body.dataset.choixManuel = "oui";
  for (const bouton of boutons) {
    bouton.setAttribute("aria-pressed", String(bouton.dataset.panneau === panneau));
  }
}

for (const bouton of boutons) {
  bouton.addEventListener("click", () => choisir(bouton.dataset.panneau, true));
}

// Exo Git : l'énoncé est dans le panneau du milieu, la colonne de gauche ne garde que Précédent / Suivant.
// Tant que l'élève n'a pas choisi, on ouvre donc « Code » (dès que le script de la page a masqué l'énoncé).
const enonce = document.getElementById("enonce");

function ouvrirParDefaut() {
  if (document.body.dataset.choixManuel) return;
  choisir(enonce.classList.contains("cache") ? "code" : "enonce");
}

new MutationObserver(ouvrirParDefaut).observe(enonce, { attributes: true, attributeFilter: ["class"] });
ouvrirParDefaut();
