import { estReussi } from "./progression.js";

// Nom affiché d'une ressource : en majuscules, sauf ces noms qui prennent leurs accents (« ecriture » -> « Écriture »)
const NOMS_RESSOURCES = { ecriture: "Écriture", schema: "Schéma", requetes: "Requêtes" };
export const nomRessource = (ressource) => NOMS_RESSOURCES[ressource] ?? ressource.toUpperCase();

// Formate l'identifiant pour l'affichage (README §2 : la ressource vanilla est masquée)
// Exemple : "html/vanilla/04" -> "HTML 04", "php/vanilla/00" -> "PHP 00", "js/alpine/03" -> "JS ALPINE 03"
export function formaterNomExo(identifiant) {
  if (!identifiant || typeof identifiant !== "string") return "";
  const parties = identifiant.split("/");
  if (parties.length >= 3) {
    const module = parties[0].toUpperCase();
    const ressource = parties[1] === "vanilla" ? "" : " " + nomRessource(parties[1]);
    const numero = parties[2];
    return `${module}${ressource} ${numero}`;
  }
  return identifiant;
}

// Module seul, pour le fil d'Ariane : "html/vanilla/04" -> "HTML", "js/alpine/03" -> "JS ALPINE"
export function formaterModuleExo(identifiant) {
  if (!identifiant || typeof identifiant !== "string") return "";
  const [module, ressource] = identifiant.split("/");
  return module.toUpperCase() + (ressource && ressource !== "vanilla" ? " " + nomRessource(ressource) : "");
}

// Détermine l'état d'un exercice dans le parcours :
// - valide : l'exercice a été réussi
// - courant : l'exercice actuellement affiché
// - accessible : disponible pour être tenté (immédiatement après le dernier réussi)
// - verrouille : pas encore débloqué dans le fil linéaire
// - non-valide : « Pas bon » après un échange ; définitif, mais la suite est débloquée
export function determinerEtatExo({
  id, exoCourant, listeExos = [], progression = {}, nonValides = [], estAuteur = false,
}) {
  if (nonValides.includes(id)) return { etat: "non-valide", etiquette: "Non validé", accessible: true };
  const reussi = Boolean(progression[id]?.reussi);
  const estLeCourant = id === exoCourant;

  // En mode auteur, tout le catalogue est accessible pour inspection
  if (estAuteur) {
    if (estLeCourant) return { etat: "courant", etiquette: "En cours", accessible: true };
    if (reussi) return { etat: "valide", etiquette: "Validé", accessible: true };
    return { etat: "accessible", etiquette: "Disponible", accessible: true };
  }

  // Trouver le premier exercice ni validé ni « non validé » dans la liste ordonnée
  const premierNonReussiIndex = listeExos.findIndex(
    (exoId) => !progression[exoId]?.reussi && !nonValides.includes(exoId),
  );
  const indexCourant = listeExos.indexOf(id);

  // Un exercice est accessible s'il est déjà réussi ou s'il s'agit du tout premier non réussi
  const accessible = reussi || indexCourant === premierNonReussiIndex || (premierNonReussiIndex === -1 && indexCourant !== -1);

  if (estLeCourant) {
    return { etat: "courant", etiquette: "En cours", accessible: true };
  }
  if (reussi) {
    return { etat: "valide", etiquette: "Validé", accessible: true };
  }
  if (accessible) {
    return { etat: "accessible", etiquette: "Disponible", accessible: true };
  }
  return { etat: "verrouille", etiquette: "Verrouillé", accessible: false };
}

