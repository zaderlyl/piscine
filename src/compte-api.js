// Appels à l'API des comptes (voir docs/serveur-et-comptes.md), sans rien afficher.
// Aucune de ces fonctions ne lève d'erreur : elles renvoient toujours un résultat lisible.

// Calculée depuis ce fichier : la même adresse quelle que soit la page qui l'importe.
const BASE_API = new URL("../api/", import.meta.url).href;
const MESSAGE_INDISPONIBLE = "Les comptes ne sont pas disponibles ici.";
const FORMAT_ID_EXO = /^[a-z0-9_-]+(\/[a-z0-9_-]+)+$/i; // ex. html/vanilla/04

// Renvoie { statut, donnees }, ou null si aucune API ne répond : pas de réseau, ou un serveur
// sans PHP (python -m http.server renvoie le code du script au lieu de l'exécuter).
async function appelerApi(script, { methode = "GET", corps } = {}, fetcher = fetch) {
  try {
    const options = { method: methode, cache: "no-store", credentials: "same-origin" };
    if (corps !== undefined) {
      options.headers = { "Content-Type": "application/json" };
      options.body = JSON.stringify(corps);
    }
    const reponse = await fetcher(BASE_API + script, options);
    const donnees = await reponse.json();
    if (!donnees || typeof donnees !== "object") return null;
    return { statut: reponse.status, donnees };
  } catch {
    return null;
  }
}

function echec(reponse) {
  return {
    ok: false,
    erreur: reponse?.donnees.erreur ?? MESSAGE_INDISPONIBLE,
    erreurs: reponse?.donnees.erreurs ?? {},
  };
}

// { disponible, utilisateur } : utilisateur vaut null si personne n'est connecté.
// « disponible » est faux sans API, ou si le serveur est en panne.
export async function quiEstConnecte(fetcher) {
  const reponse = await appelerApi("moi.php", {}, fetcher);
  if (reponse?.statut === 200 && reponse.donnees.utilisateur) {
    return { disponible: true, utilisateur: reponse.donnees.utilisateur };
  }
  return { disponible: reponse?.statut === 401, utilisateur: null };
}

// { ok: true, utilisateur } ou { ok: false, erreur, erreurs: { champ: message } }
export async function seConnecter(email, motDePasse, fetcher) {
  const reponse = await appelerApi(
    "connexion.php",
    { methode: "POST", corps: { email, mot_de_passe: motDePasse } },
    fetcher,
  );
  if (reponse?.statut === 200 && reponse.donnees.utilisateur) {
    return { ok: true, utilisateur: reponse.donnees.utilisateur };
  }
  return echec(reponse);
}

// Crée le compte puis connecte l'élève. champs : { email, prenom, nom, classe, mot_de_passe, code }
// En cas d'échec, « compteCree » dit si le compte existe malgré tout (seule la connexion a échoué).
// Quand le compte est créé, « codeRecuperation » est à montrer à l'élève : il n'est donné qu'ici.
export async function creerCompte(champs, fetcher) {
  const reponse = await appelerApi("inscription.php", { methode: "POST", corps: champs }, fetcher);
  if (reponse?.statut !== 201) {
    return { ...echec(reponse), compteCree: false };
  }
  const connexion = await seConnecter(champs.email, champs.mot_de_passe, fetcher);
  return { ...connexion, compteCree: true, codeRecuperation: reponse.donnees.code_recuperation };
}

// Mot de passe oublié : { ok: true, utilisateur, codeRecuperation } (le nouveau code) ou un échec
export async function recupererCompte(email, code, motDePasse, fetcher) {
  const reponse = await appelerApi(
    "recuperation.php",
    { methode: "POST", corps: { email, code, mot_de_passe: motDePasse } },
    fetcher,
  );
  const { utilisateur, code_recuperation: codeRecuperation } = reponse?.donnees ?? {};
  if (reponse?.statut === 200 && utilisateur && codeRecuperation) {
    return { ok: true, utilisateur, codeRecuperation };
  }
  return echec(reponse);
}

// Un nouveau code pour le compte connecté : { ok: true, codeRecuperation } ou un échec, avec
// « deconnecte » quand la session n'existe plus.
export async function demanderNouveauCode(motDePasse, fetcher) {
  const reponse = await appelerApi(
    "nouveau-code.php",
    { methode: "POST", corps: { mot_de_passe: motDePasse } },
    fetcher,
  );
  const codeRecuperation = reponse?.donnees.code_recuperation;
  if (reponse?.statut === 200 && codeRecuperation) return { ok: true, codeRecuperation };
  return { ...echec(reponse), deconnecte: reponse?.statut === 401 };
}

// Choisit ou change la classe du compte « utilisateur » : { ok: true, utilisateur } ou un échec, avec
// « deconnecte » quand la session n'existe plus, « autreCompte » si elle est passée à un autre.
export async function changerClasse(utilisateur, classe, fetcher) {
  const reponse = await appelerApi("classe.php", { methode: "POST", corps: { utilisateur, classe } }, fetcher);
  if (reponse?.statut === 200 && reponse.donnees.utilisateur) {
    return { ok: true, utilisateur: reponse.donnees.utilisateur };
  }
  return { ...echec(reponse), deconnecte: reponse?.statut === 401, autreCompte: reponse?.statut === 409 };
}

