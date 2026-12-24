"use client";

import { Building2, Flag, PencilLine } from "lucide-react";
import { useTranslations } from "next-intl";

import { dateDansPeriodeProjet, JOURS_SEMAINE, libelleDuJour } from "@/features/calendrier";
import type { PeriodeProjetBornee, StatutJour } from "@/features/calendrier";
import { cn } from "@/lib/utils";

export type ModeGrilleCalendrier = "entreprise" | "projet";

export interface PropsGrilleMois {
  /** Nombre de cases vides avant le 1er du mois (lundi = 0 … dimanche = 6). */
  decalage: number;
  /** Jours du mois résolus avec leur statut et leur couche explicative. */
  jours: StatutJour[];
  /** Le jour d'aujourd'hui, `AAAA-MM-JJ` : il est cerclé dans la grille. */
  aujourdhui: string;
  /** Avec le droit d'écriture, un jour se clique ; sans, la grille se lit seulement. */
  peutGerer: boolean;
  /** Distingue la légende et le ton des exceptions d'entreprise sur un calendrier chantier. */
  mode?: ModeGrilleCalendrier;
  /** Bornes prévisionnelles du chantier : les jours en dehors sont marqués hors période. */
  periodeProjet?: PeriodeProjetBornee;
  onChoisir: (date: string) => void;
}

/**
 * Le fond d'un jour dit **pourquoi** il est ce qu'il est — mais la couleur ne
 * porte jamais seule l'information (charte §8.4) : l'état s'écrit aussi en
 * toutes lettres, et l'explication complète est dans le nom accessible.
 */
function tonDuJour(jour: StatutJour, mode: ModeGrilleCalendrier): string {
  if (jour.raison === "EXCEPTION_CHANTIER") return "border-primary-300 bg-primary-50";
  if (jour.raison === "EXCEPTION") {
    return mode === "projet"
      ? "border-information/40 bg-information-fond"
      : "border-primary-300 bg-primary-50";
  }
  if (jour.raison === "FERIE") return "border-avertissement/40 bg-avertissement/12";
  return jour.ouvre ? "border-neutral-200 bg-neutral-0" : "border-neutral-200 bg-neutral-100";
}

/** La case d'un jour : son fond, et le cercle qui repère aujourd'hui. */
function classeDeLaCase(
  jour: StatutJour,
  estAujourdhui: boolean,
  mode: ModeGrilleCalendrier,
): string {
  return cn(
    "flex min-h-16 min-w-0 flex-col items-start gap-0.5 rounded-md border p-1.5 text-left text-xs sm:min-h-20 sm:p-2",
    tonDuJour(jour, mode),
    estAujourdhui && "ring-2 ring-primary-500",
  );
}

const PASTILLES_ENTREPRISE = [
  { cle: "ouvre", ton: "border-neutral-200 bg-neutral-0" },
  { cle: "nonOuvre", ton: "border-neutral-200 bg-neutral-100" },
  { cle: "ferie", ton: "border-avertissement/40 bg-avertissement/12" },
  { cle: "exception", ton: "border-primary-300 bg-primary-50" },
] as const;

const PASTILLES_PROJET = [
  { cle: "ouvre", ton: "border-neutral-200 bg-neutral-0" },
  { cle: "nonOuvre", ton: "border-neutral-200 bg-neutral-100" },
  { cle: "ferie", ton: "border-avertissement/40 bg-avertissement/12" },
  { cle: "exception", ton: "border-information/40 bg-information-fond" },
  { cle: "exceptionChantier", ton: "border-primary-300 bg-primary-50" },
] as const;

/**
 * Grille mensuelle partagée entre le calendrier d'entreprise et le calendrier de chantier :
 * sept colonnes du lundi au dimanche, un jour par case, avec son état (ouvré ou non),
 * son icône explicative, les repères de début/fin de chantier et le masquage hors période.
 */
