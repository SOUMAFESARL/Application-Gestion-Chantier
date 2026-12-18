const PREFIXE_FORMULE_TABLEUR = /^[=+\-@\t\r]/;

/**
 * Neutralise l'injection de formules CSV/Excel (`=`, `+`, `-`, `@`, `\t`, `\r`)
 * tout en conservant intacts les nombres natifs (y compris négatifs).
 */
export function neutraliserFormuleTableur(valeur: string | number): string | number {
  if (typeof valeur === "number") return valeur;
  if (valeur === "") return "";
  return PREFIXE_FORMULE_TABLEUR.test(valeur) ? `'${valeur}` : valeur;
}
