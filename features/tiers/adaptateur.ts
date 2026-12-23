/**
 * L'accès aux données du domaine Tiers — couche 4.
 *
 * Seul fichier du domaine Tiers qui connaît les routes HTTP `/tiers/`.
 */

import { api } from "@/lib/api";

import { CLES_TIERS } from "./cles";
import {
  ROLES_TIERS,
  type ArticleFournisseur,
  type DemandeArticleFournisseur,
  type DemandeTiers,
  type HistoriqueAchatTiers,
  type ProjetLieTiers,
  type RoleTiers,
  type Tiers,
  type TypeTiers,
} from "./types";

interface ChargeRoleTiers {
  id?: string;
  role: string;
  libelle?: string;
}

interface ChargeProjetLieTiers {
  id: string;
  reference?: string;
  nom: string;
  statut?: string;
  ville?: string;
  relations?: string[];
}

interface ChargeTiers {
  id: string;
  type_tiers?: string;
  raison_sociale: string;
  rccm?: string | null;
  nif?: string | null;
  telephone?: string | null;
  email?: string | null;
  adresse?: string | null;
  ville?: string | null;
  note_evaluation?: string | number | null;
  est_actif?: boolean;
  contrat_nom?: string | null;
  contrat_url?: string | null;
  roles?: (ChargeRoleTiers | string)[];
  roles_codes?: string[];
  nombre_projets?: number;
  nombre_projets_lies?: number;
  est_reference?: boolean;
  projets_lies?: ChargeProjetLieTiers[];
}

function normaliserRoles(
  roles?: (ChargeRoleTiers | string)[],
  rolesCodes?: string[],
): RoleTiers[] {
  const source =
    Array.isArray(rolesCodes) && rolesCodes.length > 0
      ? rolesCodes
      : Array.isArray(roles)
        ? roles
        : [];
  const connus = new Set<string>(ROLES_TIERS);
  const resultat: RoleTiers[] = [];
  for (const item of source) {
    const code = typeof item === "string" ? item : item?.role;
    if (code && connus.has(code) && !resultat.includes(code as RoleTiers)) {
      resultat.push(code as RoleTiers);
    }
  }
  return resultat;
}

function versProjetLie(charge: ChargeProjetLieTiers): ProjetLieTiers {
  return {
    id: charge.id,
    reference: charge.reference ?? "",
    nom: charge.nom,
    statut: charge.statut ?? "",
    ville: charge.ville ?? "",
    relations: Array.isArray(charge.relations) ? charge.relations : [],
  };
}

function versTiers(charge: ChargeTiers): Tiers {
  const noteBrute = charge.note_evaluation;
  const noteNombre =
    noteBrute === null || noteBrute === undefined || noteBrute === ""
      ? null
      : Number(noteBrute);

  const projetsLies = Array.isArray(charge.projets_lies)
    ? charge.projets_lies.map(versProjetLie)
    : [];

  return {
    id: charge.id,
    typeTiers: charge.type_tiers === "PERSONNE" ? "PERSONNE" : "ENTREPRISE",
    raisonSociale: charge.raison_sociale,
    rccm: charge.rccm ?? "",
    nif: charge.nif ?? "",
    telephone: charge.telephone ?? "",
    email: charge.email ?? "",
    adresse: charge.adresse ?? "",
    ville: charge.ville ?? "",
    noteEvaluation:
      noteNombre !== null && !Number.isNaN(noteNombre) ? noteNombre : null,
    estActif: charge.est_actif ?? true,
    contratNom: charge.contrat_nom ?? "",
    contratUrl: charge.contrat_url ?? null,
    roles: normaliserRoles(charge.roles, charge.roles_codes),
    nombreProjetsLies:
      charge.nombre_projets ?? charge.nombre_projets_lies ?? projetsLies.length,
    estReference: Boolean(charge.est_reference) || projetsLies.length > 0,
    projetsLies,
  };
}

function versChargeTiers(demande: Partial<DemandeTiers>): Record<string, unknown> {
  const charge: Record<string, unknown> = {};
  if (demande.typeTiers !== undefined) charge.type_tiers = demande.typeTiers;
  if (demande.raisonSociale !== undefined) {
    charge.raison_sociale = demande.raisonSociale.trim();
  }
  if (demande.roles !== undefined) charge.roles = demande.roles;
  if (demande.telephone !== undefined) charge.telephone = demande.telephone.trim();
  if (demande.email !== undefined) charge.email = demande.email.trim();
  if (demande.rccm !== undefined) charge.rccm = demande.rccm.trim();
  if (demande.nif !== undefined) charge.nif = demande.nif.trim();
  if (demande.adresse !== undefined) charge.adresse = demande.adresse.trim();
  if (demande.ville !== undefined) charge.ville = demande.ville.trim();
  if (demande.noteEvaluation !== undefined) {
    charge.note_evaluation = demande.noteEvaluation;
  }
  if (demande.estActif !== undefined) charge.est_actif = demande.estActif;
  return charge;
}

