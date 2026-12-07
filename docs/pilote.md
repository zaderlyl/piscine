# Premier pilote : une séance centrée sur le PTP

Ces règles sont des **choix faits sans l'avis de l'équipe : ils pourront être modifiés**.

## Objectif

Vérifier que les échanges PTP **fonctionnent** en salle et que les élèves les trouvent **utiles**.

- **Public** : 10 à 15 élèves.
- **Durée** : une seule séance d'au moins 1 h, plus si possible.
- **Hors objectif** : terminer le module HTML. Le pilote sur le module complet viendra plus tard.

## Critères de réussite

Fixés **avant** la séance. Ce sont des points de départ : aucun résultat avec de vrais élèves n'existe encore.

| Critère | Seuil | Mesure |
|---|---|---|
| **Participation** | au moins **80 %** des élèves vivent au moins un échange terminé, comme élève corrigé ou comme correcteur | requête 2 |
| **Fiabilité** | au moins **70 %** des échanges vont jusqu'au verdict, sans compter les échanges reportés par le système | requête 3 |
| **Blocages** | **aucun** élève bloqué par un bug au point de devoir intervenir dans la base ou d'arrêter la séance | observation en salle |
| **Utilité** | au moins **70 %** des répondants mettent **4 ou 5** à la question 1 | questionnaire |

Les blocages font partie du critère de fiabilité : il faut respecter les deux seuils. La séance est réussie si participation, fiabilité (blocages compris) et utilité sont atteintes.

## Déroulé (1 h)

### Avant la séance

- [ ] Données de test nettoyées et code d'inscription changé ([#186](https://github.com/zaderlyl/piscine/issues/186)), pour que les mesures ne portent que sur la séance.
- [ ] `ptp_toujours` à `false` dans la configuration du serveur : le tirage doit être le vrai.
- [ ] Questionnaires imprimés, un par élève.
- [ ] Panneau admin prêt, dans une fenêtre à part ([serveur et comptes](serveur-et-comptes.md#sessions-de-cours-et-panneau-admin)).

### Pendant la séance

| Temps | Étape |
|---|---|
| 0 à 10 min | Présenter le PTP, faire créer les comptes (code d'inscription donné à l'oral ; chaque élève garde son code de récupération), ouvrir la session et donner son code. |
| 10 à 50 min | Exercices et échanges. Noter chaque blocage (voir ci-dessous). |
| 50 à 55 min | Annoncer la fin, puis attendre qu'il n'y ait plus d'échange en cours dans le panneau. **Fermer la session seulement ensuite** : la fermeture interrompt les échanges, qui comptent alors comme non terminés. |
| 55 à 60 min | Questionnaire, ramassé avant le départ. |

S'il y a plus d'une heure, allonger l'étape des exercices. Garder une **seule session ouverte** du début à la fin : le panneau en accepte plusieurs (une par prof), mais les requêtes de mesure ci-dessous portent sur une session.

Pour chaque blocage, noter : l'heure, ce que l'élève faisait, ce qui s'est affiché, et comment on s'en est sorti (relance, bouton « Annuler » du panneau, autre). Ne pas noter de nom dans ce qui sera publié : le dépôt est public.

## Mesurer après la séance

Dans phpMyAdmin, choisir la base, onglet **SQL**, et **vider la zone de texte**. Ces requêtes lisent seulement, elles ne modifient rien.

Faire les mesures **avant de supprimer un compte** : la suppression efface ses entrées dans la session et les échanges où il était corrigé.

### 1. Trouver le numéro de la session

```sql
SELECT s.id, s.ouverte_le, s.fermee_le,
       (SELECT COUNT(*) FROM seance_participants p JOIN users u ON u.id = p.user_id
        WHERE p.seance_id = s.id AND u.role = 'eleve') AS eleves
FROM seances s
ORDER BY s.id DESC
LIMIT 10;
```

Dans les requêtes 2 et 3, remplacer le `0` de la première ligne par ce numéro, puis exécuter **les deux instructions ensemble**.

### 2. Participation

```sql
SET @seance = 0;
SELECT COUNT(*) AS eleves,
       COALESCE(SUM(avec_echange), 0) AS avec_un_echange_termine,
       ROUND(100 * SUM(avec_echange) / NULLIF(COUNT(*), 0)) AS pourcentage
FROM (
    SELECT EXISTS (
               SELECT 1 FROM ptp_echanges e
               WHERE e.etat = 'termine' AND (e.eleve_id = u.id OR e.correcteur_id = u.id)
                 AND e.cree_le >= UNIX_TIMESTAMP(s.ouverte_le) * 1000
                 AND (s.fermee_le IS NULL OR e.cree_le < (UNIX_TIMESTAMP(s.fermee_le) + 1) * 1000)
           ) AS avec_echange
    FROM seances s
    JOIN seance_participants p ON p.seance_id = s.id
    JOIN users u ON u.id = p.user_id AND u.role = 'eleve'
    WHERE s.id = @seance
) AS participants;
```

### 3. Fiabilité

```sql
SET @seance = 0;
SELECT COUNT(*) AS echanges,
       COALESCE(SUM(e.etat = 'termine'), 0) AS jusqu_au_verdict,
       ROUND(100 * SUM(e.etat = 'termine') / NULLIF(COUNT(*), 0)) AS pourcentage,
       COALESCE(SUM(e.etat = 'annule'), 0) AS annules,
       COALESCE(SUM(e.etat = 'perdu'), 0) AS sans_correcteur,
       COALESCE(SUM(e.etat = 'expire'), 0) AS interrompus
FROM ptp_echanges e
JOIN seances s ON s.id = @seance
 AND e.cree_le >= UNIX_TIMESTAMP(s.ouverte_le) * 1000
 AND (s.fermee_le IS NULL OR e.cree_le < (UNIX_TIMESTAMP(s.fermee_le) + 1) * 1000)
WHERE e.etat <> 'reporte';
```

Chaque relance d'une recherche compte comme un nouvel échange.

## Questionnaire

**Sur papier et sans nom**, à la fin de la séance. Les élèves qui n'ont vécu aucun échange laissent les questions 1 à 3 vides : ils ne comptent pas dans le critère « Utilité ».

Après la séance, ne publier que des résultats regroupés. Les réponses libres peuvent permettre de reconnaître quelqu'un : les résumer sans les recopier. Détruire les feuilles à la fin du prototype.

À copier et imprimer :

---

**Piscine : ton avis sur les échanges** (sans nom)

Si tu n'as vécu aucun échange, laisse les questions 1 à 3 vides. Pour les notes : 1 = pas du tout d'accord, 5 = tout à fait d'accord.

**1. L'échange m'a aidé à mieux comprendre.**

1 — 2 — 3 — 4 — 5

**2. Je savais quoi faire à chaque étape de l'échange.**

1 — 2 — 3 — 4 — 5

Quelle étape posait problème ?

&nbsp;

**3. J'étais à l'aise…** (si tu n'as pas vécu l'une des deux situations, laisse sa note vide)

… pour corriger quelqu'un : 1 — 2 — 3 — 4 — 5

… pour être corrigé : 1 — 2 — 3 — 4 — 5

**4. Qu'est-ce qui t'a le plus gêné ou frustré ?**

&nbsp;

&nbsp;

**5. Qu'est-ce que tu changerais en priorité ?**

&nbsp;

&nbsp;

---
