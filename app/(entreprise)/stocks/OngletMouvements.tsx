"use client";

import { History } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo } from "react";

import { Badge, EtatVide, TexteTronque } from "@/components/ui";
import { aideColonnes } from "@/components/ui/data-table";
import type { ExportTableau } from "@/components/ui/export-tableau";
import { TableauListe } from "@/components/ui/tableau-liste";
import { correspondRechercheStock, type MouvementStock } from "@/features/stocks";
import { formaterDateHeure, formaterMontant, formaterQuantite } from "@/lib/format";

import { SEP } from "./composants";
import { useStock } from "./contexte";

const colonne = aideColonnes<MouvementStock>();

export function OngletMouvements({ recherche = "" }: { recherche?: string }) {
  const t = useTranslations("stocks.mouvements");
  const { donnees, voirMontants, libelleArticle } = useStock();

  const mouvements = useMemo(
    () =>
      donnees.mouvements.filter((m) =>
        correspondRechercheStock(
          recherche,
          m.reference,
          m.projetNom,
          libelleArticle(m.articleId),
          m.motif,
        ),
      ),
    [donnees.mouvements, recherche, libelleArticle],
  );

  const colonnes = useMemo(
    () =>
      colonne.columns([
        colonne.accessor("horodatage", {
          id: "horodatage",
          header: t("colonnes.date"),
          meta: { classe: "tabular-nums whitespace-nowrap" },
          cell: ({ row }) => formaterDateHeure(row.original.horodatage),
        }),
        colonne.accessor("projetNom", {
          id: "chantier",
          header: t("colonnes.chantier"),
          meta: { tronquer: true },
        }),
        colonne.display({
          id: "article",
          header: t("colonnes.article"),
          cell: ({ row }) => (
            <TexteTronque texte={libelleArticle(row.original.articleId)} variante="secondaire" />
          ),
        }),
        colonne.display({
          id: "type",
          header: t("colonnes.type"),
          cell: ({ row }) => (
            <Badge variante={row.original.type === "SORTIE" ? "avertissement" : "information"}>
              {[t(`types.${row.original.type}`), row.original.source].join(SEP)}
            </Badge>
          ),
        }),
        colonne.accessor("quantite", {
          id: "quantite",
          header: t("colonnes.quantite"),
          meta: { classe: "tabular-nums whitespace-nowrap font-semibold" },
          cell: ({ row }) => formaterQuantite(row.original.quantite),
        }),
        colonne.accessor("reference", {
          id: "reference",
          header: t("colonnes.reference"),
          meta: { classe: "tabular-nums" },
        }),
        ...(voirMontants
          ? [
              colonne.display({
                id: "cout",
                header: t("colonnes.cout"),
                meta: { classe: "tabular-nums whitespace-nowrap" },
                cell: ({ row }) =>
                  row.original.coutUnitaireCentimes != null
                    ? formaterMontant(row.original.coutUnitaireCentimes)
                    : "-",
              }),
            ]
          : []),
      ]),
    [t, libelleArticle, voirMontants],
  );

  const exporter = useMemo<ExportTableau<MouvementStock>>(
    () => ({
      nomFichier: t("export.nomFichier"),
      titre: t("titre"),
      colonnes: [
        { entete: t("colonnes.date"), valeur: (m) => formaterDateHeure(m.horodatage) },
        { entete: t("colonnes.chantier"), valeur: (m) => m.projetNom },
        { entete: t("colonnes.article"), valeur: (m) => libelleArticle(m.articleId) },
        { entete: t("colonnes.type"), valeur: (m) => `${m.type} (${m.source})` },
        { entete: t("colonnes.quantite"), valeur: (m) => m.quantite },
        { entete: t("colonnes.reference"), valeur: (m) => m.reference },
      ],
    }),
    [t, libelleArticle],
  );

  if (mouvements.length === 0) {
    return (
      <EtatVide
        titre={t("vide.titre")}
        description={t("vide.description")}
        icone={<History className="size-8 text-neutral-400" aria-hidden="true" />}
      />
    );
  }

  return (
    <>
      <div className="hidden md:block">
        <TableauListe
          colonnes={colonnes}
          donnees={mouvements}
          cleLigne={(m) => m.id}
          messageVide={t("vide.titre")}
          exporter={exporter}
          filtresActifs={false}
          onReinitialiser={() => undefined}
          cleCriteres={recherche}
        />
      </div>

      <div className="flex flex-col gap-3 md:hidden">
        {mouvements.map((m) => (
          <div
            key={m.id}
            className="flex flex-col gap-1.5 rounded-cadre border border-neutral-200 bg-card p-4"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-sm font-semibold text-neutral-900">
                {libelleArticle(m.articleId)}
              </span>
              <Badge variante={m.type === "SORTIE" ? "avertissement" : "information"}>
                {formaterQuantite(m.quantite)}
              </Badge>
            </div>
            <p className="text-xs text-neutral-500 tabular-nums">
              {[m.projetNom, m.reference, formaterDateHeure(m.horodatage)].join(SEP)}
            </p>
            {m.motif && <p className="text-xs text-neutral-700">{m.motif}</p>}
          </div>
        ))}
      </div>
    </>
  );
}