/** Clé de cache historique conservée pour les sélecteurs (`ComboboxTiers`). */
export const cleTiers = CLES_TIERS.parRole;

/**
 * Les tiers actifs, filtrés par rôle si `role` est donné — utilisé par
 * `ComboboxTiers` et le registre de main-d'œuvre.
 */
export async function listerTiers(
  role?: RoleTiers,
  signal?: AbortSignal,
): Promise<Tiers[]> {
  const reponse = await api.lire<ChargeTiers[] | { results: ChargeTiers[] }>(
    "/tiers/",
    role ? { role } : undefined,
    signal,
  );
  const charges = Array.isArray(reponse) ? reponse : (reponse?.results ?? []);
  return charges.map(versTiers);
}

/**
 * Catalogue complet des tiers pour l'écran `/tiers` (y compris les inactifs
 * lorsque `inclureInactifs` est vrai).
 */
export async function listerCatalogueTiers(
  filtres?: {
    role?: RoleTiers;
    typeTiers?: TypeTiers;
    estActif?: boolean;
    inclureInactifs?: boolean;
    recherche?: string;
  },
  signal?: AbortSignal,
): Promise<Tiers[]> {
  const params: Record<string, string | number | boolean> = {};
  if (filtres?.role) params.role = filtres.role;
  if (filtres?.typeTiers) params.type_tiers = filtres.typeTiers;
  if (filtres?.estActif !== undefined) {
    params.est_actif = filtres.estActif;
  } else if (filtres?.inclureInactifs) {
    params.est_actif = "all";
  }
  if (filtres?.recherche?.trim()) params.recherche = filtres.recherche.trim();

  const reponse = await api.lire<ChargeTiers[] | { results: ChargeTiers[] }>(
    "/tiers/",
    Object.keys(params).length > 0 ? params : undefined,
    signal,
  );
  const charges = Array.isArray(reponse) ? reponse : (reponse?.results ?? []);
  return charges.map(versTiers);
}

/** Lecture détaillée d'un tiers (`GET /tiers/{id}/`). */
export async function lireTiers(id: string, signal?: AbortSignal): Promise<Tiers> {
  const charge = await api.lire<ChargeTiers>(`/tiers/${id}/`, undefined, signal);
  return versTiers(charge);
}

/**
 * Crée un tiers — accepte aussi bien l'ajout rapide (`{ raisonSociale, telephone, role }`)
 * que la création complète depuis `/tiers`.
 */
export async function creerTiers(
  saisie:
    | DemandeTiers
    | { raisonSociale: string; telephone: string; role: RoleTiers },
): Promise<Tiers> {
  const corps =
    "role" in saisie
      ? {
          raison_sociale: saisie.raisonSociale.trim(),
          telephone: saisie.telephone,
          roles: [saisie.role],
        }
      : versChargeTiers(saisie);

  const charge = await api.creer<ChargeTiers>("/tiers/", corps);
  return versTiers(charge);
}

/** Modifie un tiers existant (`PATCH /tiers/{id}/`). */
export async function modifierTiers(
  id: string,
  demande: Partial<DemandeTiers>,
): Promise<Tiers> {
  const charge = await api.modifier<ChargeTiers>(
    `/tiers/${id}/`,
    versChargeTiers(demande),
  );
  return versTiers(charge);
}

/** Active ou désactive un tiers (`PATCH /tiers/{id}/`). */
export async function basculerStatutTiers(
  id: string,
  estActif: boolean,
): Promise<Tiers> {
  return modifierTiers(id, { estActif });
}

/** Supprime un tiers (`DELETE /tiers/{id}/`). */
export async function supprimerTiers(id: string): Promise<void> {
  await api.supprimer(`/tiers/${id}/`);
}

interface ChargeArticleFournisseur {
  id: string;
  tiers_id: string;
  tiers_nom?: string;
  article_id: string;
  article_code?: string;
  article_libelle?: string;
  unite?: string;
  reference_fournisseur?: string;
  delai_livraison_jours?: number | null;
  prix_indicatif_centimes?: number | null;
  est_prefere?: boolean;
}

function versArticleFournisseur(c: ChargeArticleFournisseur): ArticleFournisseur {
  const item: ArticleFournisseur = {
    id: c.id,
    tiersId: c.tiers_id,
    tiersNom: c.tiers_nom ?? "",
    articleId: c.article_id,
    articleCode: c.article_code ?? "",
    articleLibelle: c.article_libelle ?? "",
    unite: c.unite ?? "",
    referenceFournisseur: c.reference_fournisseur ?? "",
    delaiLivraisonJours: c.delai_livraison_jours ?? null,
    estPrefere: Boolean(c.est_prefere),
  };
  if ("prix_indicatif_centimes" in c) {
    item.prixIndicatifCentimes = c.prix_indicatif_centimes ?? null;
  }
  return item;
}

