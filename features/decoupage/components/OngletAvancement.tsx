"use client";

import { useQuery } from "@tanstack/react-query";
import { TrendingUp } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Suspense, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, XAxis, YAxis } from "recharts";

import {
  Badge,
  BoutonActionTableau,
  EtatChargement,
  EtatErreur,
  EtatVide,
  TexteTronque,
} from "@/components/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
} from "@/components/ui/chart";
import type { ChartConfig } from "@/components/ui/chart";
import { Combobox } from "@/components/ui/combobox";
import { MenuExport, type ExportTableau } from "@/components/ui/export-tableau";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useDroits } from "@/features/habilitations";
import { budgetEnVigueur } from "@/features/projets/regles";
import type { Projet } from "@/features/projets/types";
import {
  ABSENT,
  ecartDepuisRetard,
  formaterDate,
  formaterEcartAvancement,
  formaterMontant,
  formaterMontantCourt,
  formaterPourcentage,
  tonEcartAvancement,
} from "@/lib/format";
import { cn } from "@/lib/utils";

import { lireArbre, lireCourbe } from "../adaptateur";
import { cleArbre, cleCourbe } from "../cles";
import {
  casesAvecCourbe,
  etatAvancement,
  pointsCourbe,
  sommeMontantsTravaux,
  tachesEnDepassement,
  tachesIndisponibles,
  trouverCase,
} from "../regles";
import type { CaseArbre, CourbeAvancement } from "../types";
import { Ecart, Montant, Periode, Physique, Statut } from "./CellulesCase";

const PROJET_ENTIER = "projet";
const JOUR_MS = 86_400_000;

/** Contraste >= 3:1 sur blanc (charte §10) : prévu en charbon, réel en terre cuite. */
const TEINTE_PREVU = "var(--color-graphique-2)";
const TEINTE_REEL = "var(--color-graphique-1)";
const TEINTE_GRILLE = "var(--color-neutral-200)";
const TEINTE_REPERE = "var(--color-neutral-600)";
const TEINTE_AUJOURDHUI = "var(--color-primary-600)";
const TEINTE_ESTIMEE = "var(--color-avertissement)";

const TRAIT_PREVU = "var(--color-prevu)";
const TRAIT_REEL = "var(--color-reel)";
const POINTILLE = "6 4";
const POINTILLE_FIN = "3 3";

const FORMATEUR_DATE_COURTE_ANNEE = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "2-digit",
  year: "2-digit",
  timeZone: "UTC",
});

function enTimestamp(iso: string | null | undefined): number {
  if (!iso || iso.length < 10) return Number.NaN;
  return Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
}

function formaterAxeDate(timestamp: number): string {
  if (!Number.isFinite(timestamp)) return "";
  return FORMATEUR_DATE_COURTE_ANNEE.format(new Date(timestamp));
}

function sommeBudgetElement(une: CaseArbre): number | null {
  if (une.montant !== null) return une.montant;
  if (une.enveloppe !== null) return une.enveloppe;
  if (une.sommeEnfants !== null) return une.sommeEnfants;
  return null;
}

/**
 * Onglet Avancement de la fiche projet :
 * 4 KPIs (Physique, Taux de délai consommé, Fin estimée, Rythme), Courbe en S durcie
 * (`?lot=`, bascule `% / Montant` sous permission), Tableau cliquable par lot et Dépassements.
 */
export function OngletAvancement({ projet }: { projet: Projet }) {
  return (
    <Suspense fallback={<EtatChargement />}>
      <ContenuOngletAvancement projet={projet} />
    </Suspense>
  );
}

