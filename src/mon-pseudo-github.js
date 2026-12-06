// Section « Pseudo GitHub » de la page Compte : un champ facultatif, saisi à la main, non vérifié
// (voir api/github.php). Il ne sert jamais à se connecter.
// Tout le texte venu du serveur passe par textContent.
import { lirePseudoGithub, enregistrerPseudoGithub } from "./compte-api.js";
import { verifierPseudo } from "./pseudo-github.js";

// utilisateur : le compte connecté. quandDeconnecte() : la session n'existe plus.
export function monterPseudoGithub({ utilisateur, quandDeconnecte }) {
  const section = document.getElementById("section-github");
  // Seuls les élèves sont invités dans le dépôt commun
  section.hidden = utilisateur.role !== "eleve";
  if (section.hidden) return;

  const formulaire = document.getElementById("form-github");
  const champ = formulaire.elements.pseudo;
  const enregistrer = formulaire.querySelector("button[type=submit]");
  const retirer = document.getElementById("btn-github-retirer");
  const reessayer = document.getElementById("btn-github-reessayer");
  const erreur = formulaire.querySelector(".erreur-champ");
  const message = document.getElementById("msg-github");
  let minuteur = null;

  function annoncer(texte) {
    message.textContent = texte;
    message.hidden = texte === "";
  }

  function montrerErreur(texte) {
    erreur.textContent = texte ?? "";
    erreur.hidden = !texte;
    champ.setAttribute("aria-invalid", texte ? "true" : "false");
  }

  function occupe(oui) {
    champ.disabled = oui;
    enregistrer.disabled = oui;
    retirer.disabled = oui;
  }

  // Le pseudo enregistré sur le serveur : le champ le montre, « Retirer » n'existe que s'il y en a un
  function afficherPseudo(pseudo) {
    champ.value = pseudo ?? "";
    retirer.hidden = !pseudo;
  }

  // Renvoie true si la réponse a été traitée ici (la page n'a plus rien à faire)
  function traiterEchec(resultat) {
    if (resultat.autreCompte) {
      location.reload();
      return true;
    }
    if (resultat.deconnecte) {
      quandDeconnecte();
      return true;
    }
    return false;
  }

  async function charger() {
    occupe(true);
    reessayer.hidden = true;
    annoncer("");
    const resultat = await lirePseudoGithub(utilisateur.id);
    if (resultat.ok) {
      afficherPseudo(resultat.pseudo);
      occupe(false);
      return;
    }
    if (traiterEchec(resultat)) return;
    // Un champ vide laisserait croire qu'il n'y a pas de pseudo : on ne l'ouvre pas
    annoncer("Impossible de charger ton pseudo GitHub pour le moment.");
    reessayer.hidden = false;
  }

  async function envoyer(pseudo, texteReussi) {
    occupe(true);
    montrerErreur("");
    annoncer("");
    const resultat = await enregistrerPseudoGithub(utilisateur.id, pseudo);
    occupe(false);
    if (resultat.ok) {
      afficherPseudo(resultat.pseudo);
      annoncer(texteReussi(resultat.pseudo));
      clearTimeout(minuteur);
      minuteur = setTimeout(() => annoncer(""), 4000);
      return;
    }
    if (traiterEchec(resultat)) return;
    if (resultat.erreurs?.pseudo) montrerErreur(resultat.erreurs.pseudo);
    else annoncer(resultat.erreur);
  }

  formulaire.addEventListener("submit", (evenement) => {
    evenement.preventDefault();
    if (enregistrer.disabled) return;
    const { pseudo, erreur: refus } = verifierPseudo(champ.value);
    montrerErreur(refus);
    if (refus) {
      champ.focus();
      return;
    }
    envoyer(pseudo, (p) => (p ? "Pseudo enregistré." : "Pseudo retiré."));
  });
  retirer.addEventListener("click", () => envoyer("", () => "Pseudo retiré."));
  reessayer.addEventListener("click", charger);

  charger();
}
