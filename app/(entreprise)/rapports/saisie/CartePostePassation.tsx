"use client";

import { Clock, MessageSquareText, Moon, Sun, Sunrise, Sunset } from "lucide-react";
import { useTranslations } from "next-intl";

import { Badge } from "@/components/ui";
import { POSTES_JOURNAL } from "@/features/chantier";
import type { PassationEntrante, PosteJournal } from "@/features/chantier";
import { formaterDate } from "@/lib/format";
import { cn } from "@/lib/utils";

const ICONE_POSTE = {
  JOURNEE: Sun,
  MATIN: Sunrise,
  SOIR: Sunset,
  NUIT: Moon,
} as const;

/**
 * Choix du poste de travail (`Journée`, `Matin`, `Soir`, `Nuit`) directement
 * dans le journal et affichage de la note de passation du poste précédent.
 */
export function CartePostePassation({
  poste,
  peutChangerPoste,
  passationEntrante,
  onChangerPoste,
}: {
  poste: PosteJournal;
  peutChangerPoste: boolean;
  passationEntrante: PassationEntrante | null;
  onChangerPoste: (prochain: PosteJournal) => void;
}) {
  const t = useTranslations("journal.saisie");

  return (
    <div className="flex flex-col gap-3">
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
          className="grid grid-cols-2 gap-2 sm:grid-cols-4"
        >
          {POSTES_JOURNAL.map((option) => {
            const choisi = option === poste;
            const Icone = ICONE_POSTE[option];
            return (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={choisi}
                disabled={!peutChangerPoste && !choisi}
                onClick={() => onChangerPoste(option)}
                className={cn(
                  "flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-sm font-medium transition-colors",
                  "focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60",
                  choisi
                    ? "border-primary-500 bg-primary-50 text-primary-800"
                    : "border-neutral-200 bg-card text-neutral-700 hover:bg-neutral-50",
                )}
              >
                <Icone className="size-4 shrink-0" aria-hidden="true" />
                <span>{t(`postes.${option}`)}</span>
              </button>
            );
          })}
        </div>
        <p className="m-0 text-xs text-neutral-500">{t("contexte.posteAide")}</p>
      </div>

      {passationEntrante && passationEntrante.texte.trim().length > 0 && (
        <div className="flex flex-col gap-1.5 rounded-cadre border border-information/30 bg-information-fond p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-information">
            <span className="inline-flex items-center gap-1.5">
              <MessageSquareText className="size-4 shrink-0" aria-hidden="true" />
              {t("note.passationEntranteTitre", {
                poste: t(`postes.${passationEntrante.poste}`),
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
