/**
 * Design system — composants unifiés de l'application.
 */

export {
  BoutonActionTableau,
  GroupeActionsTableau,
} from "./actions-tableau";
export type {
  ActionMenuTableau,
  PropsBoutonActionTableau,
  TonActionTableau,
} from "./actions-tableau";

export { Badge } from "./Badge";
export type { VarianteBadge } from "./Badge";

export { ChampFormulaire } from "./champ-formulaire";
export { ChampMontant } from "./champ-montant";
export type { ChampMontantProps } from "./champ-montant";

export {
  CLASSE_HAUTEUR_CHAMP,
  CLASSE_LARGEUR_CHAMP,
  CLASSE_LARGEUR_SELECTION,
  classesChamp,
  classesSelection,
} from "./champ-variantes";
export type { LargeurChamp, TailleChamp } from "./champ-variantes";

export { DialogueConfirmation } from "./dialogue-confirmation";

export { EtatChargement, EtatErreur, EtatVide } from "./Etats";

export {
  IndicateurChargementPage,
  MarqueurChargementPage,
  SquelettePageStandard,
} from "./spinner-chargement-page";

export { IconeStatutTableau } from "./icone-statut-tableau";

export { Pagination } from "./pagination";

export {
  LARGEUR_MAX_CELLULE_LISTE,
  LARGEUR_MAX_CELLULE_SECONDAIRE,
  TexteTronque,
} from "./texte-tronque";
export type { VarianteLargeurTexteTronque } from "./texte-tronque";

export { TiroirFormulaire } from "./tiroir-formulaire";
export type {
  PropsTiroirFormulaire,
  TailleTiroir,
  TextesAbandonTiroir,
} from "./tiroir-formulaire";
