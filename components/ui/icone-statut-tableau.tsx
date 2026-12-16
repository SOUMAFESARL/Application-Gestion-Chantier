"use client";

import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

import type { VarianteBadge } from "./Badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip";

const COULEUR_TON_STATUT: Record<VarianteBadge, string> = {
  primaire: "text-primary-700",
  secondaire: "text-secondary-700",
  neutre: "text-neutral-500",
  succes: "text-succes",
  erreur: "text-erreur",
  avertissement: "text-avertissement",
  information: "text-information",
};

interface PropsIconeStatutTableau {
  icone: LucideIcon;
  libelle: string;
  ton?: VarianteBadge;
  detail?: string;
  className?: string;
  classeIcone?: string;
}

/**
 * Représentation unifiée de tout statut dans les tableaux de la plateforme :
 * carré discret sans fond coloré, icône centrée, libellé accessible et
 * info-bulle unifiée au survol/focus (modèle Rapports → Aujourd'hui).
 */
export function IconeStatutTableau({
  icone: Icone,
  libelle,
  ton = "neutre",
  detail,
  className,
  classeIcone,
}: PropsIconeStatutTableau) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          tabIndex={0}
          role="img"
          aria-label={detail ? `${libelle} — ${detail}` : libelle}
          className={cn(
            "inline-flex size-7 items-center justify-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
            COULEUR_TON_STATUT[ton],
            className,
          )}
        >
          <Icone className={cn("size-4", classeIcone)} aria-hidden="true" />
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-sm whitespace-normal break-words">
        {detail ? (
          <div className="flex flex-col gap-0.5 text-left">
            <span>{libelle}</span>
            <span className="text-neutral-300">{detail}</span>
          </div>
        ) : (
          libelle
        )}
      </TooltipContent>
    </Tooltip>
  );
}
