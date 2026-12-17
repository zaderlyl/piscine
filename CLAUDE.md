# Piscine

Plateforme web d'exercices appliqués pour le programme MMI (voir README.md).

## Lancer le projet
Prototype statique, sans installation. Depuis la racine du dépôt :
​```bash
python3 -m http.server 8000
​```
URL : http://localhost:8000/src/

Avec les comptes (PHP + MySQL démarré et `api/config.local.php`, voir docs/lancer-le-projet.md) :
```bash
php -S localhost:8000
```
URL : http://localhost:8000/ (panneau admin : http://localhost:8000/src/admin.html)

Moodle 3.11 de développement (intégration Moodle), avec Colima :
```bash
colima start && ./moodle/installer.sh
```
URL : http://localhost:8080 (comptes admin, prof, eleve, autre ; mot de passe dans `moodle/.env`). Arrêter : `cd moodle && docker-compose stop`, puis `colima stop`.

## Structure
​```
src/        code source (index.html, style.css, script.js)
exos/       les exercices, un fichier Markdown par exo
assets/     images, sons, polices
docs/       documentation (lancer le projet, écrire un exo, feuille de route)
README.md   document de cadrage
CONTRIBUTING.md  règles de collaboration
​```

## Conventions
- kebab-case pour les fichiers, commentaires en français.
- Garder cette même organisation sur tous mes projets.
- Collaboration : voir CONTRIBUTING.md (branches, commits, PR relues, fusion par le mainteneur).
