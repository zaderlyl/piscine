# La page Aide

La page [Aide](../src/aide.html) propose, **par module**, une sélection de sites d'aide (documentation, livres, jeux) qui **s'ouvrent dans l'application**. Le but est que l'élève cherche dans une sélection, sans quitter la plateforme. Ces choix sont **faits sans l'avis de l'équipe : ils pourront être modifiés**.

## Comment ça marche

- La liste est dans [src/aide-sites.js](../src/aide-sites.js) : un module, puis ses sites (nom, adresse, langue, note). C'est la **seule** liste à maintenir.
- [src/aide.js](../src/aide.js) affiche les modules, les sites du module et un cadre (`iframe`) pour le site choisi.
- Une règle de la page (`Content-Security-Policy: frame-src`), construite à partir de cette même liste, **empêche le cadre d'afficher un autre site**, même si le site cherche à rediriger l'élève.
- Le cadre n'autorise ni les fenêtres externes ni la navigation de la page entière.

## Pourquoi pas MDN, W3Schools…

Un site peut interdire d'être affiché dans la page d'un autre site (en-têtes `X-Frame-Options` ou `frame-ancestors`). C'est le **navigateur de l'élève** qui applique l'interdiction : la plateforme ne peut pas la lever. Au moment du choix (6 décembre 2026), refusaient : MDN, W3Schools, javascript.info, php.net, les spécifications du W3C, web.dev, Alpine.js, Phaser et la base de connaissances de MariaDB. **DevDocs** reprend la documentation MDN de HTML, CSS, JS et DOM (et PHP, Bash, Git, SVG, Phaser…) et accepte d'être affiché : c'est lui qui les remplace.

Un relais (« proxy ») qui contournerait l'interdiction a été écarté : il faudrait réécrire les pages, il pose des questions de droits et de sécurité, et il ferait travailler le serveur de l'IUT.

## Ajouter un site

1. Vérifier qu'il accepte les cadres. Aucune ligne `x-frame-options` ni `frame-ancestors` ne doit apparaître :

   ```bash
   curl -sIL https://exemple.fr | grep -i "x-frame-options\|frame-ancestors"
   ```

2. Ajouter une ligne dans le bon module de `src/aide-sites.js`. Pour DevDocs, l'adresse est `https://devdocs.io/<doc>/` (`html`, `css`, `javascript`, `dom`, `svg`, `git`, `bash`, `php`, `mariadb`, `phaser`…). La liste complète est sur `https://devdocs.io/docs/docs.json`.
3. **L'ouvrir dans l'Aide** pour vérifier qu'il s'affiche vraiment : certains sites s'échappent du cadre par un script, ce que les en-têtes ne montrent pas.

## Limites

- **Ce n'est pas une protection contre la triche** : un élève peut ouvrir un autre onglet ou son téléphone. La page évite seulement que l'aide proposée par la plateforme ne mène vers internet en général.
- Les sites ne sont pas à nous : leur contenu, leur **publicité** et ce qu'ils enregistrent sur l'élève nous échappent, et ils peuvent changer ou disparaître. Les ajouter à la page Confidentialité reste à faire (#179).
- La plupart sont en **anglais** ; la langue est indiquée sur chaque site.
- Testé seulement avec Chromium : Safari et Firefox n'ont pas été essayés.
- Les sites ne sont pas liés aux exos (voir #176 pour une aide choisie exo par exo).
