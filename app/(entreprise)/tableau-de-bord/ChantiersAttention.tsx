"use client";

import { AlertTriangle, ArrowLeft, ArrowRight } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { Cell, Pie, PieChart } from "recharts";

import { Badge } from "@/components/ui";
import type { VarianteBadge } from "@/components/ui";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import type { AlerteRetard } from "@/features/alertes";
import {
  classerParRetard,
  classerParSante,
  niveauRetard,
  retardPourcent,
} from "@/features/tableauDeBord";
import type { LigneChantier, NiveauRetard, NiveauSante } from "@/features/tableauDeBord";
import { formaterPourcentage } from "@/lib/format";
import { cn } from "@/lib/utils";

import { useAnimationReduite } from "./GraphiqueCategoriesOuvrage";
import { PastilleSante } from "./PastilleSante";

type CritereClassification = "sante" | "retard";

interface Props {
  chantiers: LigneChantier[];
  alertes: AlerteRetard[];
  peutLireAlertes: boolean;
}

interface DonneeTrancheSurveillance {
  cle: string;
  cleOriginale: string;
  nom: string;
  nombre: number;
  partPourcent: number;
  couleur: string;
  fill: string;
  chantiers: LigneChantier[];
}

const COULEUR_SANTE: Record<NiveauSante, string> = {
  CRITIQUE: "var(--color-semantic-error)",
  VIGILANCE: "var(--color-semantic-warning)",
  BON: "var(--color-semantic-success)",
};

const COULEUR_RETARD: Record<NiveauRetard, string> = {
  CRITIQUE: "var(--color-semantic-error)",
  ELEVE: "var(--color-semantic-warning)",
  MODERE: "var(--color-terrain-sun)",
  CONFORME: "var(--color-semantic-success)",
};

const VARIANTE_RETARD: Record<NiveauRetard, VarianteBadge> = {
  CRITIQUE: "erreur",
  ELEVE: "erreur",
  MODERE: "avertissement",
  CONFORME: "succes",
};

const EASING_GRAPHIQUE = "ease-out" as const;
const DUREE_ANIMATION_MS = 600;
const SEP = " \u00b7 ";

/**
 * Zone 2 droite du tableau de bord : camembert de surveillance des chantiers suivis
 * selon deux critères (Santé / Retard), avec liste détaillée au clic sur une tranche
 * et un lien unique vers les retards et alertes.
 */
