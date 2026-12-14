# Serveur et comptes

Ce document consigne la réflexion sur la partie serveur (comptes, progression en base). C'est une **proposition à discuter** : tout ce qui est marqué « à trancher » reste ouvert. Le cadrage de départ est dans le [README](../README.md), sections 14 et 15.

## Pourquoi

Aujourd'hui, tout est dans le navigateur d'un seul poste : la progression et le brouillon vivent dans le `localStorage`. Pour que l'élève retrouve son travail ailleurs, et pour tout ce qui suit (échanges PTP, tableau de bord des profs, chrono), il faut un serveur et des comptes.

## Décisions prises

- **Premier morceau** : compte + progression en base. La progression de l'issue #30 devient la première donnée stockée côté serveur.
- **Pile** : PHP, MySQL, sessions PHP (README section 15). Le serveur de l'IUT héberge la vraie application.
- **Un seul serveur pour le front et l'API** : le HTML et le JS sont servis par le même serveur PHP que l'API. Pas de CORS, les cookies de session fonctionnent normalement. GitHub Pages ne sert plus qu'à la vitrine et aux prototypes.
- **Format de l'API** : fichiers PHP simples qui reçoivent et renvoient du JSON (ex. `api/connexion.php`, `api/progression.php`), sans framework. Choix validé par l'équipe.
- **Inscription de test** : l'élève saisit son mail, son prénom, son nom, sa classe, un mot de passe et un **code d'inscription universel**. La confirmation par mail et le code de promo viendront plus tard.
- **Le code universel n'est pas dans le code versionné** : il est dans un fichier de configuration local, `config.local.php`, ignoré par Git, avec un fichier d'exemple `config.exemple.php` versionné dans le dépôt
- **Hébergement confirmé** : le serveur de l'IUT, avec phpMyAdmin pour administrer la base. Les versions de PHP et MySQL sont des versions standard récentes. Les fichiers sont déposés avec FileZilla (SFTP), sans `git pull` sur le serveur.
- **Développement en local** : PHP et MySQL sur chaque poste, une base créée par un script SQL versionné. Le serveur de l'IUT sert pour la mise en ligne, pas pour développer.
- **Compte obligatoire** pour faire les exos (voir « Les écrans » plus bas).
- **Filet local** : le `localStorage` reste en secours. Les réussites sont synchronisées avec la base, qui les garde d'un poste à l'autre (voir « La progression dans le navigateur »). Les brouillons restent dans le navigateur.
- **Comptes profs et admin** : le code d'inscription ne crée que des comptes `eleve`. Les rôles `prof` et `admin` sont donnés à la main en base (phpMyAdmin). Voir « Les rôles » plus bas.

## Serveur de l'IUT : ce qu'on sait

- **PHP 8.1.34** : le code de l'API ne doit rien utiliser de PHP 8.2 ou plus récent, même si la version installée en local le permet.
- **Pas d'envoi de mails** : `mail()` répond que tout va bien, mais rien n'arrive. Le mot de passe oublié passe donc par un **code de récupération** donné à l'inscription, avec un prof en secours (voir « Mot de passe oublié »). Une solution automatique par mail reste à décider pour la vraie version.
- **Serveur partagé** : tous les élèves sont sur le même domaine (voir les limites de la session plus bas).

## À trancher

- **Répartition du travail** : après la réflexion.
- **Version de MySQL** : à relever sur le serveur de l'IUT (phpMyAdmin l'affiche) et à noter ici.
- **Réponses de l'IUT restantes** : règles sur les données d'élèves, maintenance.

## Schéma de base (première proposition)

```
users
  id, email (unique), prenom, nom, classe (« MMI2-B1 », vide pour un prof), github (pseudo GitHub facultatif, non vérifié), mot_de_passe_hash, code_recuperation_hash,
  role ('eleve', 'prof' ou 'admin'), actif, cree_le, derniere_connexion

progression
  user_id, exo (par exemple « html/vanilla/04 »), reussi, date_reussite
  clé primaire : (user_id, exo)

tentatives_connexion
  id, email, ip, date_tentative
  connexions échouées seulement ; pas de lien avec users

tentatives_recuperation
  mêmes colonnes ; codes de récupération refusés, comptés à part

seances                    les sessions de cours
  id, code, ouverte_par, ouverte_le, fermee_le (vide : ouverte)

seance_participants        les comptes entrés avec le code
  seance_id, user_id, rejointe_le

tentatives_seance          codes de session refusés
  id, user_id, date_tentative
```

Le script complet est [base/schema.sql](../base/schema.sql). Une base **déjà créée** doit en plus importer les [migrations](../base/migrations/) qu'elle n'a pas encore, dans l'ordre :

- [001](../base/migrations/001-tentatives-connexion.sql) ajoute `tentatives_connexion` (sans danger si on la lance deux fois) ;
- [002](../base/migrations/002-code-recuperation.sql) ajoute le code de récupération. À passer **avant** de mettre en ligne les fichiers de l'API, sinon l'inscription échoue. Lancée une deuxième fois, elle s'arrête sur « Duplicate column name » : sans danger.
- [003](../base/migrations/003-ptp.sql) ajoute les quatre tables des échanges PTP (sans danger si on la lance deux fois).
- [004](../base/migrations/004-entrainement.sql) ajoute les réussites de la partie « Entraînement ». À passer **avant** de mettre en ligne les fichiers de l'API, sinon les échanges PTP ne marchent plus (sans danger si on la lance deux fois).
- [005](../base/migrations/005-classe.sql) ajoute la classe des élèves. À passer **avant** de mettre en ligne les fichiers de l'API, sinon plus personne ne peut se connecter. Lancée une deuxième fois, elle s'arrête sur « Duplicate column name » : sans danger.
- [006](../base/migrations/006-seances.sql) ajoute les sessions de cours et le rôle `admin`. À passer **avant** de mettre en ligne les fichiers de l'API, sinon plus personne n'accède aux exos (sans danger si on la lance deux fois).
- [007](../base/migrations/007-salle-seance.sql) ajoute la salle des sessions. À passer **avant** de mettre en ligne `api/seance.php` et `api/seances.php`, sinon plus aucune session ne s'ouvre (sans danger si on la lance deux fois : elle s'arrête sur « Duplicate column name »).

