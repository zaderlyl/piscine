// Les classes des élèves : promo (MMI1 à MMI3) et groupe de TP. Le TD se déduit du TP.
// La même liste est vérifiée par le serveur (api/classes.php) : modifier les deux.

export const PROMOS = ["MMI1", "MMI2", "MMI3"];
export const GROUPES_TP = ["A1", "A2", "B1", "B2"];
export const CLASSES = PROMOS.flatMap((promo) => GROUPES_TP.map((tp) => `${promo}-${tp}`));

// « MMI2-B1 » → « MMI2 · TD B · TP B1 »
export function libelleClasse(classe) {
  const [promo, tp] = classe.split("-");
  return `${promo} · TD ${tp[0]} · TP ${tp}`;
}

// « MMI1-A2 » → « 1re année » ; vide si la promo est inconnue
export function libelleAnnee(classe) {
  const annee = Number(/^MMI(\d)-/.exec(classe ?? "")?.[1]);
  if (!annee) return "";
  return `${annee}${annee === 1 ? "re" : "e"} année`;
}

// Un élève sans classe (compte créé avant cet ajout) doit la choisir avant de continuer.
// Les profs n'en ont pas. « null » exactement : une ancienne API, qui ne l'envoie pas, ne bloque rien.
export function doitChoisirClasse(utilisateur) {
  return utilisateur?.role === "eleve" && utilisateur.classe === null;
}

// Ajoute les 12 choix à une liste déroulante, rangés par promo
export function remplirListeClasses(liste, document = globalThis.document) {
  for (const promo of PROMOS) {
    const groupe = document.createElement("optgroup");
    groupe.label = promo;
    for (const classe of CLASSES.filter((c) => c.startsWith(promo + "-"))) {
      const choix = document.createElement("option");
      choix.value = classe;
      choix.textContent = libelleClasse(classe);
      groupe.append(choix);
    }
    liste.append(groupe);
  }
}
