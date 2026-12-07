// Onglets de la page Compte : un seul groupe de cartes affiché à la fois.
// Le groupe est gardé dans l'adresse (#profil, #reglages, #donnees, #securite) : un rechargement ou un lien
// direct retombe sur le bon onglet. Sans JavaScript, la barre reste cachée et tout est visible.
import { groupeDepuisAncre, groupeVoisin } from "./choix-onglet.js";

const barre = document.getElementById("onglets-compte");
const onglets = [...barre.querySelectorAll("[data-groupe]")];
const groupes = onglets.map((onglet) => onglet.dataset.groupe);

function afficher(nom) {
  for (const onglet of onglets) {
    const actif = onglet.dataset.groupe === nom;
    onglet.setAttribute("aria-selected", String(actif));
    onglet.tabIndex = actif ? 0 : -1;
    document.getElementById(`groupe-${onglet.dataset.groupe}`).hidden = !actif;
  }
}

// replaceState : changer d'onglet ne remplit pas l'historique du bouton « Précédent »
function choisir(nom, { focus = false } = {}) {
  afficher(nom);
  history.replaceState(null, "", `#${nom}`);
  if (focus) document.getElementById(`onglet-${nom}`).focus();
}

barre.addEventListener("click", (evenement) => {
  const onglet = evenement.target.closest("[data-groupe]");
  if (onglet) choisir(onglet.dataset.groupe);
});

barre.addEventListener("keydown", (evenement) => {
  const courant = evenement.target.closest("[data-groupe]")?.dataset.groupe;
  const voisin = groupeVoisin(evenement.key, courant, groupes);
  if (!voisin) return;
  evenement.preventDefault();
  choisir(voisin, { focus: true });
});

// Un lien vers un autre onglet, ou « Précédent » après un changement d'ancre à la main
window.addEventListener("hashchange", () => afficher(groupeDepuisAncre(location.hash, groupes)));

// Le panneau admin décide lui-même quand montrer la barre (pas avant d'avoir vérifié l'accès)
if (!("barreGereeParLaPage" in barre.dataset)) barre.hidden = false;
afficher(groupeDepuisAncre(location.hash, groupes));
