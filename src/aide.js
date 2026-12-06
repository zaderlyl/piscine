// Page Aide : les sites d'aide de aide-sites.js, par module, affichés dans un cadre de la page.
import { SITES_AIDE } from "./aide-sites.js";

// Le cadre ne peut afficher que les sites de la liste : une règle de la page (frame-src), construite
// à partir de aide-sites.js, bloque tout autre site, même si un lien ou un script du site essaie d'y aller.
const origines = new Set(SITES_AIDE.flatMap((entree) => entree.sites.map((site) => new URL(site.url).origin)));
const regle = document.createElement("meta");
regle.httpEquiv = "Content-Security-Policy";
regle.content = `frame-src ${[...origines].join(" ")}`;
document.head.append(regle);

const modules = document.getElementById("modules-aide");
const liste = document.getElementById("sites-aide");
const cadre = document.getElementById("cadre-aide");
const choix = document.getElementById("choix-aide");

let siteActuel = null;

function afficherSite(site, bouton) {
  siteActuel = site;
  for (const autre of liste.querySelectorAll("button")) autre.setAttribute("aria-pressed", String(autre === bouton));
  cadre.title = site.nom;
  cadre.src = site.url;
  cadre.hidden = false;
  choix.hidden = true;
  document.getElementById("aide-affichage").hidden = false;
}

function afficherModule(entree, bouton) {
  for (const autre of modules.querySelectorAll("button")) autre.setAttribute("aria-pressed", String(autre === bouton));
  liste.replaceChildren(
    ...entree.sites.map((site) => {
      const ligne = document.createElement("li");
      const lien = document.createElement("button");
      lien.type = "button";
      lien.setAttribute("aria-pressed", String(site === siteActuel));
      const nom = document.createElement("span");
      nom.className = "nom-site-aide";
      nom.textContent = site.nom;
      const note = document.createElement("span");
      note.className = "note-site-aide";
      note.textContent = `${site.langue === "fr" ? "Français" : "Anglais"} · ${site.note ?? ""}`.replace(/ · $/, "");
      lien.append(nom, note);
      lien.addEventListener("click", () => afficherSite(site, lien));
      ligne.append(lien);
      return ligne;
    }),
  );
}

modules.replaceChildren(
  ...SITES_AIDE.map((entree, i) => {
    const bouton = document.createElement("button");
    bouton.type = "button";
    bouton.textContent = entree.module;
    bouton.setAttribute("aria-pressed", "false");
    bouton.addEventListener("click", () => afficherModule(entree, bouton));
    if (i === 0) queueMicrotask(() => bouton.click());
    return bouton;
  }),
);