export function GrilleMoisPartagee({
  decalage,
  jours,
  aujourdhui,
  peutGerer,
  mode = "entreprise",
  periodeProjet,
  onChoisir,
}: PropsGrilleMois) {
  const t = useTranslations("calendrier");

  function raison(jour: StatutJour): string {
    if (jour.raison === "EXCEPTION_CHANTIER") {
      return t("raison.exceptionChantier", { motif: jour.libelle ?? "" });
    }
    if (jour.raison === "EXCEPTION") return t("raison.exception", { motif: jour.libelle ?? "" });
    if (jour.raison === "FERIE") return t("raison.ferie", { libelle: jour.libelle ?? "" });
    return t("raison.semaineType");
  }

  const aBornes = Boolean(periodeProjet && (periodeProjet.debut || periodeProjet.fin));
  const pastilles = mode === "projet" ? PASTILLES_PROJET : PASTILLES_ENTREPRISE;

  return (
    <div>
      <div className="grid grid-cols-7 gap-1" role="grid" aria-label={t("grille.aria")}>
        {JOURS_SEMAINE.map((nom) => (
          <div
            key={nom}
            role="columnheader"
            className="pb-1 text-center text-xs font-semibold text-neutral-600"
          >
            {t(`joursCourts.${nom}`)}
          </div>
        ))}

        {Array.from({ length: decalage }, (_, rang) => (
          <div key={`vide-${rang}`} aria-hidden="true" />
        ))}

        {jours.map((jour) => {
          const numero = Number(jour.date.slice(8));
          const horsPeriode =
            periodeProjet !== undefined && !dateDansPeriodeProjet(jour.date, periodeProjet);

          if (horsPeriode) {
            const nomHors = `${libelleDuJour(jour.date)} — ${t("projet.horsPeriode")}`;
            return (
              <div
                key={jour.date}
                role="gridcell"
                aria-label={nomHors}
                title={nomHors}
                className="flex min-h-16 min-w-0 flex-col items-start gap-0.5 rounded-md border border-dashed border-neutral-200 bg-neutral-50/70 p-1.5 text-left text-xs text-neutral-400 sm:min-h-20 sm:p-2"
              >
                <span className="text-sm font-medium text-neutral-400 tabular-nums">{numero}</span>
                <span className="hidden text-[11px] text-neutral-400 sm:inline">
                  {t("projet.horsPeriodeCourt")}
                </span>
              </div>
            );
          }

          const estDebut = Boolean(periodeProjet?.debut && jour.date === periodeProjet.debut);
          const estFin = Boolean(periodeProjet?.fin && jour.date === periodeProjet.fin);
          const etat = jour.ouvre ? t("etat.ouvre") : t("etat.nonOuvre");
          const nom = `${libelleDuJour(jour.date)} — ${etat}. ${raison(jour)}`;
          const classes = classeDeLaCase(jour, jour.date === aujourdhui, mode);
          const estExceptionOuvre =
            jour.ouvre && (jour.raison === "EXCEPTION" || jour.raison === "EXCEPTION_CHANTIER");

          const contenu = (
            <>
              <span className="flex w-full items-center justify-between gap-1">
                <span className="flex items-center gap-1">
                  <span className="text-sm font-semibold text-neutral-900 tabular-nums">
                    {numero}
                  </span>
                  {estDebut && (
                    <span className="rounded bg-primary-100 px-1 py-0.5 text-[10px] leading-none font-semibold text-primary-800">
                      {t("projet.repereDebut")}
                    </span>
                  )}
                  {estFin && (
                    <span className="rounded bg-primary-100 px-1 py-0.5 text-[10px] leading-none font-semibold text-primary-800">
                      {t("projet.repereFin")}
                    </span>
                  )}
                </span>
                {jour.raison === "EXCEPTION_CHANTIER" && (
                  <PencilLine className="size-3.5 shrink-0 text-primary-600" aria-hidden="true" />
                )}
                {jour.raison === "EXCEPTION" &&
                  (mode === "projet" ? (
                    <Building2 className="size-3.5 shrink-0 text-information" aria-hidden="true" />
                  ) : (
                    <PencilLine className="size-3.5 shrink-0 text-primary-600" aria-hidden="true" />
                  ))}
                {jour.raison === "FERIE" && (
                  <Flag className="size-3.5 shrink-0 text-avertissement" aria-hidden="true" />
                )}
              </span>
              {!jour.ouvre && <span className="font-medium text-neutral-700">{etat}</span>}
              {estExceptionOuvre && (
                <span
                  className={cn(
                    "font-medium",
                    jour.raison === "EXCEPTION" && mode === "projet"
                      ? "text-information"
                      : "text-primary-700",
                  )}
                >
                  {etat}
                </span>
              )}
              {jour.libelle && (
                <span className="hidden w-full break-words text-neutral-600 sm:line-clamp-2">
                  {jour.libelle}
                </span>
              )}
            </>
          );

          return peutGerer ? (
            <button
              key={jour.date}
              type="button"
              role="gridcell"
              aria-label={nom}
              title={nom}
              onClick={() => onChoisir(jour.date)}
              className={cn(
                classes,
                "cursor-pointer appearance-none hover:border-primary-500 focus-visible:shadow-[var(--shadow-focus)] focus-visible:outline-none",
              )}
            >
              {contenu}
            </button>
          ) : (
            <div key={jour.date} role="gridcell" aria-label={nom} title={nom} className={classes}>
              {contenu}
            </div>
          );
        })}
      </div>

      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-neutral-600">
        {pastilles.map(({ cle, ton }) => (
          <li key={cle} className="flex items-center gap-2">
            <span className={cn("size-4 rounded-sm border", ton)} aria-hidden="true" />
            {t(`legende.${cle}`)}
          </li>
        ))}
        {aBornes && (
          <li className="flex items-center gap-2">
            <span
              className="size-4 rounded-sm border border-dashed border-neutral-300 bg-neutral-50"
              aria-hidden="true"
            />
            {t("legende.horsPeriode")}
          </li>
        )}
      </ul>
    </div>
  );
}
