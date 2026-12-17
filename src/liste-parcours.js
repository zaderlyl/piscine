// Liste du parcours, à gauche de la page d'un exo : les exos du module en cours, avec leur état.
// Chaque exo est un lien ; un exo pas encore débloqué est grisé. Elle se met à jour avec le menu du haut.
import { determinerEtatExo } from "./navigation.js";
import { groupe } from "./parcours-commun.js";

const LIBELLES = { valide: "Fait", courant: "En cours", accessible: "À faire", verrouille: "À faire", "non-valide": "Non validé" };

// Les lignes à afficher : les exos du même module que l'exo courant, dans l'ordre du parcours
export function lignesParcours({ exoCourant, listeExos = [], progression = {}, nonValides = [], estAuteur = false, entrainement = false }) {
  const cle = groupe(exoCourant);
  return listeExos
    .filter((id) => groupe(id) === cle)
    .map((id) => {
      const { etat, accessible } = determinerEtatExo({ id, exoCourant: entrainement ? null : exoCourant, listeExos, progression, nonValides, estAuteur });
      return { id, numero: id.split("/").at(-1), etat, accessible, actif: id === exoCourant, libelle: LIBELLES[etat] };
    });
}

export function creerListeParcours({
  conteneur, exoCourant, listeExos = [], lireProgressionFn = () => ({}), lireEchecsFn = () => ({ nonValides: [] }),
  entrainement = false, estAuteur = false, chargerTitreFn = null,
}) {
  if (!conteneur) return null;
  const titres = new Map();
  let titresDemandes = false;

  function mettreAJour() {
    const lignes = lignesParcours({
      exoCourant, listeExos, progression: lireProgressionFn(), nonValides: lireEchecsFn().nonValides, estAuteur, entrainement,
    });
    const titre = document.createElement("h2");
    titre.textContent = "Parcours";
    const liste = document.createElement("ol");
    for (const l of lignes) {
      const li = document.createElement("li");
      li.className = `ligne-parcours etat-${l.etat}${l.actif ? " actif" : ""}`;
      const contenu = document.createElement(l.accessible ? "a" : "span");
      contenu.className = "lien-parcours";
      if (l.accessible) {
        contenu.href = `index.html?${new URLSearchParams(l.etat === "non-valide" && entrainement ? { exo: l.id, entrainement: "oui" } : { exo: l.id })}`;
      }
      if (l.actif) contenu.setAttribute("aria-current", "page");
      const numero = document.createElement("span");
      numero.className = "numero-parcours";
      numero.textContent = l.numero;
      const nom = document.createElement("span");
      nom.className = "nom-parcours";
      nom.textContent = titres.get(l.id) || "";
      const etat = document.createElement("span");
      etat.className = "etat-parcours";
      etat.textContent = l.libelle;
      contenu.append(numero, nom, etat);
      li.append(contenu);
      liste.append(li);
    }
    conteneur.replaceChildren(titre, liste);
    conteneur.hidden = lignes.length === 0;
    chargerLesTitres(lignes);
    // Premier affichage : l'exo courant est visible sans défiler (scrollTop, pas scrollIntoView : il déplacerait le point de départ de Tab)
    const courante = liste.querySelector(".actif");
    if (courante && !titresDemandes) conteneur.scrollTop = Math.max(0, courante.offsetTop - conteneur.clientHeight / 2);
  }

  // Les titres viennent de l'en-tête de chaque exo : chargés une fois, puis la liste se redessine
  function chargerLesTitres(lignes) {
    if (!chargerTitreFn || titresDemandes) return;
    titresDemandes = true;
    Promise.all(lignes.map((l) => chargerTitreFn(l.id).then((t) => titres.set(l.id, t)))).then(mettreAJour);
  }

  mettreAJour();
  return { mettreAJour };
}
