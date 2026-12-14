<?php
declare(strict_types=1);

// Le catalogue des badges et leur calcul. Aucune base, aucune requête : tout arrive dans $d, pour être
// testable. Les badges ne sont pas enregistrés : ils sont recalculés à chaque demande.
//
// $d = [
//   'exos'          => [identifiant => type]        tous les exos de exos/index.json
//   'reussis'       => [identifiant => secondes]    exos réussis, avec la date de la première réussite
//   'seances'       => int                          séances où au moins un exo a été réussi
//   'entrainements' => int                          exos « non validés » réussis en entraînement
//   'echanges'      => [['role' => 'eleve'|'correcteur', 'verdict' => 'bon'|…, 'fin' => ms,
//                        'autre' => id|null, 'utile' => 1|0|null]]  échanges terminés
// ]

const BADGES_FUSEAU = 'Europe/Paris';
const BADGES_PAUSE = 7 * 86400;    // « Bouteille à la mer » : revenir après plus de 7 jours

// Paliers : nom => part du module (progression) ou nombre de séances (assiduité)
const BADGES_PROGRESSION = ['bouee' => ['Bouée', 0.25], 'brasse' => ['Brasse', 0.60], 'crawl' => ['Crawl', 1.0]];
const BADGES_ASSIDUITE = [
    'longueur' => ['Longueur', 2], 'aller-retour' => ['Aller-retour', 5],
    'grand-fond' => ['Grand fond', 10], 'loup-de-mer' => ['Vieux loup de mer', 20],
];
// Entraide : nombre d'élèves DIFFÉRENTS qui ont noté l'explication « utile »
const BADGES_ENTRAIDE = ['brassard' => ['Brassard', 3], 'perche' => ['Perche', 8], 'maitre-nageur' => ['Maître-nageur', 15]];
const BADGES_TRIATHLON = ['html', 'css', 'js'];

function badgesModule(string $exo): string
{
    return explode('/', $exo)[0];
}

function badge(string $id, string $nom, string $famille, string $condition, bool $obtenu, ?string $module = null): array
{
    return [
        'id' => $id, 'nom' => $nom, 'famille' => $famille, 'module' => $module,
        'condition' => $condition, 'obtenu' => $obtenu, 'secret' => false,
    ];
}

// La plus longue suite d'échanges « bon » comme élève corrigé, dans l'ordre où ils se sont finis
function badgesSerieSansPasBon(array $echanges): int
{
    usort($echanges, fn (array $a, array $b): int => $a['fin'] <=> $b['fin']);
    $serie = $meilleure = 0;
    foreach ($echanges as $e) {
        if ($e['role'] !== 'eleve') {
            continue;
        }
        $serie = $e['verdict'] === 'bon' ? $serie + 1 : 0;
        $meilleure = max($meilleure, $serie);
    }
    return $meilleure;
}

// Un « pas bon » reçu, puis un échange réussi plus tard
function badgesContreLeCourant(array $echanges): bool
{
    usort($echanges, fn (array $a, array $b): int => $a['fin'] <=> $b['fin']);
    $rate = false;
    foreach ($echanges as $e) {
        if ($e['role'] !== 'eleve') {
            continue;
        }
        if ($e['verdict'] !== 'bon') {
            $rate = true;
        } elseif ($rate) {
            return true;
        }
    }
    return false;
}

