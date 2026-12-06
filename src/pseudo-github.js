// Le pseudo GitHub, facultatif, saisi à la main : nettoyage et format. Rien n'est lu ni affiché ici.
// Mêmes règles que api/github-pseudo.php : lettres, chiffres et tirets, 39 caractères au maximum,
// sans tiret au début ni à la fin, ni deux tirets de suite. Modifier les deux ensemble.

export const MESSAGE_PSEUDO_INVALIDE =
  "Pseudo GitHub invalide : des lettres, des chiffres et des tirets (39 caractères au maximum).";

// Le pseudo en texte propre (sans espaces autour, ni « @ » ni adresse devant), ou "" s'il est vide.
export function nettoyerPseudo(saisie) {
  let pseudo = String(saisie ?? "").trim();
  // « https://github.com/pseudo » ou « github.com/pseudo/ » : on garde le pseudo
  const adresse = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/?#\s]+)\/?$/i.exec(pseudo);
  if (adresse) pseudo = adresse[1];
  return pseudo.replace(/^@+/, "");
}

export function pseudoValide(pseudo) {
  return pseudo.length <= 39 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(pseudo);
}

// { pseudo, erreur } : « pseudo » est le texte propre à envoyer ("" pour retirer le pseudo),
// « erreur » vaut null s'il est bon, sinon le message à afficher.
export function verifierPseudo(saisie) {
  const pseudo = nettoyerPseudo(saisie);
  if (pseudo !== "" && !pseudoValide(pseudo)) return { pseudo, erreur: MESSAGE_PSEUDO_INVALIDE };
  return { pseudo, erreur: null };
}
