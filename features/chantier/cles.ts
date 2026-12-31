/**
 * Les clés de cache React Query du journal de chantier.
 *
 * Réunies ici pour la même raison que `features/projets/cles.ts` : une
 * relance écrite depuis un onglet doit invalider la clé que lisent les autres.
 */

import type { DemandeSynthese, PosteJournal } from "./types";

/** Le journal des dernières semaines, tous chantiers confondus. */
export const CLE_JOURNAL = ["chantier", "journal"] as const;

/** Tranche légère des derniers jours (Situation du jour, rafraîchie toutes les 60 s). */
export const CLE_JOURNAL_JOUR = ["chantier", "journal", "jour"] as const;

/** Historique complet (62 jours), chargé à la demande à l'ouverture des autres onglets. */
export const CLE_JOURNAL_COMPLET = ["chantier", "journal", "complet"] as const;

/** Les entrées récentes du journal filtrées sur un chantier précis. */
export function cleJournalProjet(projetId: string) {
  return ["chantier", "journal", "projet", projetId] as const;
}

/** Un rapport journalier dans son détail. */
export function cleRapport(id: string) {
  return ["chantier", "rapports", id] as const;
}

/** Une synthèse périodique : un chantier, une période. */
export function cleSynthese(demande: DemandeSynthese) {
  return ["chantier", "syntheses", demande.projetId, demande.type, demande.debut, demande.fin] as const;
}

/** Où en sont les synthèses enregistrées — à invalider après chaque geste du circuit. */
export const CLE_SUIVI_SYNTHESES = ["chantier", "syntheses-suivi"] as const;

/** Tout ce que lit la saisie du chef de chantier — à invalider après un enregistrement. */
export const CLE_SAISIE = ["chantier", "saisie"] as const;

/** Les rapports du chef de chantier sur un chantier. */
export function cleRapportsProjet(projetId: string) {
  return ["chantier", "saisie", "rapports", projetId] as const;
}

/** Le formulaire préparé d'un chantier pour un jour et un poste. */
export function clePreparation(projetId: string, date: string, poste: PosteJournal = "JOURNEE") {
  return ["chantier", "saisie", "preparation", projetId, date, poste] as const;
}
