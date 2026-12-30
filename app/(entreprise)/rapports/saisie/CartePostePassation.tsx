"use client";

import { Clock, MessageSquareText, Moon, Sun, Sunrise, Sunset } from "lucide-react";
import { useTranslations } from "next-intl";

import { Badge } from "@/components/ui";
import {
  libellePosteJournal,
  memesPostesJournal,
  postesJournalConfigures,
} from "@/features/chantier";
import type { PassationEntrante, PosteJournal, PosteTravailJournal } from "@/features/chantier";
import { formaterDate } from "@/lib/format";
import { cn } from "@/lib/utils";

const ICONE_POSTE = {
  JOURNEE: Sun,
  MATIN: Sunrise,
  SOIR: Sunset,
  NUIT: Moon,
} as const;

/**
 * Choix du poste de travail aligné sur les postes configurés dans le calendrier du chantier :
 * - Horaire standard (1 seul poste) : affiche sobrement le poste actif et sa plage horaire ;
 * - Multi-postes (2x8, 3x8, Continu, Personnalisé) : n'affiche que les postes du chantier avec leurs horaires.
 */
export function CartePostePassation({
  poste,
  postesTravail,
  peutChangerPoste,
  passationEntrante,
  onChangerPoste,
}: {
  poste: PosteJournal;
  postesTravail?: PosteTravailJournal[];
  peutChangerPoste: boolean;
  passationEntrante: PassationEntrante | null;
  onChangerPoste: (prochain: PosteJournal) => void;
}) {
  const t = useTranslations("journal.saisie");
  const options = postesJournalConfigures(postesTravail, poste);
  const optionActive =
    options.find((o) => memesPostesJournal(o.poste, poste, postesTravail)) ?? options[0];
  const multiPostes = options.length > 1;

  return (
    <div className="flex flex-col gap-3">
      {multiPostes ? (
        <div className="flex flex-col gap-2 rounded-cadre border border-neutral-200 bg-neutral-50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-sm font-semibold text-neutral-900">
              <Clock className="size-4 text-primary-700" aria-hidden="true" />
              {t("contexte.posteLabel")}
            </span>
            {!peutChangerPoste && (
              <Badge variante="neutre">{t("contexte.posteVerrouille")}</Badge>
            )}
          </div>
          <div
            role="radiogroup"
            aria-label={t("contexte.posteLabel")}
            className={cn(
              "grid gap-2",
              options.length === 2
                ? "grid-cols-1 sm:grid-cols-2"
                : options.length === 3
                  ? "grid-cols-1 sm:grid-cols-3"
                  : "grid-cols-2 sm:grid-cols-4",
            )}
          >
            {options.map((option) => {
              const choisi = memesPostesJournal(option.poste, poste, postesTravail);
              const Icone = ICONE_POSTE[option.famille];
              const titre = libellePosteJournal(
                option.poste,
                option.libelle,
                (famille) => t(`postes.${famille}`),
                postesTravail,
              );
              return (
                <button
                  key={option.poste}
                  type="button"
                  role="radio"
                  aria-checked={choisi}
                  disabled={!peutChangerPoste && !choisi}
                  onClick={() => onChangerPoste(option.poste)}
                  className={cn(
                    "flex min-h-11 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md border px-3 py-2 text-sm font-medium transition-colors",
                    "focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60",
                    choisi
                      ? "border-primary-500 bg-primary-50 text-primary-800"
                      : "border-neutral-200 bg-card text-neutral-700 hover:bg-neutral-50",
                  )}
                >
                  <span className="flex items-center gap-1.5">
                    <Icone className="size-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{titre}</span>
                  </span>
                  {option.debut && option.fin && (
                    <span className="text-[11px] font-normal text-neutral-500 tabular-nums">
                      {t("contexte.plagePoste", { debut: option.debut, fin: option.fin })}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <p className="m-0 text-xs text-neutral-500">{t("contexte.posteAide")}</p>
        </div>
      ) : (
        optionActive && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-cadre border border-neutral-200 bg-neutral-50 px-3 py-2.5 text-sm">
            <span className="flex items-center gap-2 font-medium text-neutral-800">
              <Clock className="size-4 text-primary-700" aria-hidden="true" />
              <span>
                {libellePosteJournal(
                  optionActive.poste,
                  optionActive.libelle,
                  (famille) => t(`postes.${famille}`),
                  postesTravail,
                )}
              </span>
            </span>
            {optionActive.debut && optionActive.fin && (
              <Badge variante="neutre" className="tabular-nums">
                {t("contexte.plagePoste", {
                  debut: optionActive.debut,
                  fin: optionActive.fin,
                })}
              </Badge>
            )}
          </div>
        )
      )}

      {passationEntrante && passationEntrante.texte.trim().length > 0 && (
        <div className="flex flex-col gap-1.5 rounded-cadre border border-information/30 bg-information-fond p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-information">
            <span className="inline-flex items-center gap-1.5">
              <MessageSquareText className="size-4 shrink-0" aria-hidden="true" />
              {t("note.passationEntranteTitre", {
                poste: libellePosteJournal(
                  passationEntrante.poste,
                  passationEntrante.posteLibelle,
                  (famille) => t(`postes.${famille}`),
                  postesTravail,
                ),
                date: formaterDate(passationEntrante.date),
              })}
            </span>
            {passationEntrante.auteur && (
              <span className="font-normal text-neutral-600">{passationEntrante.auteur}</span>
            )}
          </div>
          <p className="m-0 whitespace-pre-line text-sm text-neutral-800">
            {passationEntrante.texte}
          </p>
        </div>
      )}
    </div>
  );
}
