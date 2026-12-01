// Panneau admin (admin.html) : ouvrir et fermer la session de cours, et afficher son code.
// C'est le serveur qui réserve ces actions à l'admin (api/seance.php) : cette page ne protège rien.
import { quiEstConnecte, seDeconnecter, appelerSeance } from "./compte-api.js";
import { definirCompteCourant } from "./espace-compte.js";

const DELAI = 5000; // la page se remet à jour : nombre d'entrés, session changée depuis un autre onglet
const ACCUEIL = "../index.html";
const message = document.getElementById("message");
const confirmation = document.getElementById("confirmer-fermeture");
const btnFermer = document.getElementById("btn-fermer");

let compte = null;
let minuteur = null;
let file = Promise.resolve(); // les appels se suivent : une vieille réponse n'écrase pas la nouvelle

function afficherMessage(texte = "") {
  message.textContent = texte;
  message.hidden = texte === "";
}

function afficherEtat(etat) {
  document.getElementById("chargement").hidden = true;
  for (const id of ["refus", "sans-session", "session-ouverte"]) document.getElementById(id).hidden = id !== etat;
  document.getElementById("pied").hidden = etat === "refus";
}

function refuser(texte) {
  clearTimeout(minuteur);
  compte = null;
  afficherMessage();
  document.getElementById("refus-texte").textContent = texte;
  afficherEtat("refus");
}

// Le bouton « Fermer la session » et sa confirmation prennent la place l'un de l'autre
function demanderConfirmation(demandee) {
  confirmation.hidden = !demandee;
  btnFermer.hidden = demandee;
}

function afficherSeance(seance) {
  if (!seance) {
    demanderConfirmation(false);
    afficherEtat("sans-session");
    return;
  }
  const heure = new Date(seance.ouverte_le).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  document.getElementById("seance-code").textContent = seance.code;
  document.getElementById("seance-infos").textContent =
    `Ouverte à ${heure} · Entrés avec le code : ${seance.participants}`;
  afficherEtat("session-ouverte");
}

function envoyer(action) {
  file = file.then(async () => {
    if (!compte) return;
    clearTimeout(minuteur);
    const resultat = await appelerSeance(compte.id, action);
    if (!compte) return;
    if (resultat.ok) {
      afficherMessage();
      afficherSeance(resultat.seance);
    } else if (resultat.deconnecte) {
      refuser("Tu n'es plus connecté.");
      return;
    } else if (resultat.autreCompte) {
      location.reload();
      return;
    } else if (resultat.interdit) {
      refuser("Cette page est réservée à l'admin.");
      return;
    } else {
      // Panne : on garde l'écran, avec le message, et on réessaie
      document.getElementById("chargement").hidden = true;
      afficherMessage(resultat.erreur);
    }
    minuteur = setTimeout(() => envoyer("etat"), DELAI);
  });
  return file;
}

// Le bouton reste bloqué pendant l'envoi
function surClic(id, action) {
  const bouton = document.getElementById(id);
  bouton.addEventListener("click", async () => {
    bouton.disabled = true;
    await envoyer(action);
    demanderConfirmation(false);
    bouton.disabled = false;
  });
}

surClic("btn-ouvrir", "ouvrir");
surClic("btn-confirmer-fermeture", "fermer");
btnFermer.addEventListener("click", () => demanderConfirmation(true));
document.getElementById("btn-annuler-fermeture").addEventListener("click", () => demanderConfirmation(false));

document.getElementById("btn-deconnexion").addEventListener("click", async () => {
  const resultat = await seDeconnecter();
  if (resultat.ok) {
    definirCompteCourant(null);
    location.assign(ACCUEIL);
  } else {
    afficherMessage(resultat.erreur);
  }
});

const { disponible, utilisateur } = await quiEstConnecte();
if (!disponible) refuser("Les comptes ne répondent pas. Recharge la page dans un instant.");
else if (!utilisateur) refuser("Connecte-toi d'abord sur l'accueil.");
else if (utilisateur.role !== "admin") refuser("Cette page est réservée à l'admin.");
else {
  compte = utilisateur;
  definirCompteCourant(utilisateur.id);
  envoyer("etat");
}
