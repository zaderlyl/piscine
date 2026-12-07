// Les rôles d'un compte : « eleve », « prof » ou « admin » (colonne users.role, vérifiée côté serveur).
// Un prof gère sa session ; l'admin gère en plus les comptes.

// Prof ou admin : arrive sur le panneau, n'a pas de session à rejoindre, ne supprime pas son compte
export function estPersonnel(utilisateur) {
  return utilisateur?.role === "prof" || utilisateur?.role === "admin";
}

// Seul l'admin voit l'onglet Comptes
export function estAdmin(utilisateur) {
  return utilisateur?.role === "admin";
}

// Le nom du rôle affiché dans l'en-tête du panneau
export function libelleRole(utilisateur) {
  return estAdmin(utilisateur) ? "Admin" : "Prof";
}
