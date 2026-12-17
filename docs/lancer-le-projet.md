# Lancer le projet

Le prototype est **statique** : pas de `npm install`, pas de build. Il faut seulement un petit serveur local (le navigateur refuse de charger les exos depuis `file://`).

## Récupérer le code

```bash
git clone https://github.com/zaderlyl/piscine.git
cd piscine
```

## Lancer

Option 1, avec Python :

```bash
python3 -m http.server 8000
```

URL : http://localhost:8000/src/

Sans PHP, les comptes ne répondent pas : les exos s'ouvrent avec l'avertissement « Comptes indisponibles ». Cela ne marche **que sur ton ordinateur** (`localhost` ou `127.0.0.1`) : à une autre adresse, par exemple depuis un téléphone sur le même réseau, les exos restent masqués. Pour tester les comptes, voir [Serveur PHP et base de données](#serveur-php-et-base-de-données).

⚠️ Ce serveur Python **n'exécute pas le PHP : il envoie les fichiers tels quels**, y compris `api/config.local.php` et son mot de passe, s'il existe sur ton poste. Par défaut, il est aussi joignable par les autres machines du réseau. Dans ce cas, ajoute `--bind 127.0.0.1` à la commande.

Option 2, avec VS Code : extension **Live Server**, clic droit sur `src/index.html`, puis « Open with Live Server ».
URL : http://127.0.0.1:5500/src/index.html

Les bibliothèques (CodeMirror, Emmet, marked) sont chargées depuis internet : il faut une connexion.

## Mode auteur

Ajoute `?auteur` à l'URL pour afficher un bouton « Charger la solution ». Il remplit les éditeurs avec la solution de l'exo, pratique pour vérifier que les tests passent.

## Structure des dossiers

```
src/        code de la plateforme (index.html, style.css, script.js)
exos/       les exercices, un fichier Markdown par exo
  html/
    vanilla/
      04.md
assets/     images, sons, polices
docs/       documentation du projet
README.md   document de cadrage (le « pourquoi » et le « quoi »)
```

Un exo est rangé dans `exos/<langage>/<famille>/<numéro>.md`. Le format est décrit dans [ecrire-un-exo.md](ecrire-un-exo.md).

## Choisir l'exo affiché

Ajoute `?exo=langage/famille/numéro` à l'URL, par exemple `?exo=php/vanilla/00`. Les paramètres se combinent : `?auteur&exo=php/vanilla/00`.

Sans `exo`, la page ouvre le **premier exo pas encore réussi**, dans l'ordre de `exos/index.json` (code dans `src/script.js`) :

- si tout est réussi, elle ouvre le dernier de la liste ; si la liste est introuvable, HTML 00 ;
- elle attend d'abord la progression du serveur, **3 secondes au maximum** ; passé ce délai, ou si les comptes ne répondent pas, elle utilise la progression du navigateur ;
- elle ajoute ensuite `?exo=…` à l'adresse : recharger la page après une réussite ne change pas d'exo.

## Serveur PHP et base de données

Les comptes (inscription, connexion, progression) passent par une petite API en PHP (`api/`) et une base MySQL. Pour travailler sur les exos seuls, le serveur statique suffit ; il faut cette partie pour travailler sur les comptes. Les réponses de l'API sont décrites dans [serveur-et-comptes.md](serveur-et-comptes.md#lapi-des-comptes).

### En local

**1. Installer PHP et MySQL**

- Mac (Homebrew) :
  ```bash
  brew install php mysql
  brew services start mysql
  ```
- Windows : installe [XAMPP](https://www.apachefriends.org/), puis lance « MySQL » (et « Apache », pour phpMyAdmin) dans son panneau de contrôle.

**2. Créer la base et les tables**

- Mac, dans le terminal :
  ```bash
  mysql -u root -e "CREATE DATABASE piscine CHARACTER SET utf8mb4;"
  mysql -u root piscine < base/schema.sql
  ```
- Windows : ouvre phpMyAdmin (http://localhost/phpmyadmin), crée une base `piscine` (interclassement `utf8mb4_general_ci`), puis onglet « Importer » et choisis `base/schema.sql`.

Si ta base existait déjà, importe en plus les migrations de `base/migrations/` que tu n'as pas encore passées, dans l'ordre et de la même façon (détail dans [serveur-et-comptes.md](serveur-et-comptes.md#schéma-de-base-première-proposition)). Une base neuve n'en a pas besoin.

**3. Créer la configuration**

Copie `api/config.exemple.php` en `api/config.local.php`, puis remplace les valeurs :

- `hote` : `127.0.0.1` ; `port` : `3306` ;
- `nom` : `piscine` ;
- `utilisateur` : `root` ; `mot_de_passe` : vide (`''`) avec Homebrew et XAMPP par défaut ;
- `code_inscription` : un code de test de ton choix.

`api/config.local.php` est ignoré par Git : ne le commite jamais.

**4. Lancer le serveur**

Depuis la racine du dépôt :

```bash
php -S localhost:8000
```

Sous Windows, avec XAMPP, utilise `C:\xampp\php\php.exe -S localhost:8000` si `php` n'est pas reconnu.

URL de l'accueil (connexion) : http://localhost:8000/ ; les exos : http://localhost:8000/src/ ; le panneau admin : http://localhost:8000/src/admin.html ; l'API : http://localhost:8000/api/.

**5. Ouvrir une session de cours**

Avec les comptes, ouvrir un exo demande le code d'une session ; le reste du site s'ouvre sans. Crée un compte, donne-lui le rôle admin (voir [serveur-et-comptes.md](serveur-et-comptes.md#le-panneau-admin)), puis ouvre une session depuis le panneau. Le compte admin accède aux exos sans code ; les autres le saisissent dans la bannière de l'accueil ou de la page Exos.

### Sur le serveur de l'IUT

Le serveur de l'IUT fait tourner PHP et MySQL : c'est là que l'API est testée en vrai.

**1. Créer la base** dans phpMyAdmin. Son nom est préfixé par ton identifiant (par exemple `lilian.cornet_piscine`, et pas `piscine`). Tu n'as pas le droit de faire `CREATE DATABASE` : crée-la depuis l'interface, puis importe `base/schema.sql` dans cette base (onglet « Importer »). Si ta base existe déjà, importe seulement les migrations de `base/migrations/` que tu n'as pas encore passées.

**2. Envoyer les fichiers** avec FileZilla dans `public_html/piscine/`, en gardant la même organisation que le dépôt :

- les fichiers `index.html` (l'accueil) et `confidentialite.html` de la racine ;
- les dossiers `api/`, `base/`, `src/`, `exos/` et `assets/`.

Passe les nouvelles migrations **avant** d'envoyer les fichiers. N'envoie jamais ton `api/config.local.php` local : celui du serveur est différent (étape 3). Après une mise à jour, recharge sans cache (Cmd+Shift+R). L'adresse du site est `https://<serveur>/~<identifiant>/piscine/`.

**3. Créer `api/config.local.php`** sur le serveur, à partir de `config.exemple.php` :

- `hote` : `localhost` (vérifie la ligne « Serveur » de phpMyAdmin) ; `port` : `3306` ;
- `nom` : le nom **préfixé** de la base ;
- `utilisateur` et `mot_de_passe` : ceux de phpMyAdmin ;
- `code_inscription` : un code de test, à changer avant toute mise en ligne.

Prépare ce fichier hors du dépôt, envoie-le avec FileZilla, puis supprime la copie locale : il contient un mot de passe.

**4. Tester l'inscription** avec `curl`. `BASE` est l'URL du dossier `api/` sur le serveur :

```bash
BASE=https://<serveur>/~<identifiant>/piscine/api
curl -i -X POST $BASE/inscription.php -H 'Content-Type: application/json' \
  -d '{"email":"test1@exemple.fr","prenom":"Test","nom":"Un","classe":"MMI1-A1","mot_de_passe":"motdepasse1","code":"TON_CODE"}'
```

Réponses attendues :

| Requête | Réponse |
|---|---|
| inscription valide | `201` `{"ok":true,"id":…}` |
| même e-mail une deuxième fois | `409` |
| mot de passe trop court ou code faux | `400` avec les erreurs par champ |
| `GET` au lieu de `POST` | `405` |

**5. Tester la connexion** avec le même compte. Le fichier `cookies.txt` garde la session d'une commande à l'autre :

```bash
curl -i -c cookies.txt -X POST $BASE/connexion.php -d '{"email":"test1@exemple.fr","mot_de_passe":"motdepasse1"}'
curl -i -b cookies.txt $BASE/moi.php                  # 200, le compte de test
curl -i -b cookies.txt -X POST $BASE/deconnexion.php  # 200
curl -i -b cookies.txt $BASE/moi.php                  # 401
rm cookies.txt
```

En HTTPS, la ligne `Set-Cookie` de la connexion doit contenir `secure`, et un `path` qui pointe sur le dossier de Piscine. Ne partage pas la valeur de `piscine_session` d'un vrai compte : elle permet d'utiliser sa session. Lance ces commandes hors du dépôt, pour ne pas y créer `cookies.txt`.

Une erreur `500` « Erreur du serveur » cache la vraie cause, écrite dans `error_log` : le plus souvent le nom de la base (préfixe oublié), l'hôte MySQL ou une table manquante. Après les tests, supprime la ligne de test dans la table `users`.

La connexion avec Moodle (facultative) est décrite dans [moodle.md](moodle.md).

## Tester un échange PTP

Il faut le serveur PHP et la base (migrations 003, 004, 006 et 007 comprises), en local ou sur le serveur de l'IUT, **deux comptes élèves** et un compte admin. L'admin ouvre une session, et les deux élèves y entrent avec son code.

1. Dans `api/config.local.php` (celui de la machine testée), mets `'ptp_toujours' => true` : chaque exo éligible validé déclenche alors un échange. Une erreur de syntaxe dans ce fichier met toute l'API en erreur 500.
2. Ouvre une **fenêtre normale et une fenêtre privée** (deux fenêtres normales partagent la même connexion), avec un compte dans chacune, sur un exo éligible.
3. Dans la première, clique sur « Valider mon exo » ; dans la seconde, réponds « Je suis là », puis saisis dans la première le code affiché dans la seconde.
4. **Remets `'ptp_toujours' => false`** à la fin : le réglage touche tous les comptes.

Un compte reste « présent » 2 minutes après la fermeture de sa page : il peut encore être tiré.

## En cas de problème

- Page blanche ou rien ne s'affiche : ouvre la console (F12) et lis la première erreur.
- Modification non prise en compte : recharge sans cache (Cmd+Shift+R).
- « Aperçu suspendu » : le code de l'éditeur semble boucler à l'infini. Corrige-le, puis recharge.
