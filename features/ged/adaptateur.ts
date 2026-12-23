/**
 * Adaptateur HTTP du domaine Gestion Documentaire (GED / F6) — couche 4.
 *
 * Seul fichier du domaine à parler aux clients HTTP (`api`, `apiPlateforme`, `appeler`).
 * Tous les types de transport `Charge*` en `snake_case` restent privés ; seules
 * des structures de `types.ts` (`camelCase`) en sortent.
 *
 * Contrat REST consommé (`API-Gestion-Chantier/docs/api-ged-contrat-frontend.md`) :
 *   GET    /ged/documents/
 *   POST   /ged/documents/
 *   GET    /ged/documents/{id}/
 *   PATCH  /ged/documents/{id}/
 *   DELETE /ged/documents/{id}/
 *   GET    /ged/documents/{id}/versions/
 *   POST   /ged/documents/{id}/versions/
 *   GET    /ged/documents/{id}/telecharger/
 *   GET    /ged/documents/{id}/versions/{versionId}/telecharger/
 *   GET    /ged/documents/{id}/historique/
 *   GET    /ged/documents/{id}/partages/
 *   POST   /ged/documents/{id}/partages/
 *   DELETE /ged/partages/{partageId}/
 *   GET    /public/partages/{jeton}/                  (anonyme, via `apiPlateforme`)
 *   GET    /public/partages/{jeton}/telecharger/      (anonyme, sans JWT)
 */

import { api, apiPlateforme, appeler, basePlateforme } from "@/lib/api";
import { appelerBlob } from "@/lib/api/client";
import type { ProgressionTeleversement } from "@/lib/api";

import { CATEGORIES_GED } from "./regles";
import type {
  AuteurGed,
  CategorieDocumentGed,
  DocumentGed,
  DocumentPartagePublic,
  EvenementAuditGed,
  LienPartageGed,
  NiveauAlerteStockageGed,
  OrigineDocumentGed,
  PartageGlobalGed,
  ReponseDocumentsGed,
  ReponsePartagesGlobauxGed,
  SaisieDepotDocumentGed,
  SaisieMetadonneesDocumentGed,
  SaisieNouvelleVersionGed,
  SaisiePartageExterneGed,
  SourceLiaisonGed,
  StatistiquesGed,
  StatutFiltrePartagesGed,
  TriDocumentsGed,
  VersionDocumentGed,
} from "./types";

/* ------------------------------------------------------------------ *
 * Charges de transport (`snake_case`, privées au fichier).
 * ------------------------------------------------------------------ */

interface ChargeListe<T> {
  count?: number;
  next?: string | null;
  previous?: string | null;
  results?: T[];
}

interface ChargeAuteur {
  id: string;
  nom_complet?: string;
  prenom?: string;
  nom?: string;
}

interface ChargeSourceLiaison {
  type_source?: string | null;
  objet_id?: string | null;
  sous_type?: string | null;
}

interface ChargeVersionDocument {
  id: string;
  numero_version?: number;
  numero?: string | null;
  nom_fichier?: string | null;
  taille?: number | string | null;
  mime_type?: string | null;
  hash_sha256?: string | null;
  commentaire?: string | null;
  auteur?: ChargeAuteur | null;
  cree_le?: string | null;
  est_active?: boolean;
}

interface ChargeDocumentGed {
  id: string;
  projet_id?: string | null;
  projet?: string | { id: string; nom?: string; reference?: string } | null;
  projet_nom?: string | null;
  projet_reference?: string | null;
  projet_statut?: string | null;
  projet_modifiable?: boolean;
  categorie?: string | null;
  categorie_photo?: string | null;
  element_id?: string | null;
  element_libelle?: string | null;
  element_code?: string | null;
  nom?: string | null;
  description?: string | null;
  est_reference?: boolean;
  est_automatique?: boolean;
  est_valide_bpe?: boolean;
  dossier_etude_id?: string | null;
  miniature_url?: string | null;
  origine?: string | null;
  source_liaison?: ChargeSourceLiaison | null;
  version_active?: ChargeVersionDocument | null;
  nombre_versions?: number | null;
  nb_partages_actifs?: number | null;
  versions?: ChargeVersionDocument[] | null;
  createur?: ChargeAuteur | null;
  cree_le?: string | null;
  modifie_le?: string | null;
  peut_partager?: boolean;
  peut_voir_historique?: boolean;
  peut_supprimer?: boolean;
  peut_modifier_metadonnees?: boolean;
  peut_versionner?: boolean;
}

