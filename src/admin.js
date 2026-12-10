// Panneau admin (admin.html) : ouvrir et fermer la session de cours, afficher son code, voir qui
// est entré et les échanges PTP en cours, et en annuler un. Les comptes sont dans admin-comptes.js.
// C'est le serveur qui réserve ces actions à l'admin (api/seance.php) : cette page ne protège rien.
import { quiEstConnecte, seDeconnecter, appelerSeance } from "./compte-api.js";
import { definirCompteCourant } from "./espace-compte.js";
import { libelleClasse } from "./classes.js";
import { brancherComptes } from "./admin-comptes.js";
import { brancherExos } from "./admin-exos.js";
import { afficherPastilleSession } from "./pastille-session.js";
import { construireCsv, nomFichier } from "./feuille-appel.js";
import { libelleProgression, pourcentage } from "./suivi-eleves.js";
import { elevesBloques, correcteursPossibles, phraseConfirmation } from "./echange-force.js";
import { estPersonnel, estAdmin, libelleRole } from "./roles.js";

const DELAI = 5000; // la page se remet à jour : nombre d'entrés, session changée depuis un autre onglet
const ACCUEIL = "../index.html";
const message = document.getElementById("message");
const confirmation = document.getElementById("confirmer-fermeture");
const btnFermer = document.getElementById("btn-fermer");

let compte = null;
let seanceAffichee = null; // la session dont les élèves sont à l'écran, pour la feuille d'appel
let minuteur = null;
let file = Promise.resolve(); // les appels se suivent : une vieille réponse n'écrase pas la nouvelle
let aConfirmer = null; // l'échange dont l'annulation attend une confirmation
let echangesAffiches = []; // gardés pour redessiner la liste au clic
let entresAffiches = []; // idem, pour le choix d'un correcteur
let choixEleve = null; // l'élève bloqué dont on choisit le correcteur
let choixCorrecteur = null; // le correcteur choisi, avant la confirmation
const signatures = {}; // une liste n'est redessinée que si elle change : un clic n'est pas perdu

const ETATS_ECHANGE = {
  recherche: "recherche d'un correcteur",
  verification: "attend la réponse du correcteur",
  confirme: "le correcteur se déplace",
  en_cours: "correction en cours",
};

const heureDe = (instant) => new Date(instant).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

function afficherMessage(texte = "") {
  message.textContent = texte;
  message.hidden = texte === "";
}

function afficherEtat(etat) {
  document.getElementById("chargement").hidden = true;
  for (const id of ["refus", "sans-session", "session-ouverte"]) document.getElementById(id).hidden = id !== etat;
  // L'onglet « En séance » n'a rien à montrer tant qu'aucune session n'est ouverte
  document.getElementById("seance-vide").hidden = etat !== "sans-session";
  document.getElementById("seance-contenu").hidden = etat !== "session-ouverte";
  document.getElementById("onglets-compte").hidden = etat === "refus";
  document.getElementById("autres-seances").hidden = etat === "refus";
  // Menu, barre du haut et en-tête : seulement quand l'admin est vérifié
  document.body.classList.toggle("app-connectee", etat !== "refus");
  document.getElementById("comptes").hidden = etat === "refus";
}

function refuser(texte) {
  clearTimeout(minuteur);
  compte = null;
  comptes.vider(); // aucune donnée d'élève ne reste à l'écran
  afficherMessage();
  document.getElementById("refus-texte").textContent = texte;
  afficherEtat("refus");
}

// Les réponses qui font quitter le panneau. Renvoie true dans ces cas.
function surRefus(resultat) {
  if (resultat.deconnecte) refuser("Tu n'es plus connecté.");
  else if (resultat.autreCompte) location.reload();
  else if (resultat.interdit) refuser("Cette page est réservée à l'admin.");
  else return false;
  return true;
}

const comptes = brancherComptes({ moi: () => compte, surRefus });
brancherExos();

