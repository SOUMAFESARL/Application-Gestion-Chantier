"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  BellRing,
  Check,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  CircleX,
  Clock,
  FileDown,
  LoaderCircle,
  X,
} from "lucide-react";
import { useTranslations } from "next-intl";

import { Badge } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { jourDe } from "@/features/chantier";
import type { EntreeJournal, EtapeCircuit, SituationRapport } from "@/features/chantier";
import { relancer, telechargerPdfRapport } from "@/features/chantier/adaptateur";
import { peutRelancerJournal, useDroits } from "@/features/habilitations";
import { CLE_JOURNAL } from "@/features/chantier/cles";
import { telechargerBlobPdf } from "@/lib/export/documentPdf";
import { formaterHeure, formaterJourMoisNumerique } from "@/lib/format";
import { cn } from "@/lib/utils";

import { COULEUR_ETAPE, COULEUR_SITUATION, TON_SITUATION } from "./classes";

/**
 * Les pièces que les onglets du journal et les documents partagent : le
 * badge d'un statut, le circuit de signatures, la relance.
 */

export function BadgeSituation({ situation }: { situation: SituationRapport }) {
  const t = useTranslations("journal.situation");
  return <Badge variante={TON_SITUATION[situation]}>{t(situation)}</Badge>;
}

const ICONE_SITUATION = {
  NON_SOUMIS: CircleAlert,
  SOUMIS: Clock,
  VALIDE: Check,
  APPROUVE: CircleCheck,
  REJETE: CircleX,
} as const;

/** Icône seule par statut (tableau « Aujourd'hui ») avec libellé complet au survol. */
export function IconeSituation({ situation }: { situation: SituationRapport }) {
  const t = useTranslations("journal.situation");
  const Icone = ICONE_SITUATION[situation];
  const libelle = t(situation);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          tabIndex={0}
          role="img"
          aria-label={libelle}
          className={cn(
            "inline-flex size-7 items-center justify-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
            COULEUR_SITUATION[situation],
          )}
        >
          <Icone className="size-4" aria-hidden="true" />
        </span>
      </TooltipTrigger>
      <TooltipContent>{libelle}</TooltipContent>
    </Tooltip>
  );
}

/** « 28/09 17:15 » — le jour n'est omis que pour aujourd'hui. */
export function horodatageCourt(valeur: string, aujourdhui: string): string {
  const jour = jourDe(new Date(valeur));
  const heure = formaterHeure(valeur);
  return jour === aujourdhui ? heure : `${formaterJourMoisNumerique(jour)} ${heure}`;
}

const ICONE_ETAPE = {
  SIGNE: Check,
  REJETE: X,
  EN_ATTENTE: Clock,
  A_VENIR: CircleDashed,
} as const;

/**
 * Le circuit CC → CT → CP en indicateurs sobres (icône + rôle, sans fond coloré
 * ni date apparente). Le signataire et l'échéance s'affichent au survol.
 */
export function CircuitCompact({ circuit, aujourdhui }: { circuit: EtapeCircuit[]; aujourdhui: string }) {
  const t = useTranslations("journal.circuit");
  return (
    <ol aria-label={t("aria")} className="m-0 flex list-none items-center gap-1.5 p-0">
      {circuit.map((etape, rang) => {
        const Icone = ICONE_ETAPE[etape.etat];
        const quand = etape.signeLe ?? (etape.etat === "EN_ATTENTE" ? etape.echeance : null);
        const detailEtat = t(`etat.${etape.etat}`, {
          role: t(`role.${etape.role}`),
          nom: etape.signataire,
        });
        const detailDate = quand
          ? etape.etat === "EN_ATTENTE"
            ? t("delai", { quand: horodatageCourt(quand, aujourdhui) })
            : t("signeLe", { quand: horodatageCourt(quand, aujourdhui) })
          : null;
        return (
          <li key={etape.role} className="flex items-center gap-1.5">
            {rang > 0 && <span aria-hidden="true" className="h-px w-2 bg-neutral-300" />}
            <Tooltip>
              <TooltipTrigger asChild>
                <span
                  tabIndex={0}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-sm text-xs font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                    COULEUR_ETAPE[etape.etat],
                  )}
                >
                  <Icone className="size-3.5" aria-hidden="true" />
                  {t(`court.${etape.role}`)}
                  <span className="sr-only">
                    {detailEtat}
                    {detailDate ? ` — ${detailDate}` : ""}
                  </span>
                </span>
              </TooltipTrigger>
              <TooltipContent className="flex flex-col gap-0.5 text-left">
                <span>{detailEtat}</span>
                {detailDate && <span className="text-neutral-300 tabular-nums">{detailDate}</span>}
              </TooltipContent>
            </Tooltip>
          </li>
        );
      })}
    </ol>
  );
}

