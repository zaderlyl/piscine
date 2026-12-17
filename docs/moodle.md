# Se connecter avec Moodle

Piscine reste un site à part. Le plugin Moodle `local_piscine` (dossier [moodle/](../moodle)) lui dit qui se connecte : nom, e-mail, rôle et cohortes. Développé pour **Moodle 3.11**.

## Comment ça marche

1. « Se connecter avec Moodle » envoie le navigateur sur `local/piscine/authorize.php` avec un `state` aléatoire.
2. Moodle identifie la personne et la renvoie sur `api/moodle-retour.php` avec un code à usage unique, valable 60 secondes.
3. Le serveur de Piscine échange ce code contre l'identité (`local/piscine/token.php`). Sa demande est signée avec la clé partagée, qui ne circule pas.

| Dans Moodle | Dans Piscine |
|---|---|
| administrateur du site | admin |
| enseignant du cours Piscine | prof |
| autre inscrit au cours | élève |
| cohorte nommée comme un groupe de TP (identifiant `MMI1-A1`…) | classe |
| ni inscrit ni administrateur | pas d'accès |

## Mettre en place

**Côté Moodle** (il faut être administrateur) :

1. Copier `moodle/local_piscine` dans `local/piscine` du Moodle, puis ouvrir *Administration du site > Notifications*.
2. Créer un cours, y inscrire profs et élèves. Donner aux cohortes l'**identifiant** du groupe de TP.
3. Dans *Plugins > Plugins locaux > Piscine* : l'adresse de Piscine (HTTPS), le nom abrégé du cours et une clé d'au moins 32 caractères (`openssl rand -hex 32`).

**Côté Piscine :**

1. Passer la migration `base/migrations/010-moodle.sql` **avant** d'envoyer le code.
2. Envoyer le dossier `api/`, `index.html` et `src/`.
3. Dans `api/config.local.php`, ajouter l'adresse de Moodle (HTTPS) et la même clé (voir `config.exemple.php`).
4. Quand tout le monde passe par Moodle : `'mot_de_passe' => false` coupe la connexion par mot de passe et l'inscription.

Le serveur de Piscine doit pouvoir joindre Moodle (`allow_url_fopen` activé). **Non vérifié sur le serveur de l'IUT.**

## À savoir

- **Comptes existants :** à sa première connexion, un compte élève de même e-mail est rattaché. Sa progression est gardée, son mot de passe et son code de récupération sont annulés. Un compte prof ou admin de même e-mail n'est **pas** rattaché (message « préviens ton prof ») : le faire dans phpMyAdmin après avoir vérifié à qui il est, avec `UPDATE users SET moodle_id = <id Moodle> WHERE email = '…';`.
- Ce rattachement suppose que Moodle **confirme les changements d'e-mail** (c'est son réglage par défaut).
- Rôle et classe sont relus à chaque connexion. Une désinscription prend effet à la connexion suivante (24 h au plus).
- Un compte Moodle n'a pas de mot de passe : la page Compte ne permet ni de changer l'identité ni de supprimer le compte. Un admin venu de Moodle ne peut pas supprimer de compte depuis le panneau (la suppression redemande un mot de passe).
- **Poste partagé :** se déconnecter de Piscine ne déconnecte pas de Moodle. Il faut aussi se déconnecter de Moodle.
- **Changer de Moodle** (du local à celui de l'IUT) : les identifiants ne correspondent plus. Vider d'abord les liens : `UPDATE users SET moodle_id = NULL;`.
- **Si Moodle reste en panne :** remettre `'mot_de_passe' => true`, mettre `moodle_id` à `NULL` pour les comptes concernés, puis leur donner un code de récupération (voir [serveur-et-comptes.md](serveur-et-comptes.md#mot-de-passe-oublié)).

## Développer en local

```bash
colima start && ./moodle/installer.sh
php -S localhost:8000
```

Moodle : http://localhost:8080 (comptes `admin`, `prof`, `eleve`, `autre` ; mot de passe dans `moodle/.env`). Piscine : http://localhost:8000/ (avec `localhost`, pas `127.0.0.1`).
