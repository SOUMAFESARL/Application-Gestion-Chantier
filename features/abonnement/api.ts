/**
 * Client d'API pour l'abonnement, les forfaits et les factures réelles.
 */

import { api } from "@/lib/api";

import type {
  CycleFacturation,
  FactureAbonnement,
  InitierPaiementDemande,
  InitierPaiementReponse,
  PlanCatalogue,
  StatutPaiementCinetPay,
} from "./types";

export type {
  CodePlan,
  CycleFacturation,
  DefinitionPlan,
  FactureAbonnement,
  InitierPaiementDemande,
  InitierPaiementReponse,
  Periodicite,
  PlanCatalogue,
  StatutFacture,
  StatutPaiementCinetPay,
} from "./types";

export interface PlanResume {
  code: string;
  libelle: string;
  limite_projets: number | null;
  limite_utilisateurs: number | null;
  limite_stockage_mo: number | null;
  acces_ia: boolean;
}

export interface Abonnement {
  id: string;
  statut: "ESSAI" | "ACTIF" | "IMPAYE" | "SUSPENDU" | "RESILIE";
  plan: PlanResume;
  date_debut: string;
  date_fin: string;
  fin_essai: string | null;
  jours_essai_restants: number | null;
  est_expire: boolean;
  lecture_seule: boolean;
  renouvellement_auto: boolean;
  cycle?: CycleFacturation | string | null;
  projets_utilises?: number | null;
  sieges_occupes?: number | null;
  stockage_utilise_octets?: number | null;
  stockage_utilise_mo?: number | null;
}

interface EnveloppePaginee<T> {
  resultats?: T[];
  results?: T[];
}

export async function lireAbonnement(): Promise<Abonnement> {
  return api.lire<Abonnement>("/abonnement/");
}

export async function listerPlansCatalogue(): Promise<PlanCatalogue[]> {
  const reponse = await api.lire<PlanCatalogue[] | EnveloppePaginee<PlanCatalogue>>("/plans/");
  if (Array.isArray(reponse)) return reponse;
  return reponse.resultats ?? reponse.results ?? [];
}

export async function initierPaiementAbonnement(
  demande: InitierPaiementDemande,
): Promise<InitierPaiementReponse> {
  return api.creer<InitierPaiementReponse>("/cinetpay/initier/", demande);
}

export async function annulerPaiementEnCours(
  transactionId?: string,
): Promise<{ annule?: boolean; detail?: string }> {
  return api.creer<{ annule?: boolean; detail?: string }>(
    "/cinetpay/annuler/",
    transactionId ? { transaction_id: transactionId } : {},
  );
}

export async function verifierStatutPaiement(
  transactionId: string,
): Promise<StatutPaiementCinetPay> {
  return api.lire<StatutPaiementCinetPay>(
    `/cinetpay/statut/${encodeURIComponent(transactionId)}/`,
  );
}

export async function listerFactures(): Promise<FactureAbonnement[]> {
  const reponse = await api.lire<
    FactureAbonnement[] | EnveloppePaginee<FactureAbonnement>
  >("/factures/");
  if (Array.isArray(reponse)) return reponse;
  return reponse.resultats ?? reponse.results ?? [];
}

export async function chargerFacturePdfBlob(
  factureId: string,
  signal?: AbortSignal,
): Promise<Blob> {
  return api.telecharger(`/factures/${encodeURIComponent(factureId)}/pdf/`, undefined, signal);
}

export async function telechargerFacturePdf(
  factureId: string,
  numero: string,
): Promise<void> {
  const blob = await chargerFacturePdfBlob(factureId);
  const url = URL.createObjectURL(blob);
  const lien = document.createElement("a");
  lien.href = url;
  lien.download = `${numero || "facture"}.pdf`;
  document.body.appendChild(lien);
  lien.click();
  document.body.removeChild(lien);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
