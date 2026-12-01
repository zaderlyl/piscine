<?php
declare(strict_types=1);

// La gestion des comptes du panneau admin : les voir et en supprimer un avec toutes ses données.
// Requête : POST avec un corps JSON { utilisateur, action, ... }
//   « utilisateur » : le compte de la page (voir progression.php). Actions :
//     liste                                  tous les comptes
//     supprimer { compte, mot_de_passe }     « compte » : son numéro ; le mot de passe de l'admin
//                                            est redemandé à chaque fois
// Réponses : 200 { ok, comptes: [{ id, prenom, nom, email, classe, role }] } (à jour après une
//            suppression), 400 demande mal formée, mot de passe absent ou compte de l'admin
//            connecté, 401 personne n'est connecté, 403 pas admin, ou mot de passe incorrect
//            (avec « erreurs.mot_de_passe »), 404 compte déjà supprimé, 405 mauvaise méthode,
//            409 la page est à un autre compte, 429 trop d'essais, 500 erreur du serveur.

require_once __DIR__ . '/outils.php';
require_once __DIR__ . '/session.php';
require_once __DIR__ . '/ptp-stockage.php';

// La même limite qu'à la connexion, et le même compteur : c'est le même mot de passe qu'on devine.
const ESSAIS_MAX = 5;
const FENETRE_MINUTES = 15;

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    repondreJson(405, ['erreur' => "Méthode non autorisée : utilise POST."]);
}

$donnees = lireCorpsJson();
$action = $donnees['action'] ?? null;
if ($action !== 'liste' && $action !== 'supprimer') {
    repondreJson(400, ['erreur' => "Action inconnue."]);
}

function listeComptes(PDO $pdo): array
{
    $lignes = $pdo->query(
        'SELECT id, prenom, nom, email, classe, role FROM users ORDER BY role, classe, nom, prenom, id'
    )->fetchAll();
    return array_map(fn (array $l): array => ['id' => (int) $l['id']] + $l, $lignes);
}

// S'arrête (par une réponse d'erreur) si le mot de passe de l'admin n'est pas le bon.
function exigerMotDePasse(PDO $pdo, int $admin, string $motDePasse): void
{
    if ($motDePasse === '') {
        $message = "Entre ton mot de passe.";
        repondreJson(400, ['erreur' => $message, 'erreurs' => ['mot_de_passe' => $message]]);
    }
    $requete = $pdo->prepare('SELECT email, mot_de_passe_hash FROM users WHERE id = ?');
    $requete->execute([$admin]);
    $compte = $requete->fetch();
    $email = $compte['email'];

    // Un seul essai à la fois par e-mail (même verrou qu'à la connexion).
    $requete = $pdo->prepare('SELECT GET_LOCK(?, 5)');
    $requete->execute(['piscine_cnx_' . sha1($email)]);
    if ((int) $requete->fetchColumn() !== 1) {
        throw new RuntimeException("Verrou de connexion indisponible.");
    }

    $requete = $pdo->prepare(
        'SELECT COUNT(*) AS nombre,
                TIMESTAMPDIFF(SECOND, NOW(), MIN(date_tentative) + INTERVAL ' . FENETRE_MINUTES . ' MINUTE) AS attente
         FROM tentatives_connexion
         WHERE email = ? AND date_tentative > NOW() - INTERVAL ' . FENETRE_MINUTES . ' MINUTE'
    );
    $requete->execute([$email]);
    $echecs = $requete->fetch();
    if ((int) $echecs['nombre'] >= ESSAIS_MAX) {
        $attente = max(1, (int) $echecs['attente']);
        header('Retry-After: ' . $attente);
        repondreJson(429, ['erreur' => "Trop d'essais. Réessaie dans " . (int) ceil($attente / 60) . " min."]);
    }
    if (!password_verify($motDePasse, $compte['mot_de_passe_hash'])) {
        $pdo->prepare('INSERT INTO tentatives_connexion (email, ip) VALUES (?, ?)')
            ->execute([$email, substr($_SERVER['REMOTE_ADDR'] ?? '', 0, 45)]);
        $message = "Mot de passe incorrect.";
        repondreJson(403, ['erreur' => $message, 'erreurs' => ['mot_de_passe' => $message]]);
    }
    $pdo->prepare('DELETE FROM tentatives_connexion WHERE email = ?')->execute([$email]);
}

