import { cn } from "@/lib/utils";

/**
 * Hauteurs partagées pour tous les champs de saisie (texte, listes, dates,
 * heures et téléphone).
 *
 * Par défaut (`md`), la hauteur sur ordinateur s'aligne sur les boutons
 * courants (`--input-height-md`, 40 px) tout en conservant automatiquement la
 * cible tactile confortable (`--input-height`, 48 px) sur écran tactile.
 */
export type TailleChamp = "sm" | "md" | "lg";

/**
 * Gabarits de largeur partagés permettant de régler ponctuellement un champ
 * particulier sans dupliquer de classes dans chaque formulaire.
 */
export type LargeurChamp = "pleine" | "demi" | "moyenne" | "compacte";

export const CLASSE_HAUTEUR_CHAMP: Record<TailleChamp, string> = {
  sm: "h-[var(--button-height-sm)] text-sm",
  md: "h-[var(--input-height-md)] pointer-coarse:min-h-[var(--input-height)]",
  lg: "h-[var(--input-height)]",
};

export const CLASSE_LARGEUR_CHAMP: Record<LargeurChamp, string> = {
  pleine: "w-full",
  demi: "w-full sm:max-w-[calc(50%-0.5rem)]",
  moyenne: "w-full sm:max-w-xs",
  compacte: "w-full sm:max-w-44",
};

export function classesChamp({
  taille = "md",
  largeur = "pleine",
}: {
  taille?: TailleChamp;
  largeur?: LargeurChamp;
} = {}): string {
  return cn(CLASSE_HAUTEUR_CHAMP[taille], CLASSE_LARGEUR_CHAMP[largeur]);
}
