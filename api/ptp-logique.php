<?php
declare(strict_types=1);

// Logique du tirage PTP : la version serveur de prototypes/ptp/ptp-logique.js (voir CONCEPTION.md).
// Aucune base, aucune requête : tout prend l'état $s (un tableau), l'heure $now (en millisecondes)
// et un générateur aléatoire $rng (un nombre de 0 inclus à 1 exclu), pour être testable.
// Les deux versions sont comparées par prototypes/ptp/ptp-php.test.mjs : modifier les deux.
// Ajouts de cette version : l'exo et la copie du code de l'échange, l'exo à refaire après un avis
// qui n'est pas positif, et le détail des tirages (à la place du journal).

// Probabilité de déclenchement selon les exos validés depuis le dernier échange (README §6).
const PTP_PROBAS = [0, 0, 0, 0.10, 0.20, 0.35, 0.60, 1.0];

const PTP_CONFIG = [
    'signalMs' => 120000,       // « présent » si le dernier signal a moins de 2 min
    'verifMs' => 30000,         // vérification d'activité du correcteur
    'confirmeMs' => 600000,     // correcteur confirmé qui ne vient pas : appel du prof
    'rechercheMs' => 120000,    // recherche d'un correcteur ; sans résultat, l'échange est perdu
    'diviseurPlafond' => 5,     // échanges en cours au maximum : connectés ÷ 5, arrondi au supérieur
    'codeMs' => 300000,         // validité du code à 6 chiffres
    'essaisCodeMax' => 5,
    'topN' => 6,
    'petitPool' => 6,           // en dessous, on relâche « paire déjà vue » et « autre année »
    'plafondSession' => 3,      // corrections max par correcteur (par jour tant qu'il n'y a pas de sessions)
    'repetitionMs' => 900000,   // « pas deux d'affilée » : a corrigé il y a moins de 15 min
    'bonusAnnee' => 0.2,
    'bonusEquite' => 0.3,
    'malusPaire' => 0.1,
    'demiViePaireMs' => 3600000,
    'malusRepet' => 0.3,
    'baseMaxMin' => 60,
    'plancher' => 0.05,
    'toujours' => false,        // mode test : un échange à chaque exo éligible validé
    'probas' => PTP_PROBAS,
];

const PTP_ETATS_ACTIFS = ['recherche', 'verification', 'confirme', 'en_cours', 'appel_prof'];
const PTP_VERDICTS = ['bon', 'erreur', 'doute'];

function ptpNouvelEtat(): array
{
    return ['config' => PTP_CONFIG, 'eleves' => [], 'echanges' => [], 'paires' => [],
        'pairesDernier' => [], 'tirages' => [], 'suite' => 1];
}

function ptpProbabilite(int $depuisPtp, array $table = PTP_PROBAS): float
{
    return (float) $table[min($depuisPtp, count($table) - 1)];
}

function ptpPresent(array $s, array $eleve, int $now): bool
{
    return $now - $eleve['dernierSignal'] <= $s['config']['signalMs'];
}

function ptpClePaire($a, $b): string
{
    $paire = [(string) $a, (string) $b];
    sort($paire, SORT_STRING);
    return implode('|', $paire);
}

function ptpActif(array $echange): bool
{
    return in_array($echange['etat'], PTP_ETATS_ACTIFS, true);
}

// Plafond d'échanges en cours : connectés ÷ 5, arrondi au supérieur.
function ptpPlafondEchanges(array $s, int $now): int
{
    $connectes = 0;
    foreach ($s['eleves'] as $eleve) {
        if (ptpPresent($s, $eleve, $now)) {
            $connectes++;
        }
    }
    return (int) ceil($connectes / $s['config']['diviseurPlafond']);
}