interface ChargeEvenementAudit {
  id: string;
  action?: string | null;
  action_libelle?: string | null;
  utilisateur?: ChargeAuteur | null;
  details?: string | null;
  cree_le?: string | null;
  document_id?: string | null;
  document_nom?: string | null;
}

interface ChargeLienPartage {
  id: string;
  jeton: string;
  url_publique?: string | null;
  destinataire?: string | null;
  note?: string | null;
  cree_par?: ChargeAuteur | null;
  cree_le?: string | null;
  expire_le: string;
  revoque?: boolean;
  est_actif?: boolean;
  consultations?: number | null;
}

interface ChargePartageGlobal extends ChargeLienPartage {
  document_id?: string | null;
  document_nom?: string | null;
  document_categorie?: string | null;
  projet_id?: string | null;
  projet_nom?: string | null;
  projet_reference?: string | null;
}

interface ChargeStatistiquesGed {
  total?: number | null;
  par_categorie?: Partial<Record<string, number>> | null;
  nb_references?: number | null;
  nb_automatiques?: number | null;
  nb_partages_actifs?: number | null;
  stockage?: {
    stockage_utilise_octets?: number | null;
    stockage_utilise_mo?: number | null;
    limite_stockage_mo?: number | null;
    limite_stockage_octets?: number | null;
    pourcentage_stockage?: number | null;
    est_illimite?: boolean;
    niveau_alerte_stockage?: string | null;
  } | null;
}

interface ChargeDocumentPartagePublic {
  jeton: string;
  expire_le: string;
  destinataire?: string | null;
  note?: string | null;
  entreprise_nom?: string | null;
  entreprise_nom_commercial?: string | null;
  entreprise_logo?: string | null;
  entreprise_logo_1x?: string | null;
  couleur_primaire?: string | null;
  projet_nom?: string | null;
  projet_reference?: string | null;
  document: {
    nom?: string | null;
    categorie?: string | null;
    description?: string | null;
    version?: string | null;
    nom_fichier?: string | null;
    taille?: number | string | null;
    mime_type?: string | null;
    hash_sha256?: string | null;
    depose_le?: string | null;
  };
}

/* ------------------------------------------------------------------ *
 * Traductions serveur → domaine (`vers*`).
 * ------------------------------------------------------------------ */

function aPlat<T>(charge: T[] | ChargeListe<T> | null | undefined): T[] {
  return Array.isArray(charge) ? charge : (charge?.results ?? []);
}

function versEntier(valeur: number | string | null | undefined): number {
  if (valeur === null || valeur === undefined || valeur === "") return 0;
  const nombre = typeof valeur === "number" ? valeur : Number(valeur);
  return Number.isFinite(nombre) ? Math.max(0, Math.round(nombre)) : 0;
}

function versCategorie(valeur: string | null | undefined): CategorieDocumentGed {
  const normalise = (valeur ?? "").toUpperCase();
  return (CATEGORIES_GED as readonly string[]).includes(normalise)
    ? (normalise as CategorieDocumentGed)
    : "DIVERS";
}

function versOrigine(
  valeur: string | null | undefined,
  estAutomatique?: boolean,
  typeSource?: string | null,
): OrigineDocumentGed {
  const brut = (valeur ?? typeSource ?? "").toUpperCase();
  if (brut === "F1_CONTRAT" || brut === "F1" || brut.startsWith("F1_")) return "F1_CONTRAT";
  if (brut === "F2_RAPPORT" || brut === "F2" || brut.startsWith("F2_")) return "F2_RAPPORT";
  if (brut === "F9_BRV" || brut === "F9" || brut.startsWith("F9_")) return "F9_BRV";
  if (brut === "MANUEL") return "MANUEL";
  return estAutomatique ? "F1_CONTRAT" : "MANUEL";
}