// Le bouton « Fermer la session » et sa confirmation prennent la place l'un de l'autre
function demanderConfirmation(demandee) {
  confirmation.hidden = !demandee;
  btnFermer.hidden = demandee;
}

// textContent : un nom ne peut jamais être interprété comme du HTML
function el(balise, texte = "", classe = "") {
  const element = document.createElement(balise);
  element.textContent = texte;
  if (classe) element.className = classe;
  return element;
}

function bouton(texte, classe, action) {
  const element = el("button", texte, classe);
  element.type = "button";
  element.addEventListener("click", () => action(element));
  return element;
}

function dessinerListe(id, idVide, donnees, dessiner) {
  const signature = JSON.stringify(donnees);
  if (signatures[id] === signature) return;
  signatures[id] = signature;
  document.getElementById(idVide).hidden = donnees.elements.length > 0;
  document.getElementById(id).replaceChildren(...donnees.elements.map(dessiner));
}

function ligneEchange(echange) {
  const ligne = el("li");
  ligne.append(
    el("strong", echange.eleve ?? "Compte supprimé"),
    el("span", echange.correcteur ? ` corrigé par ${echange.correcteur}` : ""),
    el("p", `${echange.exo} · ${ETATS_ECHANGE[echange.etat] ?? echange.etat} · depuis ${heureDe(echange.depuis)}`, "aide"),
  );
  const redessiner = (id) => {
    aConfirmer = id;
    afficherEchanges(echangesAffiches);
  };
  if (aConfirmer !== echange.id) {
    ligne.append(bouton("Annuler l'échange", "secondaire", () => redessiner(echange.id)));
    return ligne;
  }
  ligne.append(
    el("p", "Annuler cet échange ? L'exo ne sera pas validé : l'élève devra relancer la recherche."),
    bouton("Oui, annuler l'échange", "bouton", async (clique) => {
      clique.disabled = true;
      await envoyer("annuler_echange", { echange: echange.id });
      redessiner(null);
    }),
    bouton("Garder l'échange", "secondaire", () => redessiner(null)),
  );
  return ligne;
}

// Les élèves bloqués faute d'échange : le prof choisit leur correcteur, puis confirme
function ligneBloque(eleve) {
  const ligne = el("li");
  ligne.append(
    el("strong", `${eleve.prenom} ${eleve.nom}`),
    el("p", `${eleve.bloque} · ${eleve.present ? "sur les exos" : "pas sur les exos"}`, "aide"),
  );
  const redessiner = (choisiEleve, choisiCorrecteur) => {
    choixEleve = choisiEleve;
    choixCorrecteur = choisiCorrecteur;
    afficherBloques(entresAffiches);
  };
  if (choixEleve !== eleve.id) {
    const choisir = bouton("Choisir un correcteur", "secondaire", () => redessiner(eleve.id, null));
    choisir.disabled = !eleve.present;
    ligne.append(choisir);
    return ligne;
  }
  const candidats = correcteursPossibles(entresAffiches, eleve);
  const choisi = candidats.find((c) => c.id === choixCorrecteur);
  if (choisi) {
    ligne.append(
      el("p", phraseConfirmation(eleve, choisi)),
      bouton("Oui, lancer l'échange", "bouton", async (clique) => {
        clique.disabled = true;
        await envoyer("lancer_echange", { eleve: eleve.id, correcteur: choisi.id });
        redessiner(null, null);
      }),
      bouton("Changer de correcteur", "secondaire", () => redessiner(eleve.id, null)),
    );
    return ligne;
  }
  ligne.append(
    el(
      "p",
      candidats.length > 0
        ? "Choisis le correcteur :"
        : "Aucun correcteur disponible : il faut un autre élève libre, avec la page des exos ouverte.",
    ),
  );
  for (const candidat of candidats) {
    ligne.append(bouton(`${candidat.prenom} ${candidat.nom}`, "secondaire", () => redessiner(eleve.id, candidat.id)));
  }
  ligne.append(bouton("Annuler", "secondaire", () => redessiner(null, null)));
  return ligne;
}

