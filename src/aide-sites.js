// Les sites d'aide de la page Aide, par module. Ils s'ouvrent dans l'application (un cadre), pour que
// l'élève cherche dans une sélection plutôt que sur tout internet.
//
// Pour ajouter un site : une ligne dans le bon module (nom, url, langue, note facultative).
// Le site doit accepter d'être affiché dans un cadre : beaucoup refusent (MDN, W3Schools, php.net…),
// voir docs/aide.md. Vérifier après un ajout que la page s'affiche vraiment dans l'Aide.
// langue : "fr" ou "en".
export const SITES_AIDE = [
  {
    module: "HTML",
    sites: [
      { nom: "DevDocs · HTML", url: "https://devdocs.io/html/", langue: "en", note: "Documentation MDN" },
      { nom: "HTML Reference", url: "https://htmlreference.io/", langue: "en", note: "Toutes les balises, avec des exemples" },
      { nom: "Spécification HTML", url: "https://html.spec.whatwg.org/", langue: "en", note: "La référence officielle, pour aller plus loin" },
      { nom: "Can I use", url: "https://caniuse.com/", langue: "en", note: "Un navigateur gère-t-il cette fonctionnalité ?" },
    ],
  },
  {
    module: "CSS",
    sites: [
      { nom: "DevDocs · CSS", url: "https://devdocs.io/css/", langue: "en", note: "Documentation MDN" },
      { nom: "CSS Reference", url: "https://cssreference.io/", langue: "en", note: "Chaque propriété, avec un schéma" },
      { nom: "CSS-Tricks", url: "https://css-tricks.com/", langue: "en", note: "Guides et astuces" },
      { nom: "Flexbox Froggy", url: "https://flexboxfroggy.com/#fr", langue: "fr", note: "Un jeu pour apprendre flexbox" },
      { nom: "Bootstrap", url: "https://getbootstrap.com/docs/5.3/", langue: "en", note: "Documentation de Bootstrap 5" },
      { nom: "Can I use", url: "https://caniuse.com/", langue: "en", note: "Un navigateur gère-t-il cette fonctionnalité ?" },
    ],
  },
  {
    module: "JS",
    sites: [
      { nom: "DevDocs · JavaScript", url: "https://devdocs.io/javascript/", langue: "en", note: "Documentation MDN" },
      { nom: "DevDocs · DOM", url: "https://devdocs.io/dom/", langue: "en", note: "Manipuler la page depuis JavaScript" },
      { nom: "Eloquent JavaScript", url: "https://eloquentjavascript.net/", langue: "en", note: "Un livre en ligne pour apprendre" },
      { nom: "Chart.js", url: "https://www.chartjs.org/docs/latest/", langue: "en", note: "Documentation de Chart.js" },
      { nom: "DevDocs · Phaser", url: "https://devdocs.io/phaser/", langue: "en", note: "Documentation de Phaser" },
    ],
  },
  {
    module: "SVG",
    sites: [{ nom: "DevDocs · SVG", url: "https://devdocs.io/svg/", langue: "en", note: "Documentation MDN" }],
  },
  {
    module: "Git",
    sites: [
      { nom: "Documentation Git", url: "https://git-scm.com/docs", langue: "en", note: "Chaque commande, en détail" },
      { nom: "Pro Git", url: "https://git-scm.com/book/fr/v2", langue: "fr", note: "Le livre officiel, en français" },
      { nom: "Learn Git Branching", url: "https://learngitbranching.js.org/?locale=fr_FR", langue: "fr", note: "Un jeu pour comprendre les branches" },
      { nom: "DevDocs · Git", url: "https://devdocs.io/git/", langue: "en", note: "Les commandes, en recherche rapide" },
    ],
  },
  {
    module: "Bash",
    sites: [
      { nom: "DevDocs · Bash", url: "https://devdocs.io/bash/", langue: "en", note: "Le manuel de Bash" },
      { nom: "SS64 · Bash", url: "https://ss64.com/bash/", langue: "en", note: "Chaque commande, avec ses options" },
      { nom: "explainshell", url: "https://explainshell.com/", langue: "en", note: "Colle une commande, elle est expliquée" },
      { nom: "tldr", url: "https://tldr.sh/", langue: "en", note: "Les exemples les plus utiles de chaque commande" },
      { nom: "LinuxCommand.org", url: "https://linuxcommand.org/", langue: "en", note: "Apprendre la ligne de commande" },
    ],
  },
  {
    module: "PHP",
    sites: [{ nom: "DevDocs · PHP", url: "https://devdocs.io/php/", langue: "en", note: "Le manuel de PHP" }],
  },
  {
    module: "MySQL",
    sites: [
      { nom: "DevDocs · MariaDB", url: "https://devdocs.io/mariadb/", langue: "en", note: "SQL, proche de MySQL" },
      { nom: "SQL.sh", url: "https://sql.sh/", langue: "fr", note: "Cours et commandes SQL, en français" },
    ],
  },
];
