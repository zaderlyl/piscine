// Le verrou du prototype : sans le code de la session de cours, rien n'est accessible.
// À SUPPRIMER APRÈS LE PROTOTYPE.
// Ce n'est pas une protection : les exos restent des fichiers publics.

// Le site lancé sur son propre ordinateur, pour développer. Là seulement, les exos restent
// accessibles quand les comptes ne répondent pas, par exemple avec « python3 -m http.server ».
export function estLocal(hote) {
  return ["localhost", "127.0.0.1", "0.0.0.0", "[::1]", "[::]"].includes(hote);
}
