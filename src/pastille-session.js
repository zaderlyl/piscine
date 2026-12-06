// La pastille « Session ouverte » de la barre du haut, avec la salle quand il y en a une
// (« Session ouverte · Salle A102 »). Les pages la contiennent déjà, cachée.
export function afficherPastilleSession(dansLaSession, salle = null) {
  const pastille = document.getElementById("pastille-session");
  if (!pastille) return;
  // textContent : la salle vient du serveur
  const texte = salle ? `Session ouverte · Salle ${salle}` : "Session ouverte";
  const point = pastille.querySelector(".point");
  pastille.replaceChildren(...(point ? [point] : []), texte);
  pastille.hidden = !dansLaSession;
}