export async function listerArticlesFournisseur(
  tiersId: string,
  signal?: AbortSignal,
): Promise<ArticleFournisseur[]> {
  const res = await api.lire<
    ChargeArticleFournisseur[] | { results: ChargeArticleFournisseur[] }
  >(`/tiers/${tiersId}/articles/`, undefined, signal);
  const liste = Array.isArray(res) ? res : (res?.results ?? []);
  return liste.map(versArticleFournisseur);
}

export async function creerArticleFournisseur(
  tiersId: string,
  demande: DemandeArticleFournisseur,
): Promise<ArticleFournisseur> {
  const corps: Record<string, unknown> = {
    article_id: demande.articleId,
    reference_fournisseur: (demande.referenceFournisseur ?? "").trim(),
    delai_livraison_jours: demande.delaiLivraisonJours ?? null,
    est_prefere: Boolean(demande.estPrefere),
  };
  if (demande.prixIndicatifCentimes !== undefined) {
    corps.prix_indicatif_centimes = demande.prixIndicatifCentimes;
  }
  const charge = await api.creer<ChargeArticleFournisseur>(
    `/tiers/${tiersId}/articles/`,
    corps,
  );
  return versArticleFournisseur(charge);
}

export async function modifierArticleFournisseur(
  tiersId: string,
  id: string,
  demande: Partial<DemandeArticleFournisseur>,
): Promise<ArticleFournisseur> {
  const corps: Record<string, unknown> = {};
  if (demande.referenceFournisseur !== undefined) {
    corps.reference_fournisseur = demande.referenceFournisseur.trim();
  }
  if (demande.delaiLivraisonJours !== undefined) {
    corps.delai_livraison_jours = demande.delaiLivraisonJours;
  }
  if (demande.estPrefere !== undefined) {
    corps.est_prefere = demande.estPrefere;
  }
  if (demande.prixIndicatifCentimes !== undefined) {
    corps.prix_indicatif_centimes = demande.prixIndicatifCentimes;
  }
  const charge = await api.modifier<ChargeArticleFournisseur>(
    `/tiers/${tiersId}/articles/${id}/`,
    corps,
  );
  return versArticleFournisseur(charge);
}

export async function supprimerArticleFournisseur(
  tiersId: string,
  id: string,
): Promise<void> {
  await api.supprimer(`/tiers/${tiersId}/articles/${id}/`);
}

interface ChargeHistoriqueAchatTiers {
  projet_id: string;
  projet_nom: string;
  bc_id: string;
  bc_numero: string;
  date_bc: string | null;
  statut_bc: string;
  montant_total_centimes?: number | null;
  receptions?: {
    id: string;
    brv_numero: string;
    date_reception: string | null;
    statut: string;
  }[];
}

export async function listerHistoriqueAchatsTiers(
  tiersId: string,
  signal?: AbortSignal,
): Promise<HistoriqueAchatTiers[]> {
  const res = await api.lire<
    ChargeHistoriqueAchatTiers[] | { results: ChargeHistoriqueAchatTiers[] }
  >(`/tiers/${tiersId}/historique-achats/`, undefined, signal);
  const liste = Array.isArray(res) ? res : (res?.results ?? []);
  return liste.map((c) => {
    const ligne: HistoriqueAchatTiers = {
      projetId: c.projet_id,
      projetNom: c.projet_nom,
      bcId: c.bc_id,
      bcNumero: c.bc_numero,
      dateBc: c.date_bc,
      statutBc: c.statut_bc,
      receptions: (c.receptions ?? []).map((r) => ({
        id: r.id,
        brvNumero: r.brv_numero,
        dateReception: r.date_reception,
        statut: r.statut,
      })),
    };
    if ("montant_total_centimes" in c) {
      ligne.montantTotalCentimes = c.montant_total_centimes ?? null;
    }
    return ligne;
  });
}

export interface OptionArticleCatalogueTiers {
  id: string;
  code: string;
  designation: string;
  unite: string;
}

export async function listerOptionsArticlesTiers(
  signal?: AbortSignal,
): Promise<OptionArticleCatalogueTiers[]> {
  const res = await api.lire<{
    articles?: {
      id: string;
      code: string;
      designation: string;
      unite: string;
      actif?: boolean;
    }[];
  }>("/stocks/etat/", undefined, signal);
  return (res?.articles ?? [])
    .filter((a) => a.actif !== false)
    .map((a) => ({
      id: a.id,
      code: a.code,
      designation: a.designation,
      unite: a.unite,
    }));
}

export async function televerserContratTiers(
  id: string,
  fichier: File,
): Promise<Tiers> {
  const formData = new FormData();
  formData.append("fichier", fichier);
  const charge = await api.televerser<ChargeTiers>(`/tiers/${id}/contrat/`, formData);
  return versTiers(charge);
}

export async function retirerContratTiers(id: string): Promise<void> {
  await api.supprimer(`/tiers/${id}/contrat/`);
}

export async function telechargerContratTiers(id: string): Promise<Blob> {
  return api.telecharger(`/tiers/${id}/contrat/`);
}
