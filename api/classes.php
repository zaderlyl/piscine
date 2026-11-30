<?php
declare(strict_types=1);

// Les classes proposées aux élèves : promo (MMI1 à MMI3) et groupe de TP. Le TD se déduit du TP
// (A1 et A2 : TD A ; B1 et B2 : TD B). La même liste est affichée par la page : modifier les deux.
const CLASSES = [
    'MMI1-A1', 'MMI1-A2', 'MMI1-B1', 'MMI1-B2',
    'MMI2-A1', 'MMI2-A2', 'MMI2-B1', 'MMI2-B2',
    'MMI3-A1', 'MMI3-A2', 'MMI3-B1', 'MMI3-B2',
];

const MESSAGE_CLASSE = "Choisis ta classe dans la liste.";

// Faux pour tout ce qui n'est pas exactement une classe de la liste.
function classeValide($classe): bool
{
    return in_array($classe, CLASSES, true);
}
