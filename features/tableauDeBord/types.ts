/**
 * Types du domaine Tableau de bord des décideurs — 3 zones sur données réelles.
 */

import type { StatutProjet } from "@/features/projets/types";

export type NiveauSante = "BON" | "VIGILANCE" | "CRITIQUE";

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
