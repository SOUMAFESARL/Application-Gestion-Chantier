export const TYPES_EQUIPEMENT_PARC = ["ENGIN", "MATERIEL"] as const;
export type TypeEquipementParc = (typeof TYPES_EQUIPEMENT_PARC)[number];

export const TYPES_DETENTION_EQUIPEMENT = ["PROPRE", "LOCATION"] as const;
export type TypeDetentionEquipement = (typeof TYPES_DETENTION_EQUIPEMENT)[number];

export const STATUTS_EQUIPEMENT_PARC = [
  "DISPONIBLE",
  "AFFECTE",
  "EN_PANNE",
  "MAINTENANCE",
] as const;
export type StatutEquipementParc = (typeof STATUTS_EQUIPEMENT_PARC)[number];

export const TYPES_INTERVENTION_EQUIPEMENT = ["ENTRETIEN", "PANNE"] as const;
export type TypeInterventionEquipement = (typeof TYPES_INTERVENTION_EQUIPEMENT)[number];

export interface MobilisationEquipement {
  id: string;
  projetId: string;
  projetNom: string;
  elementId: string | null;
  elementLibelle: string | null;
  dateDebut: string | null;
  dateFinPrevue: string | null;
  dateFinReelle: string | null;
  heuresCumulees: number;
  observation: string;
  estActive: boolean;
  tarifJournalierCentimes?: number | null;
  coutLocationCentimes?: number;
}

export interface InterventionEquipement {
  id: string;
  typeIntervention: TypeInterventionEquipement;
  dateIntervention: string | null;
  description: string;
  coutCentimes?: number | null;
}

export interface EquipementParc {
  id: string;
  code: string;
  typeEquipement: TypeEquipementParc;
  designation: string;
  categorie: string;
  immatriculationSerie: string;
  typeDetention: TypeDetentionEquipement;
  loueurId: string | null;
  loueurNom: string;
  statut: StatutEquipementParc;
  projetActuelId: string | null;
  projetActuelNom: string;
  dateProchaineRevision: string | null;
  observation: string;
  estActif: boolean;
  tarifJournalierCentimes?: number | null;
  coutLocationCumuleCentimes?: number;
  coutEntretienCumuleCentimes?: number;
  mobilisations: MobilisationEquipement[];
  interventions: InterventionEquipement[];
}

export interface EtatParcEquipements {
  peutVoirMontants: boolean;
  equipements: EquipementParc[];
}

export interface DemandeEquipement {
  code: string;
  typeEquipement?: TypeEquipementParc;
  designation: string;
  categorie?: string;
  immatriculationSerie?: string;
  typeDetention: TypeDetentionEquipement;
  loueurId?: string | null;
  tarifJournalierCentimes?: number | null;
  statut?: StatutEquipementParc;
  dateProchaineRevision?: string | null;
  observation?: string;
  estActif?: boolean;
}

export interface DemandeMobilisation {
  projetId: string;
  dateDebut?: string | null;
  dateFinPrevue?: string | null;
  tarifJournalierCentimes?: number | null;
  observation?: string;
}

export interface DemandeClotureMobilisation {
  dateFinReelle?: string | null;
  heuresCumulees?: number | null;
}

export interface DemandeIntervention {
  typeIntervention: TypeInterventionEquipement;
  dateIntervention?: string | null;
  description: string;
  coutCentimes?: number | null;
}

export type FiltreStatutEquipementParc = StatutEquipementParc | "EN_PANNE_OU_MAINTENANCE";

export interface CriteresEquipements {
  recherche: string;
  typeEquipement: TypeEquipementParc | "";
  statut: FiltreStatutEquipementParc | "";
  detention: TypeDetentionEquipement | "";
  projetId: string;
}
