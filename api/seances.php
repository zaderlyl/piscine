<?php
declare(strict_types=1);

// Fonctions des sessions de cours (tables seances, seance_participants et tentatives_seance).

// Sans O, 0, I ni 1 : le code se lit au tableau et se recopie sans hésiter.
const SEANCE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const SEANCE_LONGUEUR_CODE = 6;

// Après SEANCE_ESSAIS_MAX codes faux en SEANCE_FENETRE_MINUTES, le compte doit attendre.
const SEANCE_ESSAIS_MAX = 10;
const SEANCE_FENETRE_MINUTES = 5;

function seanceNouveauCode(): string
{
    $code = '';
    for ($i = 0; $i < SEANCE_LONGUEUR_CODE; $i++) {
        $code .= SEANCE_ALPHABET[random_int(0, strlen(SEANCE_ALPHABET) - 1)];
    }
    return $code;
}

// Les minuscules et les espaces tapés par l'élève ne comptent pas ; trop long : refusé.
function seanceNormaliserCode(string $saisie): string
{
    $code = strtoupper((string) preg_replace('/\s+/', '', $saisie));
    return strlen($code) > SEANCE_LONGUEUR_CODE ? '?' : $code;
}

// Longueur maximale de la salle (la colonne seances.salle fait 20 caractères).
const SEANCE_SALLE_MAX = 20;

// La salle saisie par l'admin : texte libre et facultatif (« A102 »). Renvoie null si elle est vide.
// Les espaces en trop et les caractères de contrôle sont retirés, la longueur est limitée.
// Une valeur qui n'est pas du texte, ou pas de l'UTF-8 valide, est refusée (false).
function seanceNormaliserSalle(mixed $saisie): string|false|null
{
    if ($saisie === null) {
        return null;
    }
    if (!is_string($saisie) || !mb_check_encoding($saisie, 'UTF-8')) {
        return false;
    }
    $salle = preg_replace('/[\p{Cc}\p{Cf}]/u', '', $saisie);
    $salle = trim(preg_replace('/\s+/u', ' ', (string) $salle));
    $salle = mb_substr($salle, 0, SEANCE_SALLE_MAX);
    return $salle === '' ? null : $salle;
}

// Plusieurs sessions peuvent être ouvertes en même temps : chaque prof (compte admin) a la sienne
// (colonne « ouverte_par »), une seule à la fois. Il voit les autres sans pouvoir les gérer.

// Une session ouverte, par son identifiant : { id, code, salle, ouverte_le (ms), participants }, ou null.
function seanceParId(PDO $pdo, int $id): ?array
{
    $requete = $pdo->prepare(
        'SELECT s.id, s.code, s.salle, UNIX_TIMESTAMP(s.ouverte_le) AS ouverte_le,
                (SELECT COUNT(*) FROM seance_participants p WHERE p.seance_id = s.id) AS participants
         FROM seances s WHERE s.id = ? AND s.fermee_le IS NULL'
    );
    $requete->execute([$id]);
    $ligne = $requete->fetch();
    return $ligne ? [
        'id' => (int) $ligne['id'],
        'code' => $ligne['code'],
        'salle' => $ligne['salle'],
        'ouverte_le' => (int) $ligne['ouverte_le'] * 1000,
        'participants' => (int) $ligne['participants'],
    ] : null;
}

// L'identifiant de la session ouverte par ce prof, ou null.
function seanceDuProf(PDO $pdo, int $prof): ?int
{
    $requete = $pdo->prepare(
        'SELECT id FROM seances WHERE ouverte_par = ? AND fermee_le IS NULL ORDER BY id DESC LIMIT 1'
    );
    $requete->execute([$prof]);
    $id = $requete->fetchColumn();
    return $id === false ? null : (int) $id;
}

// Y a-t-il au moins une session ouverte sur le serveur ?
function uneSeanceEstOuverte(PDO $pdo): bool
{
    return $pdo->query('SELECT 1 FROM seances WHERE fermee_le IS NULL LIMIT 1')->fetchColumn() !== false;
}

// Les sessions ouvertes par les autres profs, en lecture seule : ni code ni liste d'élèves.
// « prof » : null si le compte du prof a été supprimé.
function seancesDesAutres(PDO $pdo, int $prof): array
{
    $requete = $pdo->prepare(
        "SELECT CONCAT(u.prenom, ' ', u.nom) AS prof, s.salle, UNIX_TIMESTAMP(s.ouverte_le) AS ouverte_le,
                (SELECT COUNT(*) FROM seance_participants p WHERE p.seance_id = s.id) AS participants
         FROM seances s LEFT JOIN users u ON u.id = s.ouverte_par
         WHERE s.fermee_le IS NULL AND (s.ouverte_par IS NULL OR s.ouverte_par <> ?)
         ORDER BY s.id"
    );
    $requete->execute([$prof]);
    return array_map(fn (array $l): array => [
        'prof' => $l['prof'], 'salle' => $l['salle'],
        'ouverte_le' => (int) $l['ouverte_le'] * 1000, 'participants' => (int) $l['participants'],
    ], $requete->fetchAll());
}

