"use client";

import { useQuery } from "@tanstack/react-query";
import { CircleAlert, CircleCheck, CircleX, Clock, Eye, FileDown, FilePen, LoaderCircle } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";

import { EnTetePage } from "@/components/layout/EnTetePage";
import {
  VisionneuseDocumentModal,
  type CibleApercuDocument,
} from "@/components/metier/ApercuDocument";
import {
  BoutonActionTableau,
  EtatChargement,
  EtatErreur,
  EtatVide,
  IconeStatutTableau,
  TexteTronque,
} from "@/components/ui";
import type { VarianteBadge } from "@/components/ui";
import { Card } from "@/components/ui/card";
import { aideColonnes, DataTable } from "@/components/ui/data-table";
import { MenuExport } from "@/components/ui/export-tableau";
import type { ExportTableau } from "@/components/ui/export-tableau";
import {
  chargerFacturePdfBlob,
  listerFactures,
  telechargerFacturePdf,
  type FactureAbonnement,
  type StatutFacture,
} from "@/features/abonnement/api";
import { ErreurApi } from "@/lib/api";
import { ABSENT, formaterDate, formaterMontant } from "@/lib/format";
import { MIME_PDF } from "@/lib/format/apercuDocument";

const CLE_FACTURES = ["abonnement", "factures"] as const;

const TON_STATUT: Record<string, VarianteBadge> = {
  PAYEE: "succes",
  IMPAYEE: "avertissement",
  EMISE: "information",
  ANNULEE: "neutre",
  BROUILLON: "neutre",
};

const ICONE_STATUT: Record<string, LucideIcon> = {
  PAYEE: CircleCheck,
  IMPAYEE: CircleAlert,
  EMISE: Clock,
  ANNULEE: CircleX,
  BROUILLON: FilePen,
};

function varianteStatut(statut: StatutFacture): VarianteBadge {
  return TON_STATUT[statut] ?? "neutre";
}

const colonne = aideColonnes<FactureAbonnement>();

