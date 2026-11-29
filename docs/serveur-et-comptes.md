# Serveur et comptes

Ce document consigne la réflexion sur la partie serveur (comptes, progression en base). C'est une **proposition à discuter** : tout ce qui est marqué « à trancher » reste ouvert. Le cadrage de départ est dans le [README](../README.md), sections 14 et 15.

## Pourquoi

Aujourd'hui, tout est dans le navigateur d'un seul poste : la progression et le brouillon vivent dans le `localStorage`. Pour que l'élève retrouve son travail ailleurs, et pour tout ce qui suit (échanges PTP, tableau de bord des profs, chrono), il faut un serveur et des comptes.

## Décisions prises

- **Premier morceau** : compte + progression en base. La progression de l'issue #30 devient la première donnée stockée côté serveur.
- **Pile** : PHP, MySQL, sessions PHP (README section 15). Le serveur de l'IUT héberge la vraie application.
- **Un seul serveur pour le front et l'API** : le HTML et le JS sont servis par le même serveur PHP que l'API. Pas de CORS, les cookies de session fonctionnent normalement. GitHub Pages ne sert plus qu'à la vitrine et aux prototypes.
- **Format de l'API** : fichiers PHP simples qui reçoivent et renvoient du JSON (ex. `api/connexion.php`, `api/progression.php`), sans framework. Choix validé par l'équipe.
- **Inscription de test** : l'élève saisit son mail, son prénom, son nom, un mot de passe et un **code d'inscription universel**. La confirmation par mail et le code de promo viendront plus tard.
- **Le code universel n'est pas dans le code versionné** : il est dans un fichier de configuration local, `config.local.php`, ignoré par Git, avec un fichier d'exemple `config.exemple.php` versionné dans le dépôt
- **Hébergement confirmé** : le serveur de l'IUT, avec phpMyAdmin pour administrer la base. Les versions de PHP et MySQL sont des versions standard récentes. Les fichiers sont déposés avec FileZilla (SFTP), sans `git pull` sur le serveur.
- **Développement en local** : PHP et MySQL sur chaque poste, une base créée par un script SQL versionné. Le serveur de l'IUT sert pour la mise en ligne, pas pour développer.
- **Compte obligatoire** pour faire les exos (voir « Les écrans » plus bas).
- **Filet local** : le `localStorage` reste en secours. Quand la synchronisation existera (#80), la base fera foi et la progression locale sera envoyée au premier login. **Aujourd'hui, la progression reste uniquement dans le navigateur.**
- **Comptes profs** : le code d'inscription ne crée que des comptes `eleve`. Un compte `prof` est créé à la main en base (phpMyAdmin).

## Serveur de l'IUT : ce qu'on sait

- **PHP 8.1.34** : le code de l'API ne doit rien utiliser de PHP 8.2 ou plus récent, même si la version installée en local le permet.
- **Pas d'envoi de mails** : `mail()` répond que tout va bien, mais rien n'arrive. Pour le mot de passe oublié (#82), la solution retenue est un code de récupération donné à l'inscription, avec réinitialisation par un prof en secours.
- **Serveur partagé** : tous les élèves sont sur le même domaine (voir les limites de la session plus bas).

## À trancher

- **Répartition du travail** : après la réflexion.
- **Version de MySQL** : à relever sur le serveur de l'IUT (phpMyAdmin l'affiche) et à noter ici.
- **Réponses de l'IUT restantes** : règles sur les données d'élèves, maintenance.

## Schéma de base (première proposition)

```
users
  id, email (unique), prenom, nom, mot_de_passe_hash,
  role ('eleve' ou 'prof'), actif, cree_le, derniere_connexion

progression
  user_id, exo (par exemple « html/vanilla/04 »), reussi, date_reussite
  clé primaire : (user_id, exo)

tentatives_connexion
  id, email, ip, date_tentative
  connexions échouées seulement ; pas de lien avec users
```

Le script complet est [base/schema.sql](../base/schema.sql). Une base créée **avant** l'ajout de `tentatives_connexion` doit en plus importer [la migration 001](../base/migrations/001-tentatives-connexion.sql) (sans danger si on la lance deux fois).

Les promos, les brouillons et le chrono viendront dans leurs propres tables, quand on les développera. La durée de vie des données (README §14 : suppression des comptes après 3 ans, prolongation d'un an, suppression anticipée) demandera aussi une date d'expiration et un lien avec la promo.

## Parcours à construire

1. **Inscription** : mail, prénom, nom, mot de passe, code d'inscription. Le mot de passe est enregistré avec `password_hash`.
2. **Connexion** : session PHP dans un cookie `HttpOnly`.
3. **Progression** : récupérer ce qui est réussi, et enregistrer la réussite d'un exo.
4. **Migration** : au premier login, envoyer la progression du `localStorage` au serveur.

## Les écrans

Ces règles sont des **choix faits sans l'avis de l'équipe : ils pourront être modifiés**.

### L'accueil

[index.html](../index.html), à la racine, est la porte d'entrée (code dans `src/compte.js` ; les appels à l'API sont dans `src/compte-api.js`).

- **Personne de connecté** : deux onglets, « Se connecter » et « Créer un compte ». À la création, le mot de passe est saisi deux fois et l'élève est connecté directement. Les messages de l'API s'affichent sous les champs.
- **Déjà connecté** : « Tu es connecté en tant que… », avec « Continuer » et **« Ce n'est pas moi »**, qui déconnecte et réaffiche le formulaire (utile sur un poste partagé).
- Après la connexion, l'élève arrive sur l'exo demandé (`index.html?exo=html/vanilla/04`). Seul un identifiant d'exo est accepté, jamais une adresse.

### Le compte obligatoire

La page des exos ([src/compte-exos.js](../src/compte-exos.js)) renvoie à l'accueil toute personne non connectée, puis la ramène sur son exo. Connectée, elle voit son prénom et « Se déconnecter » en bas de page.

Le but est qu'un élève **ne perde pas son avancement** pour avoir travaillé sans compte. Cet objectif ne sera atteint qu'avec la synchronisation (#80).

- **Si les comptes ne répondent pas** (panne, ou site servi sans PHP), les exos restent accessibles, avec l'avertissement « Comptes indisponibles : ta progression reste seulement dans ce navigateur ». Une panne ne bloque pas une séance.
- **Ce n'est pas une protection** : les exos sont des fichiers publics, et ce contrôle se fait dans le navigateur. Les données, elles, sont protégées par l'API.
- « Ce n'est pas moi » et « Se déconnecter » **n'effacent pas** la progression gardée dans le navigateur. À régler avec #80, pour qu'elle ne parte pas sur le compte de l'élève suivant.
- Un mot de passe oublié bloque l'élève tant que #82 n'est pas fait.

## L'API des comptes

Toutes les réponses sont en JSON. En cas d'échec, `erreur` contient un message affichable ; `erreurs` donne en plus un message par champ quand le problème vient d'un champ.

| Script | Requête | Succès | Échecs |
|---|---|---|---|
| `api/inscription.php` | `POST` `{ email, prenom, nom, mot_de_passe, code }` | `201` `{ ok, id }` | `400` champs incorrects, `409` e-mail déjà utilisé |
| `api/connexion.php` | `POST` `{ email, mot_de_passe }` | `200` `{ ok, utilisateur }` | `400` champs manquants, `401` e-mail inconnu ou mot de passe incorrect, `403` compte désactivé, `429` trop d'essais |
| `api/deconnexion.php` | `POST`, sans corps | `200` `{ ok }`, même si personne n'était connecté | |
| `api/moi.php` | `GET` | `200` `{ utilisateur }` | `401` personne n'est connecté |
| `api/progression.php` | `GET` | `200` `{ progression }` | `401` personne n'est connecté |
| `api/progression.php` | `POST` `{ progression }` | `200` `{ ok, ignorees, progression }` | `400` liste absente ou trop longue, `401` personne n'est connecté |

`utilisateur` contient `id`, `prenom`, `nom` et `role`. Tous les scripts répondent aussi `405` (mauvaise méthode) et ceux qui peuvent échouer côté serveur `500`, sans détail technique : la cause est écrite dans le journal d'erreurs de PHP.

L'inscription ne connecte pas : il faut ensuite appeler la connexion.

### Progression

`progression` a la même forme que ce que garde le navigateur ([src/progression.js](../src/progression.js)), dans les réponses comme dans l'envoi :

```json
{
  "progression": {
    "html/vanilla/04": { "reussi": true, "date": "2026-11-01T10:30:00Z" }
  }
}
```

Ces règles sont des **choix faits sans l'avis de l'équipe : ils pourront être modifiés**.

- Le `POST` reçoit une **liste** : un seul exo en usage normal, toute la progression locale au premier login (#80). Il ajoute des réussites sans jamais en retirer, et renvoie toute la progression du compte.
- Un exo déjà réussi garde sa **première date enregistrée**, même si l'envoi en propose une plus ancienne.
- La **date du navigateur** est gardée si elle est valide : format ISO avec fuseau (`Z` ou `+02:00`), jour qui existe, entre 2020 et maintenant. Sinon, ou si elle est absente, le serveur met la sienne. Un poste dont l'horloge avance voit donc ses dates remplacées. Les dates sont renvoyées en temps universel, à la seconde.
- Une ligne est **ignorée** (et comptée dans `ignorees`) si l'identifiant est mal formé ou dépasse 100 caractères, ou si `reussi` ne vaut pas `true`. Le reste de la liste est enregistré. Le serveur ne vérifie pas que l'exo existe.
- **500 exos** au maximum par envoi ; au-delà, rien n'est enregistré.
- L'enregistrement est fait en une transaction : tout ou rien en cas de panne.

### Limite des essais de connexion

- Après **5 échecs en 15 minutes** sur un même e-mail, la connexion est refusée (`429`, avec l'en-tête `Retry-After` en secondes), même avec le bon mot de passe.
- Les essais faits pendant le blocage ne sont pas comptés : le délai ne s'allonge pas.
- Les e-mails inconnus comptent aussi. Une connexion réussie efface les échecs de cet e-mail.
- On compte **par e-mail** et non par adresse IP : à l'IUT, toute une salle peut sortir avec la même IP. En contrepartie, quelqu'un peut bloquer le compte d'un autre pendant 15 minutes.
- Pour débloquer sans attendre, dans phpMyAdmin : `DELETE FROM tentatives_connexion WHERE email = '…';`
- Les tentatives de plus d'un jour sont effacées à la connexion suivante.
- Les messages disent si c'est l'e-mail ou le mot de passe qui ne va pas. C'est un choix : plus clair pour l'élève, mais il permet de savoir quels e-mails ont un compte.

### Session

- Elle dure **24 h** à partir de la saisie du mot de passe, vérifiées aussi par le serveur.
- Cookie `piscine_session` : `HttpOnly`, `SameSite=Lax`, `Secure` en HTTPS seulement (pour que le développement local en HTTP marche), et limité au dossier de l'application.
- L'identifiant de session change à la connexion.
- Un compte supprimé ou désactivé perd sa session à son prochain appel de `moi.php` ou de `progression.php`. **Tout script réservé aux connectés doit faire la même vérification**, avec `compteConnecte($pdo)` de `api/session.php`.

Limites sur le serveur partagé de l'IUT :

- si son nettoyage des sessions est réglé plus court, des sessions peuvent disparaître **avant** les 24 h ;
- limiter le cookie à notre dossier réduit l'exposition, mais **ne protège pas complètement** des autres sites du même domaine.

## Sécurité, dès le départ

- Protection CSRF : cookie `SameSite=Lax` au minimum ; un jeton CSRF sur les requêtes qui modifient des données reste à décider.
- Requêtes préparées (PDO) partout, jamais de requête construite à la main avec les données de l'utilisateur.
- `password_hash` et `password_verify`, jamais de mot de passe en clair.
- Cookie de session `HttpOnly` et `SameSite`, HTTPS en ligne.
- Limiter les essais de connexion.
- Aucun secret (code d'inscription, mot de passe de base) dans le dépôt.

**Limite à connaître** : les tests tournent dans le navigateur de l'élève, donc la réussite envoyée au serveur peut être falsifiée. C'est accepté pour cette première version ; la double vérification (README, section 6) viendra avec les échanges PTP.

## Développement en local

Chaque membre a besoin de PHP et de MySQL (Homebrew ou XAMPP). Les commandes (création de la base avec le script SQL, copie du fichier de configuration d'exemple, lancement du serveur) et le déploiement sur le serveur de l'IUT sont dans [lancer-le-projet.md](lancer-le-projet.md#serveur-php-et-base-de-données).

## Découpage proposé en issues

Une fois ce document validé, un découpage possible (à ajuster) :

1. Base et configuration : script SQL, `config.exemple.php`, ajout de `config.local.php` au `.gitignore`, connexion à MySQL.
2. Inscription avec le code universel.
3. Connexion, déconnexion et session.
4. API de la progression.
5. Écrans de connexion et d'inscription dans l'interface.
6. Migration de la progression locale au premier login.
7. Documentation de l'installation locale.
