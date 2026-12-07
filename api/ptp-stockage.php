<?php
declare(strict_types=1);

// Passage entre la base et l'état attendu par ptp-logique.php (tables ptp_*, voir base/schema.sql).
// À n'utiliser que sous le verrou de ptp.php : on lit, la logique modifie, on enregistre.
// Dans l'état, un échange lu en base s'appelle « D<id> » ; les nouveaux, « E<n> ».

require_once __DIR__ . '/ptp-logique.php';

// L'élève a-t-il déjà annulé un échange sur cet exo, avant celui de la ligne « p » ?
// (déduit de l'historique : pas de colonne à ajouter)
const PTP_APRES_ANNULATION = "EXISTS (SELECT 1 FROM ptp_echanges a WHERE a.eleve_id = p.eleve_id
    AND a.exo = p.exo AND a.etat = 'annule' AND a.id < p.id) AS apres_annulation";

function ptpEnListe(?string $json): array
{
    $liste = $json === null ? null : json_decode($json, true);
    return is_array($liste) ? $liste : [];
}

function ptpNombreOuNul($valeur): ?int
{
    return $valeur === null ? null : (int) $valeur;
}

// Une seule demande PTP à la fois : deux tirages ne peuvent pas réserver la même personne.
// Le nom contient celui de la base : le serveur MySQL de l'IUT est partagé.
// Verrou libéré à la fin du script.
function ptpVerrouiller(PDO $pdo): void
{
    $requete = $pdo->prepare('SELECT GET_LOCK(?, 5)');
    $requete->execute(['ptp_' . sha1(chargerConfig()['base']['nom'])]);
    if ((int) $requete->fetchColumn() !== 1) {
        throw new RuntimeException("Verrou PTP indisponible.");
    }
}

// Ouverture de la session « $seance », en millisecondes : le plafond de corrections est compté
// par session. Sans session ouverte, rien n'est compté.
function ptpDebutDeSession(PDO $pdo, int $now, ?int $seance): int
{
    $requete = $pdo->prepare('SELECT UNIX_TIMESTAMP(ouverte_le) FROM seances WHERE id = ? AND fermee_le IS NULL');
    $requete->execute([$seance ?? 0]);
    $debut = $requete->fetchColumn();
    return $debut === null || $debut === false ? $now : (int) $debut * 1000;
}

// Arrête les échanges en cours (tous, ceux d'une session « $seance », ou le seul « $echange ») et libère
// les deux élèves. Un échange est « d'une session » quand un de ses deux élèves y est entré.
// « exo_en_attente » ne change pas : l'élève corrigé devra relancer la recherche.
// L'état est « expire » et non « annule » : l'élève n'a rien annulé lui-même.
// Un échange déjà fini n'est pas modifié.
function ptpInterrompre(
    PDO $pdo, int $now, string $messageEleve, string $messageCorrecteur, ?int $echange = null, ?int $seance = null
): void {
    $actifs = "'" . implode("','", PTP_ETATS_ACTIFS) . "'";
    $seul = $echange === null ? '' : ' AND e.id = ' . $echange;
    if ($seance !== null) {
        $membres = 'SELECT user_id FROM seance_participants WHERE seance_id = ' . $seance;
        $seul .= " AND (e.eleve_id IN ($membres) OR e.correcteur_id IN ($membres))";
    }
    $pdo->prepare(
        "UPDATE ptp_eleves p JOIN ptp_echanges e ON e.id = p.echange_id
         SET p.message = IF(e.eleve_id = p.user_id, ?, ?), p.etat = 'libre', p.echange_id = NULL
         WHERE e.etat IN ($actifs)$seul"
    )->execute([$messageEleve, $messageCorrecteur]);
    $pdo->prepare("UPDATE ptp_echanges e SET e.etat = 'expire', e.termine_le = ? WHERE e.etat IN ($actifs)$seul")
        ->execute([$now]);
}

