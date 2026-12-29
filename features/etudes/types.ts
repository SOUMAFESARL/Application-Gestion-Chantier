/** Types du domaine Études & Circuit de Visas techniques (`DEPOT_BET → NORMALISATION → MOE`). */

export const ETAPES_ETUDE = ["DEPOT_BET", "NORMALISATION", "MOE", "VALIDEE"] as const;
export type EtapeEtude = (typeof ETAPES_ETUDE)[number];

export const ETAPES_VISA = ["NORMALISATION", "MOE"] as const;
export type EtapeVisa = (typeof ETAPES_VISA)[number];

export const AVIS_VISA_DECISION = ["VSO", "VAO", "REFUSE"] as const;
export type AvisVisaDecision = (typeof AVIS_VISA_DECISION)[number];

export const AVIS_VISA = ["VSO", "VAO", "REFUSE", "LEVEE_RESERVES"] as const;
export type AvisVisaEtude = (typeof AVIS_VISA)[number];

export const STATUTS_DOSSIER_ETUDE = [
  "BROUILLON",
  "EN_COURS_VISAS",
  "RESERVES_A_LEVER",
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

export interface SuiviDelaiEtude {
  delaiInstructionJours: number;
  etapeEntreeLe: string | null;
  dateEcheanceInstruction: string | null;
  joursEcoulesInstruction: number | null;
  joursRetardInstruction: number;
  estEnRetardInstruction: boolean;
}

export interface PieceFichierEtude {
  id: string;
  documentId: string;
  versionId: string | null;
  nom: string;
  nomFichier: string;
  mimeType: string | null;
  taille: number;
  deposeLe: string | null;
}

export interface VersionEtude {
  id: string;
  documentId: string | null;
  numero: number;
  libelle: string;
  nomFichier: string;
  mimeType: string | null;
  taille: number;
  commentaire: string;
  deposeLe: string | null;
  estActive: boolean;
}

export interface VersionCouranteEtude {
  numero: number;
  documentId: string | null;
  versionId: string | null;
  nomFichier: string | null;
  mimeType: string | null;
  deposeLe: string | null;
  fichiers: PieceFichierEtude[];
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
  justificatifMimeType: string | null;
  justificatifs: PieceFichierEtude[];
  auteurNom: string;
  estVisaTiers: boolean;
}

export interface DerogationEtude {
  id: string;
  motif: string;
  accordMoaDocumentId: string;
  accordMoaNom: string;
  accordMoaMimeType: string | null;
  accordsMoa: PieceFichierEtude[];
  accordeParNom: string;
  accordeLe: string;
  estActive: boolean;
  estRevoquee: boolean;
  clotureeLe: string | null;
  clotureeParNom: string;
  motifCloture: string;
}

export interface DossierEtude {
  id: string;
  projetId: string;
  reference: string;
  titre: string;
  elementsIds: string[];
  elements: ElementEtudeLie[];
  elementsTravauxVerrouillesIds: string[];
  elementsTravauxVerrouilles: ElementEtudeLie[];
  elementsTravauxBloques: ElementEtudeLie[];
  avertissementVerrouSansCible: boolean;
  porteeVerrou: PorteeVerrouEtude;
  fournieParMoa: boolean;
  justificatifMoaDocumentId: string | null;
  justificatifMoaNom: string | null;
  justificatifMoaMimeType: string | null;
  justificatifsMoa: PieceFichierEtude[];
  tiersBetId: string | null;
  tiersBetNom: string | null;
  /** Honoraires prestataire en centimes ; absent/null sans `projets.voir_montants`. */
  coutPrestataireCentimes: number | null;
  delaiInstructionJours: number;
  suiviDelai: SuiviDelaiEtude;
  versionCourante: VersionCouranteEtude | null;
  versions: VersionEtude[];
  etapeCourante: EtapeEtude;
  statut: StatutDossierEtude;
  dateValidationFinale: string | null;
  estVerrouilleTravaux: boolean;
  demarreSousDerogation: boolean;
  documentBpeId: string | null;
  documentBpeNom: string | null;
  documentBpeMimeType: string | null;
  documentsBpe: PieceFichierEtude[];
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
  elementsTravauxVerrouillesIds?: string[];
  porteeVerrou: PorteeVerrouEtude;
  fournieParMoa: boolean;
  justificatifMoaFichier?: File | null;
  justificatifsMoaFichiers?: File[];
  dateValidationMoa?: string | null;
  tiersBetId?: string | null;
  coutPrestataireCentimes?: number | null;
  delaiInstructionJours?: number;
  fichier?: File | null;
  fichiers?: File[];
  commentaireDepot?: string;
}

export interface SaisieModificationDossierEtude {
  titre?: string;
  porteeVerrou?: PorteeVerrouEtude;
  elementsIds?: string[];
  elementsTravauxVerrouillesIds?: string[];
  tiersBetId?: string | null;
  coutPrestataireCentimes?: number | null;
  delaiInstructionJours?: number;
}

export interface SaisieDepotVersionEtude {
  fichier?: File | null;
  fichiers?: File[];
  commentaire: string;
}

export interface SaisieVisaEtude {
  etape: EtapeVisa;
  avis: AvisVisaDecision;
  dateDecision: string;
  commentaire: string;
  justificatifFichier?: File | null;
  justificatifsFichiers?: File[];
  auteurNom?: string;
  estVisaTiers?: boolean;
}

export interface SaisieLeveeReservesEtude {
  dateDecision: string;
  commentaire: string;
  justificatifFichier?: File | null;
  justificatifsFichiers?: File[];
  auteurNom?: string;
  estVisaTiers?: boolean;
}

export interface SaisieDerogationEtude {
  motif: string;
  accordMoaFichier?: File | null;
  accordsMoaFichiers?: File[];
  accordMoaDocumentId?: string | null;
}
