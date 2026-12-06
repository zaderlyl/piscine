// Accueil connecté : la carte « Reprendre où tu en étais » (l'exo courant et la progression du module).
// La progression est lue pour le compte connecté (la page n'a peut-être pas encore son identifiant) :
// d'abord ce que le navigateur garde, puis ce que le serveur connaît (lecture seule, rien n'est écrit).
import { lireProgressionServeur } from "./compte-api.js";
import { cleLocale } from "./espace-compte.js";
import { MODULES, chargerTitre, groupe, lireNonValides, nomGroupe } from "./parcours-commun.js";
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

// Une carte par module : numéro, nom, ressources, progression et état
function afficherModules(liste, progression, courant) {
  const conteneur = document.getElementById("liste-modules");
  conteneur.replaceChildren(
    ...MODULES.map((module, i) => {
      const exos = module.dossier ? liste.filter((id) => id.split("/")[0] === module.dossier) : [];
      const faits = exos.filter((id) => progression[id]?.reussi).length;
      const enCours = module.dossier !== undefined && courant.split("/")[0] === module.dossier;
      const termine = exos.length > 0 && faits === exos.length;
      const etat = enCours ? "en-cours" : termine ? "termine" : "a-venir";

      const carte = document.createElement("li");
      carte.className = `carte-module etat-${etat}`;
      const ajouter = (balise, classe, texte) => {
        const element = document.createElement(balise);
        element.className = classe;
        element.textContent = texte;
        carte.append(element);
        return element;
      };
      ajouter("span", "numero-module", String(i + 1).padStart(2, "0"));
      ajouter("span", "etat-module", { "en-cours": "En cours", termine: "Terminé", "a-venir": "À venir" }[etat]);
      ajouter("h4", "nom-module-carte", module.nom);
      ajouter("p", "ressources-module", module.ressources);
      const barre = document.createElement("div");
      barre.className = "barre-module";
      barre.setAttribute("aria-hidden", "true");
      const rempli = document.createElement("span");
      rempli.style.width = `${exos.length ? (faits / exos.length) * 100 : 0}%`;
      barre.append(rempli);
      carte.append(barre);
      ajouter("p", "compte-module-carte", faits ? `${faits} / ${exos.length} exos` : "Pas commencé");
      return carte;
    }),
  );
  document.getElementById("modules-accueil").hidden = false;
}

// Trois chiffres : exos validés du module en cours, prochain exo après celui en cours, exos refusés par le correcteur
async function afficherChiffres(liste, progression, nonValides, courant) {
  const dossier = courant.split("/")[0];
  const nomModule = MODULES.find((module) => module.dossier === dossier)?.nom ?? nomGroupe(groupe(courant));
  const exosModule = liste.filter((id) => id.split("/")[0] === dossier);
  const total = exosModule.length;
  const faits = exosModule.filter((id) => progression[id]?.reussi).length;
  const ecrire = (tuile, chiffre, detail) => {
    const element = document.getElementById(tuile);
    element.querySelector(".chiffre").textContent = chiffre;
    element.querySelector(".chiffre-detail").textContent = detail;
    return element;
  };

  const valides = ecrire("tuile-valides", `${faits} / ${total}`, `${Math.round((faits / total) * 100)} % du module ${nomModule}`);
  valides.querySelector(".barre-module span").style.width = `${(faits / total) * 100}%`;

  const suivant = liste.slice(liste.indexOf(courant) + 1).find((id) => !progression[id]?.reussi && !nonValides.includes(id));
  if (suivant) {
    const titre = await chargerTitre(suivant, "exos");
    ecrire("tuile-prochain", `Exo ${suivant.split("/").at(-1)}`, `${nomGroupe(groupe(suivant))}${titre ? ` · ${titre}` : ""}`);
  } else {
    ecrire("tuile-prochain", "—", "Rien après l'exo en cours");
  }

  const aRefaire = exosModule.filter((id) => nonValides.includes(id) && !progression[id]?.reussi).length;
  const tuileARefaire = ecrire("tuile-a-refaire", String(aRefaire), aRefaire ? "Exos non validés par le correcteur" : "Rien à refaire");
  // Les exos non validés se refont depuis la page Practice
  tuileARefaire.querySelector(".lien-tuile").hidden = !aRefaire;

  document.getElementById("chiffres-accueil").hidden = false;
}

async function remplir(carte, liste, progression, nonValides) {
  const courant = exoParDefaut(liste, progression, nonValides);
  const cle = groupe(courant);
  // Le compte est celui du module entier (HTML : vanilla et projet), comme la grille des modules
  const dossier = courant.split("/")[0];
  const nomModule = MODULES.find((module) => module.dossier === dossier)?.nom ?? nomGroupe(cle);
  const exosDuGroupe = liste.filter((id) => id.split("/")[0] === dossier);
  const faits = exosDuGroupe.filter((id) => progression[id]?.reussi).length;
  const titre = await chargerTitre(courant, "exos");
  afficherModules(liste, progression, courant);
  await afficherChiffres(liste, progression, nonValides, courant);

  carte.querySelector(".reprise-titre").textContent =
    `${nomGroupe(cle)} · Exo ${courant.split("/").at(-1)}${titre ? ` — ${titre}` : ""}`;
  carte.querySelector(".reprise-compte").textContent = `${faits} / ${exosDuGroupe.length} exos du module ${nomModule}`;
  carte.querySelector(".barre-module span").style.width = `${(faits / exosDuGroupe.length) * 100}%`;
  carte.querySelector("a").href = `src/index.html?${new URLSearchParams({ exo: courant })}`;

  carte.hidden = false;
  document.getElementById("continuer-simple").hidden = true;
}
