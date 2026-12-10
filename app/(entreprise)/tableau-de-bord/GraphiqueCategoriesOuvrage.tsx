"use client";

import { BarChart3 } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { REFERENTIEL_TYPES_PROJET, useReferentiel } from "@/features/projets/referentiels";
import {
  calculerCategoriesOuvrage,
  CODE_AUTRES_CATEGORIES,
  CODE_NON_CATEGORISE,
} from "@/features/tableauDeBord";
import type { TableauDeBord } from "@/features/tableauDeBord";
import { formaterMontantCourt } from "@/lib/format";
import { cn } from "@/lib/utils";

type ModeRepartition = "projets" | "montant";

interface Props {
  donnees: TableauDeBord;
  voitMontants: boolean;
}

const SEP = " \u00b7 ";

/**
 * Zone 2 du tableau de bord : répartition des chantiers par catégorie d'ouvrage.
 * Top 7 + Autres + Non catégorisé, barres cliquables vers `/projets?type=<code>`.
 */
export function GraphiqueCategoriesOuvrage({ donnees, voitMontants }: Props) {
  const t = useTranslations("tableauDeBord.categories");
  const { libelle: libelleType } = useReferentiel(REFERENTIEL_TYPES_PROJET);
  const [modeChoisi, setModeChoisi] = useState<ModeRepartition>("montant");

  const mode: ModeRepartition = voitMontants ? modeChoisi : "projets";

  const categories = calculerCategoriesOuvrage(donnees, {
    libelleType: (code) => libelleType(code),
    libelleNonCategorise: t("nonCategorise"),
    libelleAutres: t("autres"),
    trierParMontant: mode === "montant",
  });

  const maxValeur = Math.max(
    1,
    ...categories.map((cat) => (mode === "montant" ? cat.montantTotal : cat.nombreProjets)),
  );

  function lienCategorie(code: string): string {
    if (code === CODE_AUTRES_CATEGORIES) return "/projets";
    return `/projets?type=${encodeURIComponent(code)}`;
  }

  return (
    <Card className="h-full gap-4">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-700">
            <BarChart3 className="size-4" aria-hidden="true" />
          </span>
          <div>
            <CardTitle className="text-base">{t("titre")}</CardTitle>
            <CardDescription>{t("description")}</CardDescription>
          </div>
        </div>

        {voitMontants && categories.length > 0 && (
          <div
            role="group"
            aria-label={t("modeAria")}
            className="inline-flex w-fit rounded-lg border border-border bg-muted/60 p-0.5"
          >
            <Button
              type="button"
              variant={mode === "montant" ? "secondary" : "ghost"}
              size="xs"
              aria-pressed={mode === "montant"}
              onClick={() => setModeChoisi("montant")}
            >
              {t("modeMontant")}
            </Button>
            <Button
              type="button"
              variant={mode === "projets" ? "secondary" : "ghost"}
              size="xs"
              aria-pressed={mode === "projets"}
              onClick={() => setModeChoisi("projets")}
            >
              {t("modeProjets")}
            </Button>
          </div>
        )}
      </CardHeader>

      <CardContent>
        {categories.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("vide")}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {categories.map((cat) => {
              const valeur = mode === "montant" ? cat.montantTotal : cat.nombreProjets;
              const ratio = Math.max(4, Math.round((valeur / maxValeur) * 100));
              const estNonCategorise = cat.code === CODE_NON_CATEGORISE;

              return (
                <li key={cat.code}>
                  <Link
                    href={lienCategorie(cat.code)}
                    className="group flex flex-col gap-1.5 rounded-lg px-2 py-2 no-underline transition-colors hover:bg-neutral-50 hover:no-underline sm:flex-row sm:items-center sm:gap-4"
                  >
                    <div className="flex min-w-0 items-baseline justify-between gap-2 sm:w-48 sm:shrink-0">
                      <span className="truncate text-sm font-medium text-neutral-800 group-hover:text-primary-700">
                        {cat.libelle}
                      </span>
                      <span className="shrink-0 text-xs font-medium text-muted-foreground tabular-nums sm:hidden">
                        {mode === "montant"
                          ? `${formaterMontantCourt(cat.montantTotal)}${SEP}${t("nbChantiers", { n: cat.nombreProjets })}`
                          : t("nbChantiers", { n: cat.nombreProjets })}
                      </span>
                    </div>

                    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-neutral-100">
                      <div
                        className={cn(
                          "h-full rounded-full transition-[width] duration-300",
                          estNonCategorise ? "bg-neutral-400" : "bg-primary",
                        )}
                        style={{ width: `${ratio}%` }}
                      />
                    </div>

                    <span className="hidden w-36 shrink-0 text-right text-xs font-semibold text-neutral-700 tabular-nums sm:inline">
                      {mode === "montant"
                        ? `${formaterMontantCourt(cat.montantTotal)}${SEP}${t("nbChantiersCourt", { n: cat.nombreProjets })}`
                        : t("nbChantiers", { n: cat.nombreProjets })}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