// Modifie le prénom, le nom et l'e-mail du compte « utilisateur » : { ok: true, utilisateur } ou un échec.
// Le mot de passe n'est nécessaire que si l'e-mail change. Mêmes « deconnecte » et « autreCompte »
// que changerClasse.
export async function modifierProfil(utilisateur, { prenom, nom, email, mot_de_passe }, fetcher) {
  const reponse = await appelerApi(
    "profil.php",
    { methode: "POST", corps: { utilisateur, prenom, nom, email, mot_de_passe } },
    fetcher,
  );
  if (reponse?.statut === 200 && reponse.donnees.utilisateur) {
    return { ok: true, utilisateur: reponse.donnees.utilisateur };
  }
  return { ...echec(reponse), deconnecte: reponse?.statut === 401, autreCompte: reponse?.statut === 409 && !reponse.donnees.erreurs };
}

// Change le mot de passe du compte « utilisateur » : { ok: true } ou un échec, avec les mêmes
// « deconnecte » et « autreCompte » que changerClasse.
export async function changerMotDePasse(utilisateur, ancienMotDePasse, nouveauMotDePasse, fetcher) {
  const reponse = await appelerApi(
    "mot-de-passe.php",
    {
      methode: "POST",
      corps: {
        utilisateur,
        ancien_mot_de_passe: ancienMotDePasse,
        nouveau_mot_de_passe: nouveauMotDePasse,
      },
    },
    fetcher,
  );
  if (reponse?.statut === 200 && reponse.donnees.ok === true) return { ok: true };
  return { ...echec(reponse), deconnecte: reponse?.statut === 401, autreCompte: reponse?.statut === 409 };
}

// Supprime le compte « utilisateur » et ses données : { ok: true } ou un échec, avec les mêmes
// « deconnecte » et « autreCompte » que changerClasse.
export async function supprimerMonCompte(utilisateur, motDePasse, confirmation, fetcher) {
  const reponse = await appelerApi(
    "supprimer-compte.php",
    { methode: "POST", corps: { utilisateur, mot_de_passe: motDePasse, confirmation } },
    fetcher,
  );
  if (reponse?.statut === 200 && reponse.donnees.ok === true) return { ok: true };
  return { ...echec(reponse), deconnecte: reponse?.statut === 401, autreCompte: reponse?.statut === 409 };
}

export async function seDeconnecter(fetcher) {
  const reponse = await appelerApi("deconnexion.php", { methode: "POST" }, fetcher);
  return reponse?.statut === 200 ? { ok: true } : echec(reponse);
}

function resultatProgression(reponse) {
  const { utilisateur, progression } = reponse?.donnees ?? {};
  if (reponse?.statut !== 200 || !utilisateur || !progression || typeof progression !== "object") {
    return echec(reponse);
  }
  return { ok: true, utilisateur, progression };
}

// { ok: true, utilisateur: identifiant, progression } : la progression enregistrée sur le serveur
export async function lireProgressionServeur(fetcher) {
  return resultatProgression(await appelerApi("progression.php", {}, fetcher));
}

// Ajoute des réussites au compte « utilisateur ». Le serveur refuse si la session est à un autre.
export async function envoyerProgression(utilisateur, progression, fetcher) {
  return resultatProgression(
    await appelerApi("progression.php", { methode: "POST", corps: { utilisateur, progression } }, fetcher),
  );
}

// La session de cours (voir api/seance.php). action : etat, rejoindre ({ code }), ouvrir ou fermer.
// { ok: true, acces, ouverte, salle, seance } ou un échec (salle : celle de la session, ou null), avec « deconnecte », « autreCompte »
// ou « interdit » (action réservée à l'admin).
export async function appelerSeance(utilisateur, action, extra = {}, fetcher = fetch) {
  const reponse = await appelerApi(
    "seance.php",
    { methode: "POST", corps: { utilisateur, action, ...extra } },
    fetcher,
  );
  const { acces, ouverte, salle, seance, autres } = reponse?.donnees ?? {};
  // « salle » et « autres » : absents tant que api/seance.php n'est pas à jour sur le serveur
  // (« autres » : les sessions des autres profs, seulement donné à un admin)
  if (reponse?.statut === 200 && typeof acces === "boolean") {
    return {
      ok: true,
      acces,
      ouverte,
      salle: typeof salle === "string" ? salle : null,
      seance,
      autres: Array.isArray(autres) ? autres : [],
    };
  }
  return {
    ...echec(reponse),
    deconnecte: reponse?.statut === 401,
    autreCompte: reponse?.statut === 409,
    interdit: reponse?.statut === 403,
  };
}

