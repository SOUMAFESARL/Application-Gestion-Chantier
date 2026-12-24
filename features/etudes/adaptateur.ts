/**
 * Adaptateur API du domaine Études & Visas techniques (seul fichier connaissant HTTP).
 *
 *   GET/POST         /projets/{id}/etudes/
 *   GET              /projets/{id}/etudes/verrou/
 *   GET/PATCH/DELETE /projets/{id}/etudes/{dossierId}/
 *   POST             /projets/{id}/etudes/{dossierId}/versions/
 *   POST             /projets/{id}/etudes/{dossierId}/visas/
 *   POST             /projets/{id}/etudes/{dossierId}/lever-reserves/
 *   POST             /projets/{id}/etudes/{dossierId}/deroger/
 *   POST             /projets/{id}/etudes/{dossierId}/derogations/{derogationId}/revoquer/
 *   GET              /projets/{id}/etudes/{dossierId}/fichiers/{documentId}/
 */

import { api } from "@/lib/api";

import type {
  AvisVisaEtude,
  DerogationActiveResume,
  DerogationEtude,
  DossierBloquantEtude,
  DossierEtude,
  EtapeEtude,
  EtapeVisa,
  PorteeVerrouEtude,
  SaisieCreationDossierEtude,
  SaisieDepotVersionEtude,
  SaisieDerogationEtude,
  SaisieLeveeReservesEtude,
  SaisieModificationDossierEtude,
  SaisieVisaEtude,
  StatutDossierEtude,
  VerrouEtudesProjet,
  VersionEtude,
  VisaEtude,
} from "./types";

interface ChargeElementLie {
  id: string;
  code: string;
  libelle: string;
}

interface ChargeVisa {
  id: string;
  numero_version: number;
  etape: EtapeVisa;
  avis: AvisVisaEtude;
  date_decision: string;
  enregistre_le: string;
  commentaire?: string;
  justificatif_document_id?: string | null;
  justificatif_nom?: string | null;
  justificatif_mime_type?: string | null;
  auteur_nom?: string;
  est_visa_tiers?: boolean;
}

interface ChargeDerogation {
  id: string;
  motif: string;
  accord_moa_document_id: string;
  accord_moa_nom?: string;
  accord_moa_mime_type?: string | null;
  accorde_par_nom?: string;
  accorde_le: string;
  est_active: boolean;
  est_revoquee?: boolean;
  cloturee_le?: string | null;
  cloturee_par_nom?: string;
  motif_cloture?: string;
}

interface ChargeVersion {
  id: string;
  document_id?: string | null;
  numero: number;
  libelle: string;
  nom_fichier: string;
  mime_type?: string | null;
  taille: number;
  commentaire?: string;
  depose_le?: string | null;
  est_active: boolean;
}

interface ChargeSuiviDelai {
  delai_instruction_jours?: number;
  etape_entree_le?: string | null;
  date_echeance_instruction?: string | null;
  jours_ecoules_instruction?: number | null;
  jours_retard_instruction?: number;
  est_en_retard_instruction?: boolean;
}

interface ChargeDossierEtude {
  id: string;
  projet_id: string;
  reference: string;
  titre: string;
  elements_ids?: string[];
  elements?: ChargeElementLie[];
  elements_travaux_verrouilles_ids?: string[];
  elements_travaux_verrouilles?: ChargeElementLie[];
  elements_travaux_bloques?: ChargeElementLie[];
  avertissement_verrou_sans_cible?: boolean;
  portee_verrou: PorteeVerrouEtude;
  fournie_par_moa: boolean;
  justificatif_moa_document_id?: string | null;
  justificatif_moa_nom?: string | null;
  justificatif_moa_mime_type?: string | null;
  tiers_bet_id?: string | null;
  tiers_bet_nom?: string | null;
  cout_prestataire_centimes?: number | null;
  delai_instruction_jours?: number;
  suivi_delai?: ChargeSuiviDelai | null;
  version_courante?: {
    numero: number;
    document_id: string | null;
    version_id?: string | null;
    nom_fichier?: string | null;
    mime_type?: string | null;
    depose_le?: string | null;
  } | null;
  versions?: ChargeVersion[];
  etape_courante: EtapeEtude;
  statut: StatutDossierEtude;
  date_validation_finale?: string | null;
  est_verrouille_travaux: boolean;
  demarre_sous_derogation: boolean;
  document_bpe_id?: string | null;
  document_bpe_nom?: string | null;
  document_bpe_mime_type?: string | null;
  visas?: ChargeVisa[];
  derogations?: ChargeDerogation[];
  cree_le: string;
  modifie_le: string;
}

