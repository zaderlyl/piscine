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

// La session ouverte ({ code, salle, ouverte_le, participants }), ou null.
function seanceOuverte(PDO $pdo): ?array
{
    $ligne = $pdo->query(
        'SELECT code, salle, UNIX_TIMESTAMP(ouverte_le) AS ouverte_le,
                (SELECT COUNT(*) FROM seance_participants p WHERE p.seance_id = s.id) AS participants
         FROM seances s WHERE fermee_le IS NULL ORDER BY id DESC LIMIT 1'
    )->fetch();
    return $ligne ? [
        'code' => $ligne['code'],
        'salle' => $ligne['salle'],
        'ouverte_le' => (int) $ligne['ouverte_le'] * 1000,
        'participants' => (int) $ligne['participants'],
    ] : null;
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

// Les comptes entrés dans la session ouverte, rangés par classe puis par nom.
// « present » : la page des exos a donné signe de vie depuis moins de $delaiPresenceMs.
// « dernier_exo » : le dernier exo réussi enregistré sur le serveur, ou null.
function seanceEntres(PDO $pdo, int $now, int $delaiPresenceMs): array
{
    $requete = $pdo->prepare(
        'SELECT u.prenom, u.nom, u.classe, u.role,
                COALESCE(p.dernier_signal >= ?, 0) AS present,
                (SELECT g.exo FROM progression g WHERE g.user_id = u.id AND g.reussi = 1
                 ORDER BY g.date_reussite DESC, g.exo DESC LIMIT 1) AS dernier_exo
         FROM users u LEFT JOIN ptp_eleves p ON p.user_id = u.id
         WHERE EXISTS (SELECT 1 FROM seance_participants i JOIN seances s ON s.id = i.seance_id
                       WHERE i.user_id = u.id AND s.fermee_le IS NULL)
         ORDER BY u.classe, u.nom, u.prenom, u.id'
    );
    $requete->execute([$now - $delaiPresenceMs]);
    return array_map(fn (array $l): array => [
        'prenom' => $l['prenom'], 'nom' => $l['nom'], 'classe' => $l['classe'], 'role' => $l['role'],
        'present' => (bool) $l['present'], 'dernier_exo' => $l['dernier_exo'],
    ], $requete->fetchAll());
}

// Les échanges PTP en cours. Le code à 6 chiffres n'est pas lu : seul le correcteur le reçoit.
function seanceEchanges(PDO $pdo, array $etatsActifs): array
{
    $actifs = "'" . implode("','", $etatsActifs) . "'";
    $requete = $pdo->query(
        "SELECT x.id, x.etat, x.exo, x.cree_le,
                CONCAT(e.prenom, ' ', e.nom) AS eleve, CONCAT(c.prenom, ' ', c.nom) AS correcteur
         FROM ptp_echanges x
         LEFT JOIN users e ON e.id = x.eleve_id LEFT JOIN users c ON c.id = x.correcteur_id
         WHERE x.etat IN ($actifs) ORDER BY x.id"
    );
    return array_map(fn (array $l): array => [
        'id' => (int) $l['id'], 'etat' => $l['etat'], 'exo' => $l['exo'], 'depuis' => (int) $l['cree_le'],
        'eleve' => $l['eleve'], 'correcteur' => $l['correcteur'],
    ], $requete->fetchAll());
}