- [008](../base/migrations/008-pseudo-github.sql) ajoute le pseudo GitHub facultatif (`users.github`). À passer **avant** de mettre en ligne `api/github.php` : sans elle, seule la section « Pseudo GitHub » de la page Compte ne marche pas (le reste du site n'est pas touché, car aucun autre script ne lit cette colonne). Lancée une deuxième fois, elle s'arrête sur « Duplicate column name » : sans danger.
- [009](../base/migrations/009-note-utile.sql) ajoute la note « utile » des échanges (`ptp_echanges.utile`). À passer **avant** de mettre en ligne `api/ptp.php` : sans elle, le PTP marche, mais la question n'est jamais posée et les trois badges d'entraide restent impossibles.

Les promos, les brouillons et le chrono viendront dans leurs propres tables, quand on les développera. La durée de vie des données (README §14 : suppression des comptes après 3 ans, prolongation d'un an, suppression anticipée) demandera aussi une date d'expiration et un lien avec la promo.

## Parcours à construire

1. **Inscription** : mail, prénom, nom, classe, mot de passe, code d'inscription. Le mot de passe est enregistré avec `password_hash`.
2. **Connexion** : session PHP dans un cookie `HttpOnly`.
3. **Progression** : récupérer ce qui est réussi, et enregistrer la réussite d'un exo.
4. **Migration** : après la connexion, proposer d'ajouter au compte le travail fait sans compte.

## Les écrans

Ces règles sont des **choix faits sans l'avis de l'équipe : ils pourront être modifiés**.

### L'accueil

[index.html](../index.html), à la racine, est la porte d'entrée (code dans `src/compte.js` ; les appels à l'API sont dans `src/compte-api.js`).

- **Personne de connecté** : deux onglets, « Se connecter » et « Créer un compte ». À la création, le mot de passe est saisi deux fois, puis le **code de récupération** s'affiche ; après « J'ai noté mon code », l'élève arrive sur les exos, déjà connecté. Sous la connexion, **« Mot de passe oublié ? »**. Les messages de l'API s'affichent sous les champs.
- **Pas encore entré dans la session** : l'accueil s'ouvre quand même. Une **bannière** dit si la session est fermée ou ouverte, et laisse saisir le **code de la session** (voir « Sessions de cours et panneau admin »). Elle disparaît dès que l'élève est dans la session, et la pastille « Session ouverte » apparaît en haut à droite. Si l'élève venait d'un exo, la bannière le rappelle et l'exo s'ouvre après le bon code.
- **Déjà connecté** et entré dans la session : « Tu es connecté en tant que… », avec « Continuer », **« Ce n'est pas moi »**, qui déconnecte et réaffiche le formulaire (utile sur un poste partagé), et **« Nouveau code de récupération »**.
- **Travail fait sans compte** dans ce navigateur : après la connexion ou la création du compte, l'accueil demande « Est-ce ton travail ? » (voir plus bas). La question n'apparaît pas à un élève déjà connecté.
- Après la connexion, l'élève arrive sur l'exo demandé (`index.html?exo=html/vanilla/04`) s'il est déjà dans la session ; sinon il reste sur l'accueil. Seul un identifiant d'exo est accepté, jamais une adresse.

### La classe

- Une classe = une promo (**MMI1 à MMI3**) et un groupe de TP (**A1, A2, B1, B2**), soit 12 choix. Le TD se déduit du TP.
- La liste est écrite deux fois : [api/classes.php](../api/classes.php) (le serveur vérifie) et [src/classes.js](../src/classes.js) (l'affichage). Un test vérifie qu'elles sont identiques : **modifier les deux**.
- Elle est demandée à l'inscription et modifiable depuis l'accueil (« Modifier ma classe »).
- Un élève **sans classe** (compte créé avant cet ajout) doit la choisir sur l'accueil avant d'accéder aux exos. Un prof n'en a pas.
- Le panneau l'affiche et la feuille d'appel la reprend. Le site ne s'en sert pas encore pour le reste : pas de choix du correcteur selon la classe.

### La page Compte

[src/compte.html](../src/compte.html), ouverte par le rond avec l'initiale en bas du menu (code dans `src/page-compte.js` ; les appels à l'API sont dans `src/compte-api.js`). Ces choix sont **faits sans l'avis de l'équipe : ils pourront être modifiés**.

- Un **en-tête** rappelle l'initiale, le nom, l'e-mail et la classe. Dessous, **cinq onglets**, un seul groupe de cartes affiché à la fois :
  - **Profil** : modifier ses informations (le mot de passe est redemandé seulement si l'e-mail change), la classe (élèves), le pseudo GitHub facultatif ;
  - **Badges** (caché pour un prof et l'admin) : ses badges, par famille et par module (voir « Les badges ») ;
  - **Réglages** : thème, taille du texte de l'éditeur, retrait des raccourcis Emmet, effacement des brouillons (tout reste dans le navigateur) ;
  - **Données** : exporter et importer sa progression, historique de ses échanges PTP (élèves) ;
  - **Sécurité** : changer son mot de passe, nouveau code de récupération, supprimer son compte (pas pour un prof ni l'admin), se déconnecter.
- L'onglet ouvert est dans l'adresse (`compte.html#securite`) : un rechargement ou un lien direct retombe dessus, et une ancre inconnue ouvre Profil. Le choix se fait aussi aux flèches, à Début et à Fin. La logique est dans `src/choix-onglet.js` (testée), l'affichage dans `src/onglets-compte.js`.
- Sans JavaScript, la barre d'onglets reste cachée et toutes les cartes restent visibles.
- Pour **ajouter une carte**, la placer dans le `div.groupe-compte` voulu de `compte.html` : aucun autre fichier à changer. Pour un **nouvel onglet**, ajouter son bouton (`data-groupe="nom"`, `id="onglet-nom"`) et un `div.groupe-compte#groupe-nom`.
- Le Figma n'a pas de frame pour cette page : l'habillage reprend celui de la maquette de connexion (champs de 44 px, bouton d'envoi pleine largeur).

### Les badges

Première partie de la gamification (#277). Tous ces choix sont **faits sans l'avis de l'équipe : ils pourront être modifiés**.

- Le catalogue et les règles sont dans **un seul fichier**, [api/badges-logique.php](../api/badges-logique.php) (testé par `src/badges.test.mjs`). Pour ajouter un badge ou changer un palier, c'est là.
- **Rien n'est stocké** : `api/badges.php` recalcule les badges à partir de la progression, des sessions, des échanges PTP terminés et de l'entraînement. Changer un palier s'applique donc à tout le monde, et un badge peut se perdre (par exemple quand des exos sont ajoutés à un module).
- Un **module** est un langage (le début de l'identifiant d'un exo : `html`, `js`…). Les paliers de progression sont à 25 %, 60 % et 100 % de ses exos dans `exos/index.json`.
- Une **séance** compte pour l'assiduité si au moins un exo a été réussi entre l'entrée de l'élève et la fermeture de la session.
- Un badge **secret** non gagné n'envoie ni son nom ni sa condition au navigateur. Le code du dépôt est public : le secret n'est pas une protection.
- Limites : « Triathlon » demande des exos CSS qui n'existent pas encore ; le serveur ne connaît que les réussites synchronisées.
- **Entraide** (Brassard 3, Perche 8, Maître-nageur 15) : après un échange, la page d'un exo demande à l'élève corrigé « L'explication t'a aidé ? » (Oui, Non, Passer ; action `note` de `api/ptp.php`, dans les 15 minutes, une seule fois). Seul le nombre d'**élèves différents** ayant répondu oui compte : deux amis ne peuvent pas monter les paliers en boucle. La note est dans `ptp_echanges.utile`.
- Pas encore faits : la recherche d'un élève et son profil, les visuels.

### La page Confidentialité

[confidentialite.html](../confidentialite.html) dit aux élèves ce qui est enregistré, qui le voit, combien de temps et qui contacter. Elle est liée depuis le bas de l'accueil et le formulaire d'inscription. **Quand on enregistre une nouvelle donnée, qu'on ajoute un site extérieur ou qu'on change qui y accède, il faut la mettre à jour.** Elle suffit pour le prototype et devra être complétée ensuite (#179).

### Le compte obligatoire

Toutes les pages du site ([src/compte-exos.js](../src/compte-exos.js)) renvoient à l'accueil une personne non connectée. **La session de cours n'est exigée que sur la page d'un exo** (`src/index.html`, marquée `data-session="requise"`) : sans elle, on est renvoyé à l'accueil, puis ramené sur l'exo après le code. Exos, Practice, Aide et Compte s'ouvrent sans session ; Exos montre la même bannière que l'accueil. Connectée, la personne voit son prénom et « Se déconnecter » en bas de page.

Les pages du menu : **Accueil**, **Exos** (`src/exos.html`, la frise des exos), **Practice** (`src/practice.html`, voir « Refaire un exo non validé » plus bas), **Aide** (`src/aide.html`, voir [aide.md](aide.md)).

Le but est qu'un élève **ne perde pas son avancement** pour avoir travaillé sans compte.

- **Si les comptes ne répondent pas** (panne, ou site servi sans PHP), les exos **ne sont pas accessibles** pendant le prototype. Seule exception : sur son propre ordinateur (`localhost`, `127.0.0.1`), pour développer, ils s'ouvrent avec l'avertissement « Comptes indisponibles : ta progression reste seulement dans ce navigateur ».
- **Ce n'est pas une protection** : les exos sont des fichiers publics, et ce contrôle se fait dans le navigateur. Les données, elles, sont protégées par l'API.
- « Ce n'est pas moi » et « Se déconnecter » **n'effacent pas** les données gardées dans le navigateur, mais le compte suivant ne les voit pas et ne les reçoit pas.
- Un élève qui a oublié son mot de passe n'est pas bloqué : voir « Mot de passe oublié ».

### Refaire un exo non validé

Après un « Pas bon » en échange PTP, un exo reste « non validé » et se refait en **entraînement**, sans effet sur la progression (voir le README, « Après "Pas bon" »). Ces choix sont **faits sans l'avis de l'équipe : ils pourront être modifiés**.

- La page **Practice** ([src/practice.js](../src/practice.js)) liste **seulement les exos non validés**, dans l'ordre du programme, avec un bouton « Refaire » (`index.html?exo=…&entrainement=oui`). Un exo déjà refait avec succès est marqué « Réussi en entraînement ✓ ». Sans exo à refaire, la page le dit.
- Sur la frise **Exos**, la carte d'un exo non validé garde son badge et gagne un lien « Refaire en entraînement » ; la tuile « À refaire » de l'accueil mène à Practice.
- La liste vient de la copie gardée dans le navigateur par la page d'un exo (`piscine-ptp-echecs`, avec `nonValides` et `entraines`), qui est mise à jour par le serveur. **Un exo non validé n'apparaît donc sur Practice qu'après être passé par la page d'un exo** sur ce navigateur. Un poste neuf ne voit rien tant qu'un exo n'y a pas été ouvert.
- Les variantes aléatoires d'exos (#172) ne sont pas faites.

## Sessions de cours et panneau admin

Ces règles sont des **choix faits sans l'avis de l'équipe : ils pourront être modifiés**. Dans le code, une session de cours s'appelle une **« séance »** : « session » y désigne déjà la connexion PHP.

### La session et son code

- Un prof (rôle `prof` ou `admin`) ouvre une session depuis le panneau. Elle a un **code de 6 caractères**, sans O, 0, I ni 1.
- **Plusieurs sessions peuvent être ouvertes en même temps : une par prof.** Chaque prof ne gère que la sienne (la fermer, voir ses élèves, annuler un échange de sa session). Il voit les sessions des autres profs, en lecture seule, **sans leur code** : prof, salle, heure d'ouverture, nombre d'élèves entrés. Ouvrir deux fois redonne sa session. Une session dont le prof a été supprimé reste ouverte et se ferme dans phpMyAdmin (`UPDATE seances SET fermee_le = NOW() WHERE id = …`).
- Les élèves saisissent le code après la connexion. Il n'est pas redemandé tant que leur session reste ouverte. Un prof ou l'admin n'en a pas besoin. **Un élève n'est que dans une session à la fois** : entrer avec le code d'une autre session lui fait quitter la précédente.
- Le prof peut saisir une **salle** (texte libre, facultatif, 20 caractères, par exemple « A102 ») en ouvrant la session. Elle s'affiche dans la pastille : « Session ouverte · Salle A102 ». Elle ne se change pas en cours de session : pour la modifier, fermer puis rouvrir. L'API ne la donne qu'à un compte qui a accès à la session. Ce choix est **fait sans l'avis de l'équipe : il pourra être modifié** (une liste de salles prédéfinies reste possible plus tard).
- Après **10 codes faux en 5 minutes**, un compte doit attendre.
- À la fermeture, la page d'un exo renvoie à l'accueil (en une dizaine de secondes) et la bannière demande le code d'une prochaine session. Les autres pages restent ouvertes. Les brouillons restent dans le navigateur.

### Le PTP pendant une session

- Seuls les élèves entrés avec le code d'une session peuvent être tirés comme correcteurs, et seuls eux peuvent demander un échange.
- **Le tirage puise dans toutes les sessions ouvertes** : un élève peut être corrigé par un élève d'une autre session. C'est ce qui permet de tester entre sessions.
- La limite de **3 corrections** par correcteur est comptée depuis l'ouverture de **sa** session. Elle tombe si aucun autre correcteur n'est disponible.
- La fermeture d'une session **annule les échanges en cours où un des deux élèves est entré dans cette session**, et libère aussi l'autre élève, même s'il est dans une autre session. L'exo concerné n'est pas validé : l'élève relance la recherche à une session suivante. À la relance, les règles habituelles s'appliquent : sans autre élève connecté, l'échange est reporté et l'élève continue.
- Un prof ne peut annuler qu'un échange où un des deux élèves est dans sa session.

### Le verrou : à supprimer après le prototype

Pour le prototype, **les exos ne sont accessibles qu'avec le code** (le reste du site s'ouvre avec un compte, sans session). Ce n'est **pas une protection** : les exos sont des fichiers publics, et le verrou se fait dans le navigateur. Il est dans `src/verrou.js` (et son test), la bannière de session (`src/banniere-session.js`, `index.html`, `src/exos.html` et `src/compte.js`), le contrôle d'accès de `src/compte-exos.js`, et le masque de `src/index.html` et `src/style.css`. Attention : le PTP du serveur (`api/ptp.php`, `api/ptp-stockage.php`) exige lui aussi une session ouverte. Retirer seulement le verrou laisserait le PTP indisponible hors session.

### Le panneau admin

`src/admin.html`, réservé aux rôles `prof` et `admin`. Le serveur vérifie ce rôle à chaque demande : la page ne protège rien à elle seule.

La page a le même cadre que le reste du site (menu latéral, barre du haut avec la pastille de session et « Se déconnecter », en-tête avec l'initiale et le nom). Ce cadre n'apparaît qu'une fois l'admin vérifié ; sinon la page garde son logo centré et le message de refus. Le **code de la session** reste affiché dans l'en-tête quel que soit l'onglet. Quatre onglets (trois pour un prof), comme sur la page Compte (l'onglet est dans l'adresse, par exemple `admin.html#seance`, et la logique est dans `src/onglets-compte.js`) :

- **Session** : ouvrir et fermer **sa** session (la salle est facultative), et voir son code. Dessous, la liste « Autres sessions ouvertes » des autres profs (en lecture seule, sans code).
- **En séance** : voir les comptes entrés dans sa session (nom, classe, dernier exo réussi, **nombre d'exos réussis** avec une barre, « sur les exos » si la page des exos a communiqué avec le serveur depuis moins de 2 minutes), et les échanges en cours, dont on peut **annuler** un : les deux élèves sont libérés, l'exo reste en attente. Sans session ouverte, l'onglet le dit.
  - **Suivi de la progression** : chaque élève affiche « 12 / 151 » et une barre (les profs entrés n'en ont pas). Le nombre vient de la table `progression` (exos réussis enregistrés sur le serveur : `reussis` dans `entres[]` de `api/seance.php`) ; le total est le nombre d'exos de `exos/index.json`, lu une fois par le panneau. Le compteur est plafonné au total (un exo retiré de `index.json` ne donne pas « 152 / 151 ») ; si `index.json` est illisible, il affiche « 12 réussis » sans barre. La logique est dans `src/suivi-eleves.js` (testé). Elle compte tous les exos, pas ceux d'une ressource : une grille élèves × exos n'est pas faite. Choix **fait sans l'avis de l'équipe : modifiable**. Le serveur ne connaît que les exos réussis qu'un élève a synchronisés : un élève hors ligne ou pas encore synchronisé peut afficher moins que son vrai avancement.
  - **Feuille d'appel** : le bouton « Télécharger la feuille d'appel (CSV) » (désactivé tant qu'aucun élève n'est entré) donne un fichier `appel-AAAA-MM-JJ-salle.csv` avec nom, prénom, classe et **heure d'entrée** dans la session (les profs n'y figurent pas). Séparateur `;` et BOM pour qu'Excel en français l'ouvre bien ; les cellules qui commencent par `=`, `+`, `-` ou `@` sont précédées d'une apostrophe (pas de formule). Le fichier est fabriqué dans le navigateur à partir de ce que le panneau affiche (`src/feuille-appel.js`, testé) : l'heure vient de `seance_participants.rejointe_le`, donnée par `api/seance.php` (`entres[].entree`, en ms). C'est l'état au moment du clic, pas un historique : le fichier d'une session fermée ne peut plus être refait. Choix **fait sans l'avis de l'équipe : modifiable**.
  - **Lancer un échange** : la section « En attente de correcteur » liste les élèves **bloqués** (leur exo attend un échange : ils l'ont annulé, ou leur correcteur n'est pas venu, et ils ne peuvent plus avancer). Un échange « reporté » ne les bloque pas : l'élève continue, donc il n'apparaît pas ici. « Choisir un correcteur » propose les autres élèves de **la session du prof** qui sont libres et sur les exos ; après confirmation, l'action `lancer_echange` de `api/seance.php` crée l'échange à l'état « vérification », comme un tirage : le correcteur confirme lui-même, puis l'échange suit son cours normal. Le serveur vérifie que les deux élèves sont dans la session du prof, que l'élève corrigé est bloqué et que les deux sont libres et connectés. La **limite de 3 corrections** et le plafond d'échanges en cours sont ignorés, et aucun tirage n'est enregistré. La logique est dans `ptpForcerEchange` (`api/ptp-logique.php`, testée par `prototypes/ptp/forcer-php.test.mjs`) et `src/echange-force.js` (testé). Choix **fait sans l'avis de l'équipe : modifiable**.
- **Comptes** (rôle `admin` seulement, l'onglet est caché pour un prof) : voir tous les comptes et en **supprimer** un (voir « Supprimer des données »).
- **Exos** (rôle `admin` seulement) : la liste des exos, groupés par ressource avec leur titre, lue dans `exos/index.json` et dans l'en-tête de chaque fichier (`src/admin-exos.js`, testé ; les fichiers ne sont chargés qu'à la première ouverture de l'onglet, une centaine de petites requêtes). « Voir » déplie le Markdown en **lecture seule**, « Ouvrir l'exo » mène à sa page côté élève, « Modifier sur GitHub » ouvre le fichier dans l'éditeur de GitHub, qui propose ensuite une PR. **Rien n'est écrit depuis le site** : les exos restent des fichiers relus par PR (Git est la source de vérité), et ils sont publics, donc l'onglet caché pour un prof n'est pas une protection. Écrire dans Git depuis le panneau (PR automatique avec un jeton GitHub sur le serveur) n'est pas fait : à décider plus tard, voir #173.

Pour **ajouter une carte**, la ranger dans le `div.groupe-compte` voulu de `admin.html`. Pour un **nouvel onglet**, ajouter son bouton (`data-groupe="nom"`, `id="onglet-nom"`) et un `div.groupe-compte#groupe-nom`. Les blocs d'une session ouverte ou fermée sont montrés par `afficherEtat` dans `src/admin.js`.

### Les rôles

| Rôle | Session de cours | Comptes | Supprimer son compte depuis la page Compte |
|---|---|---|---|
| `eleve` | entre avec le code | non | oui |
| `prof` | ouvre, ferme et suit **sa** session, voit celles des autres | non (onglet caché, `403` du serveur) | non |
| `admin` | comme un prof | voir et supprimer les comptes ; onglet Exos (lecture) | non |

Le serveur vérifie le rôle à chaque demande (`api/seance.php`, `api/comptes.php`, `api/supprimer-compte.php`) ; côté pages, `src/roles.js` (testé) dit qui est « personnel » (prof ou admin) et qui est admin. Choix **fait sans l'avis de l'équipe : modifiable** : un prof ne gère pas les comptes. Un compte prof ou admin se supprime dans le panneau (admin) ou dans phpMyAdmin, pas depuis la page Compte.

**Donner le rôle prof** : créer un compte normal, puis dans phpMyAdmin (zone SQL vidée), en remplaçant l'e-mail :

```sql
UPDATE users SET role = 'prof', classe = NULL WHERE email = 'prof@exemple.fr';
```

**Donner le rôle admin** : de même, en remplaçant l'e-mail :

```sql
UPDATE users SET role = 'admin', classe = NULL WHERE email = 'toi@exemple.fr';
```

Le panneau n'a **pas d'éditeur SQL** : il reste à phpMyAdmin. Sur le serveur de l'IUT, tous les élèves partagent le même domaine : la page piégée d'un camarade, ouverte pendant que l'admin est connecté, pourrait agir sur le panneau avec sa connexion. C'est aussi pourquoi la suppression redemande le mot de passe. **Conseil** : utiliser le compte admin dans une fenêtre à part, sans y ouvrir d'autres pages du serveur de l'IUT, et se déconnecter ensuite.

## Page 404

`404.html` (à la racine) est la page affichée quand une adresse du site n'existe pas : aux couleurs de la plateforme, avec une illustration tirée au hasard (parmi `assets/illustrations/`) et un lien vers l'accueil. Elle est **autonome** (style et images dedans) : le serveur l'affiche à la place de n'importe quelle adresse, donc des chemins relatifs ne marcheraient pas.

Pour que le serveur Apache l'utilise :
1. copier `.htaccess.exemple` en `.htaccess` à la racine du site, sur le serveur ;
2. y remplacer `/DOSSIER-DU-SITE/` par le dossier du site vu depuis le navigateur (le chemin dans l'adresse, avant `index.html`) ;
3. mettre ce même dossier dans le lien « Retour à l'accueil » de `404.html` (`href="/"` au départ).

En local, `php -S` ignore le `.htaccess` : la page se voit en ouvrant `/404.html`. Pas testé sur le serveur de l'IUT (dépend de ce que son Apache autorise).

## Hors ligne et comptes indisponibles

- **Hors ligne** : `src/bandeau-hors-ligne.js` (chargé par `compte.js` et `compte-exos.js`) affiche un bandeau « Tu es hors ligne » en bas de la fenêtre dès que le navigateur perd le réseau, et le retire au retour. Il dit ce qui ne marche plus (autres pages, éditeur et aperçu non chargés, envoi de la progression) et ce qui marche encore (ce qui est affiché, la progression gardée dans le navigateur). Son image est téléchargée d'avance, car hors ligne elle ne pourrait plus se charger. Il ne remplace pas `hors-ligne.js`, qui réagit à un module qui ne se charge pas sur la page d'un exo.
- **Comptes qui ne répondent pas** : l'accueil et les pages protégées affichent une illustration au hasard (`src/illustration.js`, images dans `assets/illustrations/`) avec un message qui dit de réessayer et de prévenir le prof.

## Mot de passe oublié

Ces règles sont des **choix faits sans l'avis de l'équipe : ils pourront être modifiés**.

### Le code de récupération

- Il a la forme `K7MP-2QXD-9RTF`, sans les caractères faciles à confondre (0 et O, 1, I et L). La saisie est acceptée en minuscules, avec ou sans tirets.
- Il est affiché **une seule fois**. La base n'en garde que le hachage SHA-256 ([api/code-recuperation.php](../api/code-recuperation.php)).
- Il ne sert **qu'une fois** : « Mot de passe oublié ? » demande l'e-mail, le code et un nouveau mot de passe, puis connecte l'élève et affiche un **nouveau code**.
- Un élève connecté peut demander un nouveau code depuis l'accueil, en ressaisissant son mot de passe. L'ancien cesse de fonctionner. C'est aussi le moyen d'obtenir un code pour un compte créé avant cette fonctionnalité.
- Avec l'e-mail, le code suffit à prendre le compte : l'élève doit le garder pour lui.

### Code perdu : la marche à suivre du prof

**Vérifier d'abord que la demande vient bien de l'élève** (en personne). Le prof ne réinitialise pas le mot de passe : il crée un code, et l'élève choisit lui-même son mot de passe.

1. Dans phpMyAdmin, choisir la base, onglet **SQL**, et **vider la zone de texte** (elle peut contenir une requête déjà écrite).
2. Coller ces trois instructions en remplaçant l'e-mail **aux deux endroits**, puis les exécuter **ensemble** :

```sql
SET @code = UPPER(SUBSTRING(SHA2(CONCAT(UUID(), RAND()), 256), 1, 12));
UPDATE users SET code_recuperation_hash = SHA2(@code, 256) WHERE email = 'eleve@exemple.fr';
SELECT CONCAT_WS('-', SUBSTRING(@code, 1, 4), SUBSTRING(@code, 5, 4), SUBSTRING(@code, 9, 4)) AS code_a_donner,
       COUNT(*) AS compte_trouve
FROM users
WHERE email = 'eleve@exemple.fr' AND BINARY code_recuperation_hash = BINARY SHA2(@code, 256);
```

3. Si `compte_trouve` vaut **1**, donner `code_a_donner` à l'élève. S'il vaut **0**, aucun compte n'a cet e-mail : le code affiché ne sert à rien.
4. L'élève ouvre « Mot de passe oublié ? » et saisit ce code. Sa progression est conservée.

Ce code n'expire pas avec le temps : il fonctionne jusqu'à ce qu'il soit utilisé ou remplacé.

**Limite** : changer le mot de passe ne ferme pas les sessions déjà ouvertes sur d'autres postes, qui durent 24 h au maximum.

## La progression dans le navigateur

Ces règles sont des **choix faits sans l'avis de l'équipe : ils pourront être modifiés**.

### Un espace par compte

La progression, les brouillons et les raccourcis Emmet sont rangés séparément pour chaque compte ([src/espace-compte.js](../src/espace-compte.js)). L'export et l'import ne portent que sur le compte affiché. Les données sans compte restent sous leurs anciennes clés : c'est la réserve « sans compte ». Si un autre onglet change de compte, la page des exos se recharge.

Cette séparation évite les mélanges, **ce n'est pas une protection** : qui a accès au navigateur peut lire tout son `localStorage`.

Le navigateur retient le dernier compte connecté, pour que l'élève retrouve ses données pendant une panne. Il l'oublie à la déconnexion, ou quand le serveur confirme que personne n'est connecté. **Limite** : si un élève ne s'est pas déconnecté et que les comptes sont en panne, le suivant travaille dans son espace, et ses réussites partiront sur ce compte.

### La synchronisation

À l'ouverture de la page des exos, puis à chaque nouvelle réussite ([src/synchro.js](../src/synchro.js)) :

- le navigateur reçoit les réussites du serveur, et le menu est mis à jour ;
- il envoie au serveur celles qui lui manquent ;
- rien n'est jamais retiré ;
- si la session appartient à un autre compte que celui de la page, rien n'est échangé ;
- en cas d'échec, rien n'est affiché : les réussites restent dans le navigateur et l'envoi est refait à la synchronisation suivante.

**Les brouillons et les raccourcis Emmet ne sont pas synchronisés** : le code en cours ne suit pas l'élève sur un autre poste. C'est un choix provisoire, en attendant une décision (#190).

### Le travail fait sans compte

Il date d'avant le compte obligatoire, ou d'une panne. Sur un poste partagé, il peut être à quelqu'un d'autre : rien n'est repris sans un « Oui » ([src/reprise.js](../src/reprise.js)).

- La question indique le nombre d'exos réussis et de brouillons. Les raccourcis Emmet seuls ne la déclenchent pas.
- **Oui** : tout passe dans le compte, puis la réserve est vidée. Le compte garde ce qu'il avait déjà. S'il avait un brouillon sur le même exo, celui fait sans compte est conservé dans le navigateur, sans être affiché.
- **Non** : rien ne bouge. La question n'est plus posée à ce compte, sauf si la liste des exos réussis ou des brouillons sans compte change. Elle est toujours posée aux autres comptes.

## L'API des comptes

Toutes les réponses sont en JSON. En cas d'échec, `erreur` contient un message affichable ; `erreurs` donne en plus un message par champ quand le problème vient d'un champ.

| Script | Requête | Succès | Échecs |
|---|---|---|---|
| `api/inscription.php` | `POST` `{ email, prenom, nom, classe, mot_de_passe, code }` | `201` `{ ok, id, code_recuperation }` | `400` champs incorrects, `409` e-mail déjà utilisé |
| `api/connexion.php` | `POST` `{ email, mot_de_passe }` | `200` `{ ok, utilisateur }` | `400` champs manquants, `401` e-mail inconnu ou mot de passe incorrect, `403` compte désactivé, `429` trop d'essais |
| `api/recuperation.php` | `POST` `{ email, code, mot_de_passe }` (le nouveau) | `200` `{ ok, utilisateur, code_recuperation }`, et l'élève est connecté | `400` champs incorrects (le code n'est pas consommé), `401` e-mail inconnu ou code incorrect, `403` compte désactivé, `429` trop d'essais |
| `api/nouveau-code.php` | `POST` `{ mot_de_passe }` | `200` `{ ok, code_recuperation }` | `400` mot de passe absent, `401` personne n'est connecté, `403` mot de passe incorrect, `429` trop d'essais |
| `api/deconnexion.php` | `POST`, sans corps | `200` `{ ok }`, même si personne n'était connecté | |
| `api/moi.php` | `GET` | `200` `{ utilisateur }` | `401` personne n'est connecté |
| `api/classe.php` | `POST` `{ utilisateur, classe }` | `200` `{ ok, utilisateur }` | `400` classe hors de la liste, `401` personne n'est connecté, `403` compte prof, `409` page ouverte pour un autre compte |
| `api/progression.php` | `GET` | `200` `{ utilisateur, progression }` | `401` personne n'est connecté |
| `api/progression.php` | `POST` `{ utilisateur?, progression }` | `200` `{ ok, ignorees, utilisateur, progression }` | `400` liste absente ou trop longue, `401` personne n'est connecté, `409` liste destinée à un autre compte |
| `api/seance.php` | `POST` `{ utilisateur, action }` : `etat`, `rejoindre` (`code`), et pour un prof ou l'admin `ouvrir` (`salle`, facultative), `fermer`, `annuler_echange` (`echange`), `lancer_echange` (`eleve`, `correcteur` : ids des comptes) ; ces quatre actions ne concernent que la session de ce prof | `200` `{ ok, acces, ouverte, salle, seance, autres }` (`ouverte` : au moins une session est ouverte ; `seance` : la session du prof ; `autres` : les sessions des autres profs, pour un prof ou l'admin seulement) | `400` code refusé ou échange impossible (le champ `erreur` dit pourquoi), `401`, `403` réservé aux profs, `409` autre compte, `429` trop d'essais |
| `api/badges.php` | `GET` | `200` `{ utilisateur, badges: [{ id, nom, famille, module, condition, obtenu, secret }] }` (ceux du compte connecté) | `401` personne n'est connecté |
| `api/comptes.php` | `POST` `{ utilisateur, action }` : `liste`, `supprimer` (`compte`, `mot_de_passe`) | `200` `{ ok, comptes }` | `400`, `401`, `403` pas admin ou mot de passe incorrect, `404` compte déjà supprimé, `409` autre compte, `429` trop d'essais |
| `api/ptp-historique.php` | `GET` (`?utilisateur=` facultatif) | `200` `{ utilisateur, echanges: [{ exo, role, verdict, termine_le }] }` (échanges terminés, du plus récent au plus ancien, 50 au maximum ; `role` : `corrige` ou `correcteur` ; jamais de nom d'un autre élève) | `400` identifiant invalide, `401` personne n'est connecté, `409` liste destinée à un autre compte |
| `api/github.php` | `GET` (`?utilisateur=` facultatif) ; `POST` `{ utilisateur, pseudo }` (pseudo vide : le retire) | `200` `{ utilisateur, pseudo }` (`pseudo` : texte ou `null`) | `400` identifiant invalide ou pseudo incorrect (`erreurs.pseudo`), `401` personne n'est connecté, `409` page ouverte pour un autre compte |

Les échanges PTP passent par `api/ptp.php`, décrit en tête du fichier.

Pour la connexion, la récupération, `classe.php` et `moi.php`, `utilisateur` contient `id`, `prenom`, `nom`, `classe` et `role` ; pour la progression, c'est seulement l'identifiant du compte (un nombre). Tous les scripts répondent aussi `405` (mauvaise méthode) et ceux qui peuvent échouer côté serveur `500`, sans détail technique : la cause est écrite dans le journal d'erreurs de PHP.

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

- Le `POST` reçoit une **liste** des réussites qui manquent au serveur. Il ajoute des réussites sans jamais en retirer, et renvoie toute la progression du compte.
- Un exo déjà réussi garde sa **première date enregistrée**, même si l'envoi en propose une plus ancienne.
- La **date du navigateur** est gardée si elle est valide : format ISO avec fuseau (`Z` ou `+02:00`), jour qui existe, entre 2020 et maintenant. Sinon, ou si elle est absente, le serveur met la sienne. Un poste dont l'horloge avance voit donc ses dates remplacées. Les dates sont renvoyées en temps universel, à la seconde.
- Une ligne est **ignorée** (et comptée dans `ignorees`) si l'identifiant est mal formé ou dépasse 100 caractères, ou si `reussi` ne vaut pas `true`. Le reste de la liste est enregistré. Le serveur ne vérifie pas que l'exo existe.
- **500 exos** au maximum par envoi ; au-delà, rien n'est enregistré. Le navigateur découpe donc les longues listes.
- `utilisateur`, facultatif dans l'envoi, désigne le compte auquel la liste est destinée. S'il ne correspond pas à celui de la session, rien n'est enregistré (`409`) : sur un poste partagé, la session a pu changer entre-temps.
- L'enregistrement est fait en une transaction : tout ou rien en cas de panne.

### Limite des essais de connexion

- Après **5 échecs en 15 minutes** sur un même e-mail, la connexion est refusée (`429`, avec l'en-tête `Retry-After` en secondes), même avec le bon mot de passe.
- Les essais faits pendant le blocage ne sont pas comptés : le délai ne s'allonge pas.
- Les e-mails inconnus comptent aussi. Une connexion réussie efface les échecs de cet e-mail.
- On compte **par e-mail** et non par adresse IP : à l'IUT, toute une salle peut sortir avec la même IP. En contrepartie, quelqu'un peut bloquer le compte d'un autre pendant 15 minutes.
- Pour débloquer sans attendre, dans phpMyAdmin : `DELETE FROM tentatives_connexion WHERE email = '…';`
- Les tentatives de plus d'un jour sont effacées à la connexion suivante.
- Les messages disent si c'est l'e-mail ou le mot de passe qui ne va pas. C'est un choix : plus clair pour l'élève, mais il permet de savoir quels e-mails ont un compte.

Les deux scripts du mot de passe oublié suivent la même règle (5 échecs en 15 minutes) :

- **`recuperation.php`** compte les codes refusés **à part** (table `tentatives_recuperation`) : un élève bloqué à la connexion peut encore utiliser son code, et une récupération réussie lève les deux blocages. Pour débloquer à la main : `DELETE FROM tentatives_recuperation WHERE email = '…';`
- **`nouveau-code.php`** et **`comptes.php`** (suppression) partagent le compteur de la **connexion**, puisqu'on y devine le même mot de passe.

### Session

- Elle dure **24 h** à partir de la saisie du mot de passe, vérifiées aussi par le serveur.
- Cookie `piscine_session` : `HttpOnly`, `SameSite=Lax`, `Secure` en HTTPS seulement (pour que le développement local en HTTP marche), et limité au dossier de l'application.
- L'identifiant de session change à la connexion.
- Un compte supprimé ou désactivé perd sa session à son prochain appel de `moi.php`, `progression.php`, `classe.php`, `nouveau-code.php`, `ptp.php`, `ptp-historique.php`, `github.php`, `seance.php` ou `comptes.php`. **Tout script réservé aux connectés doit faire la même vérification**, avec `compteConnecte($pdo)` de `api/session.php`.

Limites sur le serveur partagé de l'IUT :

- si son nettoyage des sessions est réglé plus court, des sessions peuvent disparaître **avant** les 24 h ;
- limiter le cookie à notre dossier réduit l'exposition, mais **ne protège pas complètement** des autres sites du même domaine.

## Supprimer des données

La page Confidentialité promet deux choses : la suppression **sur demande**, et la suppression de **toutes les données à la fin du prototype, au plus tard le 31/08/2027**. Une suppression est **définitive**.

⚠️ **Supprimer seulement la ligne dans `users` ne suffit pas** : les échanges restent, avec la copie du code de l'élève, et les essais refusés gardent son e-mail et son adresse IP.

### Un élève qui le demande

**Vérifier d'abord que la demande vient bien de lui.**

#### Avec le panneau admin (à préférer)

Panneau admin → « Voir les comptes » → « Supprimer » à côté du compte, puis saisir **son propre mot de passe admin**. On ne peut pas supprimer le compte avec lequel on est connecté.

Le panneau ([api/comptes.php](../api/comptes.php)) efface en une fois :

- le compte, sa progression, son état PTP, ses exos validés et son entraînement ;
- ses échanges comme élève corrigé, avec la copie de son code et le détail de leurs tirages ;
- ses entrées dans les sessions de cours et ses codes de session refusés ;
- ses essais de connexion et de récupération refusés ;
- les messages gardés chez d'autres élèves qui commencent par son prénom.

S'il était en plein échange, l'autre élève est libéré. Les échanges où il était **correcteur** restent, sans son identifiant : ils appartiennent à l'historique de l'autre élève. Le détail de ces tirages peut encore contenir son ancien numéro de compte, qui ne mène plus à personne.

#### Avec phpMyAdmin (si le panneau ne marche pas)

Choisir la base, onglet **SQL**, **vider la zone de texte**. Remplacer `eleve@exemple.fr` **partout**.

1. Regarder de quel compte il s'agit. S'il n'y a aucune ligne, l'e-mail est faux :

```sql
SELECT id, prenom, nom, classe FROM users WHERE email = 'eleve@exemple.fr';
```

2. Exécuter les cinq instructions **ensemble**, dans cet ordre (le compte en dernier). La première efface les messages des autres élèves qui commencent par son prénom :

```sql
UPDATE ptp_eleves p JOIN users u ON u.email = 'eleve@exemple.fr'
  SET p.message = '' WHERE LEFT(p.message, CHAR_LENGTH(u.prenom) + 1) = CONCAT(u.prenom, ' ');
DELETE FROM ptp_echanges WHERE eleve_id = (SELECT id FROM users WHERE email = 'eleve@exemple.fr');
DELETE FROM tentatives_connexion WHERE email = 'eleve@exemple.fr';
DELETE FROM tentatives_recuperation WHERE email = 'eleve@exemple.fr';
DELETE FROM users WHERE email = 'eleve@exemple.fr';
```

La suppression du compte emporte le reste, dont ses entrées dans les sessions et ses codes de session refusés. Un élève qui était en échange avec lui est libéré à son prochain passage sur la page des exos.

#### Vérifier (après l'une ou l'autre méthode)

Les trois nombres doivent être à `0`. Les autres données sont liées au compte : la base les supprime ou en retire son numéro.

```sql
SELECT
 (SELECT COUNT(*) FROM users WHERE email = 'eleve@exemple.fr') AS comptes,
 (SELECT COUNT(*) FROM tentatives_connexion WHERE email = 'eleve@exemple.fr') AS connexions,
 (SELECT COUNT(*) FROM tentatives_recuperation WHERE email = 'eleve@exemple.fr') AS recuperations;
```

### Toutes les données, à la fin du prototype

1. **Fermer le site** : retirer le dossier `api/` du serveur avec FileZilla, pour que plus personne ne puisse s'inscrire ou envoyer de données.
2. Vider la base, comptes des profs et de l'admin compris :

```sql
DELETE FROM ptp_echanges;
DELETE FROM tentatives_connexion;
DELETE FROM tentatives_recuperation;
DELETE FROM seances;
DELETE FROM users;
```

3. Vérifier que les douze tables sont vides (chaque ligne doit afficher `0`) :

```sql
SELECT 'users' AS nom_table, COUNT(*) AS nombre FROM users
UNION ALL SELECT 'progression', COUNT(*) FROM progression
UNION ALL SELECT 'tentatives_connexion', COUNT(*) FROM tentatives_connexion
UNION ALL SELECT 'tentatives_recuperation', COUNT(*) FROM tentatives_recuperation
UNION ALL SELECT 'ptp_eleves', COUNT(*) FROM ptp_eleves
UNION ALL SELECT 'ptp_validations', COUNT(*) FROM ptp_validations
UNION ALL SELECT 'ptp_echanges', COUNT(*) FROM ptp_echanges
UNION ALL SELECT 'ptp_tirages', COUNT(*) FROM ptp_tirages
UNION ALL SELECT 'ptp_entrainement', COUNT(*) FROM ptp_entrainement
UNION ALL SELECT 'seances', COUNT(*) FROM seances
UNION ALL SELECT 'seance_participants', COUNT(*) FROM seance_participants
UNION ALL SELECT 'tentatives_seance', COUNT(*) FROM tentatives_seance;
```

4. Supprimer aussi les **copies faites ailleurs** : exports de phpMyAdmin, listes d'élèves ou captures d'écran sur un ordinateur.
5. Demander à l'IUT s'il existe des **sauvegardes** de la base, et combien de temps elles sont gardées : Piscine ne les gère pas.

Une nouvelle table contenant des données d'élèves doit être ajoutée à ces deux procédures **et** à `api/comptes.php`.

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
6. Reprise du travail fait sans compte et synchronisation de la progression.
7. Documentation de l'installation locale.