interface ChargeVerrouEtudes {
  est_marche_public: boolean;
  bloque_global: boolean;
  elements_bloques_ids?: string[];
  dossiers_bloquants?: {
    id: string;
    reference: string;
    titre: string;
    statut: StatutDossierEtude;
    etape_courante: EtapeEtude;
    portee_verrou: PorteeVerrouEtude;
    elements_bloques_ids?: string[];
  }[];
  demarre_sous_derogation: boolean;
  derogations_actives?: {
    id: string;
    dossier_id: string;
    dossier_reference: string;
    dossier_titre: string;
    motif: string;
    accord_moa_document_id: string;
    accorde_par_nom?: string;
    accorde_le?: string | null;
  }[];
}

function versVisa(c: ChargeVisa): VisaEtude {
  return {
    id: c.id,
    numeroVersion: c.numero_version,
    etape: c.etape,
    avis: c.avis,
    dateDecision: c.date_decision,
    enregistreLe: c.enregistre_le,
    commentaire: c.commentaire ?? "",
    justificatifDocumentId: c.justificatif_document_id ?? null,
    justificatifNom: c.justificatif_nom ?? null,
    justificatifMimeType: c.justificatif_mime_type ?? null,
    auteurNom: c.auteur_nom ?? "",
    estVisaTiers: Boolean(c.est_visa_tiers),
  };
}

function versDerogation(c: ChargeDerogation): DerogationEtude {
  return {
    id: c.id,
    motif: c.motif,
    accordMoaDocumentId: c.accord_moa_document_id,
    accordMoaNom: c.accord_moa_nom ?? "",
    accordMoaMimeType: c.accord_moa_mime_type ?? null,
    accordeParNom: c.accorde_par_nom ?? "",
    accordeLe: c.accorde_le,
    estActive: Boolean(c.est_active),
    estRevoquee: Boolean(c.est_revoquee),
    clotureeLe: c.cloturee_le ?? null,
    clotureeParNom: c.cloturee_par_nom ?? "",
    motifCloture: c.motif_cloture ?? "",
  };
}

function versVersion(c: ChargeVersion): VersionEtude {
  return {
    id: c.id,
    documentId: c.document_id ?? null,
    numero: c.numero,
    libelle: c.libelle,
    nomFichier: c.nom_fichier,
    mimeType: c.mime_type ?? null,
    taille: c.taille,
    commentaire: c.commentaire ?? "",
    deposeLe: c.depose_le ?? null,
    estActive: Boolean(c.est_active),
  };
}

