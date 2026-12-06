// Bandeau « Hors ligne » : prévient l'élève quand le navigateur perd le réseau, et dit ce qui marche
// encore ou non. Il disparaît tout seul au retour du réseau. Chargé par les pages qui ont un compte
// (compte.js et compte-exos.js). À ne pas confondre avec hors-ligne.js, qui réagit à un module
// qui ne se charge pas sur la page d'un exo.
import { creerIllustration } from "./illustration.js";

let bandeau;

function creerBandeau() {
  const boite = document.createElement("div");
  boite.id = "bandeau-hors-ligne";
  boite.setAttribute("role", "status");

  const image = creerIllustration();
  image.classList.add("petite");

  const texte = document.createElement("div");
  const titre = document.createElement("strong");
  titre.textContent = "Tu es hors ligne";
  const nonMarche = document.createElement("p");
  nonMarche.textContent =
    "Ne marchent plus : ouvrir une autre page ou un autre exo, l'éditeur et l'aperçu s'ils n'étaient pas déjà chargés, " +
    "l'envoi de ta progression au serveur.";
  const marche = document.createElement("p");
  marche.textContent = "Marche encore : ce qui est déjà affiché. Ta progression est gardée dans ce navigateur.";
  texte.append(titre, nonMarche, marche);

  boite.append(image, texte);
  return boite;
}

// Le bandeau est construit d'avance, réseau en marche : sa petite image est alors déjà téléchargée
// quand la coupure arrive (hors ligne, elle ne pourrait plus se charger).
bandeau = creerBandeau();

export function afficherBandeau(horsLigne) {
  if (horsLigne) {
    if (!bandeau.isConnected) document.body.append(bandeau);
  } else if (bandeau.isConnected) {
    bandeau.remove();
    bandeau = creerBandeau(); // à la prochaine coupure, une autre illustration
  }
}

window.addEventListener("offline", () => afficherBandeau(true));
window.addEventListener("online", () => afficherBandeau(false));
if (navigator.onLine === false) afficherBandeau(true);