function afficherBloques(entres) {
  entresAffiches = entres;
  const bloques = elevesBloques(entres);
  // L'élève n'est plus bloqué (il a relancé lui-même, ou il est parti) : le choix tombe
  if (!bloques.some((e) => e.id === choixEleve)) {
    choixEleve = null;
    choixCorrecteur = null;
  }
  const choisis = choixEleve === null ? [] : correcteursPossibles(entres, bloques.find((e) => e.id === choixEleve)).map((c) => c.id);
  dessinerListe("liste-bloques", "aucun-bloque", { elements: bloques, choixEleve, choixCorrecteur, choisis }, ligneBloque);
}

function afficherEchanges(echanges) {
  echangesAffiches = echanges;
  dessinerListe("liste-echanges", "aucun-echange", { elements: echanges, aConfirmer }, ligneEchange);
}

// Le nombre d'exos réussis (enregistrés sur le serveur) sur le total, avec une barre si le total est connu
let totalExos = null;
function blocProgression(reussis) {
  const bloc = el("div", "", "progression-eleve");
  bloc.append(el("span", libelleProgression(reussis, totalExos)));
  const pct = pourcentage(reussis, totalExos);
  if (pct !== null) {
    const barre = document.createElement("progress");
    barre.max = 100;
    barre.value = pct;
    barre.setAttribute("aria-label", `${pct} % des exos réussis`);
    bloc.append(barre);
  }
  return bloc;
}

function ligneEntre(compteEntre) {
  const eleve = compteEntre.role === "eleve";
  const ligne = el("li");
  ligne.append(el("strong", `${compteEntre.prenom} ${compteEntre.nom}`));
  const details = [
    compteEntre.classe ? libelleClasse(compteEntre.classe) : eleve ? "sans classe" : "prof",
    // seuls les élèves donnent signe de vie, depuis la page des exos
    eleve ? (compteEntre.present ? "sur les exos" : "pas sur les exos") : null,
  ];
  ligne.append(
    el("p", details.filter(Boolean).join(" · "), "aide"),
    el("p", compteEntre.dernier_exo ? `Dernier exo réussi : ${compteEntre.dernier_exo}` : "Aucun exo réussi", "aide"),
  );
  if (eleve) ligne.append(blocProgression(compteEntre.reussis));
  return ligne;
}

// Une session d'un autre prof : en lecture seule, sans code ni liste d'élèves
function ligneAutre(autre) {
  const ligne = el("li");
  ligne.append(
    el("strong", autre.prof ?? "Compte supprimé"),
    el(
      "p",
      [
        autre.salle ? `Salle ${autre.salle}` : "Sans salle",
        `ouverte à ${heureDe(autre.ouverte_le)}`,
        `${autre.participants} entré${autre.participants > 1 ? "s" : ""}`,
      ].join(" · "),
      "aide",
    ),
  );
  return ligne;
}

// La pastille de la barre et le code de l'en-tête restent visibles quel que soit l'onglet
function afficherEtatDansLEntete(seance) {
  afficherPastilleSession(Boolean(seance), seance?.salle ?? null);
  const code = document.getElementById("admin-code");
  code.textContent = seance ? `Code ${seance.code}` : "";
  code.hidden = !seance;
}

function afficherEntres(seance) {
  dessinerListe("liste-entres", "aucun-entre", { elements: seance.entres ?? [] }, ligneEntre);
}

// Le total d'exos : lu une fois dans exos/index.json (petit fichier) ; les élèves déjà affichés sont redessinés
fetch("../exos/index.json")
  .then((reponse) => (reponse.ok ? reponse.json() : []))
  .then((ids) => {
    totalExos = Array.isArray(ids) && ids.length > 0 ? ids.length : null;
    if (seanceAffichee) afficherEntres(seanceAffichee);
  })
  .catch(() => {});