function versDossier(c: ChargeDossierEtude): DossierEtude {
  const delaiDefaut = c.delai_instruction_jours ?? 10;
  const sd = c.suivi_delai;
  return {
    id: c.id,
    projetId: c.projet_id,
    reference: c.reference,
    titre: c.titre,
    elementsIds: c.elements_ids ?? [],
    elements: c.elements ?? [],
    elementsTravauxVerrouillesIds: c.elements_travaux_verrouilles_ids ?? [],
    elementsTravauxVerrouilles: c.elements_travaux_verrouilles ?? [],
    elementsTravauxBloques: c.elements_travaux_bloques ?? [],
    avertissementVerrouSansCible: Boolean(c.avertissement_verrou_sans_cible),
    porteeVerrou: c.portee_verrou,
    fournieParMoa: Boolean(c.fournie_par_moa),
    justificatifMoaDocumentId: c.justificatif_moa_document_id ?? null,
    justificatifMoaNom: c.justificatif_moa_nom ?? null,
    justificatifMoaMimeType: c.justificatif_moa_mime_type ?? null,
    tiersBetId: c.tiers_bet_id ?? null,
    tiersBetNom: c.tiers_bet_nom ?? null,
    coutPrestataireCentimes: c.cout_prestataire_centimes ?? null,
    delaiInstructionJours: delaiDefaut,
    suiviDelai: {
      delaiInstructionJours: sd?.delai_instruction_jours ?? delaiDefaut,
      etapeEntreeLe: sd?.etape_entree_le ?? null,
      dateEcheanceInstruction: sd?.date_echeance_instruction ?? null,
      joursEcoulesInstruction: sd?.jours_ecoules_instruction ?? null,
      joursRetardInstruction: sd?.jours_retard_instruction ?? 0,
      estEnRetardInstruction: Boolean(sd?.est_en_retard_instruction),
    },
    versionCourante: c.version_courante
      ? {
          numero: c.version_courante.numero,
          documentId: c.version_courante.document_id ?? null,
          versionId: c.version_courante.version_id ?? null,
          nomFichier: c.version_courante.nom_fichier ?? null,
          mimeType: c.version_courante.mime_type ?? null,
          deposeLe: c.version_courante.depose_le ?? null,
        }
      : null,
    versions: (c.versions ?? []).map(versVersion),
    etapeCourante: c.etape_courante,
    statut: c.statut,
    dateValidationFinale: c.date_validation_finale ?? null,
    estVerrouilleTravaux: Boolean(c.est_verrouille_travaux),
    demarreSousDerogation: Boolean(c.demarre_sous_derogation),
    documentBpeId: c.document_bpe_id ?? null,
    documentBpeNom: c.document_bpe_nom ?? null,
    documentBpeMimeType: c.document_bpe_mime_type ?? null,
    visas: (c.visas ?? []).map(versVisa),
    derogations: (c.derogations ?? []).map(versDerogation),
    creeLe: c.cree_le,
    modifieLe: c.modifie_le,
  };
}

export function versVerrouEtudes(c: ChargeVerrouEtudes): VerrouEtudesProjet {
  const dossiersBloquants: DossierBloquantEtude[] = (c.dossiers_bloquants ?? []).map((d) => ({
    id: d.id,
    reference: d.reference,
    titre: d.titre,
    statut: d.statut,
    etapeCourante: d.etape_courante,
    porteeVerrou: d.portee_verrou,
    elementsBloquesIds: d.elements_bloques_ids ?? [],
  }));
  const derogationsActives: DerogationActiveResume[] = (c.derogations_actives ?? []).map((d) => ({
    id: d.id,
    dossierId: d.dossier_id,
    dossierReference: d.dossier_reference,
    dossierTitre: d.dossier_titre,
    motif: d.motif,
    accordMoaDocumentId: d.accord_moa_document_id,
    accordeParNom: d.accorde_par_nom ?? "",
    accordeLe: d.accorde_le ?? null,
  }));
  return {
    estMarchePublic: Boolean(c.est_marche_public),
    bloqueGlobal: Boolean(c.bloque_global),
    elementsBloquesIds: c.elements_bloques_ids ?? [],
    dossiersBloquants,
    demarreSousDerogation: Boolean(c.demarre_sous_derogation),
    derogationsActives,
  };
}

export async function listerDossiersEtudes(
  projetId: string,
  signal?: AbortSignal,
): Promise<DossierEtude[]> {
  const charge = await api.lire<ChargeDossierEtude[] | { results?: ChargeDossierEtude[] }>(
    `/projets/${projetId}/etudes/`,
    undefined,
    signal,
  );
  const liste = Array.isArray(charge) ? charge : (charge?.results ?? []);
  return liste.map(versDossier);
}

export async function lireVerrouEtudes(
  projetId: string,
  signal?: AbortSignal,
): Promise<VerrouEtudesProjet> {
  const charge = await api.lire<ChargeVerrouEtudes>(
    `/projets/${projetId}/etudes/verrou/`,
    undefined,
    signal,
  );
  return versVerrouEtudes(charge);
}