// Construit le sélecteur / menu déroulant des exercices
export function creerMenuNavigation({
  conteneur,
  exoCourant,
  listeExos = [],
  lireProgressionFn = () => ({}),
  lireEchecsFn = () => ({ nonValides: [], entraines: [] }),
  entrainement = false, // l'exo courant est ouvert depuis « Entraînement »
  estAuteur = false,
  chargerTitreFn = null, // id -> promesse du titre de l'exo ; sans elle, pas d'info-bulle
  surChangerExo,
}) {
  if (!conteneur) return null;

  // Les titres sont chargés au premier survol d'une entrée, puis gardés
  const titres = new Map();

  conteneur.innerHTML = "";
  conteneur.classList.add("barre-navigation-exos");

  const groupeMenu = document.createElement("div");
  groupeMenu.className = "groupe-menu-exos";

  const declencheur = document.createElement("button");
  declencheur.type = "button";
  declencheur.className = "declencheur-menu-exos";
  declencheur.setAttribute("aria-haspopup", "true");
  declencheur.setAttribute("aria-expanded", "false");

  const texteDeclencheur = document.createElement("span");
  texteDeclencheur.className = "texte-declencheur";
  texteDeclencheur.textContent = formaterModuleExo(exoCourant);

  const chevron = document.createElement("span");
  chevron.className = "chevron-menu";

  declencheur.append(texteDeclencheur, chevron);

  const panneau = document.createElement("div");
  panneau.className = "panneau-menu-exos cache";

  const enTete = document.createElement("div");
  enTete.className = "en-tete-menu-exos";
  enTete.textContent = "Parcours d'exercices";
  panneau.append(enTete);

  const listeEl = document.createElement("ul");
  listeEl.className = "liste-menu-exos";
  panneau.append(listeEl);

  // « Entraînement » : les exos « non validés », à refaire si l'élève le veut
  const enTeteEntrainement = document.createElement("div");
  enTeteEntrainement.className = "en-tete-menu-exos";
  enTeteEntrainement.textContent = "Entraînement (facultatif)";
  const listeEntrainement = document.createElement("ul");
  listeEntrainement.className = "liste-menu-exos liste-entrainement";
  // en haut du menu : sous les dizaines d'exos du parcours, personne ne la verrait
  panneau.prepend(enTeteEntrainement, listeEntrainement);

  function naviguerVers(id, enEntrainement = false) {
    if (typeof surChangerExo === "function") {
      surChangerExo(id);
      return;
    }
    const params = new URLSearchParams(location.search);
    params.set("exo", id);
    if (enEntrainement) params.set("entrainement", "oui");
    else params.delete("entrainement");
    location.search = params.toString();
  }

  function fermerMenu() {
    panneau.classList.add("cache");
    declencheur.setAttribute("aria-expanded", "false");
    declencheur.classList.remove("ouvert");
  }

  function ouvrirMenu() {
    mettreAJour();
    panneau.classList.remove("cache");
    declencheur.setAttribute("aria-expanded", "true");
    declencheur.classList.add("ouvert");
  }

  declencheur.addEventListener("click", (e) => {
    e.stopPropagation();
    if (panneau.classList.contains("cache")) {
      ouvrirMenu();
    } else {
      fermerMenu();
    }
  });

  document.addEventListener("click", (e) => {
    if (!groupeMenu.contains(e.target)) {
      fermerMenu();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !panneau.classList.contains("cache")) {
      fermerMenu();
      declencheur.focus();
    }
  });

  // actif : c'est la page ouverte ; ouvrir : null si l'exo est verrouillé
  function ligne(id, { classe, etiquette, actif, ouvrir }) {
    const li = document.createElement("li");
    li.className = "item-menu-exo";

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `btn-choix-exo ${actif ? "actif" : ""}`;
    btn.disabled = !ouvrir;

    const nom = document.createElement("span");
    nom.className = "nom-exo";
    nom.textContent = formaterNomExo(id);

    const badge = document.createElement("span");
    badge.className = `badge-etat-exo ${classe}`;
    badge.textContent = etiquette;

    btn.append(nom, badge);

    if (ouvrir && !actif) {
      btn.addEventListener("click", () => {
        fermerMenu();
        ouvrir();
      });
    }

    // Info-bulle avec le titre de l'exo : sur l'élément <li>, car un bouton grisé ne reçoit pas la souris
    if (chargerTitreFn) {
      const afficherTitre = async () => {
        if (!titres.has(id)) titres.set(id, chargerTitreFn(id));
        li.title = (await titres.get(id)) || "";
      };
      if (titres.has(id)) afficherTitre();
      li.addEventListener("mouseenter", afficherTitre, { once: true });
      li.addEventListener("focusin", afficherTitre, { once: true });
    }

    li.append(btn);
    return li;
  }

  function mettreAJour() {
    const progression = lireProgressionFn();
    const { nonValides, entraines } = lireEchecsFn();
    texteDeclencheur.textContent = formaterModuleExo(exoCourant) + (entrainement ? " · Entraînement" : "");
    listeEl.innerHTML = "";

    for (const id of listeExos) {
      const { etat, etiquette, accessible } = determinerEtatExo({
        id,
        exoCourant: entrainement ? null : exoCourant,
        listeExos,
        progression,
        nonValides,
        estAuteur,
      });
      listeEl.append(ligne(id, {
        classe: `etat-${etat}`,
        etiquette,
        actif: !entrainement && id === exoCourant,
        ouvrir: accessible ? () => naviguerVers(id) : null,
      }));
    }

    const aRefaire = listeExos.filter((id) => nonValides.includes(id));
    enTeteEntrainement.classList.toggle("cache", !aRefaire.length);
    listeEntrainement.classList.toggle("cache", !aRefaire.length);
    listeEntrainement.innerHTML = "";
    for (const id of aRefaire) {
      const reussi = entraines.includes(id);
      listeEntrainement.append(ligne(id, {
        classe: reussi ? "etat-valide" : "etat-accessible",
        etiquette: reussi ? "Réussi" : "À refaire",
        actif: entrainement && id === exoCourant,
        ouvrir: () => naviguerVers(id, true),
      }));
    }
  }

  groupeMenu.append(declencheur, panneau);
  conteneur.append(groupeMenu);

  mettreAJour();

  return {
    mettreAJour,
    fermerMenu,
  };
}