// Les comptes du panneau admin (voir api/comptes.php). action : liste, ou supprimer
// ({ compte, mot_de_passe }). { ok: true, comptes } ou un échec, avec « deconnecte »,
// « autreCompte », « interdit » (pas admin) ou « disparu » (compte déjà supprimé).
export async function appelerComptes(utilisateur, action, extra = {}, fetcher = fetch) {
  const reponse = await appelerApi(
    "comptes.php",
    { methode: "POST", corps: { utilisateur, action, ...extra } },
    fetcher,
  );
  const comptes = reponse?.donnees.comptes;
  if (reponse?.statut === 200 && Array.isArray(comptes)) return { ok: true, comptes };
  return {
    ...echec(reponse),
    deconnecte: reponse?.statut === 401,
    autreCompte: reponse?.statut === 409,
    // un mot de passe incorrect répond aussi 403, mais désigne son champ
    interdit: reponse?.statut === 403 && !reponse.donnees.erreurs?.mot_de_passe,
    disparu: reponse?.statut === 404 && Boolean(reponse.donnees.erreur),
  };
}

// L'historique des échanges PTP du compte (voir api/ptp-historique.php).
// { ok: true, echanges: [{ exo, role, verdict, termine_le }] } ou un échec, avec « deconnecte » et « autreCompte ».
// Les lignes mal formées sont écartées : une ligne cassée ne vide pas la liste.
const ROLES_ECHANGE = ["corrige", "correcteur"];
const VERDICTS_ECHANGE = ["bon", "erreur"];

function echangeLisible(ligne) {
  return (
    ligne &&
    typeof ligne.exo === "string" &&
    FORMAT_ID_EXO.test(ligne.exo) &&
    ROLES_ECHANGE.includes(ligne.role) &&
    (ligne.verdict === null || VERDICTS_ECHANGE.includes(ligne.verdict)) &&
    (ligne.termine_le === null || (Number.isFinite(ligne.termine_le) && ligne.termine_le >= 0))
  );
}

export async function lireHistoriquePtp(utilisateur, fetcher) {
  const reponse = await appelerApi(`ptp-historique.php?${new URLSearchParams({ utilisateur })}`, {}, fetcher);
  const echanges = reponse?.donnees.echanges;
  if (reponse?.statut === 200 && Array.isArray(echanges)) {
    return {
      ok: true,
      echanges: echanges.filter(echangeLisible).map(({ exo, role, verdict, termine_le }) => ({ exo, role, verdict, termine_le })),
    };
  }
  return { ...echec(reponse), deconnecte: reponse?.statut === 401, autreCompte: reponse?.statut === 409 };
}

// Le pseudo GitHub du compte, facultatif et non vérifié (voir api/github.php).
// { ok: true, pseudo } : « pseudo » est le texte, ou null s'il n'y en a pas. Sinon un échec, avec « deconnecte »,
// « autreCompte » et, pour un pseudo refusé, « erreurs: { pseudo } ».
function resultatPseudo(reponse) {
  const { pseudo } = reponse?.donnees ?? {};
  if (reponse?.statut === 200 && (pseudo === null || typeof pseudo === "string")) return { ok: true, pseudo };
  return {
    ...echec(reponse),
    deconnecte: reponse?.statut === 401,
    autreCompte: reponse?.statut === 409,
  };
}

export async function lirePseudoGithub(utilisateur, fetcher) {
  return resultatPseudo(await appelerApi(`github.php?${new URLSearchParams({ utilisateur })}`, {}, fetcher));
}

// pseudo : le texte propre ; "" retire le pseudo.
export async function enregistrerPseudoGithub(utilisateur, pseudo, fetcher) {
  return resultatPseudo(await appelerApi("github.php", { methode: "POST", corps: { utilisateur, pseudo } }, fetcher));
}

// Les échanges PTP (voir api/ptp.php). La réponse brute est rendue à ptp.js, qui la traite.
export function appelerPtp(corps, fetcher) {
  return appelerApi("ptp.php", { methode: "POST", corps }, fetcher);
}

// Les erreurs de la double saisie du mot de passe, que le serveur ne peut pas voir.
export function verifierConfirmation(motDePasse, confirmation) {
  return motDePasse === confirmation ? {} : { confirmation: "Les deux mots de passe sont différents." };
}

// La page des exos à ouvrir après la connexion, vue depuis l'accueil. On n'accepte qu'un
// identifiant d'exo, jamais une adresse : un lien piégé ne peut pas envoyer l'élève ailleurs.
export function pageRetour(exo) {
  const page = "src/index.html";
  return typeof exo === "string" && FORMAT_ID_EXO.test(exo) ? `${page}?exo=${exo}` : page;
}

// Les badges du compte connecté (voir api/badges.php). { ok: true, badges } ou un échec.
export async function chargerBadges(fetcher) {
  const reponse = await appelerApi("badges.php", {}, fetcher);
  if (reponse?.statut === 200 && Array.isArray(reponse.donnees.badges)) {
    return { ok: true, badges: reponse.donnees.badges };
  }
  return { ...echec(reponse), deconnecte: reponse?.statut === 401 };
}
