// Synchronise la progression du compte entre le navigateur et le serveur. Rien n'est jamais
// retiré : le navigateur reçoit ce que le serveur connaît, et lui envoie ce qui lui manque.
// Après un échec, rien n'est perdu : l'envoi est refait à la synchronisation suivante.
import { lireProgression, fusionnerProgression } from "./progression.js";
import { lireProgressionServeur, envoyerProgression } from "./compte-api.js";

const EXOS_MAX_PAR_ENVOI = 500; // limite de l'API
const FORMAT_ID_EXO = /^[a-z0-9_-]+(\/[a-z0-9_-]+)+$/i; // ex. html/vanilla/04

// Un passage complet. Renvoie { ok, ajoutes } : « ajoutes » compte les réussites reçues du serveur.
async function synchroniserUneFois(compte, { fetcher, stockage }) {
  const serveur = await lireProgressionServeur(fetcher);
  // La session est peut-être celle d'un autre compte (autre onglet) : on ne mélange rien.
  if (!serveur.ok || String(serveur.utilisateur) !== String(compte)) return { ok: false, ajoutes: 0 };

  const ajoutes = fusionnerProgression(
    { version: 1, progression: serveur.progression },
    stockage,
  ).nbNouveauxExos;

  const manquants = Object.entries(lireProgression(stockage)).filter(
    ([exo, info]) => info?.reussi && FORMAT_ID_EXO.test(exo) && !Object.hasOwn(serveur.progression, exo),
  );
  for (let i = 0; i < manquants.length; i += EXOS_MAX_PAR_ENVOI) {
    const lot = Object.fromEntries(manquants.slice(i, i + EXOS_MAX_PAR_ENVOI));
    const envoi = await envoyerProgression(Number(compte), lot, fetcher);
    if (!envoi.ok) return { ok: false, ajoutes };
  }
  return { ok: true, ajoutes };
}

// Renvoie la fonction « synchroniser » du compte. Appelée pendant un passage, elle n'en lance pas
// un deuxième en parallèle : un nouveau passage est fait juste après.
export function creerSynchro(compte, options = {}) {
  let enCours = null;
  let aRefaire = false;

  async function passages() {
    let ajoutes = 0;
    let resultat;
    do {
      aRefaire = false;
      try {
        resultat = await synchroniserUneFois(compte, options);
      } catch (erreur) {
        // par exemple : stockage du navigateur plein
        console.warn("Synchronisation impossible :", erreur.message);
        resultat = { ok: false, ajoutes: 0 };
      }
      ajoutes += resultat.ajoutes;
    } while (aRefaire);
    enCours = null;
    return { ok: resultat.ok, ajoutes };
  }

  return function synchroniser() {
    if (enCours) aRefaire = true;
    else enCours = passages();
    return enCours;
  };
}
