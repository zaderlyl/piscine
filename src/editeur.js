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

// Thème Obsidian : mêmes couleurs que les variables de style.css (CodeMirror ne lit pas var() dans
// sa coloration, donc les valeurs sont recopiées ici).
const themeObsidian = EditorView.theme(
  {
    "&": { height: "100%", backgroundColor: "#1e1e1e", color: "#dadada" },
    ".cm-content": { caretColor: "#a78bfa", fontFamily: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace' },
    ".cm-cursor, .cm-dropCursor": { borderLeftColor: "#a78bfa" },
    "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection": {
      backgroundColor: "#2b2442",
    },
    ".cm-activeLine": { backgroundColor: "#202020" },
    ".cm-gutters": { backgroundColor: "#1e1e1e", color: "#666666", border: "none", borderRight: "1px solid #363636" },
    ".cm-activeLineGutter": { backgroundColor: "#202020", color: "#a3a3a3" },
    ".cm-tooltip": { backgroundColor: "#202020", border: "1px solid #363636", color: "#dadada" },
    ".cm-tooltip-autocomplete ul li[aria-selected]": { backgroundColor: "#2b2442", color: "#dadada" },
    "&.cm-focused .cm-matchingBracket": { backgroundColor: "#2b2442", outline: "1px solid #a78bfa" },
  },
  { dark: true },
);

const coloration = HighlightStyle.define([
  { tag: [t.keyword, t.operatorKeyword, t.controlKeyword, t.definitionKeyword], color: "#a78bfa" },
  { tag: [t.tagName, t.angleBracket], color: "#a78bfa" },
  { tag: [t.attributeName, t.propertyName], color: "#e8c27a" },
  { tag: [t.string, t.attributeValue], color: "#5cbf77" },
  { tag: [t.number, t.bool, t.null, t.atom], color: "#f0925c" },
  { tag: [t.comment, t.lineComment, t.blockComment], color: "#666666", fontStyle: "italic" },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.className, t.typeName], color: "#7cc4f0" },
  { tag: [t.variableName, t.name], color: "#dadada" },
  { tag: [t.operator, t.punctuation, t.bracket, t.separator], color: "#a3a3a3" },
  { tag: [t.regexp, t.escape, t.special(t.string)], color: "#fb464c" },
  { tag: t.invalid, color: "#fb464c" },
]);

const theme = [themeObsidian, syntaxHighlighting(coloration)];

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