// Efface toutes les données d'un compte : tout ou rien. La même liste est dans
// docs/serveur-et-comptes.md : une nouvelle table contenant des données d'élèves va dans les deux.
// $cible : { id, email, prenom }
function supprimerCompte(PDO $pdo, array $cible, int $now): void
{
    $id = (int) $cible['id'];
    ptpVerrouiller($pdo);    // aucun tirage pendant la suppression
    $pdo->beginTransaction();

    // En plein échange : l'autre élève est libéré ; son exo reste en attente s'il était corrigé
    $actifs = "'" . implode("','", PTP_ETATS_ACTIFS) . "'";
    $requete = $pdo->prepare(
        "SELECT id FROM ptp_echanges WHERE (eleve_id = ? OR correcteur_id = ?) AND etat IN ($actifs)"
    );
    $requete->execute([$id, $id]);
    foreach ($requete->fetchAll(PDO::FETCH_COLUMN) as $echange) {
        ptpInterrompre(
            $pdo, $now, "L'échange est interrompu. Relance la recherche.", "L'échange est interrompu.",
            (int) $echange
        );
    }

    // Les messages gardés chez les autres qui commencent par son prénom (« … n'est pas venu »).
    // Un homonyme perd au pire un message.
    $pdo->prepare("UPDATE ptp_eleves SET message = '' WHERE LEFT(message, CHAR_LENGTH(?) + 1) = CONCAT(?, ' ')")
        ->execute([$cible['prenom'], $cible['prenom']]);

    // Ses échanges contiennent la copie de son code ; leurs tirages partent avec eux.
    $pdo->prepare('DELETE FROM ptp_echanges WHERE eleve_id = ?')->execute([$id]);
    // Les essais refusés gardent son e-mail et son adresse IP.
    $pdo->prepare('DELETE FROM tentatives_connexion WHERE email = ?')->execute([$cible['email']]);
    $pdo->prepare('DELETE FROM tentatives_recuperation WHERE email = ?')->execute([$cible['email']]);
    // Le compte emporte le reste (progression, PTP, sessions de cours). Les échanges où il était
    // correcteur restent, sans son numéro : ils font partie de l'historique de l'autre élève.
    $pdo->prepare('DELETE FROM users WHERE id = ?')->execute([$id]);
    $pdo->commit();
}

try {
    header('Cache-Control: no-store');
    $pdo = connecterBase();
    $compte = compteConnecte($pdo);
    if ($compte === null) {
        repondreJson(401, ['erreur' => "Tu n'es pas connecté."]);
    }
    $moi = (int) $compte['id'];
    session_write_close();

    if (($donnees['utilisateur'] ?? null) !== $moi) {
        repondreJson(409, ['erreur' => "Cette page est ouverte pour un autre compte."]);
    }
    if ($compte['role'] !== 'admin') {
        repondreJson(403, ['erreur' => "Réservé à l'admin."]);
    }

    if ($action === 'supprimer') {
        $numero = $donnees['compte'] ?? null;
        if (!is_int($numero) || $numero < 1) {
            repondreJson(400, ['erreur' => "Compte inconnu."]);
        }
        if ($numero === $moi) {
            repondreJson(400, ['erreur' => "Tu ne peux pas supprimer ton propre compte."]);
        }
        exigerMotDePasse($pdo, $moi, is_string($donnees['mot_de_passe'] ?? null) ? $donnees['mot_de_passe'] : '');
        $requete = $pdo->prepare('SELECT id, email, prenom FROM users WHERE id = ?');
        $requete->execute([$numero]);
        $cible = $requete->fetch();
        if (!$cible) {
            repondreJson(404, ['erreur' => "Ce compte n'existe plus."]);
        }
        supprimerCompte($pdo, $cible, (int) floor(microtime(true) * 1000));
    }

    repondreJson(200, ['ok' => true, 'comptes' => listeComptes($pdo)]);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('comptes : ' . $e->getMessage());
    repondreJson(500, ['erreur' => "Erreur du serveur. Réessaie plus tard."]);
}
