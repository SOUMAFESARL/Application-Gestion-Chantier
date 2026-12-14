"use client";

import { ArrowLeft, ArrowRight, PieChart as IconeCamembert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useMemo, useState, useSyncExternalStore } from "react";
import { Cell, Pie, PieChart } from "recharts";

import { Badge } from "@/components/ui";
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
import { REFERENTIEL_TYPES_PROJET, useReferentiel } from "@/features/projets/referentiels";
import {
  CODE_AUTRES_CATEGORIES,
  CODE_NON_CATEGORISE,
  calculerCategoriesOuvrage,
  calculerChantiersPortefeuille,
} from "@/features/tableauDeBord";
import type { CategorieOuvrage, TableauDeBord } from "@/features/tableauDeBord";
import { formaterMontantCourt, formaterPourcentage } from "@/lib/format";
import { cn } from "@/lib/utils";

type VueGraphique = "categories" | "chantiers";
type ModeRepartition = "projets" | "montant";

interface Props {
  donnees: TableauDeBord;
  voitMontants: boolean;
}

interface DonneeTranche {
  cle: string;
  idCible: string;
  nom: string;
  sousLibelle: string;
  valeurGraphique: number;
  valeurAffichee: string;
  partPourcent: number;
  couleur: string;
  fill: string;
  categorie?: CategorieOuvrage;
}

const PALETTE_GRAPHIQUE = [
  "var(--color-graphique-1)",
  "var(--color-graphique-2)",
  "var(--color-graphique-4)",
  "var(--color-graphique-5)",
  "var(--color-graphique-6)",
  "var(--color-graphique-7)",
  "var(--color-graphique-8)",
  "var(--color-graphique-3)",
] as const;

const COULEUR_NON_CATEGORISE = "var(--color-neutral-400)";
const EASING_GRAPHIQUE = "ease-out" as const;
const DUREE_ANIMATION_MS = 600;
const SEP = " \u00b7 ";

function abonnerMouvementReduit(onChange: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}

