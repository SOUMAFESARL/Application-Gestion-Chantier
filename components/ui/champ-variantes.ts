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
export type LargeurChamp =
  | "pleine"
  | "demi"
  | "moyenne"
  | "compacte"
  | "filtre"
  | "selecteur";

export const CLASSE_HAUTEUR_CHAMP: Record<TailleChamp, string> = {
  sm: "h-[var(--button-height-sm)] text-sm",
  md: "h-[var(--input-height-md)] pointer-coarse:min-h-[var(--input-height)]",
  lg: "h-[var(--input-height)]",
};

export const CLASSE_LARGEUR_CHAMP: Record<LargeurChamp, string> = {
  pleine: "w-full max-w-full min-w-0",
  demi: "w-full sm:max-w-[calc(50%-0.5rem)] min-w-0",
  moyenne: "w-full sm:max-w-xs min-w-0",
  compacte: "w-full sm:max-w-44 min-w-0",
  filtre: "w-full sm:w-56 sm:max-w-56 min-w-0",
  selecteur: "w-full sm:w-72 sm:max-w-72 min-w-0",
};

/**
 * Largeurs maximales des champs de sélection : en formulaire `pleine` épouse
 * la grille/tiroir tout en restant bornée à 34 rem (~544 px) sur grand écran
 * libre ; en barre d'outils `filtre` vaut ~224 px et `selecteur` ~288 px.
 */
export const CLASSE_LARGEUR_SELECTION: Record<LargeurChamp, string> = {
  pleine: "w-full max-w-[min(100%,34rem)] min-w-0",
  demi: CLASSE_LARGEUR_CHAMP.demi,
  moyenne: CLASSE_LARGEUR_CHAMP.moyenne,
  compacte: CLASSE_LARGEUR_CHAMP.compacte,
  filtre: CLASSE_LARGEUR_CHAMP.filtre,
  selecteur: CLASSE_LARGEUR_CHAMP.selecteur,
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

export function classesSelection({
  taille = "md",
  largeur = "pleine",
}: {
  taille?: TailleChamp;
  largeur?: LargeurChamp;
} = {}): string {
  return cn(CLASSE_HAUTEUR_CHAMP[taille], CLASSE_LARGEUR_SELECTION[largeur]);
}

/**
 * Seuil unique d'affichage de la barre de recherche dans toute liste de choix :
 * jusqu'à 7 éléments le balayage visuel est immédiat ; à partir de 8 éléments,
 * la barre de recherche apparaît automatiquement.
 */
export const SEUIL_RECHERCHE_LISTE = 7;

/** Indique si une liste de choix doit afficher une zone de recherche. */
export function afficherRechercheListe(nombreOptions: number, saisieLibre = false): boolean {
  return saisieLibre || nombreOptions > SEUIL_RECHERCHE_LISTE;
}
