"use client";

import { useQuery } from "@tanstack/react-query";
import { Eye, FileSpreadsheet } from "lucide-react";
import { useTranslations } from "next-intl";
import { Suspense, useState } from "react";

import { SquelettePageStandard } from "@/components/ui/spinner-chargement-page";

import { Button } from "@/components/ui/button";
import { EspaceDocumentsGed } from "@/features/ged/components/EspaceDocumentsGed";
import { useDroits } from "@/features/habilitations";
import { lireProjet } from "@/features/projets/adaptateur";
import { cleProjet } from "@/features/projets/cles";
import { TiroirFicheClientMoa } from "@/features/projets/components/TiroirFicheClientMoa";
import { projetModifiable } from "@/features/projets/regles";

import { useGenerationFicheProjet } from "../GenerationFicheProjet";

/**
 * Onglet « Documents » d'un projet : bandeau d'accès au tiroir « Compléter la fiche client (PDF) »
 * + espace GED scopé au chantier.
 */
export function OngletDocumentsProjet({ projetId }: { projetId: string }) {
  const tMoa = useTranslations("ficheProjet.moaDrawer");
  const { peutSurProjet } = useDroits();
  const [tiroirMoaOuvert, setTiroirMoaOuvert] = useState(false);

  const requeteProjet = useQuery({
    queryKey: cleProjet(projetId),
    queryFn: () => lireProjet(projetId),
  });
  const projet = requeteProjet.data;
  const fichePdf = useGenerationFicheProjet(projet);
  const peutModifier = projet ? peutSurProjet("projets.ecrire", projet) && projetModifiable(projet) : false;

  return (
    <div className="flex flex-col gap-5">
      {projet && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-cadre border border-solid border-neutral-200 bg-card p-4 shadow-xs">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary-50 text-primary-700">
              <FileSpreadsheet className="size-4.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="m-0 text-sm font-semibold text-neutral-900">
                {tMoa("banniereTitre")}
              </h2>
              <p className="m-0 mt-0.5 text-xs text-neutral-600">
                {tMoa("banniereDescription")}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setTiroirMoaOuvert(true)}
            >
              <FileSpreadsheet aria-hidden="true" />
              {peutModifier ? tMoa("ouvrirBouton") : tMoa("consulterBouton")}
            </Button>
            <Button type="button" size="sm" onClick={fichePdf.generer}>
              <Eye aria-hidden="true" />
              {tMoa("apercuPdf")}
            </Button>
          </div>
        </div>
      )}

      <Suspense fallback={<SquelettePageStandard />}>
        <EspaceDocumentsGed
          projetIdFixe={projetId}
          onOuvrirFicheClient={fichePdf.generer}
          suspendreDetailExterne={fichePdf.ouvert}
        />
      </Suspense>

      {projet && (
        <TiroirFicheClientMoa
          projet={projet}
          ouverte={tiroirMoaOuvert}
          suspendre={fichePdf.ouvert}
          onApercuPdf={fichePdf.generer}
          onFermer={() => setTiroirMoaOuvert(false)}
        />
      )}

      {fichePdf.indicateur}
    </div>
  );
}