function versAuteur(charge: ChargeAuteur | null | undefined): AuteurGed | null {
  if (!charge) return null;
  const nomComplet =
    charge.nom_complet?.trim() || `${charge.prenom ?? ""} ${charge.nom ?? ""}`.trim();
  return {
    id: charge.id,
    nomComplet,
  };
}

function versSourceLiaison(
  charge: ChargeSourceLiaison | null | undefined,
): SourceLiaisonGed | null {
  if (!charge || !charge.type_source || !charge.objet_id) return null;
  return {
    typeSource: charge.type_source,
    objetId: charge.objet_id,
    sousType: charge.sous_type ?? null,
  };
}

function versVersionDocument(charge: ChargeVersionDocument): VersionDocumentGed {
  const numeroVersion = charge.numero_version ?? 1;
  return {
    id: charge.id,
    numeroVersion,
    numero: charge.numero?.trim() || `v${numeroVersion}`,
    nomFichier: charge.nom_fichier ?? "",
    taille: versEntier(charge.taille),
    mimeType: charge.mime_type ?? "",
    hashSha256: charge.hash_sha256 ?? "",
    commentaire: charge.commentaire ?? "",
    auteur: versAuteur(charge.auteur),
    creeLe: charge.cree_le ?? "",
    estActive: charge.est_active ?? false,
  };
}

function versDocumentGed(charge: ChargeDocumentGed): DocumentGed {
  const objetProjet =
    charge.projet && typeof charge.projet === "object" ? charge.projet : null;
  const projetId =
    charge.projet_id ??
    (typeof charge.projet === "string" ? charge.projet : objetProjet?.id) ??
    "";
  const versions = charge.versions
    ? charge.versions
        .map(versVersionDocument)
        .sort((a, b) => b.numeroVersion - a.numeroVersion)
    : undefined;
  const versionActive = charge.version_active
    ? { ...versVersionDocument(charge.version_active), estActive: true }
    : (versions?.find((v) => v.estActive) ?? versions?.[0] ?? null);
  const sourceLiaison = versSourceLiaison(charge.source_liaison);
  const estAutomatique = Boolean(charge.est_automatique);

  return {
    id: charge.id,
    projetId,
    projetNom: charge.projet_nom ?? objetProjet?.nom ?? "",
    projetReference: charge.projet_reference ?? objetProjet?.reference ?? "",
    projetStatut: charge.projet_statut ?? undefined,
    projetModifiable: charge.projet_modifiable,
    categorie: versCategorie(charge.categorie),
    categoriePhoto: charge.categorie_photo ?? "",
    elementId: charge.element_id ?? null,
    elementLibelle: charge.element_libelle ?? "",
    elementCode: charge.element_code ?? "",
    nom: charge.nom ?? "",
    description: charge.description ?? "",
    estReference: Boolean(charge.est_reference),
    estAutomatique,
    estValideBpe: charge.est_valide_bpe,
    dossierEtudeId: charge.dossier_etude_id ?? null,
    miniatureUrl: charge.miniature_url ?? null,
    origine: versOrigine(charge.origine, estAutomatique, sourceLiaison?.typeSource),
    sourceLiaison,
    versionActive,
    nombreVersions: charge.nombre_versions ?? versions?.length ?? (versionActive ? 1 : 0),
    nbPartagesActifs:
      typeof charge.nb_partages_actifs === "number" ? charge.nb_partages_actifs : undefined,
    versions,
    createur: versAuteur(charge.createur),
    creeLe: charge.cree_le ?? versionActive?.creeLe ?? "",
    modifieLe: charge.modifie_le ?? versionActive?.creeLe ?? charge.cree_le ?? "",
    peutPartager: charge.peut_partager,
    peutVoirHistorique: charge.peut_voir_historique,
    peutSupprimer: charge.peut_supprimer,
    peutModifierMetadonnees: charge.peut_modifier_metadonnees,
    peutVersionner: charge.peut_versionner,
  };
}

