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

// La session ouverte ({ code, ouverte_le, participants }), ou null.
function seanceOuverte(PDO $pdo): ?array
{
    $ligne = $pdo->query(
        'SELECT code, UNIX_TIMESTAMP(ouverte_le) AS ouverte_le,
                (SELECT COUNT(*) FROM seance_participants p WHERE p.seance_id = s.id) AS participants
         FROM seances s WHERE fermee_le IS NULL ORDER BY id DESC LIMIT 1'
    )->fetch();
    return $ligne ? [
        'code' => $ligne['code'],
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