// Malus de paire : plein juste après un échange, de plus en plus faible ensuite (jamais interdit).
function ptpMalusPaire(array $s, $a, $b, int $now): float
{
    $cle = ptpClePaire($a, $b);
    $dernier = $s['pairesDernier'][$cle] ?? null;
    if ($dernier === null && !in_array($cle, $s['paires'], true)) {
        return 1.0;
    }
    $config = $s['config'];
    $age = $dernier === null ? 0 : max(0, $now - $dernier);    // paire sans date : traitée comme récente
    return 1 - (1 - $config['malusPaire']) * pow(0.5, $age / $config['demiViePaireMs']);
}

function ptpRejoindre(array &$s, array $infos, int $now): void
{
    $id = $infos['id'];
    if (isset($s['eleves'][$id])) {
        $s['eleves'][$id]['dernierSignal'] = $now;
        return;
    }
    $s['eleves'][$id] = [
        'id' => $id, 'prenom' => $infos['prenom'], 'annee' => $infos['annee'] ?? 1,
        'classe' => $infos['classe'] ?? '', 'salle' => $infos['salle'] ?? '',
        'dernierSignal' => $now, 'presenceDepuis' => $now, 'etat' => 'libre', 'echangeId' => null,
        'exoIdx' => 0, 'valides' => 0, 'depuisPtp' => 0, 'declenche' => false,
        'exoEnAttente' => false, 'corrections' => 0, 'derniereCorrection' => null, 'message' => '',
        'exoPtp' => null, 'aRefaire' => null,
    ];
}

function ptpBattement(array &$s, $id, int $now): void
{
    if (isset($s['eleves'][$id])) {
        $s['eleves'][$id]['dernierSignal'] = $now;
    }
}

// ---------- Score et tirage ----------

function ptpScorer(array $s, array $candidats, array $demandeur, int $now): array
{
    $config = $s['config'];
    $petit = count($candidats) < $config['petitPool'];
    $taux = fn (array $e): float => $e['corrections'] / max(($now - $e['presenceDepuis']) / 3600000, 0.25);
    $moyenne = array_sum(array_map($taux, $candidats)) / max(count($candidats), 1);

    $scores = [];
    foreach ($candidats as $e) {
        $minutes = $e['derniereCorrection'] === null ? INF : ($now - $e['derniereCorrection']) / 60000;
        $base = 1 + 9 * min(1, $minutes / $config['baseMaxMin']);
        $bonus = 0;
        if ($taux($e) < $moyenne) {
            $bonus += $config['bonusEquite'];
        }
        if (!$petit && $e['annee'] !== $demandeur['annee']) {
            $bonus += $config['bonusAnnee'];
        }
        $malus = 1;
        if (!$petit) {
            $malus *= ptpMalusPaire($s, $e['id'], $demandeur['id'], $now);
        }
        if (
            count($candidats) >= 4 && $e['derniereCorrection'] !== null
            && $now - $e['derniereCorrection'] < $config['repetitionMs']
        ) {
            $malus *= $config['malusRepet'];
        }
        $scores[] = ['id' => $e['id'], 'score' => max($config['plancher'], $base * (1 + $bonus) * $malus)];
    }
    return $scores;
}

// Tire un seul correcteur parmi les meilleurs, avec une chance proportionnelle à son score.
function ptpTirerPondere(array $scores, int $topN, callable $rng)
{
    usort($scores, fn (array $a, array $b): int => $b['score'] <=> $a['score']);
    $tries = array_slice($scores, 0, min($topN, count($scores)));
    $r = $rng() * array_sum(array_column($tries, 'score'));
    foreach ($tries as $x) {
        $r -= $x['score'];
        if ($r <= 0) {
            return $x['id'];
        }
    }
    return $tries[count($tries) - 1]['id'];
}

// ---------- Cycle d'un échange ----------

function ptpLiberer(array &$s, $id): void
{
    if ($id !== null && isset($s['eleves'][$id])) {
        $s['eleves'][$id]['etat'] = 'libre';
        $s['eleves'][$id]['echangeId'] = null;
    }
}

