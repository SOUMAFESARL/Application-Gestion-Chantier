"use client";

import { useTranslations } from "next-intl";

import { niveauSante } from "@/features/tableauDeBord";
import type { NiveauSante } from "@/features/tableauDeBord";
import { cn } from "@/lib/utils";

const PASTILLE_SANTE: Record<NiveauSante, string> = {
  BON: "bg-succes",
  VIGILANCE: "bg-avertissement",
  CRITIQUE: "bg-erreur",
};

const TEXTE_SANTE: Record<NiveauSante, string> = {
  BON: "text-succes",
  VIGILANCE: "text-avertissement",
  CRITIQUE: "text-erreur",
};

/**
 * Indice de santé d'un chantier avec pastille de couleur, score et niveau écrit.
 */
export function PastilleSante({ indice, compacte = false }: { indice: number; compacte?: boolean }) {
  const t = useTranslations("tableauDeBord.sante");
  const niveau = niveauSante(indice);

  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span
        aria-hidden="true"
        className={cn("size-2.5 shrink-0 rounded-full", PASTILLE_SANTE[niveau])}
      />
      <span className={cn("text-sm font-semibold tabular-nums", TEXTE_SANTE[niveau])}>{indice}</span>
      {!compacte && <span className="text-xs text-neutral-600">{t(niveau)}</span>}
    </span>
  );
}