// L'identifiant de la session ouverte où ce compte est entré, ou null.
function seanceDeCompte(PDO $pdo, int $compte): ?int
{
    $requete = $pdo->prepare(
        'SELECT s.id FROM seances s JOIN seance_participants p ON p.seance_id = s.id
         WHERE p.user_id = ? AND s.fermee_le IS NULL ORDER BY s.id DESC LIMIT 1'
    );
    $requete->execute([$compte]);
    $id = $requete->fetchColumn();
    return $id === false ? null : (int) $id;
}

// Secondes à attendre après trop de codes faux, ou null. Les vieux essais sont effacés.
function seanceAttente(PDO $pdo, int $compte): ?int
{
    $pdo->exec('DELETE FROM tentatives_seance WHERE date_tentative < NOW() - INTERVAL 1 DAY');
    $requete = $pdo->prepare(
        'SELECT COUNT(*) AS nombre,
                TIMESTAMPDIFF(SECOND, NOW(), MIN(date_tentative) + INTERVAL ' . SEANCE_FENETRE_MINUTES . ' MINUTE) AS attente
         FROM tentatives_seance
         WHERE user_id = ? AND date_tentative > NOW() - INTERVAL ' . SEANCE_FENETRE_MINUTES . ' MINUTE'
    );
    $requete->execute([$compte]);
    $essais = $requete->fetch();
    return (int) $essais['nombre'] >= SEANCE_ESSAIS_MAX ? max(1, (int) $essais['attente']) : null;
}

// Les comptes entrés dans une session, rangés par classe puis par nom.
// « entree » : l'heure d'entrée dans la session (ms).
// « present » : la page des exos a donné signe de vie depuis moins de $delaiPresenceMs.
// « dernier_exo » : le dernier exo réussi enregistré sur le serveur, ou null.
// « reussis » : le nombre d'exos réussis enregistrés sur le serveur.
// « id » : le compte (pour désigner un élève au prof). « etat_ptp » : où en est son échange PTP (null sans
// ligne PTP). « bloque » : l'exo qui attend un échange (il l'empêche d'avancer), ou null.
function seanceEntres(PDO $pdo, int $now, int $delaiPresenceMs, int $seance): array
{
    $requete = $pdo->prepare(
        'SELECT u.id, u.prenom, u.nom, u.classe, u.role, p.etat AS etat_ptp, p.exo_en_attente,
                (SELECT UNIX_TIMESTAMP(i2.rejointe_le) FROM seance_participants i2
                 WHERE i2.user_id = u.id AND i2.seance_id = ?) AS entree,
                COALESCE(p.dernier_signal >= ?, 0) AS present,
                (SELECT g.exo FROM progression g WHERE g.user_id = u.id AND g.reussi = 1
                 ORDER BY g.date_reussite DESC, g.exo DESC LIMIT 1) AS dernier_exo,
                (SELECT COUNT(*) FROM progression r WHERE r.user_id = u.id AND r.reussi = 1) AS reussis
         FROM users u LEFT JOIN ptp_eleves p ON p.user_id = u.id
         WHERE EXISTS (SELECT 1 FROM seance_participants i WHERE i.user_id = u.id AND i.seance_id = ?)
         ORDER BY u.classe, u.nom, u.prenom, u.id'
    );
    $requete->execute([$seance, $now - $delaiPresenceMs, $seance]);
    return array_map(fn (array $l): array => [
        'id' => (int) $l['id'], 'prenom' => $l['prenom'], 'nom' => $l['nom'], 'classe' => $l['classe'],
        'role' => $l['role'], 'etat_ptp' => $l['etat_ptp'], 'bloque' => $l['exo_en_attente'],
        'entree' => (int) $l['entree'] * 1000,
        'present' => (bool) $l['present'], 'dernier_exo' => $l['dernier_exo'], 'reussis' => (int) $l['reussis'],
    ], $requete->fetchAll());
}

// Les échanges PTP en cours d'une session (un des deux élèves y est entré). Le code à 6 chiffres n'est
// pas lu : seul le correcteur le reçoit.
function seanceEchanges(PDO $pdo, array $etatsActifs, int $seance): array
{
    $actifs = "'" . implode("','", $etatsActifs) . "'";
    $requete = $pdo->prepare(
        "SELECT x.id, x.etat, x.exo, x.cree_le,
                CONCAT(e.prenom, ' ', e.nom) AS eleve, CONCAT(c.prenom, ' ', c.nom) AS correcteur
         FROM ptp_echanges x
         LEFT JOIN users e ON e.id = x.eleve_id LEFT JOIN users c ON c.id = x.correcteur_id
         WHERE x.etat IN ($actifs)
           AND (x.eleve_id IN (SELECT user_id FROM seance_participants WHERE seance_id = :seance_e)
                OR x.correcteur_id IN (SELECT user_id FROM seance_participants WHERE seance_id = :seance_c))
         ORDER BY x.id"
    );
    $requete->execute([':seance_e' => $seance, ':seance_c' => $seance]);
    return array_map(fn (array $l): array => [
        'id' => (int) $l['id'], 'etat' => $l['etat'], 'exo' => $l['exo'], 'depuis' => (int) $l['cree_le'],
        'eleve' => $l['eleve'], 'correcteur' => $l['correcteur'],
    ], $requete->fetchAll());
}
