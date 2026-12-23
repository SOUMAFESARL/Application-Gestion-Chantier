/**
 * L'accès aux données du domaine Avenants — le seul fichier du domaine qui sait que le serveur
 * existe (style de `features/projets/adaptateur.ts`).
 *
 *   GET/POST   /projets/{id}/avenants/        les avenants ; en enregistrer un (multipart)
 *   GET/DEL    /avenants/{id}/                un avenant ; le retirer
 *   GET        /avenants/{id}/document/       le document signé
 *
 * Écriture : `projets.avenants_gerer`.
 */

import { api } from "@/lib/api";

import type { Avenant, SaisieAvenant } from "./types";

interface ChargeAvenant {
  id: string;
  numero: string;
  date_signature: string;
  objet: string;
  annees_accordees?: number;
  mois_accordes?: number;
  jours_accordes: number;
  montant?: number | null;
  porte_sur: "PROJET" | "CASES";
  cases?: { id: string; libelle: string }[];
  document: { nom: string; type: string } | null;
  ordre_service?: { nom: string; type: string } | null;
  cree_le: string;
}

function versAvenant(charge: ChargeAvenant): Avenant {
  return {
    id: charge.id,
    numero: charge.numero,
    dateSignature: charge.date_signature,
    objet: charge.objet,
    anneesAccordees: charge.annees_accordees ?? 0,
    moisAccordes: charge.mois_accordes ?? 0,
    joursAccordes: charge.jours_accordes ?? 0,
    montant: charge.montant ?? null,
    porteSur: charge.porte_sur,
    cases: charge.cases ?? [],
    document: charge.document,
    ordreService: charge.ordre_service ?? null,
    creeLe: charge.cree_le,
  };
}

/** La charge d'un avenant : toujours en `multipart`, l'avenant signé et l'ordre de service sont obligatoires. */
function versChargeAvenant(saisie: SaisieAvenant): FormData {
  const corps = new FormData();
  corps.append("numero", saisie.numero.trim());
  corps.append("date_signature", saisie.dateSignature);
  corps.append("objet", saisie.objet.trim());
  corps.append("annees_accordees", String(Math.max(0, saisie.anneesAccordees)));
  corps.append("mois_accordes", String(Math.max(0, saisie.moisAccordes)));
  corps.append("jours_accordes", String(Math.max(0, saisie.joursAccordes)));
  if (saisie.montant !== null) corps.append("montant", String(Math.max(0, Math.round(saisie.montant))));
  for (const id of saisie.casesIds) corps.append("elements_ids", id);
  corps.append("document", saisie.document, saisie.document.name);
  corps.append("ordre_service", saisie.ordreService, saisie.ordreService.name);
  return corps;
}

export async function listerAvenants(projetId: string, signal?: AbortSignal): Promise<Avenant[]> {
  const charge = await api.lire<ChargeAvenant[]>(`/projets/${projetId}/avenants/`, undefined, signal);
  return (Array.isArray(charge) ? charge : []).map(versAvenant);
}

/** Prochain code incrémental `AV-NN` calculé côté serveur pour ce projet. */
export async function lireProchainNumeroAvenant(
  projetId: string,
  signal?: AbortSignal,
): Promise<string> {
  const charge = await api.lire<{ prochain_numero: string }>(
    `/projets/${projetId}/avenants/prochain-numero/`,
    undefined,
    signal,
  );
  return charge.prochain_numero;
}

export async function enregistrerAvenant(projetId: string, saisie: SaisieAvenant): Promise<Avenant> {
  return versAvenant(await api.creer<ChargeAvenant>(`/projets/${projetId}/avenants/`, versChargeAvenant(saisie)));
}

/** Retirer un avenant enregistré par erreur : ses jours et son montant sont rendus. */
export async function retirerAvenant(avenantId: string): Promise<void> {
  await api.supprimer(`/avenants/${avenantId}/`);
}

export async function telechargerDocumentAvenant(avenantId: string): Promise<Blob> {
  return api.telecharger(`/avenants/${avenantId}/document/`);
}

export async function telechargerOrdreServiceAvenant(avenantId: string): Promise<Blob> {
  return api.telecharger(`/avenants/${avenantId}/ordre-service/`);
}