export function HistoriquePaiements({ integre = false }: { integre?: boolean } = {}) {
  const t = useTranslations("abonnement.historique");
  const tApercu = useTranslations("uiGenerique.apercuDocument");
  const [pdfEnCours, setPdfEnCours] = useState<string | null>(null);
  const [apercuFacture, setApercuFacture] = useState<CibleApercuDocument | null>(null);

  const requete = useQuery({
    queryKey: CLE_FACTURES,
    queryFn: () => listerFactures(),
  });

  const lignes = useMemo(() => requete.data ?? [], [requete.data]);

  const telechargerPdf = useCallback(
    async (facture: FactureAbonnement) => {
      if (pdfEnCours) return;
      setPdfEnCours(facture.id);
      try {
        await telechargerFacturePdf(facture.id, facture.numero);
      } catch (cause) {
        const erreur = cause as ErreurApi;
        toast.error(erreur.message || t("erreurTelechargement"));
      } finally {
        setPdfEnCours(null);
      }
    },
    [pdfEnCours, t],
  );

  const colonnes = useMemo(
    () =>
      colonne.columns([
        colonne.accessor("date_emission", {
          header: t("colonneDate"),
          meta: { largeur: "date", classe: "text-neutral-600 tabular-nums" },
          cell: ({ getValue }) => formaterDate(getValue()),
        }),
        colonne.accessor("numero", {
          header: t("colonneFacture"),
          meta: { largeur: "moyenne", classe: "font-mono text-xs text-neutral-800 font-medium" },
        }),
        colonne.display({
          id: "plan",
          header: t("colonnePlan"),
          meta: { largeur: "secondaire", classe: "text-neutral-700" },
          cell: ({ row }) => (
            <TexteTronque
              texte={row.original.contexte_facturation?.prestation?.designation ?? ABSENT}
              variante="colonne"
            />
          ),
        }),
        colonne.display({
          id: "reference",
          header: t("colonneReference"),
          meta: { largeur: "moyenne", classe: "font-mono text-xs text-neutral-600" },
          cell: ({ row }) => (
            <TexteTronque
              texte={row.original.paiements?.[0]?.reference_transaction ?? ABSENT}
              variante="colonne"
            />
          ),
        }),
        colonne.accessor("statut", {
          header: t("colonneStatut"),
          meta: { largeur: "statut" },
          cell: ({ row, getValue }) => (
            <IconeStatutTableau
              icone={ICONE_STATUT[getValue()] ?? Clock}
              ton={varianteStatut(getValue())}
              libelle={row.original.statut_affichage || getValue()}
            />
          ),
        }),
        colonne.accessor("montant_ttc", {
          id: "montant",
          header: t("colonneMontant"),
          meta: { largeur: "montant", classe: "text-right tabular-nums font-medium text-neutral-900" },
          cell: ({ getValue }) => formaterMontant(getValue()),
        }),
        colonne.display({
          id: "actions",
          header: t("colonnePdf"),
          meta: { largeur: "actions", classe: "pr-4 text-right sm:pr-6" },
          cell: ({ row }) => {
            const facture = row.original;
            const enCours = pdfEnCours === facture.id;
            return (
              <span className="inline-flex items-center justify-end gap-1">
                <BoutonActionTableau
                  icone={<Eye />}
                  libelle={tApercu("apercu")}
                  onClick={() =>
                    setApercuFacture({
                      id: `facture:${facture.id}`,
                      nom: facture.numero,
                      nomFichier: `${facture.numero || "facture"}.pdf`,
                      mimeType: MIME_PDF,
                      chargerApercu: (signal) => chargerFacturePdfBlob(facture.id, signal),
                      onTelecharger: () => void telechargerPdf(facture),
                      autoriserImpression: true,
                    })
                  }
                />
                <BoutonActionTableau
                  icone={
                    enCours ? (
                      <LoaderCircle className="animate-spin" />
                    ) : (
                      <FileDown />
                    )
                  }
                  libelle={t("telechargerFacture")}
                  disabled={pdfEnCours !== null}
                  onClick={() => void telechargerPdf(facture)}
                />
              </span>
            );
          },
        }),
      ]),
    [t, tApercu, pdfEnCours, telechargerPdf],
  );

  const exporter = useMemo<ExportTableau<FactureAbonnement>>(
    () => ({
      titre: t("titre"),
      nomFichier: t("exportNomFichier"),
      colonnes: [
        { entete: t("colonneDate"), valeur: (ligne) => formaterDate(ligne.date_emission) },
        { entete: t("colonneFacture"), valeur: (ligne) => ligne.numero },
        {
          entete: t("colonnePlan"),
          valeur: (ligne) => ligne.contexte_facturation?.prestation?.designation ?? "",
        },
        {
          entete: t("colonneReference"),
          valeur: (ligne) => ligne.paiements?.[0]?.reference_transaction ?? "",
        },
        {
          entete: t("colonneStatut"),
          valeur: (ligne) => ligne.statut_affichage || ligne.statut,
        },
        {
          entete: t("exportMontant"),
          valeur: (ligne) => Math.round(ligne.montant_ttc / 100),
        },
      ],
    }),
    [t],
  );

  return (
    <div className="flex flex-col gap-5">
      {!integre ? (
        <EnTetePage
          titre={t("titre")}
          description={t("sousTitre")}
          actions={requete.isSuccess && <MenuExport exporter={exporter} lignes={lignes} />}
        />
      ) : (
        requete.isSuccess && (
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm text-neutral-600">{t("sousTitre")}</p>
            <MenuExport exporter={exporter} lignes={lignes} />
          </div>
        )
      )}

      {requete.isPending && <EtatChargement />}

      {requete.isError && (
        <EtatErreur
          message={(requete.error as ErreurApi)?.message}
          onReessayer={() => void requete.refetch()}
        />
      )}

      {requete.isSuccess &&
        (lignes.length === 0 ? (
          <EtatVide titre={t("aucun")} />
        ) : (
          <Card className="gap-0 overflow-hidden p-0">
            <DataTable
              colonnes={colonnes}
              donnees={lignes}
              cleLigne={(ligne) => ligne.id}
              messageVide={t("aucun")}
              className="[&_td]:py-3 [&_th:first-child]:pl-4 [&_td:first-child]:pl-4 sm:[&_th:first-child]:pl-6 sm:[&_td:first-child]:pl-6"
            />
          </Card>
        ))}

      <VisionneuseDocumentModal
        cible={apercuFacture}
        onFermer={() => setApercuFacture(null)}
      />
    </div>
  );
}
