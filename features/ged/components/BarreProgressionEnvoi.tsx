"use client";

import { Ban } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { formaterTailleFichier } from "@/lib/format";

import { estimerSecondesRestantes, formaterDureeCourte } from "../regles";

interface Props {
  octetsEnvoyes: number;
  octetsTotaux: number;
  pourcentage: number;
  debutMs: number | null;
  onAnnuler?: () => void;
  libelleAnnuler: string;
}

/**
 * Barre de progression XHR partagée entre le dépôt (simple / lot) et la publication
 * de nouvelle version, affichant octets transférés, temps restant estimé et annulation.
 */
export function BarreProgressionEnvoi({
  octetsEnvoyes,
  octetsTotaux,
  pourcentage,
  debutMs,
  onAnnuler,
  libelleAnnuler,
}: Props) {
  const t = useTranslations("ged.depot");
  const totalEffectif = octetsTotaux > 0 ? octetsTotaux : octetsEnvoyes;
  const secondesRestantes =
    debutMs !== null
      ? estimerSecondesRestantes(debutMs, octetsEnvoyes, totalEffectif)
      : null;

  return (
    <div className="flex flex-col gap-2 rounded-md border border-primary-200 bg-primary-50/60 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-medium text-neutral-800 tabular-nums">
          {t("progressionOctets", {
            envoyes: formaterTailleFichier(octetsEnvoyes),
            totaux: formaterTailleFichier(totalEffectif),
            pourcentage,
          })}
        </span>
        {secondesRestantes !== null && (
          <span className="text-neutral-600 tabular-nums">
            {t("tempsRestant", { duree: formaterDureeCourte(secondesRestantes) })}
          </span>
        )}
      </div>

      <div
        className="h-2 w-full overflow-hidden rounded-full bg-neutral-200"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pourcentage}
      >
        <div
          className="h-full w-full origin-left rounded-full bg-primary-600 transition-transform duration-150"
          style={{ transform: `scaleX(${Math.max(0, Math.min(1, pourcentage / 100))})` }}
        />
      </div>

      {onAnnuler && (
        <div className="flex justify-end">
          <Button type="button" variant="outline" size="sm" onClick={onAnnuler}>
            <Ban aria-hidden="true" />
            {libelleAnnuler}
          </Button>
        </div>
      )}
    </div>
  );
}