function ptpDemanderEchange(array &$s, $id, int $now, callable $rng, ?string $copie): void
{
    $echId = 'E' . $s['suite']++;
    $s['echanges'][$echId] = [
        'id' => $echId, 'eleve' => $s['eleves'][$id]['id'], 'correcteur' => null, 'etat' => 'recherche',
        'tentatives' => [], 'essais' => 0, 'code' => null, 'codeExpire' => null, 'deadline' => null,
        'rechercheDeadline' => $now + $s['config']['rechercheMs'], 'creeLe' => $now, 'avis' => null,
        'exo' => $s['eleves'][$id]['exoPtp'], 'copie' => $copie,
    ];
    $s['eleves'][$id]['etat'] = 'en_recherche';
    $s['eleves'][$id]['echangeId'] = $echId;
    $s['eleves'][$id]['message'] = '';

    // Au plafond d'échanges en cours : on reporte sans geler (le déclenchement reste en attente)
    $enCours = 0;
    foreach ($s['echanges'] as $cle => $autre) {
        if ($cle !== $echId && ptpActif($autre)) {
            $enCours++;
        }
    }
    if ($enCours >= ptpPlafondEchanges($s, $now)) {
        ptpReporter($s, $echId, 'trop d\'échanges en cours');
        return;
    }
    ptpChercher($s, $echId, $now, $rng);
}

function ptpChercher(array &$s, string $echId, int $now, callable $rng): void
{
    $ech = $s['echanges'][$echId];
    $demandeur = $s['eleves'][$ech['eleve']];
    $autres = array_values(array_filter(
        $s['eleves'],
        fn (array $x): bool => $x['id'] !== $demandeur['id'] && ptpPresent($s, $x, $now)
    ));
    if (count($autres) === 0) {
        ptpReporter($s, $echId, 'aucun correcteur connecté');
        return;
    }
    if ($now >= $ech['rechercheDeadline']) {
        ptpPerdre($s, $echId);
        return;
    }
    $candidats = array_values(array_filter(
        $autres,
        fn (array $x): bool => $x['etat'] === 'libre' && !in_array($x['id'], $ech['tentatives'], true)
    ));
    // Le plafond de corrections tombe si personne d'autre n'est disponible
    $sousPlafond = array_values(array_filter(
        $candidats,
        fn (array $x): bool => $x['corrections'] < $s['config']['plafondSession']
    ));
    if (count($sousPlafond) > 0) {
        $candidats = $sousPlafond;
    }
    if (count($candidats) === 0) {    // la recherche continue jusqu'à la fin des 2 min
        $s['echanges'][$echId]['etat'] = 'recherche';
        $s['echanges'][$echId]['deadline'] = $ech['rechercheDeadline'];
        return;
    }
    $scores = ptpScorer($s, $candidats, $demandeur, $now);
    $correcteur = ptpTirerPondere($scores, $s['config']['topN'], $rng);
    $s['eleves'][$correcteur]['etat'] = 'reserve';
    $s['eleves'][$correcteur]['echangeId'] = $echId;
    $s['echanges'][$echId]['correcteur'] = $correcteur;
    $s['echanges'][$echId]['etat'] = 'verification';
    $s['echanges'][$echId]['deadline'] = $now + $s['config']['verifMs'];
    $s['tirages'][] = ['echange' => $echId, 'correcteur' => $correcteur, 'scores' => $scores, 't' => $now];
}

// Personne de connecté ou plafond atteint : l'élève continue, le déclenchement reste en attente.
function ptpReporter(array &$s, string $echId, string $raison): void
{
    ptpLiberer($s, $s['echanges'][$echId]['correcteur']);
    $s['echanges'][$echId]['etat'] = 'reporte';
    $s['echanges'][$echId]['correcteur'] = null;
    $id = $s['echanges'][$echId]['eleve'];
    ptpLiberer($s, $id);
    $s['eleves'][$id]['exoEnAttente'] = false;
    $s['eleves'][$id]['exoPtp'] = null;
    $s['eleves'][$id]['exoIdx']++;
    $s['eleves'][$id]['message'] = "Échange reporté ($raison). Tu continues ; il aura lieu à un prochain exo.";
}

