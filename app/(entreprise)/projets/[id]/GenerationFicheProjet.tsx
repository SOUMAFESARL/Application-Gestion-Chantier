"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CircleX, Download, LoaderCircle, Maximize2, Printer } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { ApercuDocumentIntegre } from "@/components/metier/ApercuDocument";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { listerAvenants } from "@/features/avenants/adaptateur";
import { cleAvenants } from "@/features/avenants/cles";
import { indicateursJournalProjet } from "@/features/chantier";
import { lireJournal } from "@/features/chantier/adaptateur";
import { CLE_JOURNAL } from "@/features/chantier/cles";
import { lireEntreprise } from "@/features/configuration/api";
import { lireArbre } from "@/features/decoupage/adaptateur";
import { cleArbre } from "@/features/decoupage/cles";
import { lireDocumentsOuNull } from "@/features/documents/adaptateur";
import { useDroits } from "@/features/habilitations";
import { listerEquipes, listerLots } from "@/features/projets/adaptateur";
import { cleEquipes, cleLots } from "@/features/projets/cles";
import { REFERENTIEL_TYPES_PROJET, useReferentiel } from "@/features/projets/referentiels";
import type { Projet } from "@/features/projets/types";
import { chargerImagePdf, genererDocumentPdf } from "@/lib/export/documentPdf";

import { contenuFicheProjet, lotsDepuisArbre } from "./contenuFichePdf";

/** Une lecture qui échoue donne `null` : la fiche sort quand même, et le dit. */
async function ouNull<T>(promesse: Promise<T>): Promise<T | null> {
  try {
    return await promesse;
  } catch {
    return null;
  }
}

/** Le PDF généré, prêt à l'aperçu : son URL `blob:` et le nom sous lequel le télécharger. */
interface ApercuPdf {
  url: string;
  nomFichier: string;
}