function badgesCalculer(array $d): array
{
    // Seuls les exos encore au catalogue comptent
    $reussis = array_intersect_key($d['reussis'], $d['exos']);
    $total = [];
    $fait = [];
    $types = [];
    foreach ($d['exos'] as $exo => $type) {
        $module = badgesModule($exo);
        $total[$module] = ($total[$module] ?? 0) + 1;
        $fait[$module] ??= 0;
        if (isset($reussis[$exo])) {
            $fait[$module]++;
            $types[$type] = true;
        }
    }
    $roles = ['eleve' => 0, 'correcteur' => 0];
    foreach ($d['echanges'] as $e) {
        $roles[$e['role']]++;
    }

    $badges = [
        badge('orteil', "Orteil dans l'eau", 'debuts', 'Réussir un premier exo.', count($reussis) > 0),
        badge('plongeon', 'Premier plongeon', 'debuts', "Réussir 5 exos d'un même module.", max($fait ?: [0]) >= 5),
        badge('binome', 'En binôme', 'debuts', 'Terminer un premier échange.', count($d['echanges']) > 0),
    ];

    foreach ($total as $module => $nombre) {
        foreach (BADGES_PROGRESSION as $id => [$nom, $part]) {
            $badges[] = badge(
                "$id-$module", $nom, 'progression', 'Réussir ' . (int) round($part * 100) . ' % du module.',
                $fait[$module] >= (int) ceil($nombre * $part), $module
            );
        }
    }
    $badges[] = badge('plongeoir', 'Plongeoir', 'progression', 'Réussir un exo palier.', isset($types['palier']));
    $badges[] = badge('plongeur', 'Plongeur', 'progression', 'Réussir un projet.', isset($types['projet']));
    $fini = fn (string $m): bool => isset($total[$m]) && $fait[$m] === $total[$m];
    $badges[] = badge(
        'triathlon', 'Triathlon', 'progression', 'Terminer HTML, CSS et JavaScript.',
        count(array_filter(BADGES_TRIATHLON, $fini)) === count(BADGES_TRIATHLON)
    );
    $badges[] = badge(
        'ocean', 'Grand océan', 'progression', 'Terminer tous les modules.',
        count($d['exos']) > 0 && count($reussis) === count($d['exos'])
    );

    foreach (BADGES_ASSIDUITE as $id => [$nom, $seances]) {
        $badges[] = badge(
            $id, $nom, 'assiduite', "Réussir au moins un exo dans $seances séances.", $d['seances'] >= $seances
        );
    }

    $badges[] = badge(
        'surface', 'Remonter à la surface', 'perseverance', 'Réussir en entraînement un exo non validé.',
        $d['entrainements'] > 0
    );
    $badges[] = badge(
        'courant', 'Contre le courant', 'perseverance', 'Recevoir « pas bon », puis réussir un échange.',
        badgesContreLeCourant($d['echanges'])
    );

    $aides = count(array_unique(array_filter(array_map(
        fn (array $e) => $e['role'] === 'correcteur' && (int) ($e['utile'] ?? 0) === 1 ? ($e['autre'] ?? null) : null,
        $d['echanges']
    ))));
    foreach (BADGES_ENTRAIDE as $id => [$nom, $nombre]) {
        $badges[] = badge(
            $id, $nom, 'entraide', "Aider utilement $nombre élèves différents.", $aides >= $nombre
        );
    }
    $badges[] = badge(
        'equipage', 'Équipage', 'entraide', 'Corriger 5 élèves différents.',
        count(array_unique(array_filter(array_map(
            fn (array $e) => $e['role'] === 'correcteur' ? ($e['autre'] ?? null) : null,
            $d['echanges']
        )))) >= 5
    );
    $badges[] = badge(
        'aller-et-retour', 'Aller et retour', 'entraide', 'Être corrigé 3 fois et corriger 3 fois.',
        $roles['eleve'] >= 3 && $roles['correcteur'] >= 3
    );

    // Secrets : tant qu'ils ne sont pas gagnés, ni le nom ni la condition ne sortent du serveur
    $dates = array_values($reussis);
    sort($dates);
    $retour = false;
    for ($i = 1; $i < count($dates); $i++) {
        $retour = $retour || $dates[$i] - $dates[$i - 1] > BADGES_PAUSE;
    }
    $weekend = false;
    foreach ($dates as $instant) {
        $jour = (new DateTimeImmutable('@' . $instant))->setTimezone(new DateTimeZone(BADGES_FUSEAU));
        $weekend = $weekend || (int) $jour->format('N') >= 6;
    }
    $secrets = [
        ['bouteille', 'Bouteille à la mer', 'Revenir après plus de 7 jours et réussir un exo.', $retour],
        ['maillot-sec', 'Maillot sec', '5 échanges de suite sans « pas bon ».', badgesSerieSansPasBon($d['echanges']) >= 5],
        ['maree-basse', 'Marée basse', 'Réussir un exo un week-end.', $weekend],
    ];
    foreach ($secrets as $rang => [$id, $nom, $condition, $obtenu]) {
        $badges[] = [
            'id' => $obtenu ? $id : 'secret-' . ($rang + 1), 'nom' => $obtenu ? $nom : '???', 'famille' => 'secret',
            'module' => null, 'condition' => $obtenu ? $condition : null, 'obtenu' => $obtenu, 'secret' => true,
        ];
    }
    return $badges;
}