function versEvenementAudit(charge: ChargeEvenementAudit): EvenementAuditGed {
  return {
    id: charge.id,
    action: charge.action ?? "CONSULTATION",
    actionLibelle: charge.action_libelle ?? charge.action ?? "",
    utilisateur: versAuteur(charge.utilisateur),
    details: charge.details ?? "",
    creeLe: charge.cree_le ?? "",
    documentId: charge.document_id ?? undefined,
    documentNom: charge.document_nom ?? undefined,
  };
}

function versLienPartage(charge: ChargeLienPartage): LienPartageGed {
  return {
    id: charge.id,
    jeton: charge.jeton,
    urlPublique: charge.url_publique ?? `/partage/${charge.jeton}`,
    destinataire: charge.destinataire ?? "",
    note: charge.note ?? "",
    creePar: versAuteur(charge.cree_par),
    creeLe: charge.cree_le ?? "",
    expireLe: charge.expire_le,
    revoque: Boolean(charge.revoque),
    estActif: charge.est_actif,
    consultations: versEntier(charge.consultations),
  };
}

function versPartageGlobal(charge: ChargePartageGlobal): PartageGlobalGed {
  const base = versLienPartage(charge);
  return {
    ...base,
    estActif: Boolean(charge.est_actif),
    documentId: charge.document_id ?? "",
    documentNom: charge.document_nom ?? "",
    documentCategorie: versCategorie(charge.document_categorie),
    projetId: charge.projet_id ?? "",
    projetNom: charge.projet_nom ?? "",
    projetReference: charge.projet_reference ?? "",
  };
}

function versNiveauStockage(valeur: string | null | undefined): NiveauAlerteStockageGed {
  const brut = (valeur ?? "").toUpperCase();
  if (brut === "AVERTISSEMENT" || brut === "DANGER" || brut === "CRITIQUE") return brut;
  return "OK";
}

function versStatistiquesGed(charge: ChargeStatistiquesGed): StatistiquesGed {
  const parCategorie: Record<CategorieDocumentGed, number> = {
    PLANS: 0,
    ETUDES_VISAS: 0,
    CONTRATS: 0,
    RAPPORTS: 0,
    PV: 0,
    QUALITE_HSE: 0,
    ADMINISTRATIF: 0,
    PHOTOS: 0,
    DIVERS: 0,
  };
  for (const cat of CATEGORIES_GED) {
    parCategorie[cat] = versEntier(charge.par_categorie?.[cat]);
  }
  const stk = charge.stockage;
  return {
    total: versEntier(charge.total),
    parCategorie,
    nbReferences: versEntier(charge.nb_references),
    nbAutomatiques: versEntier(charge.nb_automatiques),
    nbPartagesActifs: versEntier(charge.nb_partages_actifs),
    stockage: {
      stockageUtiliseOctets: versEntier(stk?.stockage_utilise_octets),
      stockageUtiliseMo: Number(stk?.stockage_utilise_mo ?? 0),
      limiteStockageMo:
        typeof stk?.limite_stockage_mo === "number" ? stk.limite_stockage_mo : null,
      limiteStockageOctets:
        typeof stk?.limite_stockage_octets === "number" ? stk.limite_stockage_octets : null,
      pourcentageStockage:
        typeof stk?.pourcentage_stockage === "number" ? stk.pourcentage_stockage : null,
      estIllimite: Boolean(stk?.est_illimite ?? stk?.limite_stockage_mo === null),
      niveauAlerteStockage: versNiveauStockage(stk?.niveau_alerte_stockage),
    },
  };
}

