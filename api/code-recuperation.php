<?php
declare(strict_types=1);

// Le code de récupération (mot de passe oublié) : l'élève le note, la base n'en garde que le
// hachage. Un SHA-256 suffit : le code est tiré au hasard, il ne se devine pas.

// Sans les caractères faciles à confondre : 0 et O, 1, I et L.
const ALPHABET_CODE = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

// Par exemple « K7MP-2QXD-9RTF ».
function genererCodeRecuperation(): string
{
    $code = '';
    for ($i = 0; $i < 12; $i++) {
        $code .= ALPHABET_CODE[random_int(0, strlen(ALPHABET_CODE) - 1)];
    }
    return implode('-', str_split($code, 4));
}

// La saisie est acceptée en minuscules, avec ou sans tirets et espaces.
// Même résultat en SQL : SHA2('K7MP2QXD9RTF', 256), en majuscules et sans tirets.
function hacherCodeRecuperation(string $code): string
{
    return hash('sha256', strtoupper((string) preg_replace('/[\s-]+/', '', $code)));
}
