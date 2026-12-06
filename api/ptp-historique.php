<?php
declare(strict_types=1);

// L'historique des échanges PTP du compte connecté : ceux où il a été corrigé et ceux où il a corrigé.
// Requête : GET. Champ facultatif « utilisateur » (dans l'adresse) : le compte auquel la liste est destinée.
// Réponses : 200 { utilisateur, echanges: [{ exo, role, verdict, termine_le }] }
//            (role : « corrige » ou « correcteur » ; verdict : « bon », « erreur » ou null ;
//            termine_le en millisecondes ; du plus récent au plus ancien, 50 au maximum),
//            400 identifiant de compte invalide, 401 personne n'est connecté, 405 mauvaise méthode,
//            409 liste destinée à un autre compte, 500 erreur du serveur.
// Seuls les échanges terminés sont listés. Jamais de nom d'un autre élève ni de copie de code :
// l'autre personne reste « un camarade ».

require_once __DIR__ . '/outils.php';
require_once __DIR__ . '/session.php';

const HISTORIQUE_PTP_MAX = 50;

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET');
    repondreJson(405, ['erreur' => "Méthode non autorisée : utilise GET."]);
}

try {
    // La réponse dépend de la personne : elle ne doit pas être mise en cache.
    header('Cache-Control: no-store');

    $pdo = connecterBase();
    $compte = compteConnecte($pdo);
    if ($compte === null) {
        repondreJson(401, ['erreur' => "Tu n'es pas connecté."]);
    }
    $moi = (int) $compte['id'];

    // Poste partagé : si la session a changé de compte entre-temps, on ne montre rien.
    if (isset($_GET['utilisateur'])) {
        $demande = $_GET['utilisateur'];
        if (!is_string($demande) || !ctype_digit($demande)) {
            repondreJson(400, ['erreur' => "Identifiant de compte invalide."]);
        }
        if ((int) $demande !== $moi) {
            repondreJson(409, ['erreur' => "Cette liste est destinée à un autre compte."]);
        }
    }
    session_write_close();

    // Deux noms pour le même identifiant : les requêtes préparées natives n'acceptent pas
    // un nom utilisé deux fois.
    $requete = $pdo->prepare(
        "SELECT exo, termine_le, verdict,
                CASE WHEN eleve_id = :moi_role THEN 'corrige' ELSE 'correcteur' END AS role
         FROM ptp_echanges
         WHERE etat = 'termine' AND (eleve_id = :moi_eleve OR correcteur_id = :moi_correcteur)
         ORDER BY termine_le DESC, id DESC
         LIMIT " . HISTORIQUE_PTP_MAX
    );
    $requete->execute([':moi_role' => $moi, ':moi_eleve' => $moi, ':moi_correcteur' => $moi]);

    $echanges = [];
    foreach ($requete as $ligne) {
        $echanges[] = [
            'exo' => $ligne['exo'],
            'role' => $ligne['role'],
            'verdict' => $ligne['verdict'],
            'termine_le' => $ligne['termine_le'] === null ? null : (int) $ligne['termine_le'],
        ];
    }
    repondreJson(200, ['utilisateur' => $moi, 'echanges' => $echanges]);
} catch (Throwable $e) {
    error_log('ptp-historique : ' . $e->getMessage());
    repondreJson(500, ['erreur' => "Erreur du serveur. Réessaie plus tard."]);
}