function lireMouvementReduit(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function useAnimationReduite(): boolean {
  return useSyncExternalStore(abonnerMouvementReduit, lireMouvementReduit, () => false);
}

function couleurCategorie(code: string, index: number): string {
  if (code === CODE_NON_CATEGORISE) return COULEUR_NON_CATEGORISE;
  return PALETTE_GRAPHIQUE[index % PALETTE_GRAPHIQUE.length];
}

/**
 * Zone 2 gauche du tableau de bord : camembert dynamique du portefeuille,
 * basculable par catégorie d'ouvrage ou par chantier, avec zoom au clic sur une catégorie.
 */
export function GraphiqueCategoriesOuvrage({ donnees, voitMontants }: Props) {
  const t = useTranslations("tableauDeBord.categories");
  const router = useRouter();
  const animationReduite = useAnimationReduite();
  const { libelle: libelleType } = useReferentiel(REFERENTIEL_TYPES_PROJET);

  const [vue, setVue] = useState<VueGraphique>("categories");
  const [modeChoisi, setModeChoisi] = useState<ModeRepartition>("montant");
  const [categorieActive, setCategorieActive] = useState<CategorieOuvrage | null>(null);
  const [survolCle, setSurvolCle] = useState<string | null>(null);

  const mode: ModeRepartition = voitMontants ? modeChoisi : "projets";
  const enModeChantiers = vue === "chantiers" || categorieActive !== null;

  const categories = useMemo(
    () =>
      calculerCategoriesOuvrage(donnees, {
        libelleType: (code) => libelleType(code),
        libelleNonCategorise: t("nonCategorise"),
        libelleAutres: t("autres"),
        trierParMontant: mode === "montant",
      }),
    [donnees, libelleType, mode, t],
  );

  const chantiersResultat = useMemo(
    () =>
      calculerChantiersPortefeuille(donnees, {
        codeCategorie: categorieActive?.code ?? null,
        codesInclus: categorieActive?.codesInclus,
        parMontant: voitMontants,
      }),
    [donnees, categorieActive, voitMontants],
  );

  const { tranches, libelleTotalCentre, valeurTotalCentre } = useMemo(() => {
    if (!enModeChantiers) {
      const totalMontant = categories.reduce((acc, cat) => acc + cat.montantTotal, 0);
      const totalProjets = categories.reduce((acc, cat) => acc + cat.nombreProjets, 0);
      const utiliserMontantPourPart = mode === "montant" && totalMontant > 0;
      const totalBase = utiliserMontantPourPart ? totalMontant : Math.max(1, totalProjets);

      const items: DonneeTranche[] = categories.map((cat, idx) => {
        const valeurBrute = utiliserMontantPourPart ? cat.montantTotal : cat.nombreProjets;
        const couleur = couleurCategorie(cat.code, idx);
        const part = totalBase > 0 ? Math.round((valeurBrute / totalBase) * 100) : 0;
        const valeurAffichee =
          mode === "montant" && totalMontant > 0
            ? formaterMontantCourt(cat.montantTotal)
            : t("nbChantiers", { n: cat.nombreProjets });

        return {
          cle: `cat${idx}`,
          idCible: cat.code,
          nom: cat.libelle,
          sousLibelle: t("nbChantiers", { n: cat.nombreProjets }),
          valeurGraphique: valeurBrute,
          valeurAffichee,
          partPourcent: part,
          couleur,
          fill: couleur,
          categorie: cat,
        };
      });

      return {
        tranches: items,
        libelleTotalCentre:
          mode === "montant" && totalMontant > 0
            ? t("totalCentre")
            : t("nbChantiers", { n: totalProjets }),
        valeurTotalCentre:
          mode === "montant" && totalMontant > 0
            ? formaterMontantCourt(totalMontant)
            : String(totalProjets),
      };
    }

    const totalGraphique = Math.max(
      1,
      chantiersResultat.tranches.reduce((acc, item) => acc + item.valeurGraphique, 0),
    );

    const items: DonneeTranche[] = chantiersResultat.tranches.map((item, idx) => {
      const couleur = PALETTE_GRAPHIQUE[idx % PALETTE_GRAPHIQUE.length];
      const part =
        totalGraphique > 0 ? Math.round((item.valeurGraphique / totalGraphique) * 100) : 0;
      const valeurAffichee =
        chantiersResultat.modeEffectif === "montant"
          ? item.montant > 0
            ? formaterMontantCourt(item.montant)
            : t("sansBudgetCourt")
          : formaterPourcentage(item.avancementReel);

      return {
        cle: `ch${idx}`,
        idCible: item.id,
        nom: item.nom,
        sousLibelle: [item.reference, item.ville].filter(Boolean).join(SEP),
        valeurGraphique: item.valeurGraphique,
        valeurAffichee,
        partPourcent: part,
        couleur,
        fill: couleur,
      };
    });

    const nbChantiers = items.length;
    const afficherMontantCentre =
      chantiersResultat.modeEffectif === "montant" && chantiersResultat.totalMontant > 0;

    return {
      tranches: items,
      libelleTotalCentre: afficherMontantCentre
        ? t("totalCentre")
        : t("nbChantiers", { n: nbChantiers }),
      valeurTotalCentre: afficherMontantCentre
        ? formaterMontantCourt(chantiersResultat.totalMontant)
        : String(nbChantiers),
    };
  }, [enModeChantiers, categories, mode, chantiersResultat, t]);

  const tranchesPie = useMemo(
    () => tranches.filter((tranche) => tranche.valeurGraphique > 0),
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

  function gererClicTranche(tranche: DonneeTranche) {
    setSurvolCle(null);
    if (!enModeChantiers && tranche.categorie) {
      setCategorieActive(tranche.categorie);
      return;
    }
    router.push(`/projets/${tranche.idCible}`);
  }

  function changerVue(nouvelleVue: VueGraphique) {
    setVue(nouvelleVue);
    setCategorieActive(null);
    setSurvolCle(null);
  }

  const cleAnimation = `${vue}-${mode}-${categorieActive?.code ?? "global"}`;
  const description = categorieActive
    ? t("descriptionZoom", { categorie: categorieActive.libelle })
    : vue === "categories"
      ? t("descriptionCategories")
      : t("descriptionChantiers");

  const hrefPied =
    categorieActive && categorieActive.code !== CODE_AUTRES_CATEGORIES
      ? `/projets?type=${encodeURIComponent(categorieActive.code)}`
      : "/projets";

  return (
    <Card className="flex h-full min-w-0 flex-col gap-4 overflow-hidden">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-cadre-interne bg-primary-50 text-primary-700">
            <IconeCamembert className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <CardTitle className="text-base">
              {vue === "chantiers" && !categorieActive ? t("titreChantiers") : t("titre")}
            </CardTitle>
            <CardDescription>{description}</CardDescription>
          </div>
        </div>

        <div className="flex max-w-full flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label={t("vueAria")}
            className="inline-flex w-fit rounded-cadre-interne border border-border bg-muted/60 p-0.5"
          >
            <Button
              type="button"
              variant={vue === "categories" ? "secondary" : "ghost"}
              size="xs"
              aria-pressed={vue === "categories"}
              onClick={() => changerVue("categories")}
            >
              {t("vueCategories")}
            </Button>
            <Button
              type="button"
              variant={vue === "chantiers" ? "secondary" : "ghost"}
              size="xs"
              aria-pressed={vue === "chantiers"}
              onClick={() => changerVue("chantiers")}
            >
              {t("vueChantiers")}
            </Button>
          </div>

          {voitMontants && !enModeChantiers && categories.length > 0 && (
            <div
              role="group"
              aria-label={t("modeAria")}
              className="inline-flex w-fit rounded-cadre-interne border border-border bg-muted/60 p-0.5"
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
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-3">
        {categorieActive && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-cadre-interne border border-neutral-200 bg-neutral-50 px-3 py-1.5">
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => {
                setCategorieActive(null);
                setSurvolCle(null);
              }}
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              {t("retourCategories")}
            </Button>
            <Badge variante="neutre">{categorieActive.libelle}</Badge>
          </div>
        )}

        {tranches.length === 0 ? (
          <div className="flex flex-1 items-center justify-center rounded-cadre-interne border border-dashed border-neutral-200 bg-neutral-50/60 px-4 py-10 text-center">
            <p className="text-sm text-muted-foreground">
              {categorieActive ? t("videCategorie") : t("vide")}
            </p>
          </div>
        ) : (
          <div className="flex min-w-0 flex-1 flex-col items-center gap-5 sm:flex-row sm:items-center">
            <div className="relative mx-auto h-[220px] w-full max-w-[220px] shrink-0 overflow-hidden">
              <ChartContainer config={chartConfig} className="aspect-auto h-full w-full">
                <PieChart>
                  <ChartTooltip
                    content={
                      <ChartTooltipContent
                        masquerEtiquette
                        cleSerie="cle"
                        formaterValeur={(_valeur, cle) => {
                          const tranche = trancheParCle.get(cle);
                          if (!tranche) return null;
                          return `${tranche.valeurAffichee} (${t("partPourcent", {
                            part: tranche.partPourcent,
                          })})`;
                        }}
                      />
                    }
                  />
                  <Pie
                    key={cleAnimation}
                    data={tranchesPie}
                    dataKey="valeurGraphique"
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
                    onClick={(_donnees, index) => {
                      const cible = tranchesPie[index];
                      if (cible) gererClicTranche(cible);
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

              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-7 text-center">
                <span className="text-lg font-bold leading-tight text-neutral-900 tabular-nums">
                  {valeurTotalCentre}
                </span>
                <span className="mt-0.5 line-clamp-2 text-[11px] font-medium text-muted-foreground">
                  {libelleTotalCentre}
                </span>
              </div>
            </div>

            <ul className="flex max-h-[220px] w-full min-w-0 flex-1 flex-col gap-1 overflow-y-auto pr-1">
              {tranches.map((tranche) => (
                <li key={tranche.cle} className="min-w-0">
                  <button
                    type="button"
                    onClick={() => gererClicTranche(tranche)}
                    onMouseEnter={() => setSurvolCle(tranche.cle)}
                    onMouseLeave={() => setSurvolCle(null)}
                    className={cn(
                      "flex w-full cursor-pointer appearance-none items-center justify-between gap-2 rounded-cadre-interne border-0 bg-transparent px-2.5 py-2 text-left transition-colors hover:bg-neutral-50",
                      survolCle === tranche.cle && "bg-neutral-50",
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        aria-hidden="true"
                        className="size-2.5 shrink-0 rounded-xs bg-(--teinte-tranche)"
                        style={{ "--teinte-tranche": tranche.couleur } as React.CSSProperties}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-neutral-800">
                          {tranche.nom}
                        </p>
                        {tranche.sousLibelle && (
                          <p className="truncate text-xs text-muted-foreground">
                            {tranche.sousLibelle}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 text-right tabular-nums">
                      <p className="text-xs font-semibold text-neutral-900">
                        {tranche.valeurAffichee}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {t("partPourcent", { part: tranche.partPourcent })}
                      </p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>

      <CardFooter className="flex items-center justify-end border-t border-neutral-100 pt-4">
        <Button variant="ghost" size="sm" asChild>
          <Link href={hrefPied}>
            {categorieActive ? t("voirListeCategorie") : t("voirTousChantiers")}
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
