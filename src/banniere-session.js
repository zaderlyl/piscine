// Bannière « session de cours » : dit si une session est ouverte et laisse entrer son code.
// Montrée sur l'accueil et sur la page Exos, tant que l'élève n'est pas dans la session ; elle disparaît
// dès qu'il y est. Elle vérifie l'état toute seule, pour voir la session s'ouvrir sans recharger.
// À SUPPRIMER APRÈS LE PROTOTYPE, comme le verrou de session.
import { appelerSeance } from "./compte-api.js";

const DELAI = 5000;

// conteneur : l'élément qui reçoit la bannière (vide au départ)
// exoDemande : l'élève voulait ouvrir un exo, la bannière le rappelle
// auChangement({ dedans, etaitDehors, salle }) : à chaque réponse sûre du serveur ; salle : celle de la
//   session quand on y est (sinon null) ; etaitDehors vaut true
//   quand la bannière avait été montrée avant que l'élève entre (il vient d'entrer dans la session)
// quandDeconnecte() : le serveur dit que la connexion est perdue
// Renvoie { arreter() }.
export function monterBanniere({ conteneur, utilisateur, exoDemande = false, auChangement, quandDeconnecte }) {
  conteneur.replaceChildren();
  conteneur.hidden = true;

  const pastille = element("span", "pastille");
  const point = element("span", "point");
  point.setAttribute("aria-hidden", "true");
  const etat = element("span");
  pastille.append(point, etat);
  const texte = element("p", "banniere-texte");
  texte.setAttribute("role", "status");

  const formulaire = element("form", "banniere-code");
  formulaire.method = "post";
  formulaire.noValidate = true;
  const etiquette = element("label");
  etiquette.append("Code de la session");
  const champ = element("input");
  champ.type = "text";
  champ.name = "code";
  champ.autocomplete = "off";
  champ.autocapitalize = "characters";
  champ.spellcheck = false;
  etiquette.append(champ);
  const bouton = element("button");
  bouton.type = "submit";
  bouton.textContent = "Entrer";
  const erreur = element("p", "erreur-champ");
  erreur.hidden = true;
  formulaire.append(etiquette, bouton, erreur);

  conteneur.append(pastille, texte, formulaire);

  let minuteur = null;
  let arrete = false;
  let affichee = false;
  const demande = { enCours: false };

  // Renvoie true quand la réponse met fin à la vérification (dans la session, ou déconnecté)
  function traiter(resultat) {
    if (resultat.autreCompte) {
      location.reload();
      return true;
    }
    if (resultat.deconnecte) {
      arreter();
      quandDeconnecte?.();
      return true;
    }
    if (resultat.ok && resultat.acces) {
      const etaitDehors = affichee;
      arreter();
      conteneur.hidden = true;
      auChangement?.({ dedans: true, etaitDehors, salle: resultat.salle ?? null });
      return true;
    }
    return false;
  }

  function afficher(resultat) {
    const rappel = exoDemande ? "Pour ouvrir cet exo, " : "";
    let titre;
    let phrase;
    if (!resultat.ok) {
      titre = "Vérification impossible";
      phrase = "Impossible de vérifier la session. Nouvel essai dans quelques secondes.";
    } else if (resultat.ouverte) {
      titre = "Session ouverte";
      phrase = `${rappel ? `${rappel}entre` : "Entre"} le code de la session : il est donné au début du cours.`;
    } else {
      titre = "Session fermée";
      phrase = `${rappel}attends que la session s'ouvre : les exos s'ouvriront avec le code donné au début du cours. Cette page se met à jour toute seule.`;
    }
    etat.textContent = titre;
    pastille.classList.toggle("ouverte", resultat.ok && resultat.ouverte === true);
    texte.textContent = phrase.charAt(0).toUpperCase() + phrase.slice(1);
    formulaire.hidden = !(resultat.ok && resultat.ouverte);
    conteneur.hidden = false;
    affichee = true;
    auChangement?.({ dedans: false, etaitDehors: false, salle: null });
  }

  async function verifier() {
    clearTimeout(minuteur);
    const resultat = await appelerSeance(utilisateur.id, "etat");
    if (arrete || traiter(resultat)) return;
    afficher(resultat);
    minuteur = setTimeout(verifier, DELAI);
  }

  formulaire.addEventListener("submit", async (evenement) => {
    evenement.preventDefault();
    if (demande.enCours) return;
    demande.enCours = true;
    bouton.disabled = true;
    erreur.hidden = true;
    const resultat = await appelerSeance(utilisateur.id, "rejoindre", { code: champ.value });
    demande.enCours = false;
    bouton.disabled = false;
    if (arrete || traiter(resultat)) return;
    // textContent : le message vient du serveur
    erreur.textContent = resultat.erreur ?? "Code refusé.";
    erreur.hidden = false;
  });

  function arreter() {
    arrete = true;
    clearTimeout(minuteur);
  }

  verifier();
  return { arreter };
}

function element(balise, classe) {
  const noeud = document.createElement(balise);
  if (classe) noeud.className = classe;
  return noeud;
}
