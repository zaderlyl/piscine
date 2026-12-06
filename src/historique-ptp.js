// L'historique des échanges PTP, prêt à afficher (voir api/ptp-historique.php et src/compte-api.js).
// Ici, seulement des fonctions simples : rien n'est lu ni affiché.
// L'autre personne n'est jamais nommée : c'est « un camarade ».

// Du plus récent au plus ancien. Les échanges sans date vont à la fin. N'abîme pas la liste d'origine.
export function trierEchanges(echanges) {
  return [...echanges].sort((a, b) => (b.termine_le ?? -1) - (a.termine_le ?? -1));
}

// Les textes d'une ligne : { titre, resultat, valide }
// - « corrige » : le correcteur a donné son avis sur l'exo de l'élève (valide : l'exo est-il validé ?)
// - « correcteur » : l'élève a corrigé un camarade
// valide vaut true (bon), false (pas bon) ou null (pas d'avis connu).
export function libelleEchange({ role, verdict }) {
  const valide = verdict === "bon" ? true : verdict === "erreur" ? false : null;
  if (role === "correcteur") {
    return {
      titre: "Tu as corrigé un camarade",
      resultat: valide === true ? "Tu as validé son exo" : valide === false ? "Tu as jugé son exo non validé" : "",
      valide,
    };
  }
  return {
    titre: "Un camarade a corrigé ton exo",
    resultat: valide === true ? "Exo validé" : valide === false ? "Exo non validé" : "",
    valide,
  };
}

// « 6 déc., 21:03 » (fuseau du navigateur ; « fuseau » sert aux tests). Texte vide sans date.
export function formaterDate(ms, fuseau) {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return "";
  return new Date(ms).toLocaleString("fr-FR", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: fuseau,
  });
}