export function ChantiersAttention({ chantiers, alertes, peutLireAlertes }: Props) {
  const t = useTranslations("tableauDeBord.attention");
  const animationReduite = useAnimationReduite();

  const [critere, setCritere] = useState<CritereClassification>("sante");
  const [trancheActiveCle, setTrancheActiveCle] = useState<string | null>(null);
  const [survolCle, setSurvolCle] = useState<string | null>(null);

  const { alertesOuvertesParProjet, totalAlertesOuvertes } = useMemo(() => {
    const map = new Map<string, number>();
    let total = 0;
    for (const alerte of alertes) {
      if (alerte.statut === "OUVERTE" || alerte.statut === "EN_COURS") {
        total += 1;
        map.set(alerte.projet.id, (map.get(alerte.projet.id) ?? 0) + 1);
      }
    }
    return { alertesOuvertesParProjet: map, totalAlertesOuvertes: total };
  }, [alertes]);

  const { tranches, totalSuivis } = useMemo(() => {
    const brutes =
      critere === "sante" ? classerParSante(chantiers) : classerParRetard(chantiers);
    const total = brutes.reduce((acc, item) => acc + item.nombre, 0);

    const items: DonneeTrancheSurveillance[] = brutes.map((item) => {
      const couleur =
        critere === "sante"
          ? COULEUR_SANTE[item.cle as NiveauSante]
          : COULEUR_RETARD[item.cle as NiveauRetard];
      const nom =
        critere === "sante"
          ? t(`tranchesSante.${item.cle as NiveauSante}`)
          : t(`tranchesRetard.${item.cle as NiveauRetard}`);
      const part = total > 0 ? Math.round((item.nombre / total) * 100) : 0;

      return {
        cle: `tr_${item.cle}`,
        cleOriginale: item.cle,
        nom,
        nombre: item.nombre,
        partPourcent: part,
        couleur,
        fill: couleur,
        chantiers: item.chantiers,
      };
    });

    return { tranches: items, totalSuivis: total };
  }, [chantiers, critere, t]);

  const tranchesPie = useMemo(
    () => tranches.filter((tranche) => tranche.nombre > 0),
    [tranches],
  );

  const chartConfig = useMemo<ChartConfig>(() => {
    const config: ChartConfig = {};
    for (const tranche of tranches) {
      config[tranche.cle] = {
        label: tranche.nom,
        color: tranche.couleur,
      };
    }
    return config;
  }, [tranches]);

  const trancheParCle = useMemo(
    () => new Map(tranches.map((tranche) => [tranche.cle, tranche])),
    [tranches],
  );

  const trancheActive =
    trancheActiveCle !== null
      ? (tranches.find((item) => item.cle === trancheActiveCle) ?? null)
      : null;

  function changerCritere(nouveauCritere: CritereClassification) {
    setCritere(nouveauCritere);
    setTrancheActiveCle(null);
    setSurvolCle(null);
  }

  function ouvrirTranche(tranche: DonneeTrancheSurveillance) {
    if (tranche.nombre === 0) return;
    setSurvolCle(null);
    setTrancheActiveCle(tranche.cle);
  }

  const hrefAction = peutLireAlertes ? "/projets/alertes" : "/projets?statut=EN_RETARD";

  return (
    <Card className="flex h-full min-w-0 flex-col gap-4">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-cadre-interne bg-avertissement-fond text-avertissement">
            <AlertTriangle className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <CardTitle className="text-base">{t("titre")}</CardTitle>
            <CardDescription>
              {critere === "sante" ? t("descriptionSante") : t("descriptionRetard")}
            </CardDescription>
          </div>
        </div>

        <div
          role="group"
          aria-label={t("critereAria")}
          className="inline-flex w-fit rounded-cadre-interne border border-border bg-muted/60 p-0.5"
        >
          <Button
            type="button"
            variant={critere === "sante" ? "secondary" : "ghost"}
            size="xs"
            aria-pressed={critere === "sante"}
            onClick={() => changerCritere("sante")}
          >
            {t("critereSante")}
          </Button>
          <Button
            type="button"
            variant={critere === "retard" ? "secondary" : "ghost"}
            size="xs"
            aria-pressed={critere === "retard"}
            onClick={() => changerCritere("retard")}
          >
            {t("critereRetard")}
          </Button>
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-3">
        {totalSuivis === 0 ? (
          <div className="flex flex-1 items-center justify-center rounded-cadre-interne border border-dashed border-neutral-200 bg-neutral-50/60 px-4 py-10 text-center">
            <p className="text-sm text-muted-foreground">{t("vide")}</p>
          </div>
        ) : trancheActive ? (
          <div className="flex flex-1 flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-cadre-interne border border-neutral-200 bg-neutral-50 px-3 py-1.5">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => setTrancheActiveCle(null)}
              >
                <ArrowLeft className="size-3.5" aria-hidden="true" />
                {t("retourGraphique")}
              </Button>
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="size-2.5 shrink-0 rounded-xs bg-(--teinte-tranche)"
                  style={{ "--teinte-tranche": trancheActive.couleur } as React.CSSProperties}
                />
                <span className="text-xs font-semibold text-neutral-800">
                  {trancheActive.nom}
                </span>
                <Badge variante="neutre">{trancheActive.nombre}</Badge>
              </div>
            </div>

            <ul className="max-h-[220px] divide-y divide-neutral-100 overflow-y-auto pr-1">
              {trancheActive.chantiers.map((chantier) => {
                const nbAlertes = alertesOuvertesParProjet.get(chantier.id) ?? 0;
                const retard = retardPourcent(chantier);
                const niveauR = niveauRetard(chantier);

                return (
                  <li key={chantier.id}>
                    <Link
                      href={`/projets/${chantier.id}`}
                      className="group flex flex-col gap-1.5 rounded-md px-2 py-2.5 no-underline transition-colors hover:bg-neutral-50 hover:no-underline"
                    >
                      <div className="flex min-w-0 items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-neutral-900 group-hover:text-primary-700">
                            {chantier.nom}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {[chantier.reference, chantier.ville].filter(Boolean).join(SEP)}
                          </p>
                        </div>

                        {critere === "sante" ? (
                          <PastilleSante indice={chantier.indiceSante} compacte />
                        ) : (
                          <Badge variante={VARIANTE_RETARD[niveauR]}>
                            {retard > 0
                              ? t("retardValeur", { valeur: formaterPourcentage(retard) })
                              : t("dansLesDelais")}
                          </Badge>
                        )}
                      </div>

                      {nbAlertes > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variante="erreur">
                            {t("motifs.alerteOuverte", { n: nbAlertes })}
                          </Badge>
                        </div>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : (
          <div className="flex min-w-0 flex-1 flex-col items-center gap-5 sm:flex-row sm:items-center">
            <div className="relative mx-auto h-[220px] w-full max-w-[220px] shrink-0">
              <div className="pointer-events-none absolute inset-0 z-0 flex flex-col items-center justify-center px-7 text-center">
                <span className="text-lg font-bold leading-tight text-neutral-900 tabular-nums">
                  {totalSuivis}
                </span>
                <span className="mt-0.5 line-clamp-2 text-[11px] font-medium text-muted-foreground">
                  {t("centreSuivis", { n: totalSuivis })}
                </span>
              </div>

              <ChartContainer config={chartConfig} className="relative z-10 aspect-auto h-full w-full">
                <PieChart>
                  <ChartTooltip
                    allowEscapeViewBox={{ x: true, y: true }}
                    wrapperStyle={{ zIndex: 30, pointerEvents: "none" }}
                    content={
                      <ChartTooltipContent
                        masquerEtiquette
                        cleSerie="cle"
                        formaterValeur={(_valeur, cle) => {
                          const tranche = trancheParCle.get(cle);
                          if (!tranche) return null;
                          return `${t("nbChantiers", { n: tranche.nombre })} (${t(
                            "partPourcent",
                            { part: tranche.partPourcent },
                          )})`;
                        }}
                      />
                    }
                  />
                  <Pie
                    key={critere}
                    data={tranchesPie}
                    dataKey="nombre"
                    nameKey="nom"
                    cx="50%"
                    cy="50%"
                    innerRadius={62}
                    outerRadius={92}
                    paddingAngle={2}
                    strokeWidth={0}
                    isAnimationActive={!animationReduite}
                    animationBegin={0}
                    animationDuration={DUREE_ANIMATION_MS}
                    animationEasing={EASING_GRAPHIQUE}
                    onMouseEnter={(_donnees, index) => {
                      const cible = tranchesPie[index];
                      if (cible) setSurvolCle(cible.cle);
                    }}
                    onMouseLeave={() => setSurvolCle(null)}
                    onClick={(_donnees, index) => {
                      const cible = tranchesPie[index];
                      if (cible) ouvrirTranche(cible);
                    }}
                  >
                    {tranchesPie.map((tranche) => (
                      <Cell
                        key={tranche.cle}
                        fill={tranche.couleur}
                        opacity={survolCle && survolCle !== tranche.cle ? 0.45 : 1}
                        className="cursor-pointer transition-opacity duration-150"
                      />
                    ))}
                  </Pie>
                </PieChart>
              </ChartContainer>
            </div>

            <ul className="m-0 flex w-full min-w-0 flex-1 list-none flex-col gap-1.5 p-0">
              {tranches.map((tranche) => {
                const cliquable = tranche.nombre > 0;
                return (
                  <li key={tranche.cle} className="min-w-0">
                    <button
                      type="button"
                      disabled={!cliquable}
                      onClick={() => ouvrirTranche(tranche)}
                      onMouseEnter={() => {
                        if (cliquable) setSurvolCle(tranche.cle);
                      }}
                      onMouseLeave={() => setSurvolCle(null)}
                      className={cn(
                        "flex w-full appearance-none items-center justify-between gap-2 rounded-cadre-interne border-0 bg-transparent px-2.5 py-2 text-left transition-colors",
                        cliquable
                          ? "cursor-pointer hover:bg-neutral-50"
                          : "cursor-default opacity-50",
                        survolCle === tranche.cle && "bg-neutral-50",
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          aria-hidden="true"
                          className="size-2.5 shrink-0 rounded-xs bg-(--teinte-tranche)"
                          style={{ "--teinte-tranche": tranche.couleur } as React.CSSProperties}
                        />
                        <span className="truncate text-sm font-medium text-neutral-800">
                          {tranche.nom}
                        </span>
                      </div>

                      <div className="shrink-0 text-right tabular-nums">
                        <p className="text-xs font-semibold text-neutral-900">
                          {t("nbChantiers", { n: tranche.nombre })}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {t("partPourcent", { part: tranche.partPourcent })}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </CardContent>

      <CardFooter className="flex items-center justify-end gap-2 border-t border-neutral-100 pt-4">
        {peutLireAlertes && totalAlertesOuvertes > 0 && (
          <Badge variante="avertissement">{totalAlertesOuvertes}</Badge>
        )}
        <Button variant="ghost" size="sm" asChild>
          <Link href={hrefAction}>
            {t("voirRetardsEtAlertes")}
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