export async function creerDossierEtude(
  projetId: string,
  saisie: SaisieCreationDossierEtude,
): Promise<DossierEtude> {
  const corps = new FormData();
  if (saisie.reference?.trim()) corps.append("reference", saisie.reference.trim());
  corps.append("titre", saisie.titre.trim());
  corps.append("portee_verrou", saisie.porteeVerrou);
  corps.append("fournie_par_moa", saisie.fournieParMoa ? "true" : "false");
  for (const id of saisie.elementsIds) {
    corps.append("elements_ids", id);
  }
  for (const id of saisie.elementsTravauxVerrouillesIds ?? []) {
    corps.append("elements_travaux_verrouilles_ids", id);
  }
  if (saisie.tiersBetId) {
    corps.append("tiers_bet_id", saisie.tiersBetId);
  }
  if (saisie.delaiInstructionJours !== undefined) {
    corps.append("delai_instruction_jours", String(Math.max(1, Math.round(saisie.delaiInstructionJours))));
  }
  if (saisie.justificatifMoaFichier) {
    corps.append(
      "justificatif_moa_fichier",
      saisie.justificatifMoaFichier,
      saisie.justificatifMoaFichier.name,
    );
  }
  if (saisie.dateValidationMoa) {
    corps.append("date_validation_moa", saisie.dateValidationMoa);
  }
  if (
    saisie.coutPrestataireCentimes !== undefined &&
    saisie.coutPrestataireCentimes !== null
  ) {
    corps.append(
      "cout_prestataire_centimes",
      String(Math.max(0, Math.round(saisie.coutPrestataireCentimes))),
    );
  }
  if (saisie.fichier) {
    corps.append("fichier", saisie.fichier, saisie.fichier.name);
  }
  if (saisie.commentaireDepot?.trim()) {
    corps.append("commentaire_depot", saisie.commentaireDepot.trim());
  }
  const charge = await api.creer<ChargeDossierEtude>(`/projets/${projetId}/etudes/`, corps);
  return versDossier(charge);
}

export async function modifierDossierEtude(
  projetId: string,
  dossierId: string,
  saisie: SaisieModificationDossierEtude,
): Promise<DossierEtude> {
  const corps: Record<string, unknown> = {};
  if (saisie.titre !== undefined) corps.titre = saisie.titre.trim();
  if (saisie.porteeVerrou !== undefined) corps.portee_verrou = saisie.porteeVerrou;
  if (saisie.elementsIds !== undefined) corps.elements_ids = saisie.elementsIds;
  if (saisie.elementsTravauxVerrouillesIds !== undefined) {
    corps.elements_travaux_verrouilles_ids = saisie.elementsTravauxVerrouillesIds;
  }
  if (saisie.tiersBetId !== undefined) corps.tiers_bet_id = saisie.tiersBetId;
  if (saisie.coutPrestataireCentimes !== undefined) {
    corps.cout_prestataire_centimes = saisie.coutPrestataireCentimes;
  }
  if (saisie.delaiInstructionJours !== undefined) {
    corps.delai_instruction_jours = Math.max(1, Math.round(saisie.delaiInstructionJours));
  }
  const charge = await api.modifier<ChargeDossierEtude>(
    `/projets/${projetId}/etudes/${dossierId}/`,
    corps,
  );
  return versDossier(charge);
}

export async function supprimerDossierEtude(
  projetId: string,
  dossierId: string,
): Promise<void> {
  await api.supprimer(`/projets/${projetId}/etudes/${dossierId}/`);
}

export async function deposerVersionEtude(
  projetId: string,
  dossierId: string,
  saisie: SaisieDepotVersionEtude,
): Promise<DossierEtude> {
  const corps = new FormData();
  corps.append("fichier", saisie.fichier, saisie.fichier.name);
  if (saisie.commentaire.trim()) {
    corps.append("commentaire", saisie.commentaire.trim());
  }
  const charge = await api.creer<ChargeDossierEtude>(
    `/projets/${projetId}/etudes/${dossierId}/versions/`,
    corps,
  );
  return versDossier(charge);
}