function versDocumentPartagePublic(charge: ChargeDocumentPartagePublic): DocumentPartagePublic {
  return {
    jeton: charge.jeton,
    expireLe: charge.expire_le,
    destinataire: charge.destinataire ?? "",
    note: charge.note ?? "",
    entrepriseNom: charge.entreprise_nom ?? "",
    entrepriseNomCommercial: charge.entreprise_nom_commercial ?? "",
    entrepriseLogo: charge.entreprise_logo ?? null,
    entrepriseLogo1x: charge.entreprise_logo_1x ?? null,
    couleurPrimaire: charge.couleur_primaire ?? null,
    projetNom: charge.projet_nom ?? "",
    projetReference: charge.projet_reference ?? "",
    document: {
      nom: charge.document.nom ?? "",
      categorie: versCategorie(charge.document.categorie),
      description: charge.document.description ?? "",
      version: charge.document.version ?? "v1",
      nomFichier: charge.document.nom_fichier ?? "",
      taille: versEntier(charge.document.taille),
      mimeType: charge.document.mime_type ?? "",
      hashSha256: charge.document.hash_sha256 ?? "",
      deposeLe: charge.document.depose_le ?? "",
    },
  };
}

/* ------------------------------------------------------------------ *
 * Fonctions d'accès aux données (verbes à l'infinitif).
 * ------------------------------------------------------------------ */

export interface ParametresListeDocumentsGed {
  projetId?: string;
  elementId?: string;
  categorie?: CategorieDocumentGed | "";
  categoriePhoto?: string;
  origine?: OrigineDocumentGed | "";
  estReference?: boolean;
  q?: string;
  dateDebut?: string;
  dateFin?: string;
  tri?: TriDocumentsGed;
  page?: number;
  taillePage?: number;
}

/** Liste paginée des documents GED accessibles à l'utilisateur, avec filtres et tri serveur. */
export async function listerDocumentsGed(
  parametres?: ParametresListeDocumentsGed,
  signal?: AbortSignal,
): Promise<ReponseDocumentsGed> {
  const taillePage = parametres?.taillePage ?? 25;
  const page = Math.max(1, parametres?.page ?? 1);
  const charge = await api.lire<ChargeDocumentGed[] | ChargeListe<ChargeDocumentGed>>(
    "/ged/documents/",
    parametres
      ? {
          projet: parametres.projetId || undefined,
          element: parametres.elementId || undefined,
          categorie: parametres.categorie || undefined,
          categorie_photo: parametres.categoriePhoto?.trim() || undefined,
          origine: parametres.origine || undefined,
          est_reference: parametres.estReference ? "true" : undefined,
          q: parametres.q?.trim() || undefined,
          date_debut: parametres.dateDebut || undefined,
          date_fin: parametres.dateFin || undefined,
          tri: parametres.tri || undefined,
          page,
          taille_page: taillePage,
        }
      : { page, taille_page: taillePage },
    signal,
  );
  const documents = aPlat(charge).map(versDocumentGed);
  const total = Array.isArray(charge)
    ? documents.length
    : (charge.count ?? documents.length);
  const nombrePages = Math.max(1, Math.ceil(total / Math.max(1, taillePage)));
  return { documents, total, page, nombrePages };
}

const PLAFOND_EXPORT_GED = 2000;

/**
 * Récupère toutes les pages correspondant aux filtres actifs pour l'export
 * complet (sans se limiter aux 25 documents de la page affichée).
 */
export async function listerTousDocumentsGed(
  parametres?: Omit<ParametresListeDocumentsGed, "page" | "taillePage">,
  signal?: AbortSignal,
): Promise<DocumentGed[]> {
  const tous: DocumentGed[] = [];
  let pageCourante = 1;
  let nombrePages = 1;
  while (pageCourante <= nombrePages && tous.length < PLAFOND_EXPORT_GED) {
    const res = await listerDocumentsGed(
      { ...parametres, page: pageCourante, taillePage: 100 },
      signal,
    );
    tous.push(...res.documents);
    nombrePages = res.nombrePages;
    if (res.documents.length === 0) break;
    pageCourante += 1;
  }
  return tous.slice(0, PLAFOND_EXPORT_GED);
}

