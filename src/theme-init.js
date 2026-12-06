// Applique les réglages choisis sur la page Compte :
// - le thème (clé « piscine-theme » : « sombre » ou « clair »), sinon celui du système (voir style.css) ;
// - la taille du texte de l'éditeur (clé « piscine-taille-code » : « petite », « grande » ou « tres-grande »). Script classique, chargé dans le <head> :
// tout est posé avant l'affichage, sans éclair du mauvais thème.
try {
  const theme = localStorage.getItem("piscine-theme");
  if (theme === "sombre" || theme === "clair") document.documentElement.dataset.theme = theme;
  const taille = localStorage.getItem("piscine-taille-code");
  if (["petite", "grande", "tres-grande"].includes(taille)) document.documentElement.dataset.tailleCode = taille;
} catch {
  // stockage bloqué : réglages par défaut
}