// Charge l'état d'UNE session : celle où $moi est entré. Les élèves présents de cette session, ceux de
// ses échanges en cours (et $moi), et ces échanges. Seuls les élèves entrés avec le même code peuvent
// donc être tirés, et un appel ne fait avancer que les échanges de sa session.
function ptpCharger(PDO $pdo, int $moi, int $now, bool $toujours): array
{
    $s = ptpNouvelEtat();
    $s['config']['toujours'] = $toujours;
    $seance = seanceDeCompte($pdo, $moi);
    $membres = 'SELECT user_id FROM seance_participants WHERE seance_id = ' . (int) $seance;

    // Les échanges en cours de la session : un des deux élèves y est entré
    $actifs = "'" . implode("','", PTP_ETATS_ACTIFS) . "'";
    $colonnes = 'id, eleve_id, correcteur_id, exo, etat, code, code_expire, essais, tentatives,
                 deadline, recherche_deadline, cree_le, ' . PTP_APRES_ANNULATION;
    $echanges = $pdo->query(
        "SELECT $colonnes FROM ptp_echanges p
         WHERE etat IN ($actifs) AND (eleve_id IN ($membres) OR correcteur_id IN ($membres)) ORDER BY id"
    )->fetchAll();
    // Leurs deux élèves sont chargés même s'ils ont changé de session depuis (un échange reste lisible)
    $dansEchange = [];
    foreach ($echanges as $ligne) {
        foreach (['eleve_id', 'correcteur_id'] as $colonne) {
            if ($ligne[$colonne] !== null) {
                $dansEchange[] = (int) $ligne[$colonne];
            }
        }
    }
    $liste = $dansEchange === [] ? '0' : implode(',', $dansEchange);

    $requete = $pdo->prepare(
        "SELECT p.*, u.prenom FROM ptp_eleves p JOIN users u ON u.id = p.user_id
         WHERE (u.actif = 1 AND u.role = 'eleve' AND p.dernier_signal >= :limite AND p.user_id IN ($membres))
            OR p.user_id IN ($liste) OR p.user_id = :moi
         ORDER BY p.user_id"
    );
    $requete->execute([':limite' => $now - $s['config']['signalMs'], ':moi' => $moi]);
    foreach ($requete as $ligne) {
        $id = (int) $ligne['user_id'];
        ptpRejoindre($s, ['id' => $id, 'prenom' => $ligne['prenom']], (int) $ligne['dernier_signal']);
        $s['eleves'][$id] = array_replace($s['eleves'][$id], [
            'presenceDepuis' => (int) $ligne['presence_depuis'],
            'etat' => $ligne['etat'],
            'echangeId' => $ligne['echange_id'] === null ? null : 'D' . $ligne['echange_id'],
            'depuisPtp' => (int) $ligne['depuis_ptp'],
            'declenche' => (bool) $ligne['declenche'],
            'exoEnAttente' => $ligne['exo_en_attente'] !== null,
            'exoPtp' => $ligne['exo_en_attente'],
            'message' => $ligne['message'],
        ]);
    }

    // Corrections de la session et dernière correction de chacun
    $requete = $pdo->prepare(
        "SELECT correcteur_id, MAX(termine_le) AS derniere, SUM(termine_le >= :debut) AS cette_session
         FROM ptp_echanges WHERE etat = 'termine' AND correcteur_id IS NOT NULL GROUP BY correcteur_id"
    );
    $requete->execute([':debut' => ptpDebutDeSession($pdo, $now, $seance)]);
    foreach ($requete as $ligne) {
        $id = (int) $ligne['correcteur_id'];
        if (isset($s['eleves'][$id])) {
            $s['eleves'][$id]['derniereCorrection'] = (int) $ligne['derniere'];
            $s['eleves'][$id]['corrections'] = (int) $ligne['cette_session'];
        }
    }

    $requete = $pdo->query(
        "SELECT eleve_id, correcteur_id, MAX(termine_le) AS dernier FROM ptp_echanges
         WHERE etat = 'termine' AND eleve_id IS NOT NULL AND correcteur_id IS NOT NULL
         GROUP BY eleve_id, correcteur_id"
    );
    foreach ($requete as $ligne) {
        $cle = ptpClePaire((int) $ligne['eleve_id'], (int) $ligne['correcteur_id']);
        $s['pairesDernier'][$cle] = max($s['pairesDernier'][$cle] ?? 0, (int) $ligne['dernier']);
    }
    $s['paires'] = array_keys($s['pairesDernier']);

    foreach ($echanges as $ligne) {
        $s['echanges']['D' . $ligne['id']] = [
            'id' => 'D' . $ligne['id'],
            'eleve' => ptpNombreOuNul($ligne['eleve_id']),
            'correcteur' => ptpNombreOuNul($ligne['correcteur_id']),
            'etat' => $ligne['etat'], 'code' => $ligne['code'],
            'codeExpire' => ptpNombreOuNul($ligne['code_expire']),
            'essais' => (int) $ligne['essais'],
            'tentatives' => ptpEnListe($ligne['tentatives']),
            'deadline' => ptpNombreOuNul($ligne['deadline']),
            'rechercheDeadline' => (int) $ligne['recherche_deadline'],
            'creeLe' => (int) $ligne['cree_le'], 'avis' => null, 'exo' => $ligne['exo'],
            'apresAnnulation' => (bool) $ligne['apres_annulation'],
        ];
    }
    return $s;
}

// Un compte supprimé en plein échange, ou un état incohérent : personne ne doit rester bloqué.
function ptpReparer(array &$s): void
{
    foreach (array_keys($s['echanges']) as $echId) {
        $ech = $s['echanges'][$echId];
        if (!ptpActif($ech)) {
            continue;
        }
        if ($ech['eleve'] === null || !isset($s['eleves'][$ech['eleve']])) {
            ptpLiberer($s, $ech['correcteur']);
            $s['echanges'][$echId]['etat'] = 'expire';
        } elseif ($ech['correcteur'] === null && $ech['etat'] !== 'recherche') {
            $s['echanges'][$echId]['etat'] = 'expire';
            ptpLiberer($s, $ech['eleve']);
            $s['eleves'][$ech['eleve']]['message'] = "L'échange est interrompu. Relance la recherche.";
        }
    }
    foreach (array_keys($s['eleves']) as $id) {
        $echId = $s['eleves'][$id]['echangeId'];
        $perdu = $echId !== null && (!isset($s['echanges'][$echId]) || !ptpActif($s['echanges'][$echId]));
        if ($perdu || ($echId === null && $s['eleves'][$id]['etat'] !== 'libre')) {
            ptpLiberer($s, $id);
        }
    }
}