/** La relance partagée : une écriture, puis tout le journal relu. */
export function useRelance() {
  const clientRequetes = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => relancer(id),
    onSuccess: () => void clientRequetes.invalidateQueries({ queryKey: CLE_JOURNAL }),
  });
}

/**
 * Relancer par icône seule (cloche), puis coche verte avec l'heure au survol
 * une fois la relance envoyée.
 */
export function BoutonRelance({
  entree,
  libelle,
  aujourdhui,
}: {
  entree: EntreeJournal;
  libelle: string;
  aujourdhui: string;
}) {
  const t = useTranslations("journal.relance");
  const relance = useRelance();
  const enCours = relance.isPending && relance.variables === entree.id;
  // Relancer un chef de chantier, c'est exiger un rapport : validation « chantier ».
  const peutRelancer = peutRelancerJournal(useDroits().droits);

  if (entree.relanceLe) {
    const confirmation = t("envoyee", { quand: horodatageCourt(entree.relanceLe, aujourdhui) });
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            tabIndex={0}
            role="img"
            aria-label={confirmation}
            className="inline-flex size-8 items-center justify-center rounded-md text-succes focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <Check className="size-4" aria-hidden="true" />
          </span>
        </TooltipTrigger>
        <TooltipContent>{confirmation}</TooltipContent>
      </Tooltip>
    );
  }

  if (!peutRelancer) return null;

  const infobulle = enCours ? t("envoi") : libelle;

  return (
    <span className="inline-flex items-center gap-1">
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={infobulle}
            onClick={() => relance.mutate(entree.id)}
            disabled={enCours}
            className="text-neutral-700 hover:text-primary-700"
          >
            {enCours ? (
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <BellRing className="size-4" aria-hidden="true" />
            )}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{infobulle}</TooltipContent>
      </Tooltip>
      {relance.isError && relance.variables === entree.id && (
        <span role="alert" className="text-xs text-erreur">
          {t("echec")}
        </span>
      )}
    </span>
  );
}

/**
 * Télécharge directement le PDF serveur du rapport depuis n'importe quel onglet
 * du journal de chantier (Historique, Situation du jour, File de validation).
 */
export function BoutonTelechargerRapport({
  id,
  reference,
  taille = "icone",
}: {
  id: string;
  reference?: string | null;
  taille?: "icone" | "sm";
}) {
  const tDoc = useTranslations("journal.document");
  const tPdf = useTranslations("journal.rapport.pdf");
  const libelleAria = reference
    ? tDoc("telechargerRapport", { reference })
    : tDoc("telechargerRapportSansRef");

  const telechargement = useMutation({
    mutationFn: async () => {
      const blob = await telechargerPdfRapport(id);
      telechargerBlobPdf(blob, tPdf("nomFichier", { reference: reference || id }));
    },
  });

  const icone = telechargement.isPending ? (
    <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
  ) : (
    <FileDown className="size-4" aria-hidden="true" />
  );

  if (taille === "sm") {
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-label={libelleAria}
        title={libelleAria}
        disabled={telechargement.isPending}
        onClick={() => telechargement.mutate()}
      >
        {icone}
        {tDoc("telechargerCourt")}
      </Button>
    );
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label={libelleAria}
      title={libelleAria}
      disabled={telechargement.isPending}
      onClick={() => telechargement.mutate()}
    >
      {icone}
    </Button>
  );
}