/** Compteurs par catégorie et état consolidé du stockage de l'entreprise. */
export async function lireStatistiquesGed(
  parametres?: Pick<
    ParametresListeDocumentsGed,
    "projetId" | "elementId" | "categoriePhoto" | "origine" | "q" | "dateDebut" | "dateFin"
  >,
  signal?: AbortSignal,
): Promise<StatistiquesGed> {
  const charge = await api.lire<ChargeStatistiquesGed>(
    "/ged/statistiques/",
    parametres
      ? {
          projet: parametres.projetId || undefined,
          element: parametres.elementId || undefined,
          categorie_photo: parametres.categoriePhoto?.trim() || undefined,
          origine: parametres.origine || undefined,
          q: parametres.q?.trim() || undefined,
          date_debut: parametres.dateDebut || undefined,
          date_fin: parametres.dateFin || undefined,
        }
      : undefined,
    signal,
  );
  return versStatistiquesGed(charge);
}

/** Liste consolidée des liens de partage externe de l'entreprise (supervision direction). */
export async function listerPartagesGlobauxGed(
  parametres?: {
    projetId?: string;
    statut?: StatutFiltrePartagesGed;
    page?: number;
    taillePage?: number;
  },
  signal?: AbortSignal,
): Promise<ReponsePartagesGlobauxGed> {
  const taillePage = parametres?.taillePage ?? 25;
  const page = Math.max(1, parametres?.page ?? 1);
  const charge = await api.lire<ChargePartageGlobal[] | ChargeListe<ChargePartageGlobal>>(
    "/ged/partages/",
    {
      projet: parametres?.projetId || undefined,
      statut: parametres?.statut || undefined,
      page,
      taille_page: taillePage,
    },
    signal,
  );
  const partages = aPlat(charge).map(versPartageGlobal);
  const total = Array.isArray(charge)
    ? partages.length
    : (charge.count ?? partages.length);
  const nombrePages = Math.max(1, Math.ceil(total / Math.max(1, taillePage)));
  return { partages, total, page, nombrePages };
}

/** Lit le détail complet d'un document GED (enrichi de ses versions) et journalise la consultation. */
export async function lireDocumentGed(
  documentId: string,
  signal?: AbortSignal,
): Promise<DocumentGed> {
  const charge = await api.lire<ChargeDocumentGed>(
    `/ged/documents/${documentId}/`,
    undefined,
    signal,
  );
  return versDocumentGed(charge);
}

/** Dépose un nouveau document GED (version initiale v1) avec suivi d'avancement XHR et annulation. */
export async function deposerDocumentGed(
  saisie: SaisieDepotDocumentGed,
  options?: {
    signal?: AbortSignal;
    onProgression?: (progression: ProgressionTeleversement) => void;
  },
): Promise<DocumentGed> {
  const corps = new FormData();
  corps.append("projet", saisie.projetId);
  corps.append("categorie", saisie.categorie);
  corps.append("nom", saisie.nom.trim());
  if (saisie.description.trim()) {
    corps.append("description", saisie.description.trim());
  }
  if (saisie.commentaire.trim()) {
    corps.append("commentaire", saisie.commentaire.trim());
  }
  if (saisie.categoriePhoto?.trim()) {
    corps.append("categorie_photo", saisie.categoriePhoto.trim());
  }
  if (saisie.elementId) {
    corps.append("element", saisie.elementId);
  }
  corps.append("est_reference", saisie.estReference ? "true" : "false");
  corps.append("fichier", saisie.fichier, saisie.fichier.name);

  const charge = await api.televerser<ChargeDocumentGed>("/ged/documents/", corps, options);
  return versDocumentGed(charge);
}

