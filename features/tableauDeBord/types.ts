/**
 * Types du domaine Tableau de bord des décideurs — 3 zones sur données réelles.
 */

import type { StatutProjet } from "@/features/projets/types";

export type NiveauSante = "BON" | "VIGILANCE" | "CRITIQUE";

export type NiveauRetard = "CONFORME" | "MODERE" | "ELEVE" | "CRITIQUE";

export interface TrancheSurveillance<TCle extends string = string> {
  cle: TCle;
  nombre: number;
  chantiers: LigneChantier[];
}

export interface TrancheChantierPortefeuille {
  id: string;
  nom: string;
  reference: string;
  ville: string;
  codeCategorie: string;
  montant: number;
  avancementReel: number;
  valeurGraphique: number;
}

export interface ResultatChantiersPortefeuille {
  tranches: TrancheChantierPortefeuille[];
  modeEffectif: "montant" | "avancement" | "egal";
  totalMontant: number;
}

export interface LigneChantier {
  id: string;
  reference: string;
  nom: string;
  clientNom: string;
  ville: string;
  quartier: string;
  statut: StatutProjet;
  typeProjet: string | null;
  typeProjetLibelle: string | null;
  chefProjetNom: string;
  avancementReel: number;
  avancementTheorique: number;
  ecart: number;
  deltaRetard: number | null;
  /** En centimes. `null` tant que le budget n'est pas défini. */
  budgetInitial: number | null;
  budgetConsomme: number;
  montantMarche: number | null;
  margePrevisionnelle: number | null;
  dateFinPrevue: string | null;
  indiceSante: number;
}

export interface CategorieOuvrage {
  code: string;
  libelle: string;
  nombreProjets: number;
  /** En centimes. */
  montantTotal: number;
  /** Codes regroupés dans cette catégorie (renseigné pour « Autres »). */
  codesInclus?: string[];
}

export interface MetriquesTableauDeBord {
  chantiersEnCours: number;
  chantiersEnRetard: number;
  chantiersTermines: number;
  /** En centimes (budgets définis). */
  montantTotal: number;
  /** Pourcentage 0-100 sur les chantiers actifs ; `null` si aucun chantier. */
  avancementMoyen: number | null;
  nbProjetsSansBudget: number;
}

export interface TableauDeBord {
  chantiers: LigneChantier[];
  metriquesServeur?: Partial<MetriquesTableauDeBord> | null;
  parCategorieServeur?: CategorieOuvrage[] | null;
  aucunChantier?: boolean;
}