export async function enregistrerVisaEtude(
  projetId: string,
  dossierId: string,
  saisie: SaisieVisaEtude,
): Promise<{ visa: VisaEtude; dossier: DossierEtude }> {
  const corps = new FormData();
  corps.append("etape", saisie.etape);
  corps.append("avis", saisie.avis);
  corps.append("date_decision", saisie.dateDecision);
  if (saisie.commentaire.trim()) {
    corps.append("commentaire", saisie.commentaire.trim());
  }
  if (saisie.justificatifFichier) {
    corps.append(
      "justificatif_fichier",
      saisie.justificatifFichier,
      saisie.justificatifFichier.name,
    );
  }
  if (saisie.auteurNom?.trim()) {
    corps.append("auteur_nom", saisie.auteurNom.trim());
  }
  if (saisie.estVisaTiers !== undefined) {
    corps.append("est_visa_tiers", saisie.estVisaTiers ? "true" : "false");
  }
  const charge = await api.creer<{ visa: ChargeVisa; dossier: ChargeDossierEtude }>(
    `/projets/${projetId}/etudes/${dossierId}/visas/`,
    corps,
  );
  return {
    visa: versVisa(charge.visa),
    dossier: versDossier(charge.dossier),
  };
}

export async function leverReservesEtude(
  projetId: string,
  dossierId: string,
  saisie: SaisieLeveeReservesEtude,
): Promise<{ visa: VisaEtude; dossier: DossierEtude }> {
  const corps = new FormData();
  corps.append("date_decision", saisie.dateDecision);
  corps.append("commentaire", saisie.commentaire.trim());
  if (saisie.justificatifFichier) {
    corps.append(
      "justificatif_fichier",
      saisie.justificatifFichier,
      saisie.justificatifFichier.name,
    );
  }
  if (saisie.auteurNom?.trim()) {
    corps.append("auteur_nom", saisie.auteurNom.trim());
  }
  if (saisie.estVisaTiers !== undefined) {
    corps.append("est_visa_tiers", saisie.estVisaTiers ? "true" : "false");
  }
  const charge = await api.creer<{ visa: ChargeVisa; dossier: ChargeDossierEtude }>(
    `/projets/${projetId}/etudes/${dossierId}/lever-reserves/`,
    corps,
  );
  return {
    visa: versVisa(charge.visa),
    dossier: versDossier(charge.dossier),
  };
}

export async function accorderDerogationEtude(
  projetId: string,
  dossierId: string,
  saisie: SaisieDerogationEtude,
): Promise<{ derogation: DerogationEtude; dossier: DossierEtude }> {
  const corps = new FormData();
  corps.append("motif", saisie.motif.trim());
  if (saisie.accordMoaFichier) {
    corps.append("accord_moa_fichier", saisie.accordMoaFichier, saisie.accordMoaFichier.name);
  }
  if (saisie.accordMoaDocumentId) {
    corps.append("accord_moa_document_id", saisie.accordMoaDocumentId);
  }
  const charge = await api.creer<{ derogation: ChargeDerogation; dossier: ChargeDossierEtude }>(
    `/projets/${projetId}/etudes/${dossierId}/deroger/`,
    corps,
  );
  return {
    derogation: versDerogation(charge.derogation),
    dossier: versDossier(charge.dossier),
  };
}

export async function revoquerDerogationEtude(
  projetId: string,
  dossierId: string,
  derogationId: string,
  motif: string,
): Promise<{ derogation: DerogationEtude; dossier: DossierEtude }> {
  const charge = await api.creer<{ derogation: ChargeDerogation; dossier: ChargeDossierEtude }>(
    `/projets/${projetId}/etudes/${dossierId}/derogations/${derogationId}/revoquer/`,
    { motif: motif.trim() },
  );
  return {
    derogation: versDerogation(charge.derogation),
    dossier: versDossier(charge.dossier),
  };
}

export async function telechargerFichierEtude(
  projetId: string,
  dossierId: string,
  documentId: string,
  options?: { versionId?: string | null; inline?: boolean; signal?: AbortSignal },
): Promise<Blob> {
  const params: Record<string, string | number> = {};
  if (options?.versionId) params.version_id = options.versionId;
  if (options?.inline) params.inline = 1;
  return api.telecharger(
    `/projets/${projetId}/etudes/${dossierId}/fichiers/${documentId}/`,
    Object.keys(params).length > 0 ? params : undefined,
    options?.signal,
  );
}
