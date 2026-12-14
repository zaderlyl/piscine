// Rangement des badges pour l'affichage (la liste vient de api/badges.php). Fonctions pures (testées).

const FAMILLES = [
  ["debuts", "Premiers pas"],
  ["progression", "Progression"],
  ["assiduite", "Assiduité"],
  ["perseverance", "Persévérance"],
  ["entraide", "Entraide"],
  ["secret", "Secrets"],
];
const MODULES = { html: "HTML", css: "CSS", js: "JavaScript", php: "PHP", git: "Git", sql: "SQL", bash: "Bash" };

export const nomModule = (module) => MODULES[module] ?? module;

// Les badges de progression d'un module ont leur propre groupe ; les autres sont rangés par famille.
export function regrouperBadges(badges) {
  const groupes = [];
  for (const [famille, titre] of FAMILLES) {
    const membres = badges.filter((b) => b.famille === famille);
    const generaux = membres.filter((b) => !b.module);
    if (generaux.length > 0) groupes.push({ titre, badges: generaux });
    for (const module of new Set(membres.map((b) => b.module).filter(Boolean))) {
      groupes.push({ titre: `${titre} ${nomModule(module)}`, badges: membres.filter((b) => b.module === module) });
    }
  }
  return groupes;
}

export function compterBadges(badges) {
  const obtenus = badges.filter((b) => b.obtenu).length;
  return `${obtenus} ${obtenus > 1 ? "badges obtenus" : "badge obtenu"} sur ${badges.length}`;
}
