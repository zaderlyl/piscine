// Le travail fait sans compte (avant le compte obligatoire, ou pendant une panne), qu'un élève
// peut reprendre sur son compte. Sur un poste partagé, il peut être à quelqu'un d'autre : on
// demande toujours, et rien n'est envoyé sans un « Oui ».
// Les clés sont nommées explicitement : sur l'accueil, le compte vient juste de changer.
import { cleLocale } from "./espace-compte.js";

const PROGRESSION = "piscine-progression";
const BROUILLON = "piscine-brouillon:";
const EMMET = "piscine-emmet";
// Brouillon sans compte mis de côté quand le compte en avait déjà un pour le même exo
const BROUILLON_ARCHIVE = "piscine-brouillon-sans-compte:";
const REFUS = "piscine-reprise-refusee";

function lireJson(stockage, cle, defaut) {
  try {
    return JSON.parse(stockage.getItem(cle)) ?? defaut;
  } catch {
    return defaut;
  }
}

// Ce que contient la réserve « sans compte »
function lireReserve(stockage) {
  const progression = Object.entries(lireJson(stockage, PROGRESSION, {}));
  const brouillons = [];
  for (let i = 0; i < stockage.length; i++) {
    const cle = stockage.key(i);
    // les clés des comptes commencent par « piscine-compte: » : elles ne sont pas concernées
    if (cle?.startsWith(BROUILLON)) brouillons.push(cle.slice(BROUILLON.length));
  }
  return {
    reussis: Object.fromEntries(progression.filter(([, info]) => info?.reussi)),
    brouillons: brouillons.sort(),
  };
}

// Change dès que la réserve contient autre chose : un refus ne vaut que pour ce qui a été proposé
function signature({ reussis, brouillons }) {
  return JSON.stringify([Object.keys(reussis).sort(), brouillons]);
}

// Ce qu'il faut proposer à ce compte : { nbReussis, nbBrouillons }, ou null s'il n'y a rien à
// demander (réserve vide, ou déjà refusée par ce compte).
export function repriseAProposer(compte, stockage = localStorage) {
  try {
    const reserve = lireReserve(stockage);
    const nbReussis = Object.keys(reserve.reussis).length;
    const nbBrouillons = reserve.brouillons.length;
    if (!nbReussis && !nbBrouillons) return null;
    if (stockage.getItem(cleLocale(REFUS, compte)) === signature(reserve)) return null;
    return { nbReussis, nbBrouillons };
  } catch {
    return null; // stockage bloqué : rien à reprendre
  }
}

export function refuserReprise(compte, stockage = localStorage) {
  try {
    stockage.setItem(cleLocale(REFUS, compte), signature(lireReserve(stockage)));
  } catch {
    // la question sera simplement reposée
  }
}

// « Oui, c'est à moi » : tout passe sur le compte, qui garde ce qu'il avait déjà, puis la
// réserve est vidée pour ne pas être proposée au suivant. La réserve n'est vidée qu'une fois
// tout écrit : si le stockage refuse une écriture, l'erreur remonte et rien n'est perdu.
export function reprendre(compte, stockage = localStorage) {
  const reserve = lireReserve(stockage);
  const aLui = (nom) => cleLocale(nom, compte);

  const progression = { ...reserve.reussis, ...lireJson(stockage, aLui(PROGRESSION), {}) };
  stockage.setItem(aLui(PROGRESSION), JSON.stringify(progression));

  for (const exo of reserve.brouillons) {
    const nom = stockage.getItem(aLui(BROUILLON + exo)) === null ? BROUILLON : BROUILLON_ARCHIVE;
    stockage.setItem(aLui(nom + exo), stockage.getItem(BROUILLON + exo));
  }

  const emmet = [...lireJson(stockage, aLui(EMMET), []), ...lireJson(stockage, EMMET, [])];
  if (emmet.length) stockage.setItem(aLui(EMMET), JSON.stringify([...new Set(emmet)]));

  for (const cle of [PROGRESSION, EMMET, ...reserve.brouillons.map((exo) => BROUILLON + exo)]) {
    stockage.removeItem(cle);
  }
}