// Recherche terminée sans correcteur : l'échange est perdu (pas de report).
function ptpPerdre(array &$s, string $echId): void
{
    ptpLiberer($s, $s['echanges'][$echId]['correcteur']);
    $s['echanges'][$echId]['etat'] = 'perdu';
    $s['echanges'][$echId]['correcteur'] = null;
    $id = $s['echanges'][$echId]['eleve'];
    ptpLiberer($s, $id);
    $s['eleves'][$id]['exoEnAttente'] = false;
    $s['eleves'][$id]['exoPtp'] = null;
    $s['eleves'][$id]['declenche'] = false;
    $s['eleves'][$id]['depuisPtp'] = 0;
    $s['eleves'][$id]['exoIdx']++;
    $s['eleves'][$id]['message'] = "Aucun correcteur trouvé : tu passes à l'exo suivant.";
}

// Six chiffres. En production, $rng doit être imprévisible (random_int).
function ptpCodeAleatoire(callable $rng): string
{
    return str_pad((string) (int) floor($rng() * 1000000), 6, '0', STR_PAD_LEFT);
}

// Fait avancer tout ce qui dépend du temps (évaluation paresseuse : appelée à chaque requête).
function ptpTick(array &$s, int $now, callable $rng): void
{
    foreach (array_keys($s['echanges']) as $echId) {
        $ech = $s['echanges'][$echId];
        if (!ptpActif($ech)) {
            continue;
        }
        $e = $s['eleves'][$ech['eleve']] ?? null;
        if ($e === null) {
            continue;
        }
        $c = $ech['correcteur'] === null ? null : ($s['eleves'][$ech['correcteur']] ?? null);

        if ($ech['etat'] === 'recherche') {
            if (!ptpPresent($s, $e, $now)) {
                ptpAnnuler($s, $ech['eleve']);
                continue;
            }
            ptpChercher($s, $echId, $now, $rng);
        } elseif ($ech['etat'] === 'verification') {
            if ($now >= $ech['deadline']) {    // pas de réponse : libéré, on en tire un autre
                ptpLiberer($s, $ech['correcteur']);
                $s['echanges'][$echId]['tentatives'][] = $ech['correcteur'];
                $s['echanges'][$echId]['correcteur'] = null;
                ptpChercher($s, $echId, $now, $rng);
            }
        } elseif ($ech['etat'] === 'confirme' || $ech['etat'] === 'en_cours') {
            $eleveParti = !ptpPresent($s, $e, $now);
            if ($eleveParti || ($c !== null && !ptpPresent($s, $c, $now))) {
                $s['echanges'][$echId]['etat'] = 'expire';
                $parti = $eleveParti ? $e : $c;
                $reste = $eleveParti ? $c : $e;
                if (!$eleveParti) {
                    $s['eleves'][$e['id']]['message'] = "{$parti['prenom']} s'est déconnecté. Relance la recherche.";
                    $s['eleves'][$e['id']]['exoEnAttente'] = true;
                }
                if ($reste !== null) {
                    ptpLiberer($s, $reste['id']);
                }
                ptpLiberer($s, $parti['id']);
            } elseif ($ech['etat'] === 'confirme' && $now >= $ech['deadline']) {
                $s['echanges'][$echId]['etat'] = 'appel_prof';
            } elseif ($ech['etat'] === 'confirme' && $now >= $ech['codeExpire']) {
                $s['echanges'][$echId]['code'] = ptpCodeAleatoire($rng);
                $s['echanges'][$echId]['codeExpire'] = $now + $s['config']['codeMs'];
                $s['echanges'][$echId]['essais'] = 0;
            }
        }
    }
}

// ---------- Actions des élèves ----------

