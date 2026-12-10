const PREFIXES_BLOQUES = [
  "/connexion",
  "/invitation",
  "/activation",
  "/inscription",
  "/mot-de-passe",
];

/**
 * Valide qu'une destination post-connexion reste bien à l'intérieur de l'application
 * et ne boucle pas sur un écran d'authentification ou d'onboarding.
 */
export function validerRedirectionInterne(
  cible: string | null | undefined,
  repli = "/tableau-de-bord",
): string {
  if (!cible) return repli;
  const nettoye = cible.trim();
  if (!nettoye.startsWith("/") || nettoye.startsWith("//") || nettoye.startsWith("/\\")) {
    return repli;
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(nettoye)) {
    return repli;
  }
  const cheminSansRequete = nettoye.split("?")[0]?.split("#")[0] ?? nettoye;
  if (PREFIXES_BLOQUES.some((prefixe) => cheminSansRequete.startsWith(prefixe))) {
    return repli;
  }
  return nettoye;
}
