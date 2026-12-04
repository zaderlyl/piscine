// Accueil connecté : la carte « Reprendre où tu en étais » (l'exo courant et la progression du module).
// La progression est lue pour le compte connecté (la page n'a peut-être pas encore son identifiant) :
// d'abord ce que le navigateur garde, puis ce que le serveur connaît (lecture seule, rien n'est écrit).
import { lireProgressionServeur } from "./compte-api.js";
import { cleLocale } from "./espace-compte.js";
import { chargerTitre, groupe, lireNonValides, nomGroupe } from "./parcours-commun.js";
import { chargerListeExos, exoParDefaut } from "./progression.js";

function lireProgressionLocale(compte) {
  try {
    const donnees = JSON.parse(localStorage.getItem(cleLocale("piscine-progression", compte)));
    return donnees && typeof donnees === "object" ? donnees : {};
  } catch {
    return {};
  }
}

// La carte se remplit d'abord avec les données du navigateur, puis se corrige avec celles du serveur
export async function afficherReprise(utilisateur) {
  const carte = document.getElementById("reprise-exo");
  const liste = await chargerListeExos();
  if (!liste.length) return; // l'ancien bouton « Continuer » reste affiché

  const local = lireProgressionLocale(utilisateur.id);
  const nonValides = lireNonValides(utilisateur.id);
  await remplir(carte, liste, local, nonValides);

  const serveur = await lireProgressionServeur();
  if (serveur.ok && String(serveur.utilisateur) === String(utilisateur.id)) {
    await remplir(carte, liste, { ...local, ...serveur.progression }, nonValides);
  }
}

async function remplir(carte, liste, progression, nonValides) {
  const courant = exoParDefaut(liste, progression, nonValides);
  const cle = groupe(courant);
  const exosDuGroupe = liste.filter((id) => groupe(id) === cle);
  const faits = exosDuGroupe.filter((id) => progression[id]?.reussi).length;
  const titre = await chargerTitre(courant, "exos");

  carte.querySelector(".reprise-titre").textContent =
    `${nomGroupe(cle)} · Exo ${courant.split("/").at(-1)}${titre ? ` — ${titre}` : ""}`;
  carte.querySelector(".reprise-compte").textContent = `${faits} / ${exosDuGroupe.length} exos du module ${nomGroupe(cle)}`;
  carte.querySelector(".barre-module span").style.width = `${(faits / exosDuGroupe.length) * 100}%`;
  carte.querySelector("a").href = `src/index.html?${new URLSearchParams({ exo: courant })}`;

  carte.hidden = false;
  document.getElementById("continuer-simple").hidden = true;
}