/** Met à jour un document GED (épinglage référence, titre/description, ou étiquettes photo/tâche). */
export async function modifierDocumentGed(
  documentId: string,
  modification: SaisieMetadonneesDocumentGed,
): Promise<DocumentGed> {
  const corps: Record<string, unknown> = {};
  if (modification.estReference !== undefined) {
    corps.est_reference = modification.estReference;
  }
  if (modification.nom !== undefined) {
    corps.nom = modification.nom.trim();
  }
  if (modification.description !== undefined) {
    corps.description = modification.description.trim();
  }
  if (modification.categoriePhoto !== undefined) {
    corps.categorie_photo = modification.categoriePhoto.trim();
  }
  if (modification.elementId !== undefined) {
    corps.element = modification.elementId || null;
  }
  const charge = await api.modifier<ChargeDocumentGed>(`/ged/documents/${documentId}/`, corps);
  return versDocumentGed(charge);
}

/** Supprime logiquement un document manuel (motif facultatif tracé au journal d'audit). */
export async function supprimerDocumentGed(
  documentId: string,
  motif?: string,
): Promise<void> {
  const motifPropre = motif?.trim();
  if (motifPropre) {
    await appeler<void>(`/ged/documents/${documentId}/`, {
      methode: "DELETE",
      corps: { motif: motifPropre },
    });
    return;
  }
  await api.supprimer(`/ged/documents/${documentId}/`);
}

/** Liste toutes les versions d'un document GED (`numeroVersion DESC`). */
export async function listerVersionsDocumentGed(
  documentId: string,
  signal?: AbortSignal,
): Promise<VersionDocumentGed[]> {
  const charge = await api.lire<ChargeVersionDocument[] | ChargeListe<ChargeVersionDocument>>(
    `/ged/documents/${documentId}/versions/`,
    undefined,
    signal,
  );
  return aPlat(charge)
    .map(versVersionDocument)
    .sort((a, b) => b.numeroVersion - a.numeroVersion);
}

/** Ajoute une nouvelle version (`vN+1`) avec suivi XHR et annulation possible. */
export async function ajouterVersionDocumentGed(
  documentId: string,
  saisie: SaisieNouvelleVersionGed,
  options?: {
    signal?: AbortSignal;
    onProgression?: (progression: ProgressionTeleversement) => void;
  },
): Promise<VersionDocumentGed> {
  const corps = new FormData();
  corps.append("fichier", saisie.fichier, saisie.fichier.name);
  corps.append("commentaire", saisie.commentaire.trim());
  if (saisie.estReference !== undefined) {
    corps.append("est_reference", saisie.estReference ? "true" : "false");
  }
  const charge = await api.televerser<ChargeVersionDocument>(
    `/ged/documents/${documentId}/versions/`,
    corps,
    options,
  );
  return versVersionDocument(charge);
}

/** Charge la miniature JPEG légère d'une photo GED (générée côté serveur). */
export async function telechargerMiniatureGed(
  documentId: string,
  signal?: AbortSignal,
): Promise<Blob> {
  return api.telecharger(`/ged/documents/${documentId}/miniature/`, undefined, signal);
}

/** Reclasse une photo GED (même issue du journal F2) sans toucher le fichier d'origine. */
export async function reclasserPhotoGed(
  documentId: string,
  saisie: { categoriePhoto?: string; elementId?: string | null; description?: string },
): Promise<DocumentGed> {
  const corps: Record<string, unknown> = {};
  if (saisie.categoriePhoto !== undefined) corps.categorie_photo = saisie.categoriePhoto;
  if (saisie.elementId !== undefined) corps.element_id = saisie.elementId;
  if (saisie.description !== undefined) corps.description = saisie.description;
  const charge = await api.modifier<ChargeDocumentGed>(
    `/ged/documents/${documentId}/classement/`,
    corps,
  );
  return versDocumentGed(charge);
}

/** Télécharge ou charge l'aperçu intégré (`?inline=1`) de la version active. */
export async function telechargerDocumentGed(
  documentId: string,
  signal?: AbortSignal,
  inline = false,
): Promise<Blob> {
  return api.telecharger(
    `/ged/documents/${documentId}/telecharger/`,
    inline ? { inline: 1 } : undefined,
    signal,
  );
}