// $eligible : faux pour un exo « ptp: non » : il compte comme validé mais ne déclenche rien.
function ptpValiderExo(
    array &$s, $id, int $now, callable $rng,
    bool $eligible = true, ?string $exo = null, ?string $copie = null
): array {
    $e = $s['eleves'][$id] ?? null;
    if ($e === null || $e['etat'] !== 'libre' || $e['exoEnAttente'] || $e['aRefaire'] !== null) {
        return ['ok' => false, 'raison' => 'Tu ne peux pas valider maintenant.'];
    }
    $s['eleves'][$id]['valides']++;
    $s['eleves'][$id]['depuisPtp']++;
    $s['eleves'][$id]['message'] = '';
    if (($e['declenche'] || $s['config']['toujours']) && $eligible) {
        $s['eleves'][$id]['exoEnAttente'] = true;
        $s['eleves'][$id]['exoPtp'] = $exo;
        ptpDemanderEchange($s, $id, $now, $rng, $copie);
    } else {
        $s['eleves'][$id]['exoIdx']++;
        if (
            !$e['declenche']
            && $rng() < ptpProbabilite($s['eleves'][$id]['depuisPtp'], $s['config']['probas'])
        ) {
            $s['eleves'][$id]['declenche'] = true;
        }
    }
    return ['ok' => true];
}

// Nouvelle recherche après une annulation ou un départ du correcteur, avec la même copie.
function ptpRelancer(array &$s, $id, int $now, callable $rng): array
{
    $e = $s['eleves'][$id] ?? null;
    if ($e === null || $e['etat'] !== 'libre' || !$e['exoEnAttente']) {
        return ['ok' => false];
    }
    $copie = null;
    foreach ($s['echanges'] as $ancien) {    // le dernier de la liste est le plus récent
        if ($ancien['eleve'] === $e['id'] && ($ancien['exo'] ?? null) === $e['exoPtp']) {
            $copie = $ancien['copie'] ?? null;
        }
    }
    ptpDemanderEchange($s, $id, $now, $rng, $copie);
    return ['ok' => true];
}

// L'exo suivant reste bloqué : annuler ne sert pas à esquiver l'explication.
function ptpAnnuler(array &$s, $id): array
{
    $echId = $s['eleves'][$id]['echangeId'] ?? null;
    $ech = $echId === null ? null : $s['echanges'][$echId];
    if ($ech === null || $ech['eleve'] !== $s['eleves'][$id]['id']
        || !in_array($ech['etat'], ['recherche', 'verification', 'confirme'], true)) {
        return ['ok' => false];
    }
    ptpLiberer($s, $ech['correcteur']);
    $s['echanges'][$echId]['etat'] = 'annule';
    ptpLiberer($s, $id);
    $s['eleves'][$id]['exoEnAttente'] = true;
    $s['eleves'][$id]['message'] = "Échange annulé. L'exo suivant reste bloqué tant que l'échange n'a pas eu lieu.";
    return ['ok' => true];
}

// Le correcteur tiré répond à la vérification d'activité : il reçoit le code.
function ptpConfirmer(array &$s, $id, int $now, callable $rng): array
{
    $echId = $s['eleves'][$id]['echangeId'] ?? null;
    $ech = $echId === null ? null : $s['echanges'][$echId];
    if ($ech === null || $ech['etat'] !== 'verification' || $ech['correcteur'] !== $s['eleves'][$id]['id']) {
        return ['ok' => false];
    }
    $s['echanges'][$echId]['etat'] = 'confirme';
    $s['echanges'][$echId]['code'] = ptpCodeAleatoire($rng);
    $s['echanges'][$echId]['codeExpire'] = $now + $s['config']['codeMs'];
    $s['echanges'][$echId]['deadline'] = $now + $s['config']['confirmeMs'];
    $s['eleves'][$id]['etat'] = 'en_echange';
    $s['eleves'][$ech['eleve']]['etat'] = 'en_echange';
    return ['ok' => true];
}

