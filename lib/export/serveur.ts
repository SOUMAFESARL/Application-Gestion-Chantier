/**
 * Téléchargement d'exports de grandes listes générés côté serveur (CSV / XLSX)
 * avec neutralisation de formules et trace d'audit côté backend.
 */

import { api } from "@/lib/api";

export type FormatExportServeur = "xlsx" | "csv";

export type RessourceExportServeur =
  | "projets"
  | "documents"
  | "rapports"
  | "tiers"
  | "articles"
  | "mouvements"
  | "equipes"
  | "main-oeuvre"
  | "etudes"
  | "alertes";

export async function telechargerExportListeServeur(
  ressource: RessourceExportServeur,
  format: FormatExportServeur,
  parametres: Record<string, string | number | boolean | null | undefined> = {},
): Promise<void> {
  const query: Record<string, string | number | boolean | undefined> = { format };
  for (const [cle, val] of Object.entries(parametres)) {
    if (val !== undefined && val !== null && val !== "") {
      query[cle] = val;
    }
  }
  const blob = await api.telecharger(`/exports/${ressource}/`, query);
  const url = URL.createObjectURL(blob);
  const lien = document.createElement("a");
  lien.href = url;
  lien.download = `export-${ressource}-${new Date().toISOString().slice(0, 10)}.${format}`;
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  URL.revokeObjectURL(url);
}
