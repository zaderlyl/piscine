// Les échanges PTP côté page : le dialogue avec api/ptp.php, sans rien afficher (voir ptp-ui.js).
// C'est le serveur qui décide de tout (tirage, délais, code) : la page signale sa présence
// régulièrement, transmet les actions de l'élève et affiche l'état qu'elle reçoit.

export const DELAI_ECHANGE = 2500;     // pendant un échange
export const DELAI_REPOS = 15000;      // le reste du temps
export const DELAI_PANNE = 5000;       // serveur perdu en plein échange

const enEchange = (vue) => Boolean(vue && (vue.echange || vue.moi.etat !== "libre"));

// L'écran à montrer pour l'état reçu du serveur, ou null s'il n'y a rien à montrer.
// « bloquant » : l'écran couvre toute la page, quel que soit l'exo ouvert.
export function decrireEcran(vue) {
  if (!vue) return null;
  const { moi, echange } = vue;
  const bloquant = (type) => ({ type, bloquant: true });
  const panneau = (type) => ({ type, bloquant: false });

  if (echange) {
    if (echange.etat === "appel_prof") return bloquant("appel-prof");
    if (echange.role === "eleve") {
      if (echange.etat === "confirme") return bloquant("eleve-code");
      if (echange.etat === "en_cours") return bloquant("eleve-explique");
      return bloquant("recherche");
    }
    if (echange.etat === "verification") return bloquant("correcteur-appel");
    if (echange.etat === "confirme") return bloquant("correcteur-code");
    if (echange.etat === "en_cours") return bloquant("correcteur-avis");
    return null;
  }
  if (moi.a_refaire) return panneau("a-refaire");
  if (moi.bloque) return panneau("relance");
  return null;
}

// exo : l'exo ouvert. envoyer(corps) : appelle l'API et renvoie { statut, donnees } ou null.
// onChangement() : l'état a changé, il faut réafficher. onValidation() : un exo part au serveur.
export function creerPtp({
  exo,
  envoyer,
  onChangement = () => {},
  onValidation = () => {},
  programmer = (fn, delai) => setTimeout(fn, delai),
  deprogrammer = (id) => clearTimeout(id),
  horloge = () => Date.now(),
}) {
  let vue = null;           // la dernière réponse du serveur
  let recuA = 0;
  let horsLigne = false;
  let raison = null;        // pourquoi la dernière action a été refusée
  let arrete = false;
  let minuteur = null;
  let copie = null;         // la dernière copie dont les tests passent
  let aEnvoyer = false;     // une réussite que le serveur n'a pas encore comptée
  let envoiEnCours = false;
  let file = Promise.resolve();

  // La réussite part quand l'élève est libre : un correcteur réservé la fait compter plus tard.
  const peutValider = () =>
    aEnvoyer && vue !== null && vue.moi.etat === "libre" && !vue.moi.bloque && !vue.moi.a_refaire;

  async function requete(corps) {
    const reponse = await envoyer(corps);
    if (arrete) return null;
    // 401 : personne de connecté ; 409 : autre compte. compte-exos.js s'occupe de la page.
    if (reponse?.statut === 401 || reponse?.statut === 409 || reponse?.donnees.actif === false) {
      arrete = true;
      vue = null;
      return null;
    }
    if (reponse?.statut === 400 && corps.action === "valider") aEnvoyer = false; // jamais acceptée
    if (reponse?.statut !== 200 || !reponse.donnees.moi) {
      horsLigne = true;
      if (corps.action !== "signal") raison = reponse?.donnees.erreur ?? "Le serveur ne répond pas. Réessaie.";
      return null;
    }
    horsLigne = false;
    vue = reponse.donnees;
    recuA = horloge();
    if (corps.action !== "signal") raison = vue.ok ? null : vue.raison;
    return vue;
  }

  async function validerEnAttente() {
    envoiEnCours = true;
    onValidation();
    const reponse = await requete({ action: "valider", exo, copie });
    envoiEnCours = false;
    if (reponse?.ok) aEnvoyer = false;
    raison = null; // un refus n'intéresse pas l'élève : on réessaiera
  }

  function planifier() {
    deprogrammer(minuteur);
    if (arrete) return;
    const delai = !enEchange(vue) ? DELAI_REPOS : horsLigne ? DELAI_PANNE : DELAI_ECHANGE;
    minuteur = programmer(() => agir("signal"), delai);
  }

  // Les appels se suivent, jamais deux à la fois.
  function agir(action, extra = {}) {
    file = file.then(async () => {
      if (arrete) return;
      await requete({ action, ...extra });
      if (action === "signal" && peutValider()) await validerEnAttente();
      planifier();
      onChangement();
    });
    return file;
  }

  return {
    demarrer: () => agir("signal"),
    signaler: () => agir("signal"),
    agir,

    // Les tests de l'exo passent. nouvelle : l'exo n'était pas encore réussi.
    reussite({ copie: contenu, nouvelle }) {
      const premiere = copie === null;
      copie = contenu ?? {};
      if (nouvelle) aEnvoyer = true;
      else if (premiere) onChangement(); // le bouton « C'est refait » devient utilisable
      if (!nouvelle || !aEnvoyer) return file;
      envoiEnCours = true;
      return agir("signal").finally(() => { envoiEnCours = false; });
    },

    // Après un avis qui n'est pas positif : l'élève annonce qu'il a refait l'exo.
    peutRefaire: () => copie !== null && vue?.moi.a_refaire === exo,
    refaire() {
      return this.peutRefaire() ? agir("valider", { exo, copie }) : file;
    },

    // Pas d'exo suivant pendant un échange, ni tant qu'une réussite part vers le serveur
    bloqueSuivant() {
      if (envoiEnCours && !horsLigne) return true;
      return Boolean(vue && (vue.moi.bloque || vue.moi.a_refaire || vue.moi.etat !== "libre"));
    },

    // Secondes avant l'échéance, d'après l'horloge du serveur (celle du poste peut être fausse)
    secondesRestantes() {
      if (!vue?.echange?.echeance) return null;
      const maintenant = vue.maintenant + (horloge() - recuA);
      return Math.max(0, Math.ceil((vue.echange.echeance - maintenant) / 1000));
    },

    etat: () => ({ vue, horsLigne, raison, exo }),
  };
}
