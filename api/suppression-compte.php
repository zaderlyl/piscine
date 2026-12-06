<?php
declare(strict_types=1);

// Efface un compte et toutes ses données. Utilisé par le panneau admin (comptes.php) et par un élève
// qui supprime son propre compte (supprimer-compte.php).
// Usage :
//     require_once __DIR__ . '/suppression-compte.php';
//     supprimerCompte($pdo, ['id' => ..., 'email' => ..., 'prenom' => ...], $maintenantEnMs);

require_once __DIR__ . '/ptp-stockage.php';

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
