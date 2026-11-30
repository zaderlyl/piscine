// Affiche un message clair quand un module ne peut pas être chargé : une bibliothèque
// de son CDN (CodeMirror, marked, Emmet…), par exemple sans internet, ou un fichier
// du site introuvable. La page ne sait pas distinguer les deux : le message couvre les deux.
// Script classique, chargé AVANT les modules : si un module échoue, les modules
// suivants ne s'exécutent pas et la page resterait blanche sans explication.

function afficherMessageReseau() {
  if (document.getElementById("message-reseau")) return;

  const boite = document.createElement("div");
  boite.id = "message-reseau";
  boite.setAttribute("role", "alert");

  const texte = document.createElement("p");
  texte.textContent =
    "Une partie de la plateforme n'a pas pu être chargée. Vérifie ta connexion internet, " +
    "puis recharge la page. Si ça continue, préviens la personne qui gère la plateforme.";

  const bouton = document.createElement("button");
  bouton.type = "button";
  bouton.textContent = "Recharger la page";
  bouton.addEventListener("click", () => location.reload());

  boite.append(texte, bouton);
  document.body.prepend(boite);
}

// Un module qui ne se charge pas déclenche « error » sur sa balise <script>.
// L'événement ne remonte pas : on l'écoute en phase de capture.
window.addEventListener(
  "error",
  (e) => {
    if (e.target instanceof HTMLScriptElement) afficherMessageReseau();
  },
  true,
);
