"use client";

import { CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, CircleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";

/**
 * Enveloppe d'une étape de saisie guidée :
 * - sur téléphone (`390 px`), une seule étape reste dépliée à la fois avec
 *   les boutons Précédente / Suivante en pied d'étape ;
 * - en erreur de validation ou en mode tout-déplié bureau, l'étape reste accessible.
 */
export function EtapeGuidee({
  id,
  numero,
  titre,
  description,
  ouverte,
  complete,
  enErreur,
  resume,
  aPrecedente,
  aSuivante,
  onBasculer,
  onPrecedente,
  onSuivante,
  children,
}: {
  id: string;
  numero: number;
  titre: string;
  description?: string;
  ouverte: boolean;
  complete?: boolean;
  enErreur?: boolean;
  resume?: string;
  aPrecedente: boolean;
  aSuivante: boolean;
  onBasculer: (prochaine: boolean) => void;
  onPrecedente: () => void;
  onSuivante: () => void;
  children: ReactNode;
}) {
  const t = useTranslations("journal.saisie.etapes");

  return (
    <Collapsible
      id={id}
      open={ouverte}
      onOpenChange={onBasculer}
      className={cn(
        "scroll-mt-24 rounded-cadre border bg-card transition-colors",
        enErreur
          ? "border-erreur"
          : ouverte
            ? "border-primary-300 shadow-xs"
            : "border-neutral-200",
      )}
    >
      <CollapsibleTrigger asChild>
        <button
          type="button"
          className="flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 rounded-t-cadre border-0 bg-transparent px-4 py-3 text-left transition-colors hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:px-5"
        >
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span
              className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums",
                enErreur
                  ? "bg-erreur-fond text-erreur"
                  : complete
                    ? "bg-succes-fond text-succes"
                    : ouverte
                      ? "bg-primary-600 text-white"
                      : "bg-neutral-100 text-neutral-700",
              )}
            >
              {enErreur ? (
                <CircleAlert className="size-4" aria-hidden="true" />
              ) : complete && !ouverte ? (
                <CheckCircle2 className="size-4" aria-hidden="true" />
              ) : (
                numero
              )}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-base font-semibold text-neutral-900">{titre}</span>
                {resume && !ouverte && (
                  <span className="truncate text-xs font-normal text-neutral-500">{resume}</span>
                )}
              </div>
              {description && ouverte && (
                <p className="m-0 text-xs text-neutral-500">{description}</p>
              )}
            </div>
          </div>
          <ChevronDown
            className={cn(
              "size-5 shrink-0 text-neutral-400 transition-transform",
              ouverte && "rotate-180",
            )}
            aria-hidden="true"
          />
        </button>
      </CollapsibleTrigger>

      <CollapsibleContent className="border-t border-neutral-100 p-4 sm:p-5">
        <div className="flex flex-col gap-5">
          {children}

          {(aPrecedente || aSuivante) && (
            <div className="flex items-center justify-between gap-3 border-t border-neutral-100 pt-3">
              {aPrecedente ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={onPrecedente}
                  className="min-h-11 px-4"
                >
                  <ChevronLeft aria-hidden="true" />
                  {t("precedente")}
                </Button>
              ) : (
                <span />
              )}
              {aSuivante && (
                <Button type="button" onClick={onSuivante} className="min-h-11 px-4">
                  {t("suivante")}
                  <ChevronRight aria-hidden="true" />
                </Button>
              )}
            </div>
          )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