// Saisi sur le PC de l'élève corrigé : le code est affiché chez le correcteur.
function ptpSaisirCode(array &$s, $id, string $code): array
{
    $echId = $s['eleves'][$id]['echangeId'] ?? null;
    $ech = $echId === null ? null : $s['echanges'][$echId];
    if ($ech === null || $ech['eleve'] !== $s['eleves'][$id]['id'] || $ech['etat'] !== 'confirme') {
        return ['ok' => false, 'raison' => "Pas d'échange à valider."];
    }
    if ($ech['essais'] >= $s['config']['essaisCodeMax']) {
        return ['ok' => false, 'raison' => 'Trop d\'essais : attends un nouveau code.'];
    }
    $s['echanges'][$echId]['essais']++;
    if (!hash_equals((string) $ech['code'], trim($code))) {
        return ['ok' => false, 'raison' => 'Code faux.'];
    }
    $s['echanges'][$echId]['etat'] = 'en_cours';
    return ['ok' => true];
}

function ptpDonnerAvis(array &$s, $id, string $verdict, string $commentaire, int $now): array
{
    $echId = $s['eleves'][$id]['echangeId'] ?? null;
    $ech = $echId === null ? null : $s['echanges'][$echId];
    if (
        $ech === null || $ech['etat'] !== 'en_cours' || $ech['correcteur'] !== $s['eleves'][$id]['id']
        || !in_array($verdict, PTP_VERDICTS, true)
    ) {
        return ['ok' => false];
    }
    $eleve = $ech['eleve'];
    $s['echanges'][$echId]['etat'] = 'termine';
    $s['echanges'][$echId]['avis'] = ['verdict' => $verdict, 'commentaire' => $commentaire];
    $s['eleves'][$id]['corrections']++;
    $s['eleves'][$id]['derniereCorrection'] = $now;
    $cle = ptpClePaire($s['eleves'][$id]['id'], $eleve);
    $s['paires'][] = $cle;
    $s['pairesDernier'][$cle] = $now;
    ptpLiberer($s, $id);
    ptpLiberer($s, $eleve);
    $s['eleves'][$eleve]['depuisPtp'] = 0;
    $s['eleves'][$eleve]['declenche'] = false;
    $s['eleves'][$eleve]['exoEnAttente'] = false;
    $s['eleves'][$eleve]['exoPtp'] = null;
    if ($verdict === 'bon') {
        $s['eleves'][$eleve]['exoIdx']++;
        $s['eleves'][$eleve]['message'] = 'Avis positif : exo suivant débloqué.';
    } else {
        $s['eleves'][$eleve]['aRefaire'] = $ech['exo'] ?? null;
        $s['eleves'][$eleve]['message'] = "Refais l'exo avec les conseils reçus.";
    }
    return ['ok' => true];
}

// Les tests de l'exo à refaire passent de nouveau : la suite est débloquée, sans nouvel échange.
function ptpExoRefait(array &$s, $id, string $exo): array
{
    if (($s['eleves'][$id]['aRefaire'] ?? null) !== $exo) {
        return ['ok' => false];
    }
    $s['eleves'][$id]['aRefaire'] = null;
    $s['eleves'][$id]['exoIdx']++;
    $s['eleves'][$id]['message'] = '';
    return ['ok' => true];
}

function ptpCloreParProf(array &$s, string $echId): array
{
    $ech = $s['echanges'][$echId] ?? null;
    if ($ech === null || $ech['etat'] !== 'appel_prof') {
        return ['ok' => false];
    }
    $s['echanges'][$echId]['etat'] = 'clos_par_prof';
    ptpLiberer($s, $ech['correcteur']);
    ptpLiberer($s, $ech['eleve']);
    $s['eleves'][$ech['eleve']]['exoEnAttente'] = false;
    $s['eleves'][$ech['eleve']]['exoPtp'] = null;
    $s['eleves'][$ech['eleve']]['exoIdx']++;
    $s['eleves'][$ech['eleve']]['message'] = "Le prof a clos l'échange.";
    return ['ok' => true];
}
