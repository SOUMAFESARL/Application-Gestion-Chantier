/**
 * Les tons et les classes partagés par les écrans du journal de chantier.
 *
 * Même rôle que `tableau-de-bord/classes.ts` : ce que plusieurs blocs disent
 * de la même façon — la couleur d'un statut, d'une étape du circuit, d'une
 * gravité — se partage ici. **Aucune valeur en dur** (règle 4) : chaque
 * teinte passe par un jeton de la charte.
 */

import type { VarianteBadge } from "@/components/ui";
import type {
  ConditionsTravail,
  Conformite,
  EtatEquipement,
  EtatEtape,
  GraviteIncident,
  NiveauBlocage,
  SituationRapport,
} from "@/features/chantier";

import type { FondIndicateur } from "../projets/classes";

export const BLOC = "flex flex-col rounded-cadre border border-neutral-200 bg-card shadow-sm";
export const BLOC_ENTETE = "flex flex-wrap items-center justify-between gap-3 border-b border-neutral-100 px-5 py-4";
export const BLOC_TITRE = "text-base font-semibold text-neutral-900";
export const BLOC_SOUS_TITRE = "text-xs text-neutral-600";
export const BLOC_CORPS = "flex flex-col gap-3 px-5 py-4";
export const BLOC_VIDE = "px-5 py-8 text-center text-sm text-neutral-600";

/** Ce qui manque est rouge ; ce qui attend, bleu ; ce qui est clos, vert. */
export const TON_SITUATION: Record<SituationRapport, VarianteBadge> = {
  NON_SOUMIS: "erreur",
  REJETE: "erreur",
  SOUMIS: "information",
  VALIDE: "primaire",
  APPROUVE: "succes",
};

/** Couleur d'icône sans fond par statut, toujours associée à une icône dédiée (charte §8.4). */
export const COULEUR_SITUATION: Record<SituationRapport, string> = {
  NON_SOUMIS: "text-erreur",
  REJETE: "text-erreur",
  SOUMIS: "text-information",
  VALIDE: "text-primary-700",
  APPROUVE: "text-succes",
};

/** Une étape du circuit REDACTION → VALIDATION → APPROBATION, sans fond coloré (charte §7.7). */
export const COULEUR_ETAPE: Record<EtatEtape, string> = {
  SIGNE: "text-succes",
  EN_ATTENTE: "text-primary-700",
  REJETE: "text-erreur",
  A_VENIR: "text-neutral-500",
};

export const TON_GRAVITE: Record<GraviteIncident, VarianteBadge> = {
  MINEUR: "avertissement",
  SIGNIFICATIF: "erreur",
  GRAVE: "erreur",
};

export const TON_BLOCAGE: Record<NiveauBlocage, VarianteBadge> = {
  MINEUR: "avertissement",
  SIGNIFICATIF: "erreur",
  BLOQUANT: "erreur",
};

export const TON_CONFORMITE: Record<Conformite, VarianteBadge> = {
  CONFORME: "succes",
  PARTIELLE: "avertissement",
  NON_CONFORME: "erreur",
};

export const TON_EQUIPEMENT: Record<EtatEquipement, VarianteBadge> = {
  BON: "succes",
  ENTRETIEN: "avertissement",
  PANNE: "erreur",
};

export function teintesChiffresRapport(chiffres: {
  retard: number | null;
  presenceInsuffisante: boolean;
  livraisonsPartielles: number;
  incidents: number;
  incidentsMajeurs: number;
  blocages: number;
}) {
  const { retard, presenceInsuffisante, livraisonsPartielles, incidents, incidentsMajeurs, blocages } = chiffres;
  return {
    avancement: retard !== null && retard >= 10 ? "erreur" : "primaire",
    effectifs: presenceInsuffisante ? "erreur" : "neutre",
    heures: "neutre",
    activites: "neutre",
    livraisons: livraisonsPartielles > 0 ? "avertissement" : "neutre",
    incidents: incidentsMajeurs > 0 ? "erreur" : incidents > 0 ? "avertissement" : "neutre",
    blocages: blocages > 0 ? "erreur" : "neutre",
    photos: "neutre",
  } satisfies Record<string, FondIndicateur>;
}

export function teintesChiffresSynthese(chiffres: {
  presenceInsuffisante: boolean;
  livraisonsPartielles: number;
  incidents: number;
  incidentsMajeurs: number;
  blocages: number;
  manquants: number;
}) {
  const { presenceInsuffisante, livraisonsPartielles, incidents, incidentsMajeurs, blocages, manquants } = chiffres;
  return {
    presence: presenceInsuffisante ? "erreur" : "neutre",
    heures: "neutre",
    livraisons: livraisonsPartielles > 0 ? "avertissement" : "neutre",
    incidents: incidentsMajeurs > 0 ? "erreur" : incidents > 0 ? "avertissement" : "neutre",
    blocages: blocages > 0 ? "erreur" : "neutre",
    remise: manquants > 0 ? "erreur" : "primaire",
  } satisfies Record<string, FondIndicateur>;
}

export const TEINTE_METEO = {
  ciel: "neutre",
  temperature: "neutre",
  humidite: "neutre",
  vent: "neutre",
} as const satisfies Record<string, FondIndicateur>;

export const TEINTE_CONDITIONS: Record<ConditionsTravail, FondIndicateur> = {
  FAVORABLES: "neutre",
  DIFFICILES: "avertissement",
  ARRET: "erreur",
};

export function fondSiAlerte(valeur: number, fond: FondIndicateur): FondIndicateur {
  return valeur > 0 ? fond : "neutre";
}