export function useGenerationFicheProjet(projet: Projet | undefined) {
  const t = useTranslations("ficheProjet.pdf");
  const tProjets = useTranslations("projets");
  const { voitMontants } = useDroits();
  const { libelle: libelleType } = useReferentiel(REFERENTIEL_TYPES_PROJET);
  const client = useQueryClient();

  const cadre = useRef<HTMLIFrameElement>(null);
  const [pdfPleinEcran, setPdfPleinEcran] = useState(false);

  const generation = useMutation({
    mutationFn: async (cible: Projet): Promise<ApercuPdf> => {
      const maintenant = new Date();
      const note = cible.informationsComplementaires?.note_cp ?? "";
      const [lotsApi, arbre, avenants, equipes, journal, entreprise, documents] = await Promise.all([
        client
          .fetchQuery({
            queryKey: cleLots(cible.id),
            queryFn: ({ signal }) => listerLots(cible.id, signal),
          })
          .catch(() => []),
        ouNull(
          client.fetchQuery({
            queryKey: cleArbre(cible.id),
            queryFn: ({ signal }) => lireArbre(cible.id, signal),
          }),
        ),
        ouNull(
          client.fetchQuery({
            queryKey: cleAvenants(cible.id),
            queryFn: ({ signal }) => listerAvenants(cible.id, signal),
          }),
        ),
        ouNull(
          client.fetchQuery({
            queryKey: cleEquipes(cible.id),
            queryFn: ({ signal }) => listerEquipes(cible.id, signal),
          }),
        ),
        ouNull(
          client.fetchQuery({
            queryKey: CLE_JOURNAL,
            queryFn: ({ signal }) => lireJournal(signal),
          }),
        ),
        ouNull(lireEntreprise()),
        lireDocumentsOuNull(),
      ]);
      const lots =
        lotsApi.length > 0
          ? lotsApi
          : arbre && arbre.cases.length > 0
            ? lotsDepuisArbre(cible.id, arbre.cases)
            : [];
      const logo = await chargerImagePdf(entreprise?.logo_original ?? entreprise?.logo);

      const contenu = contenuFicheProjet((cle, valeurs) => t(cle, valeurs), {
        projet: cible,
        lots,
        avenants,
        equipes,
        journal: journal
          ? indicateursJournalProjet(journal.entrees, cible.id, journal.aujourdhui)
          : null,
        entreprise,
        logo,
        documents,
        note,
        marque: entreprise?.nom_commercial || entreprise?.raison_sociale || "",
        libelles: {
          natureProjet: (nature) => tProjets(`natureProjet.${nature}`),
          typeProjet: (type) => libelleType(type),
          statutProjet: (statut) => tProjets(`statut.${statut}`),
          typeBordereau: (type) => tProjets(`tiroirCreation.typeBordereau.${type}`),
          statutActivite: (statut) => tProjets(`lotsActivites.statutActivite.${statut}`),
          fonctionAutreMembre: (fonction) =>
            tProjets(`encadrement.fonctionAutreMembre.${fonction}`),
        },
        maintenant,
        voitMontants,
      });
      const blob = await genererDocumentPdf(contenu);
      return { url: URL.createObjectURL(blob), nomFichier: contenu.nomFichier };
    },
  });

  // L'URL `blob:` retient le PDF en mémoire : on la libère quand l'aperçu change ou se ferme.
  const url = generation.data?.url;
  useEffect(() => {
    if (!url) return;
    return () => URL.revokeObjectURL(url);
  }, [url]);

  function generer() {
    if (projet && !generation.isPending) {
      generation.mutate(projet);
    }
  }

  function telecharger() {
    if (!generation.data) return;
    const lien = document.createElement("a");
    lien.href = generation.data.url;
    lien.download = generation.data.nomFichier;
    lien.click();
  }

  function imprimer(iframeCible?: HTMLIFrameElement | null) {
    if (!generation.data) return;
    const iframe = iframeCible ?? cadre.current;
    try {
      iframe?.contentWindow?.focus();
      iframe?.contentWindow?.print();
    } catch {
      window.open(generation.data.url, "_blank", "noopener");
    }
  }

  const ouverte = generation.isPending || generation.isError || generation.isSuccess;

  const indicateur = (
    <Sheet
      open={ouverte && !pdfPleinEcran}
      onOpenChange={(ouvert) =>
        !ouvert && !pdfPleinEcran && !generation.isPending && generation.reset()
      }
    >
      <SheetContent
        side="right"
        className={
          generation.isSuccess
            ? "flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl"
            : "flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-lg"
        }
      >
        <SheetHeader className="border-b border-border px-6 py-4">
          <SheetTitle>{t("generation.titre")}</SheetTitle>
          <SheetDescription>
            {generation.isPending
              ? t("generation.enCours")
              : generation.isSuccess
                ? t("generation.apercu")
                : t("generation.echec")}
          </SheetDescription>
        </SheetHeader>

        {generation.isSuccess ? (
          <>
            <div className="flex min-h-0 flex-1 flex-col p-6">
              <ApercuDocumentIntegre
                nom={t("generation.titreApercu")}
                nomFichier={generation.data.nomFichier}
                formatForce="pdf"
                url={generation.data.url}
                classeCorps="min-h-0 flex-1"
                className="min-h-0 flex-1"
                iframeRef={cadre}
                onTelecharger={telecharger}
                onImprimer={(iframe) => imprimer(iframe)}
                onPleinEcranChange={setPdfPleinEcran}
              />
            </div>
            <SheetFooter className="border-t border-border bg-neutral-50/70 px-6 py-4 sm:flex-row sm:justify-between">
              {projet && (
                <Button
                  type="button"
                  variant="outline"
                  asChild
                  onClick={() => generation.reset()}
                >
                  <Link href={`/projets/${projet.id}/fiche`}>
                    <Maximize2 aria-hidden="true" />
                    {t("generation.ouvrirPleinePage")}
                  </Link>
                </Button>
              )}
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => generation.reset()}>
                  {t("generation.fermer")}
                </Button>
                <Button type="button" variant="outline" onClick={telecharger}>
                  <Download aria-hidden="true" />
                  {t("generation.telecharger")}
                </Button>
                <Button type="button" onClick={() => imprimer()}>
                  <Printer aria-hidden="true" />
                  {t("generation.imprimer")}
                </Button>
              </div>
            </SheetFooter>
          </>
        ) : generation.isPending ? (
          <div className="flex flex-1 items-center justify-center p-6" role="status" aria-live="polite">
            <LoaderCircle className="size-8 animate-spin text-primary-600" aria-hidden="true" />
          </div>
        ) : (
          <>
            <div className="flex flex-1 flex-col p-6">
              <Alert variant="erreur">
                <CircleX />
                <AlertDescription>{t("generation.erreur")}</AlertDescription>
              </Alert>
            </div>
            <SheetFooter className="border-t border-border bg-neutral-50/70 px-6 py-4 sm:flex-row sm:justify-end">
              <Button type="button" variant="outline" onClick={() => generation.reset()}>
                {t("generation.fermer")}
              </Button>
              <Button type="button" onClick={generer}>
                {t("generation.reessayer")}
              </Button>
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  );

  return { generer, enCours: generation.isPending, indicateur };
}
