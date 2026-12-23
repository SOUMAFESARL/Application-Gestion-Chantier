/** Types du domaine Études & Circuit de Visas techniques (`DEPOT_BET → NORMALISATION → MOE`). */

export const ETAPES_ETUDE = ["DEPOT_BET", "NORMALISATION", "MOE", "VALIDEE"] as const;
export type EtapeEtude = (typeof ETAPES_ETUDE)[number];

export const ETAPES_VISA = ["NORMALISATION", "MOE"] as const;
export type EtapeVisa = (typeof ETAPES_VISA)[number];

export const AVIS_VISA = ["VSO", "VAO", "REFUSE"] as const;
export type AvisVisaEtude = (typeof AVIS_VISA)[number];

export const STATUTS_DOSSIER_ETUDE = [
  "BROUILLON",
  "EN_COURS_VISAS",
  "A_REPRENDRE",
  "VALIDEE_BPE",
  "FOURNIE_MOA",
] as const;
export type StatutDossierEtude = (typeof STATUTS_DOSSIER_ETUDE)[number];

export type PorteeVerrouEtude = "GLOBALE" | "CIBLEE";

export interface ElementEtudeLie {
  id: string;
  code: string;
  libelle: string;
}

export interface VersionEtude {
  id: string;
  numero: number;
  libelle: string;
  nomFichier: string;
  taille: number;
  commentaire: string;
  deposeLe: string | null;
  estActive: boolean;
}

export interface VersionCouranteEtude {
  numero: number;
  documentId: string | null;
  nomFichier: string | null;
  deposeLe: string | null;
}

export interface VisaEtude {
  id: string;
  numeroVersion: number;
  etape: EtapeVisa;
  avis: AvisVisaEtude;
  dateDecision: string;
  enregistreLe: string;
  commentaire: string;
  justificatifDocumentId: string | null;
  justificatifNom: string | null;
  auteurNom: string;
}

export interface DerogationEtude {
  id: string;
  motif: string;
  accordMoaDocumentId: string;
  accordMoaNom: string;
  accordeParNom: string;
  accordeLe: string;
  estActive: boolean;
}

export interface DossierEtude {
  id: string;
  projetId: string;
  reference: string;
  titre: string;
  elementsIds: string[];
  elements: ElementEtudeLie[];
  porteeVerrou: PorteeVerrouEtude;
  fournieParMoa: boolean;
  justificatifMoaDocumentId: string | null;
  tiersBetId: string | null;
  tiersBetNom: string | null;
  /** Honoraires prestataire en centimes ; absent/null sans `projets.voir_montants`. */
  coutPrestataireCentimes: number | null;
  versionCourante: VersionCouranteEtude | null;
  versions: VersionEtude[];
  etapeCourante: EtapeEtude;
  statut: StatutDossierEtude;
  dateValidationFinale: string | null;
  estVerrouilleTravaux: boolean;
  demarreSousDerogation: boolean;
  documentBpeId: string | null;
  visas: VisaEtude[];
  derogations: DerogationEtude[];
  creeLe: string;
  modifieLe: string;
}

export interface DossierBloquantEtude {
  id: string;
  reference: string;
  titre: string;
  statut: StatutDossierEtude;
  etapeCourante: EtapeEtude;
  porteeVerrou: PorteeVerrouEtude;
  elementsBloquesIds: string[];
}

export interface DerogationActiveResume {
  id: string;
  dossierId: string;
  dossierReference: string;
  dossierTitre: string;
  motif: string;
  accordMoaDocumentId: string;
  accordeParNom: string;
  accordeLe: string | null;
}

export interface VerrouEtudesProjet {
  estMarchePublic: boolean;
  bloqueGlobal: boolean;
  elementsBloquesIds: string[];
  dossiersBloquants: DossierBloquantEtude[];
  demarreSousDerogation: boolean;
  derogationsActives: DerogationActiveResume[];
}

export interface SaisieCreationDossierEtude {
  reference?: string;
  titre: string;
  elementsIds: string[];
  porteeVerrou: PorteeVerrouEtude;
  fournieParMoa: boolean;
  justificatifMoaFichier?: File | null;
  dateValidationMoa?: string | null;
  coutPrestataireCentimes?: number | null;
  fichier?: File | null;
  commentaireDepot?: string;
}

export interface SaisieDepotVersionEtude {
  fichier: File;
  commentaire: string;
}

export interface SaisieVisaEtude {
  etape: EtapeVisa;
  avis: AvisVisaEtude;
  dateDecision: string;
  commentaire: string;
  justificatifFichier?: File | null;
  auteurNom?: string;
  estVisaTiers?: boolean;
}

export interface SaisieDerogationEtude {
  motif: string;
  accordMoaFichier?: File | null;
  accordMoaDocumentId?: string | null;
}
