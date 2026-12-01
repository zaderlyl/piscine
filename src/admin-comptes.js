// Panneau admin : la liste des comptes et la suppression d'un compte avec toutes ses données.
// Le serveur vérifie tout, dont le mot de passe redemandé à chaque suppression (api/comptes.php).
import { appelerComptes } from "./compte-api.js";
import { libelleClasse } from "./classes.js";

const btnVoir = document.getElementById("btn-comptes");
const liste = document.getElementById("liste-comptes");
const retour = document.getElementById("comptes-retour");

// textContent : un nom ou un e-mail ne peut jamais être interprété comme du HTML
function el(balise, texte = "", classe = "") {
  const element = document.createElement(balise);
  element.textContent = texte;
  if (classe) element.className = classe;
  return element;
}

function bouton(texte, classe, action) {
  const element = el("button", texte, classe);
  element.type = "button";
  element.addEventListener("click", action);
  return element;
}

const ROLES = { eleve: "sans classe", prof: "prof", admin: "admin" };

// moi() : le compte admin de la page. surRefus(resultat) : traite « plus connecté », « autre
// compte » et « pas admin », et renvoie true dans ces cas. Renvoie { vider }.
export function brancherComptes({ moi, surRefus }) {
  let ouverte = null; // la confirmation affichée : une seule à la fois

  function dire(texte = "") {
    retour.textContent = texte;
  }

  function vider() {
    liste.replaceChildren();
    liste.hidden = true;
    ouverte = null;
    dire();
    btnVoir.textContent = "Voir les comptes";
    btnVoir.setAttribute("aria-expanded", "false");
  }

  function afficher(comptes) {
    ouverte = null;
    liste.replaceChildren(...comptes.map(ligne));
    liste.hidden = false;
    btnVoir.textContent = `Masquer les comptes (${comptes.length})`;
    btnVoir.setAttribute("aria-expanded", "true");
  }

  async function demander(action, extra) {
    const admin = moi();
    return admin ? appelerComptes(admin.id, action, extra) : null;
  }

  async function charger() {
    const resultat = await demander("liste");
    if (!resultat || surRefus(resultat)) return;
    if (resultat.ok) afficher(resultat.comptes);
    else dire(resultat.erreur);
  }

  function confirmation(compte, element) {
    const formulaire = el("form");
    formulaire.method = "post";
    formulaire.noValidate = true;
    const champ = el("input");
    champ.type = "password";
    champ.name = "mot_de_passe";
    champ.autocomplete = "current-password";
    const etiquette = el("label", "Ton mot de passe admin");
    etiquette.append(champ);
    const erreur = el("p", "", "erreur-champ");
    erreur.setAttribute("role", "alert");
    const envoyer = el("button", "Supprimer définitivement");
    envoyer.type = "submit";
    const fermer = () => {
      formulaire.remove();
      element.querySelector("button").hidden = false;
      ouverte = null;
    };
    formulaire.append(
      el("p", `Supprimer ${compte.prenom} ${compte.nom} et toutes ses données ? C'est définitif.`),
      etiquette,
      erreur,
      envoyer,
      bouton("Garder le compte", "secondaire", fermer),
    );
    formulaire.addEventListener("submit", async (evenement) => {
      evenement.preventDefault();
      if (envoyer.disabled) return;
      envoyer.disabled = true;
      erreur.textContent = "";
      const resultat = await demander("supprimer", { compte: compte.id, mot_de_passe: champ.value });
      champ.value = "";
      envoyer.disabled = false;
      if (!resultat || surRefus(resultat)) return;
      if (resultat.ok) {
        afficher(resultat.comptes);
        dire(`Le compte de ${compte.prenom} ${compte.nom} est supprimé.`);
      } else if (resultat.disparu) {
        dire(resultat.erreur);
        charger();
      } else {
        erreur.textContent = resultat.erreur;
      }
    });
    return { formulaire, champ, fermer };
  }

  function ligne(compte) {
    const element = el("li");
    const classe = compte.classe ? libelleClasse(compte.classe) : ROLES[compte.role];
    element.append(el("strong", `${compte.prenom} ${compte.nom}`), el("p", `${classe} · ${compte.email}`, "aide"));
    if (compte.id === moi()?.id) {
      element.append(el("p", "C'est ton compte.", "aide"));
      return element;
    }
    const supprimer = bouton("Supprimer", "secondaire", () => {
      ouverte?.fermer();
      dire();
      ouverte = confirmation(compte, element);
      supprimer.hidden = true;
      element.append(ouverte.formulaire);
      ouverte.champ.focus();
    });
    element.append(supprimer);
    return element;
  }

  btnVoir.addEventListener("click", async () => {
    if (!liste.hidden) {
      vider();
      return;
    }
    dire();
    btnVoir.disabled = true;
    await charger();
    btnVoir.disabled = false;
  });

  return { vider };
}