// Le dernier échange de $moi sur l'exo en attente (copie, correcteurs écartés), pour pouvoir relancer.
function ptpChargerDerniereCopie(PDO $pdo, array &$s, int $moi): void
{
    $exo = $s['eleves'][$moi]['exoPtp'] ?? null;
    if ($exo === null) {
        return;
    }
    $requete = $pdo->prepare(
        'SELECT id, etat, correcteur_id, tentatives, copie, ' . PTP_APRES_ANNULATION . '
         FROM ptp_echanges p WHERE eleve_id = :moi AND exo = :exo ORDER BY id DESC LIMIT 1'
    );
    $requete->execute([':moi' => $moi, ':exo' => $exo]);
    if ($ligne = $requete->fetch()) {
        $echId = 'D' . $ligne['id'];
        $s['echanges'][$echId] = ($s['echanges'][$echId] ?? [
            'id' => $echId, 'eleve' => $moi, 'etat' => $ligne['etat'], 'exo' => $exo,
            'correcteur' => ptpNombreOuNul($ligne['correcteur_id']),
            'tentatives' => ptpEnListe($ligne['tentatives']),
        ]);
        $s['echanges'][$echId]['copie'] = $ligne['copie'];
        $s['echanges'][$echId]['apresAnnulation'] = (bool) $ligne['apres_annulation'];
    }
}

// Enregistre ce qui a changé depuis $avant (l'état tel qu'il a été lu).
function ptpEnregistrer(PDO $pdo, array $avant, array $s, int $now): void
{
    $nouveaux = [];    // « E<n> » => « D<id> »
    $ajout = $pdo->prepare(
        'INSERT INTO ptp_echanges (eleve_id, correcteur_id, exo, copie, etat, code, code_expire, essais,
             tentatives, deadline, recherche_deadline, cree_le, termine_le)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    $maj = $pdo->prepare(
        'UPDATE ptp_echanges SET correcteur_id = ?, etat = ?, code = ?, code_expire = ?, essais = ?,
             tentatives = ?, deadline = ?, termine_le = ?, verdict = ?, commentaire = ?
         WHERE id = ?'
    );
    foreach ($s['echanges'] as $echId => $ech) {
        $fini = ptpActif($ech) ? null : $now;
        if (!isset($avant['echanges'][$echId])) {
            if ($echId[0] !== 'E') {
                continue;    // ancien échange relu seulement pour sa copie
            }
            $ajout->execute([
                $ech['eleve'], $ech['correcteur'], $ech['exo'], $ech['copie'], $ech['etat'], $ech['code'],
                $ech['codeExpire'], $ech['essais'], json_encode($ech['tentatives']), $ech['deadline'],
                $ech['rechercheDeadline'], $ech['creeLe'], $fini,
            ]);
            $nouveaux[$echId] = 'D' . $pdo->lastInsertId();
        } elseif ($ech != $avant['echanges'][$echId]) {
            $maj->execute([
                $ech['correcteur'], $ech['etat'], $ech['code'], $ech['codeExpire'], $ech['essais'],
                json_encode($ech['tentatives']), $ech['deadline'], $fini,
                $ech['avis']['verdict'] ?? null, $ech['avis']['commentaire'] ?? null,
                (int) substr($echId, 1),
            ]);
        }
    }

    $tirage = $pdo->prepare(
        'INSERT INTO ptp_tirages (echange_id, correcteur_id, scores, tire_le) VALUES (?, ?, ?, ?)'
    );
    foreach ($s['tirages'] as $t) {
        $echId = $nouveaux[$t['echange']] ?? $t['echange'];
        $tirage->execute([(int) substr($echId, 1), $t['correcteur'], json_encode($t['scores']), $t['t']]);
    }

    $eleve = $pdo->prepare(
        'UPDATE ptp_eleves SET etat = ?, echange_id = ?, dernier_signal = ?, presence_depuis = ?,
             depuis_ptp = ?, declenche = ?, exo_en_attente = ?, message = ?
         WHERE user_id = ?'
    );
    foreach ($s['eleves'] as $id => $e) {
        if ($e == ($avant['eleves'][$id] ?? null)) {
            continue;
        }
        $echId = $e['echangeId'] === null ? null : ($nouveaux[$e['echangeId']] ?? $e['echangeId']);
        $eleve->execute([
            $e['etat'], $echId === null ? null : (int) substr($echId, 1), $e['dernierSignal'],
            $e['presenceDepuis'], $e['depuisPtp'], (int) $e['declenche'],
            $e['exoEnAttente'] ? $e['exoPtp'] : null, $e['message'], $id,
        ]);
    }
}
