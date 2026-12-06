<?php
declare(strict_types=1);

// Le format d'un pseudo GitHub. Fichier sans effet de bord : on peut l'inclure sans rien exécuter.
// Mêmes règles que GitHub : lettres, chiffres et tirets, 39 caractères au maximum, sans tiret au
// début ni à la fin, ni deux tirets de suite. Doit rester identique à src/pseudo-github.js.

// Le pseudo en texte propre (sans espaces autour, ni « @ » ni adresse devant), ou '' s'il est vide.
function nettoyerPseudoGithub(string $saisie): string
{
    $pseudo = trim($saisie);
    // « https://github.com/pseudo » ou « github.com/pseudo/ » : on garde le pseudo
    if (preg_match('#^(?:https?://)?(?:www\.)?github\.com/([^/?\#\s]+)/?$#i', $pseudo, $morceaux)) {
        $pseudo = $morceaux[1];
    }
    return ltrim($pseudo, '@');
}

function pseudoGithubValide(string $pseudo): bool
{
    return strlen($pseudo) <= 39 && preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/iD', $pseudo) === 1;
}
