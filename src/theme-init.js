// Applique le thème choisi sur la page Compte (clé « piscine-theme » : « sombre » ou « clair »).
// Sans choix, le thème suit le système (voir style.css). Script classique, chargé dans le <head> :
// la couleur est posée avant l'affichage, sans éclair du mauvais thème.
try {
  const theme = localStorage.getItem("piscine-theme");
  if (theme === "sombre" || theme === "clair") document.documentElement.dataset.theme = theme;
} catch {
  // stockage bloqué : thème du système
}