function afficherSeance(seance, autres = []) {
  seanceAffichee = seance;
  afficherEtatDansLEntete(seance);
  dessinerListe("liste-autres", "aucune-autre", { elements: autres }, ligneAutre);
  if (!seance) {
    demanderConfirmation(false);
    afficherEtat("sans-session");
    return;
  }
  document.getElementById("seance-code").textContent = seance.code;
  // « salle » : absente tant que api/seance.php n'est pas à jour sur le serveur
  document.getElementById("seance-infos").textContent =
    `${seance.salle ? `Salle ${seance.salle} · ` : ""}Ouverte à ${heureDe(seance.ouverte_le)} · Entrés avec le code : ${seance.participants}`;
  // « ?? [] » : tant que api/seance.php n'est pas à jour sur le serveur
  if (!(seance.echanges ?? []).some((e) => e.id === aConfirmer)) aConfirmer = null;
  afficherBloques(seance.entres ?? []);
  afficherEchanges(seance.echanges ?? []);
  afficherEntres(seance);
  document.getElementById("btn-appel").disabled = !(seance.entres ?? []).some((e) => e.role === "eleve");
  afficherEtat("session-ouverte");
}

function envoyer(action, extra = {}) {
  file = file.then(async () => {
    if (!compte) return;
    clearTimeout(minuteur);
    const resultat = await appelerSeance(compte.id, action, extra);
    if (!compte) return;
    if (resultat.ok) {
      afficherMessage();
      afficherSeance(resultat.seance, resultat.autres);
    } else if (surRefus(resultat)) {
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

// La salle saisie part avec l'ouverture ; le serveur la nettoie et en garde 20 caractères
const champSalle = document.getElementById("champ-salle");
const btnOuvrir = document.getElementById("btn-ouvrir");
btnOuvrir.addEventListener("click", async () => {
  btnOuvrir.disabled = true;
  await envoyer("ouvrir", { salle: champSalle.value });
  champSalle.value = "";
  btnOuvrir.disabled = false;
});
surClic("btn-confirmer-fermeture", "fermer");
// La feuille d'appel est fabriquée dans le navigateur, à partir de ce que le panneau affiche
document.getElementById("btn-appel").addEventListener("click", () => {
  if (!seanceAffichee) return;
  const fichier = new Blob([construireCsv(seanceAffichee.entres ?? [])], { type: "text/csv;charset=utf-8" });
  const lien = document.createElement("a");
  lien.href = URL.createObjectURL(fichier);
  lien.download = nomFichier(new Date(), seanceAffichee.salle);
  lien.click();
  URL.revokeObjectURL(lien.href);
});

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
else if (!estPersonnel(utilisateur)) refuser("Cette page est réservée aux profs.");
else {
  compte = utilisateur;
  definirCompteCourant(utilisateur.id);
  // textContent : un nom ne peut jamais être interprété comme du HTML
  const initiale = utilisateur.prenom.charAt(0).toUpperCase();
  document.getElementById("admin-initiale").textContent = initiale;
  document.getElementById("menu-profil").textContent = initiale;
  document.getElementById("admin-nom").textContent = `${utilisateur.prenom} ${utilisateur.nom}`;
  // Le titre et le sous-titre suivent le rôle ; seul l'admin a l'onglet Comptes
  document.getElementById("titre-barre").textContent = libelleRole(utilisateur);
  document.getElementById("admin-role").textContent = `Panneau ${libelleRole(utilisateur).toLowerCase()}`;
  document.getElementById("onglet-comptes").hidden = !estAdmin(utilisateur);
  document.getElementById("onglet-exos").hidden = !estAdmin(utilisateur);
  window.dispatchEvent(new Event("onglets-modifies"));
  envoyer("etat");
}
