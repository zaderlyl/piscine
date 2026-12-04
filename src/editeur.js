import { EditorView, basicSetup } from "https://esm.sh/codemirror@6.0.1";
import { html } from "https://esm.sh/@codemirror/lang-html@6.4.9";
import { css } from "https://esm.sh/@codemirror/lang-css@6.3.1";
import { javascript } from "https://esm.sh/@codemirror/lang-javascript@6.2.2";
import { php } from "https://esm.sh/@codemirror/lang-php@6.0.1";
import { sql } from "https://esm.sh/@codemirror/lang-sql@6.8.0";
// lineNumbers vient de @codemirror/view (codemirror ne le réexporte pas), même principe de copie unique.
import { lineNumbers } from "https://esm.sh/@codemirror/view@^6.0.0?target=es2022";
// Même adresse que celle utilisée en interne par codemirror : esm.sh ne charge ainsi qu'une
// seule copie de @codemirror/autocomplete (sinon acceptCompletion ne voit aucune suggestion).
import { acceptCompletion } from "https://esm.sh/@codemirror/autocomplete@^6.0.0?target=es2022";
// Même principe : une seule copie de @codemirror/language et de @lezer/highlight.
import { HighlightStyle, syntaxHighlighting } from "https://esm.sh/@codemirror/language@^6.0.0?target=es2022";
import { tags as t } from "https://esm.sh/@lezer/highlight@^1.0.0?target=es2022";
import { emmetTab } from "./emmet.js";

// Tab valide la suggestion ouverte, comme Entrée. Sans suggestion, Tab garde son comportement
// normal (et laisse la main à Emmet dans index.html). À placer AVANT emmetTab.
const validerAvecTab = EditorView.domEventHandlers({
  keydown(event, view) {
    if (event.key !== "Tab" || event.shiftKey) return false;
    if (!acceptCompletion(view)) return false;
    event.preventDefault();
    return true;
  },
});

// un éditeur par fichier, avec son langage
const fichier = {
  "index.html": html,
  "style.css": css,
  "script.js": javascript,
  "index.php": php,
};

// Thème de l'éditeur : il lit les variables de style.css (sombre ou clair selon le mode du système),
// donc les couleurs changent avec la page sans rien recopier ici.
const themeEditeur = EditorView.theme(
  {
    "&": { height: "100%", backgroundColor: "var(--fond-editeur)", color: "var(--texte)" },
    ".cm-content": { caretColor: "var(--accent)", fontFamily: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace' },
    ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--accent)" },
    "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection": {
      backgroundColor: "var(--accent-doux)",
    },
    ".cm-activeLine": { backgroundColor: "var(--fond-releve)" },
    ".cm-gutters": { backgroundColor: "var(--fond-editeur)", color: "var(--texte-discret)", border: "none", borderRight: "1px solid var(--bordure)" },
    ".cm-activeLineGutter": { backgroundColor: "var(--fond-releve)", color: "var(--texte-secondaire)" },
    ".cm-tooltip": { backgroundColor: "var(--fond-panneau)", border: "1px solid var(--bordure)", color: "var(--texte)" },
    ".cm-tooltip-autocomplete ul li[aria-selected]": { backgroundColor: "var(--accent-doux)", color: "var(--texte)" },
    "&.cm-focused .cm-matchingBracket": { backgroundColor: "var(--accent-doux)", outline: "1px solid var(--accent)" },
  },
  { dark: window.matchMedia("(prefers-color-scheme: dark)").matches },
);

const coloration = HighlightStyle.define([
  { tag: [t.keyword, t.operatorKeyword, t.controlKeyword, t.definitionKeyword], color: "var(--code-balise)" },
  { tag: t.tagName, color: "var(--code-balise)" },
  { tag: t.angleBracket, color: "var(--texte-discret)" },
  { tag: [t.attributeName, t.propertyName], color: "var(--texte-secondaire)" },
  { tag: [t.string, t.attributeValue], color: "var(--code-chaine)" },
  { tag: [t.number, t.bool, t.null, t.atom], color: "var(--code-nombre)" },
  { tag: [t.comment, t.lineComment, t.blockComment], color: "var(--texte-discret)", fontStyle: "italic" },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.className, t.typeName], color: "var(--code-fonction)" },
  { tag: [t.variableName, t.name], color: "var(--texte)" },
  { tag: [t.operator, t.punctuation, t.bracket, t.separator], color: "var(--texte-discret)" },
  { tag: [t.regexp, t.escape, t.special(t.string)], color: "var(--danger)" },
  { tag: t.invalid, color: "var(--danger)" },
]);

const theme = [themeEditeur, syntaxHighlighting(coloration)];

// Crée un éditeur et un onglet par fichier.
// brouillon = { fichier: texte } ; surChangement(vue) est appelée à chaque modification.
// `fichiers` limite les éditeurs créés (par exemple ["script.js"] pour un exo à page cachée) ;
// sans lui, tous les fichiers sont créés (index.php seulement si avecPhp).
// Renvoie { editeurs, afficherFichier }.
export function creerEditeurs({ zones, onglets, brouillon, surChangement, avecPhp = false, fichiers = null }) {
  const editeurs = {};
  const zonesParNom = {};
  const boutons = {};

  const ecoute = EditorView.updateListener.of((update) => {
    if (update.docChanged) surChangement(update.view);
  });

  // visibilité et cache fichier
  function afficherFichier(nom) {
    for (const n in zonesParNom) {
      zonesParNom[n].classList.toggle("cache", n !== nom);
      boutons[n].classList.toggle("actif", n === nom);
    }
  }

  for (const [nom, langage] of Object.entries(fichier)) {
    if (nom === "index.php" && !avecPhp) continue;
    if (fichiers && !fichiers.includes(nom)) continue;
    const zone = document.createElement("div");
    zone.className = "zone cache";
    zones.append(zone);
    zonesParNom[nom] = zone;

    editeurs[nom] = new EditorView({
      doc: brouillon[nom] || "",
      extensions: [
        basicSetup,
        lineNumbers(),
        langage(),
        theme,
        ecoute,
        validerAvecTab,
        ...(nom === "index.html" ? [emmetTab] : []),
      ],
      parent: zone,
    });

    const bouton = document.createElement("button");
    bouton.textContent = nom;
    bouton.addEventListener("click", () => afficherFichier(nom));
    onglets.append(bouton);
    boutons[nom] = bouton;
  }

  return { editeurs, afficherFichier };
}

// Éditeur SQL seul (exos de requêtes). surChangement() est appelée à chaque modification.
export function creerEditeurSql({ parent, doc, surChangement }) {
  return new EditorView({
    doc: doc || "",
    extensions: [
      basicSetup,
      sql(),
      theme,
      validerAvecTab,
      EditorView.updateListener.of((update) => {
        if (update.docChanged && surChangement) surChangement(update.view);
      }),
    ],
    parent,
  });
}