/** Télécharge ou charge l'aperçu intégré (`?inline=1`) d'une version précise. */
export async function telechargerVersionDocumentGed(
  documentId: string,
  versionId: string,
  signal?: AbortSignal,
  inline = false,
): Promise<Blob> {
  return api.telecharger(
    `/ged/documents/${documentId}/versions/${versionId}/telecharger/`,
    inline ? { inline: 1 } : undefined,
    signal,
  );
}

/** Lit le journal d'audit (consultations, téléchargements, dépôts, partages, suppressions). */
export async function listerHistoriqueDocumentGed(
  documentId: string,
  signal?: AbortSignal,
): Promise<EvenementAuditGed[]> {
  const charge = await api.lire<ChargeEvenementAudit[] | ChargeListe<ChargeEvenementAudit>>(
    `/ged/documents/${documentId}/historique/`,
    undefined,
    signal,
  );
  return aPlat(charge).map(versEvenementAudit);
}

/** Liste les liens de partage externe 72 h d'un document. */
export async function listerPartagesDocumentGed(
  documentId: string,
  signal?: AbortSignal,
): Promise<LienPartageGed[]> {
  const charge = await api.lire<ChargeLienPartage[] | ChargeListe<ChargeLienPartage>>(
    `/ged/documents/${documentId}/partages/`,
    undefined,
    signal,
  );
  return aPlat(charge).map(versLienPartage);
}

/** Génère un lien de partage externe (24 h, 72 h par défaut ou 7 j). */
export async function creerPartageDocumentGed(
  documentId: string,
  saisie: SaisiePartageExterneGed,
): Promise<LienPartageGed> {
  const corps: Record<string, unknown> = {};
  if (saisie.destinataire.trim()) corps.destinataire = saisie.destinataire.trim();
  if (saisie.note.trim()) corps.note = saisie.note.trim();
  if (saisie.dureeHeures !== undefined) corps.duree_heures = saisie.dureeHeures;

  const charge = await api.creer<ChargeLienPartage>(
    `/ged/documents/${documentId}/partages/`,
    corps,
  );
  return versLienPartage(charge);
}

/** Révoque immédiatement un lien de partage externe (`DELETE /ged/partages/{partageId}/`). */
export async function revoquerPartageDocumentGed(partageId: string): Promise<void> {
  await api.supprimer(`/ged/partages/${partageId}/`);
}

/** Consultation publique sans compte d'un document partagé (`apiPlateforme`, sans JWT). */
export async function lireDocumentPartagePublic(
  jeton: string,
  signal?: AbortSignal,
): Promise<DocumentPartagePublic> {
  const charge = await apiPlateforme.lire<ChargeDocumentPartagePublic>(
    `/public/partages/${encodeURIComponent(jeton)}/`,
    undefined,
    signal,
  );
  return versDocumentPartagePublic(charge);
}

/** Téléchargement public anonyme d'un document partagé (ou aperçu `?inline=1` sans incrémenter le compteur). */
export async function telechargerDocumentPartagePublic(
  jeton: string,
  signal?: AbortSignal,
  inline = false,
): Promise<Blob> {
  return appelerBlob(`/public/partages/${encodeURIComponent(jeton)}/telecharger/`, {
    methode: "GET",
    base: basePlateforme(),
    parametres: inline ? { inline: 1 } : undefined,
    sansJeton: true,
    sansRenouvellement: true,
    signal,
  });
}

/** Déclenche le téléchargement navigateur d'un `Blob` avec libération propre de l'URL objet. */
export function declencherTelechargementBlob(blob: Blob, nomFichier: string): void {
  const url = URL.createObjectURL(blob);
  const lien = document.createElement("a");
  lien.href = url;
  lien.download = nomFichier || "document";
  document.body.appendChild(lien);
  lien.click();
  document.body.removeChild(lien);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
