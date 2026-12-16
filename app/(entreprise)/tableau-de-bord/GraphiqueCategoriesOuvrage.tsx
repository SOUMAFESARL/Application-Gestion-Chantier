"use client";

import { ArrowLeft, ArrowRight, BarChart3 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useMemo, useState, useSyncExternalStore } from "react";

import { Badge, TexteTronque } from "@/components/ui";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { REFERENTIEL_TYPES_PROJET, useReferentiel } from "@/features/projets/referentiels";
import {
  CODE_AUTRES_CATEGORIES,
  CODE_NON_CATEGORISE,
  calculerCategoriesOuvrage,
  calculerChantiersPortefeuille,
} from "@/features/tableauDeBord";
import type { CategorieOuvrage, TableauDeBord } from "@/features/tableauDeBord";
import { formaterMontantCourt, formaterPourcentage } from "@/lib/format";

type VueGraphique = "categories" | "chantiers";
type ModeRepartition = "projets" | "montant";

interface Props {
  donnees: TableauDeBord;
  voitMontants: boolean;
}

interface DonneeBarre {
  cle: string;
  idCible: string;
  nom: string;
  sousLibelle: string;
  valeurGraphique: number;
  valeurAffichee: string;
  partPourcent: number;
  couleur: string;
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
const SEP = " \u00b7 ";
const ASCENSEUR_FIN =
  "[scrollbar-width:thin] [scrollbar-color:var(--color-neutral-200)_transparent]";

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
 * Zone 2 gauche du tableau de bord : barres horizontales classées du portefeuille,
 * basculables par catégorie d'ouvrage ou par chantier, avec zoom au clic sur une catégorie.
 */
export function GraphiqueCategoriesOuvrage({ donnees, voitMontants }: Props) {
  const t = useTranslations("tableauDeBord.categories");
  const router = useRouter();
  const { libelle: libelleType } = useReferentiel(REFERENTIEL_TYPES_PROJET);

  const [vue, setVue] = useState<VueGraphique>("categories");
  const [modeChoisi, setModeChoisi] = useState<ModeRepartition>("montant");
  const [categorieActive, setCategorieActive] = useState<CategorieOuvrage | null>(null);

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

  const { barres, maxValeur, valeurResumeTotal } = useMemo(() => {
    if (!enModeChantiers) {
      const totalMontant = categories.reduce((acc, cat) => acc + cat.montantTotal, 0);
      const totalProjets = categories.reduce((acc, cat) => acc + cat.nombreProjets, 0);
      const utiliserMontantPourPart = mode === "montant" && totalMontant > 0;
      const totalBase = utiliserMontantPourPart ? totalMontant : Math.max(1, totalProjets);

      const items: DonneeBarre[] = categories.map((cat, idx) => {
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
          categorie: cat,
        };
      });

      const max = items.reduce((acc, item) => Math.max(acc, item.valeurGraphique), 0);
      const libelleProjets = t("nbChantiers", { n: totalProjets });
      const resume =
        mode === "montant" && totalMontant > 0
          ? `${formaterMontantCourt(totalMontant)}${SEP}${libelleProjets}`
          : libelleProjets;

      return {
        barres: items,
        maxValeur: max,
        valeurResumeTotal: resume,
      };
    }

    const totalGraphique = Math.max(
      1,
      chantiersResultat.tranches.reduce((acc, item) => acc + item.valeurGraphique, 0),
    );

    const items: DonneeBarre[] = chantiersResultat.tranches.map((item, idx) => {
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
      };
    });

    const max = items.reduce((acc, item) => Math.max(acc, item.valeurGraphique), 0);
    const nbChantiers = items.length;
    const libelleProjets = t("nbChantiers", { n: nbChantiers });
    const afficherMontantTotal =
      chantiersResultat.modeEffectif === "montant" && chantiersResultat.totalMontant > 0;
    const resume = afficherMontantTotal
      ? `${formaterMontantCourt(chantiersResultat.totalMontant)}${SEP}${libelleProjets}`
      : libelleProjets;

    return {
      barres: items,
      maxValeur: max,
      valeurResumeTotal: resume,
    };
  }, [enModeChantiers, categories, mode, chantiersResultat, t]);

  function gererClicBarre(barre: DonneeBarre) {
    if (!enModeChantiers && barre.categorie) {
      setCategorieActive(barre.categorie);
      return;
    }
    router.push(`/projets/${barre.idCible}`);
  }

  function changerVue(nouvelleVue: VueGraphique) {
    setVue(nouvelleVue);
    setCategorieActive(null);
  }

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
    <Card className="flex h-full min-w-0 flex-col gap-4">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-cadre-interne bg-primary-50 text-primary-700">
            <BarChart3 className="size-4" aria-hidden="true" />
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
              onClick={() => setCategorieActive(null)}
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              {t("retourCategories")}
            </Button>
            <Badge variante="neutre">{categorieActive.libelle}</Badge>
          </div>
        )}

        {barres.length === 0 ? (
          <div className="flex flex-1 items-center justify-center rounded-cadre-interne border border-dashed border-neutral-200 bg-neutral-50/60 px-4 py-10 text-center">
            <p className="text-sm text-muted-foreground">
              {categorieActive ? t("videCategorie") : t("vide")}
            </p>
          </div>
        ) : (
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-cadre-interne border border-neutral-200 bg-neutral-50 px-3.5 py-2">
              <span className="text-xs font-medium text-neutral-600">{t("totalCentre")}</span>
              <span className="text-sm font-bold text-neutral-900 tabular-nums">
                {valeurResumeTotal}
              </span>
            </div>

            <ul className={`flex max-h-[268px] w-full min-w-0 flex-col gap-1.5 overflow-y-auto pr-1 ${ASCENSEUR_FIN}`}>
              {barres.map((barre) => {
                const largeurBarre =
                  barre.valeurGraphique > 0 && maxValeur > 0
                    ? Math.max(4, Math.round((barre.valeurGraphique / maxValeur) * 100))
                    : 0;

                return (
                  <li key={barre.cle} className="min-w-0">
                    <button
                      type="button"
                      onClick={() => gererClicBarre(barre)}
                      className="group flex w-full cursor-pointer appearance-none flex-col gap-1.5 rounded-cadre-interne border-0 bg-transparent px-2.5 py-2 text-left transition-colors hover:bg-neutral-50 focus-visible:bg-neutral-50"
                    >
                      <div className="flex w-full min-w-0 items-start justify-between gap-3">
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                          <span
                            aria-hidden="true"
                            className="size-2.5 shrink-0 rounded-xs bg-(--teinte-tranche)"
                            style={{ "--teinte-tranche": barre.couleur } as React.CSSProperties}
                          />
                          <div className="min-w-0 flex-1">
                            <TexteTronque
                              texte={barre.nom}
                              dansElementInteractif
                              className="block w-full max-w-none text-sm font-medium text-neutral-800 group-hover:text-primary-700"
                            />
                            {barre.sousLibelle && (
                              <TexteTronque
                                texte={barre.sousLibelle}
                                dansElementInteractif
                                className="block w-full max-w-none text-xs text-muted-foreground"
                              />
                            )}
                          </div>
                        </div>

                        <div className="shrink-0 text-right tabular-nums">
                          <p className="text-xs font-semibold text-neutral-900">
                            {barre.valeurAffichee}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {t("partPourcent", { part: barre.partPourcent })}
                          </p>
                        </div>
                      </div>

                      <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-100">
                        <div
                          className="h-full rounded-full bg-(--teinte-tranche) transition-[opacity,filter] duration-150 group-hover:brightness-95"
                          style={
                            {
                              width: `${largeurBarre}%`,
                              "--teinte-tranche": barre.couleur,
                            } as React.CSSProperties
                          }
                        />
                      </div>
                    </button>
                  </li>
                );
              })}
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