function ContenuOngletAvancement({ projet }: { projet: Projet }) {
  const t = useTranslations("decoupage.avancement");
  const { voitMontants } = useDroits();
  const chemin = usePathname();
  const routeur = useRouter();
  const params = useSearchParams();

  const lotUrlId = params.get("lot");
  const [modeCourbe, setModeCourbe] = useState<"pourcentage" | "montant">("pourcentage");

  const arbre = useQuery({
    queryKey: cleArbre(projet.id),
    queryFn: ({ signal }) => lireArbre(projet.id, signal),
    enabled: projet.decoupageCree,
  });

  const casesCourbe = useMemo(
    () => (arbre.data ? casesAvecCourbe(arbre.data.cases) : []),
    [arbre.data],
  );

  const caseSelectionneeId = useMemo(
    () => (lotUrlId && casesCourbe.some((une) => une.id === lotUrlId) ? lotUrlId : null),
    [lotUrlId, casesCourbe],
  );

  const courbe = useQuery({
    queryKey: cleCourbe(projet.id, caseSelectionneeId),
    queryFn: ({ signal }) => lireCourbe(projet.id, caseSelectionneeId, signal),
    enabled: projet.decoupageCree,
  });

  function selectionnerLot(nouvelId: string | null) {
    const suivants = new URLSearchParams(params.toString());
    if (nouvelId) suivants.set("lot", nouvelId);
    else suivants.delete("lot");
    const suffixe = suivants.toString();
    routeur.replace(suffixe ? `${chemin}?${suffixe}` : chemin, { scroll: false });
  }

  const cases = useMemo(() => arbre.data?.cases ?? [], [arbre.data?.cases]);
  const caseSelectionnee = trouverCase(cases, caseSelectionneeId);

  const budgetReference = useMemo(() => {
    if (!voitMontants) return null;
    if (caseSelectionnee) return sommeBudgetElement(caseSelectionnee);
    return (
      sommeMontantsTravaux(cases) ?? projet.budgetDecoupage ?? budgetEnVigueur(projet) ?? null
    );
  }, [voitMontants, caseSelectionnee, cases, projet]);

  const modeEffectif: "pourcentage" | "montant" =
    voitMontants && modeCourbe === "montant" && budgetReference !== null && budgetReference > 0
      ? "montant"
      : "pourcentage";

  const debutDelai =
    courbe.data?.debut ?? caseSelectionnee?.dateDebutPrevue ?? projet.dateDebutPrevue;
  const finDelai =
    courbe.data?.finPrevue ?? caseSelectionnee?.dateFinPrevue ?? projet.dateFinPrevue;

  const infoDelai = useMemo(() => {
    const tauxServeur = courbe.data?.tauxDelaiPrevisionnelPct;
    const joursServeur = courbe.data?.joursRestants;
    if (tauxServeur !== null && tauxServeur !== undefined && Number.isFinite(tauxServeur)) {
      return {
        pourcentage: Math.min(100, Math.max(0, Math.round(tauxServeur * 10) / 10)),
        joursRestants: joursServeur ?? null,
      };
    }
    const tsDebut = enTimestamp(debutDelai);
    const tsFin = enTimestamp(finDelai);
    if (!Number.isFinite(tsDebut) || !Number.isFinite(tsFin) || tsFin <= tsDebut) {
      return null;
    }
    const maintenant = new Date();
    const tsAuj = Date.UTC(
      maintenant.getUTCFullYear(),
      maintenant.getUTCMonth(),
      maintenant.getUTCDate(),
    );
    const ratio = Math.min(100, Math.max(0, ((tsAuj - tsDebut) / (tsFin - tsDebut)) * 100));
    const joursRestants = Math.round((tsFin - tsAuj) / JOUR_MS);
    return {
      pourcentage: Math.round(ratio * 10) / 10,
      joursRestants,
    };
  }, [courbe.data, debutDelai, finDelai]);

  if (!projet.decoupageCree) {
    return <EtatVide titre={t("sansDecoupage")} description={t("sansDecoupageDescription")} />;
  }
  if (arbre.isPending) return <EtatChargement />;
  if (arbre.isError) return <EtatErreur onReessayer={() => void arbre.refetch()} />;

  const perimetreCases = caseSelectionnee ? [caseSelectionnee] : cases;
  const depassements = tachesEnDepassement(perimetreCases);
  const indisponibles = tachesIndisponibles(perimetreCases);
  const cibleAvancement = caseSelectionnee ?? arbre.data;
  const etat = etatAvancement(cibleAvancement);

  return (
    <div className="flex flex-col gap-6">
      {/* 4 KPIs de pilotage */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Tuile titre={t("physique")}>
          {etat === "indisponible" ? (
            <span className="text-base text-neutral-500">{t("indisponible")}</span>
          ) : (
            <span className="flex items-center gap-2">
              {formaterPourcentage(cibleAvancement.avancement)}
              {etat === "partiel" && <Badge variante="avertissement">{t("partiel")}</Badge>}
            </span>
          )}
        </Tuile>

        <Tuile
          titre={t("tauxDelai")}
          sousLigne={
            infoDelai && infoDelai.joursRestants !== null ? (
              infoDelai.joursRestants >= 0 ? (
                <span>{t("joursRestants", { jours: infoDelai.joursRestants })}</span>
              ) : (
                <span className="font-medium text-erreur">
                  {t("joursDepassement", { jours: Math.abs(infoDelai.joursRestants) })}
                </span>
              )
            ) : undefined
          }
        >
          {infoDelai ? (
            formaterPourcentage(infoDelai.pourcentage)
          ) : (
            <span className="text-base text-neutral-500">{t("tauxDelaiNonPlanifie")}</span>
          )}
        </Tuile>

        <Tuile titre={t("finEstimee")}>
          {courbe.data?.finEstimee ? (
            formaterDate(courbe.data.finEstimee)
          ) : (
            <span className="text-base text-neutral-500">{t("pasDEstimation")}</span>
          )}
        </Tuile>

        <Tuile titre={t("rythme")}>
          {courbe.data?.rythmeParSemaine !== null &&
          courbe.data?.rythmeParSemaine !== undefined ? (
            t("rythmeValeur", { valeur: formaterPourcentage(courbe.data.rythmeParSemaine) })
          ) : (
            <span className="text-base text-neutral-500">{t("pasDeRythme")}</span>
          )}
        </Tuile>
      </section>

      {etat === "partiel" && indisponibles.length > 0 && (
        <Alert variant="avertissement">
          <AlertDescription>
            {t("partielExplication", { nombre: indisponibles.length })}
          </AlertDescription>
        </Alert>
      )}

      {/* Courbe en S */}
      <section className="flex flex-col gap-3 rounded-cadre border border-solid border-neutral-200 bg-neutral-0 p-4 shadow-sm">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="m-0 flex items-center gap-2 text-base font-semibold text-neutral-900">
            <TrendingUp size={18} aria-hidden="true" />
            {t("courbe")}
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            {voitMontants && budgetReference !== null && budgetReference > 0 && (
              <div
                role="group"
                aria-label={t("modeCourbeAria")}
                className="inline-flex items-center rounded-md border border-solid border-neutral-200 bg-neutral-50 p-0.5"
              >
                <button
                  type="button"
                  aria-pressed={modeEffectif === "pourcentage"}
                  onClick={() => setModeCourbe("pourcentage")}
                  className={cn(
                    "cursor-pointer rounded border-0 px-2.5 py-1 text-xs font-medium",
                    modeEffectif === "pourcentage"
                      ? "bg-primary-500 text-neutral-0 shadow-xs"
                      : "bg-transparent text-neutral-600",
                  )}
                >
                  {t("modePourcentage")}
                </button>
                <button
                  type="button"
                  aria-pressed={modeEffectif === "montant"}
                  onClick={() => setModeCourbe("montant")}
                  className={cn(
                    "cursor-pointer rounded border-0 px-2.5 py-1 text-xs font-medium",
                    modeEffectif === "montant"
                      ? "bg-primary-500 text-neutral-0 shadow-xs"
                      : "bg-transparent text-neutral-600",
                  )}
                >
                  {t("modeMontant")}
                </button>
              </div>
            )}

            <Combobox
              largeur="selecteur"
              options={[
                { valeur: PROJET_ENTIER, libelle: t("projetEntier") },
                ...casesCourbe.map((une) => ({
                  valeur: une.id,
                  libelle: t("caseNumerotee", {
                    numero: une.numero ?? "",
                    libelle: une.libelle,
                  }),
                })),
              ]}
              valeur={caseSelectionneeId ?? PROJET_ENTIER}
              onChange={(v) => selectionnerLot(v === PROJET_ENTIER ? null : v)}
              placeholder={t("projetEntier")}
              aria-label={t("choisirCase")}
            />
          </div>
        </header>
        <p className="m-0 text-xs text-neutral-500">{t("courbeAide")}</p>
        {courbe.isPending && <EtatChargement />}
        {courbe.isError && <EtatErreur onReessayer={() => void courbe.refetch()} />}
        {courbe.isSuccess && (
          <Graphique
            courbe={courbe.data}
            mode={modeEffectif}
            budgetReference={budgetReference}
          />
        )}
      </section>

      {/* Tableau récapitulatif cliquable et exportable par lot */}
      <TableauAvancementLots
        nomProjet={projet.nom}
        lots={casesCourbe}
        lotActifId={caseSelectionneeId}
        voitMontants={voitMontants}
        onBasculerLot={(id) => selectionnerLot(caseSelectionneeId === id ? null : id)}
      />

      {/* Tâches en dépassement */}
      <ListeTaches
        titre={t("depassements", { nombre: depassements.length })}
        vide={t("aucunDepassement")}
        taches={depassements}
        detail={(une) => t("depassement", { valeur: une.depassement ?? 0 })}
      />
    </div>
  );
}

function Tuile({
  titre,
  sousLigne,
  children,
}: {
  titre: string;
  sousLigne?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-cadre border border-solid border-neutral-200 bg-neutral-0 p-4 shadow-sm">
      <span className="text-sm text-neutral-600">{titre}</span>
      <span className="text-2xl font-semibold text-neutral-900 tabular-nums">{children}</span>
      {sousLigne && <span className="text-xs text-neutral-500 tabular-nums">{sousLigne}</span>}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Graphique Courbe en S durci (contraste, année, Aujourd'hui, écart).
 * ------------------------------------------------------------------ */

function Graphique({
  courbe,
  mode,
  budgetReference,
}: {
  courbe: CourbeAvancement;
  mode: "pourcentage" | "montant";
  budgetReference: number | null;
}) {
  const t = useTranslations("decoupage.avancement");
  const points = useMemo(() => pointsCourbe(courbe), [courbe]);
  const aPrevu = useMemo(() => courbe.prevu.some((p) => p.valeur !== null), [courbe.prevu]);
  const aReel = useMemo(() => courbe.reel.some((p) => p.valeur !== null), [courbe.reel]);
  const prevuPartiel = useMemo(
    () => aPrevu && courbe.prevu.some((p) => p.valeur === null),
    [aPrevu, courbe.prevu],
  );

  const donnees = useMemo(() => {
    const facteur = mode === "montant" && budgetReference ? budgetReference / 100 : 1;
    return points
      .map((point) => ({
        date: point.date,
        timestamp: enTimestamp(point.date),
        prevuPct: point.prevu,
        reelPct: point.reel,
        prevu: point.prevu !== null ? Math.round(point.prevu * facteur * 100) / 100 : null,
        reel: point.reel !== null ? Math.round(point.reel * facteur * 100) / 100 : null,
      }))
      .filter((d) => Number.isFinite(d.timestamp));
  }, [points, mode, budgetReference]);

  const domaine = useMemo(() => {
    const candidats = [
      ...donnees.map((d) => d.timestamp),
      enTimestamp(courbe.debut),
      enTimestamp(courbe.finPrevue),
      enTimestamp(courbe.finContractuelle),
    ].filter(Number.isFinite);

    if (candidats.length === 0) return null;

    const minBase = Math.min(...candidats);
    let maxBase = Math.max(...candidats);
    const etendueBase = Math.max(maxBase - minBase, 180 * JOUR_MS);

    let afficherFinEstimee = false;
    const tsEstimee = enTimestamp(courbe.finEstimee);
    if (Number.isFinite(tsEstimee) && tsEstimee <= maxBase + etendueBase) {
      afficherFinEstimee = true;
      maxBase = Math.max(maxBase, tsEstimee);
    }

    if (minBase === maxBase) {
      return {
        min: minBase - 7 * JOUR_MS,
        max: maxBase + 7 * JOUR_MS,
        afficherFinEstimee,
      };
    }

    return { min: minBase, max: maxBase, afficherFinEstimee };
  }, [donnees, courbe.debut, courbe.finPrevue, courbe.finContractuelle, courbe.finEstimee]);

  const tsAujourdhui = useMemo(() => {
    const now = new Date();
    return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  }, []);

  const reperesVerticaux = useMemo(() => {
    if (!domaine) return [];
    const liste: {
      cle: string;
      x: number;
      libelle: string;
      stroke: string;
      dash: string;
    }[] = [];

    if (tsAujourdhui >= domaine.min && tsAujourdhui <= domaine.max) {
      liste.push({
        cle: "aujourdhui",
        x: tsAujourdhui,
        libelle: t("repereAujourdhui"),
        stroke: TEINTE_AUJOURDHUI,
        dash: POINTILLE_FIN,
      });
    }
    const tsFinPrevue = enTimestamp(courbe.finPrevue);
    if (Number.isFinite(tsFinPrevue)) {
      liste.push({
        cle: "finPrevue",
        x: tsFinPrevue,
        libelle: t("repereFinPrevue"),
        stroke: TEINTE_REPERE,
        dash: POINTILLE,
      });
    }
    const tsFinContractuelle = enTimestamp(courbe.finContractuelle);
    if (Number.isFinite(tsFinContractuelle) && courbe.finContractuelle !== courbe.finPrevue) {
      liste.push({
        cle: "finContractuelle",
        x: tsFinContractuelle,
        libelle: t("repereFinContractuelle"),
        stroke: TEINTE_REPERE,
        dash: POINTILLE_FIN,
      });
    }
    const tsFinEstimee = enTimestamp(courbe.finEstimee);
    if (domaine.afficherFinEstimee && Number.isFinite(tsFinEstimee)) {
      liste.push({
        cle: "finEstimee",
        x: tsFinEstimee,
        libelle: t("repereFinEstimee"),
        stroke: TEINTE_ESTIMEE,
        dash: POINTILLE,
      });
    }

    liste.sort((a, b) => a.x - b.x);
    const largeurDomaine = Math.max(1, domaine.max - domaine.min);
    let rangCollision = 0;
    return liste.map((repere, idx) => {
      if (idx > 0 && (repere.x - liste[idx - 1].x) / largeurDomaine < 0.09) {
        rangCollision = (rangCollision + 1) % 3;
      } else {
        rangCollision = 0;
      }
      return { ...repere, dy: 12 + rangCollision * 16 };
    });
  }, [
    domaine,
    tsAujourdhui,
    courbe.finPrevue,
    courbe.finContractuelle,
    courbe.finEstimee,
    t,
  ]);

  if (donnees.length === 0 || !domaine) {
    return (
      <p className="m-0 py-8 text-center text-sm text-neutral-500">
        {!courbe.debut && !courbe.finPrevue ? t("pasDePointsSansDates") : t("pasDePoints")}
      </p>
    );
  }

  const configuration = {
    ...(aPrevu ? { prevu: { label: t("prevu"), color: TEINTE_PREVU } } : {}),
    ...(aReel ? { reel: { label: t("reel"), color: TEINTE_REEL } } : {}),
  } satisfies ChartConfig;

  const maxY = mode === "montant" && budgetReference ? budgetReference : 100;

  return (
    <div className="flex flex-col gap-3">
      {!aPrevu && aReel && (
        <Alert variant="information">
          <AlertDescription>{t("alerteDatesAbsentes")}</AlertDescription>
        </Alert>
      )}
      {prevuPartiel && (
        <Alert variant="information">
          <AlertDescription>{t("alerteDatesPartielles")}</AlertDescription>
        </Alert>
      )}

      <ChartContainer config={configuration} className="aspect-auto h-72 w-full">
        <LineChart data={donnees} margin={{ left: 8, right: 20, top: 20, bottom: 4 }}>
          <CartesianGrid vertical={false} stroke={TEINTE_GRILLE} />
          <XAxis
            dataKey="timestamp"
            type="number"
            scale="time"
            domain={[domaine.min, domaine.max]}
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            minTickGap={44}
            tickFormatter={formaterAxeDate}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={mode === "montant" ? 84 : 52}
            domain={[0, maxY]}
            tickFormatter={(v: number) =>
              mode === "montant" ? formaterMontantCourt(v) : `${v} %`
            }
          />
          <ChartTooltip
            content={
              <TooltipCourbeS
                mode={mode}
                libellePrevu={t("prevu")}
                libelleReel={t("reel")}
                libelleEcart={t("tooltipEcart")}
              />
            }
          />
          <ChartLegend content={<ChartLegendContent />} />
          {reperesVerticaux.map((repere) => (
            <ReferenceLine
              key={repere.cle}
              x={repere.x}
              stroke={repere.stroke}
              strokeDasharray={repere.dash}
              label={{
                value: repere.libelle,
                position: "insideTopRight",
                dy: repere.dy,
                fill: repere.stroke,
                fontSize: 11,
                fontWeight: 600,
              }}
            />
          ))}
          {aPrevu && (
            <Line
              dataKey="prevu"
              type="monotone"
              stroke={TRAIT_PREVU}
              strokeDasharray={POINTILLE}
              strokeWidth={2}
              dot={false}
              connectNulls
            />
          )}
          {aReel && (
            <Line
              dataKey="reel"
              type="monotone"
              stroke={TRAIT_REEL}
              strokeWidth={2.5}
              dot={{ r: 2.5 }}
              connectNulls
            />
          )}
        </LineChart>
      </ChartContainer>
    </div>
  );
}

interface PayloadCourbeItem {
  payload?: {
    date: string;
    prevuPct: number | null;
    reelPct: number | null;
    prevu: number | null;
    reel: number | null;
  };
}

function TooltipCourbeS({
  active,
  payload,
  mode,
  libellePrevu,
  libelleReel,
  libelleEcart,
}: {
  active?: boolean;
  payload?: PayloadCourbeItem[];
  mode: "pourcentage" | "montant";
  libellePrevu: string;
  libelleReel: string;
  libelleEcart: string;
}) {
  if (!active || !payload || payload.length === 0 || !payload[0]?.payload) return null;
  const point = payload[0].payload;
  const ecartSigne =
    point.reelPct !== null && point.prevuPct !== null
      ? Math.round((point.reelPct - point.prevuPct) * 10) / 10
      : null;
  const tonEcart = tonEcartAvancement(ecartSigne);

  return (
    <div className="min-w-48 rounded-cadre border border-solid border-neutral-200 bg-neutral-0 p-2.5 text-xs shadow-md">
      <p className="m-0 mb-1.5 font-semibold text-neutral-900">{formaterDate(point.date)}</p>
      <div className="flex flex-col gap-1 tabular-nums">
        {point.prevu !== null && (
          <div className="flex items-center justify-between gap-4 text-neutral-700">
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-neutral-800" aria-hidden="true" />
              {libellePrevu}
            </span>
            <span className="font-medium">
              {mode === "montant" ? formaterMontant(point.prevu) : formaterPourcentage(point.prevuPct)}
            </span>
          </div>
        )}
        {point.reel !== null && (
          <div className="flex items-center justify-between gap-4 text-neutral-900">
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-primary-500" aria-hidden="true" />
              {libelleReel}
            </span>
            <span className="font-semibold">
              {mode === "montant" ? formaterMontant(point.reel) : formaterPourcentage(point.reelPct)}
            </span>
          </div>
        )}
        {ecartSigne !== null && (
          <div className="mt-1 flex items-center justify-between gap-4 border-t border-neutral-100 pt-1">
            <span className="text-neutral-500">{libelleEcart}</span>
            <span
              className={cn(
                "font-semibold",
                tonEcart === "erreur" && "text-erreur",
                tonEcart === "succes" && "text-succes",
                tonEcart === "neutre" && "text-neutral-800",
              )}
            >
              {formaterEcartAvancement(ecartSigne)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Tableau récapitulatif cliquable & exportable par lot.
 * ------------------------------------------------------------------ */

function TableauAvancementLots({
  nomProjet,
  lots,
  lotActifId,
  voitMontants,
  onBasculerLot,
}: {
  nomProjet: string;
  lots: CaseArbre[];
  lotActifId: string | null;
  voitMontants: boolean;
  onBasculerLot: (id: string) => void;
}) {
  const t = useTranslations("decoupage.avancement");

  const configExport = useMemo<ExportTableau<CaseArbre>>(
    () => ({
      titre: `${t("exportLotsTitre")} — ${nomProjet}`,
      nomFichier: t("exportLotsFichier"),
      colonnes: [
        { entete: t("lotColonneElement"), valeur: (u) => `${u.numero ? `${u.numero} ` : ""}${u.libelle}` },
        {
          entete: t("lotColonneDates"),
          valeur: (u) => `${formaterDate(u.dateDebutPrevue)} → ${formaterDate(u.dateFinPrevue)}`,
        },
        ...(voitMontants
          ? [
              {
                entete: t("lotColonneMontant"),
                valeur: (u: CaseArbre) => formaterMontant(sommeBudgetElement(u)),
              },
            ]
          : []),
        { entete: t("lotColonnePhysique"), valeur: (u) => formaterPourcentage(u.avancement) },
        {
          entete: t("lotColonneTemporel"),
          valeur: (u) => formaterPourcentage(u.avancementTemporel),
        },
        {
          entete: t("lotColonneEcart"),
          valeur: (u) => formaterEcartAvancement(ecartDepuisRetard(u.ecart)),
        },
      ],
    }),
    [nomProjet, t, voitMontants],
  );

  return (
    <section className="flex flex-col gap-3 rounded-cadre border border-solid border-neutral-200 bg-neutral-0 p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 text-base font-semibold text-neutral-900">{t("tableauLotsTitre")}</h3>
        {lots.length > 0 && <MenuExport exporter={configExport} lignes={lots} />}
      </div>

      {lots.length === 0 ? (
        <p className="m-0 text-sm text-neutral-500">{t("tableauLotsVide")}</p>
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-cadre border border-solid border-neutral-200 md:block">
            <Table className={cn("w-full table-fixed", voitMontants ? "min-w-[920px]" : "min-w-[800px]")}>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-[270px]">
                    <TexteTronque texte={t("lotColonneElement")} variante="colonne" />
                  </TableHead>
                  <TableHead className="w-[185px]">
                    <TexteTronque texte={t("lotColonneDates")} variante="colonne" />
                  </TableHead>
                  {voitMontants && (
                    <TableHead className="w-[125px]">
                      <TexteTronque texte={t("lotColonneMontant")} variante="colonne" />
                    </TableHead>
                  )}
                  <TableHead className="w-[95px]">
                    <TexteTronque texte={t("lotColonnePhysique")} variante="colonne" />
                  </TableHead>
                  <TableHead className="w-[95px]">
                    <TexteTronque texte={t("lotColonneTemporel")} variante="colonne" />
                  </TableHead>
                  <TableHead className="w-[90px]">
                    <TexteTronque texte={t("lotColonneEcart")} variante="colonne" />
                  </TableHead>
                  <TableHead className="w-[68px]">
                    <TexteTronque texte={t("lotColonneStatut")} variante="colonne" />
                  </TableHead>
                  <TableHead className="w-[68px] text-right">
                    <TexteTronque texte={t("lotColonneActions")} variante="colonne" />
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lots.map((une) => {
                  const selectionne = lotActifId === une.id;
                  return (
                    <TableRow
                      key={une.id}
                      onClick={() => onBasculerLot(une.id)}
                      className={cn(
                        "cursor-pointer transition-colors",
                        selectionne && "bg-primary-50/80 ring-1 ring-inset ring-primary-300",
                      )}
                    >
                      <TableCell className="overflow-hidden">
                        <div className="flex items-center gap-1.5">
                          {une.numero && (
                            <span className="shrink-0 font-mono text-xs text-neutral-500">
                              {une.numero}
                            </span>
                          )}
                          <TexteTronque texte={une.libelle} />
                        </div>
                      </TableCell>
                      <TableCell className="overflow-hidden">
                        <Periode
                          debut={une.dateDebutPrevue}
                          fin={une.dateFinPrevue}
                          calculees={une.datesCalculees}
                        />
                      </TableCell>
                      {voitMontants && (
                        <TableCell className="overflow-hidden">
                          <Montant une={une} voitMontants={voitMontants} format="milliers" />
                        </TableCell>
                      )}
                      <TableCell className="overflow-hidden">
                        <Physique une={une} />
                      </TableCell>
                      <TableCell className="overflow-hidden tabular-nums">
                        {une.avancementTemporel === null
                          ? ABSENT
                          : formaterPourcentage(une.avancementTemporel)}
                      </TableCell>
                      <TableCell className="overflow-hidden">
                        <Ecart valeur={une.ecart} />
                      </TableCell>
                      <TableCell>
                        <Statut une={une} variante="icone" />
                      </TableCell>
                      <TableCell
                        className="text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <BoutonActionTableau
                          icone={<TrendingUp />}
                          libelle={selectionne ? t("masquerLotCourbe") : t("voirLotCourbe")}
                          onClick={() => onBasculerLot(une.id)}
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          <div className="flex flex-col gap-2 md:hidden">
            {lots.map((une) => {
              const selectionne = lotActifId === une.id;
              return (
                <button
                  key={une.id}
                  type="button"
                  onClick={() => onBasculerLot(une.id)}
                  className={cn(
                    "flex w-full cursor-pointer flex-col gap-2 rounded-cadre border border-solid border-neutral-200 bg-neutral-0 p-3 text-left transition-colors",
                    selectionne && "border-primary-500 bg-primary-50/70",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      {une.numero && (
                        <span className="mr-1.5 font-mono text-xs text-neutral-500">
                          {une.numero}
                        </span>
                      )}
                      <span className="text-sm font-medium text-neutral-900">{une.libelle}</span>
                    </div>
                    <Statut une={une} variante="icone" />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 pt-2 text-xs tabular-nums">
                    <Periode
                      debut={une.dateDebutPrevue}
                      fin={une.dateFinPrevue}
                      calculees={une.datesCalculees}
                    />
                    <div className="flex items-center gap-2">
                      <Physique une={une} />
                      <Ecart valeur={une.ecart} />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}

function ListeTaches({
  titre,
  vide,
  taches,
  detail,
}: {
  titre: string;
  vide: string;
  taches: CaseArbre[];
  detail: (une: CaseArbre) => string;
}) {
  return (
    <section className="flex flex-col gap-2 rounded-cadre border border-solid border-neutral-200 bg-neutral-0 p-4 shadow-sm">
      <h3 className="m-0 text-base font-semibold text-neutral-900">{titre}</h3>
      {taches.length === 0 ? (
        <p className="m-0 text-sm text-neutral-500">{vide}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col divide-y divide-neutral-100 p-0">
          {taches.map((une) => (
            <li key={une.id} className="flex flex-wrap items-center gap-2 py-2">
              <span className="font-mono text-xs text-neutral-500">{une.numero}</span>
              <span className="min-w-0 flex-1 text-sm text-neutral-900">{une.libelle}</span>
              <span className="text-xs text-neutral-600">{detail(une)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
