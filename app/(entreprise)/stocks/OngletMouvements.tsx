"use client";

import { useQuery } from "@tanstack/react-query";
import { History } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo } from "react";

import { Badge, EtatChargement, EtatErreur, EtatVide, TexteTronque } from "@/components/ui";
import { aideColonnes } from "@/components/ui/data-table";
import type { ExportTableau } from "@/components/ui/export-tableau";
import { TableauListe } from "@/components/ui/tableau-liste";
import { peutCode } from "@/features/habilitations/regles";
import { CLES_STOCKS, correspondRechercheStock, type MouvementStock } from "@/features/stocks";
import { lireJournalStock } from "@/features/stocks/adaptateur";
import { formaterDateHeure, formaterMontant, formaterQuantite } from "@/lib/format";

import { SEP } from "./composants";
import { useStock } from "./contexte";

const colonne = aideColonnes<MouvementStock>();

export function OngletMouvements({
  recherche = "",
  onReinitialiserRecherche,
}: {
  recherche?: string;
  onReinitialiserRecherche?: () => void;
}) {
  const t = useTranslations("stocks.mouvements");
  const tStock = useTranslations("stocks");
  const { donnees, voirMontants, libelleArticle, projets, droits } = useStock();
  const projetId = projets.length === 1 ? projets[0].id : undefined;
  const lectureDetaillee = peutCode(droits, "stock.lire");
  const journal = useQuery({
    queryKey: CLES_STOCKS.journal(projetId),
    queryFn: ({ signal }) => lireJournalStock(projetId, signal),
    enabled: lectureDetaillee,
  });
  const lignes = useMemo(() => {
    if (!lectureDetaillee) return donnees.mouvements;
    const visibles = new Set(projets.map((p) => p.id));
    return (journal.data ?? []).filter((m) => visibles.has(m.projetId));
  }, [lectureDetaillee, donnees.mouvements, journal.data, projets]);

  const mouvements = useMemo(
    () =>
      lignes.filter((m) =>
        correspondRechercheStock(
          recherche,
          m.reference,
          m.projetNom,
          libelleArticle(m.articleId),
          m.motif,
        ),
      ),
    [lignes, recherche, libelleArticle],
  );

  const colonnes = useMemo(
    () =>
      colonne.columns([
        colonne.accessor("horodatage", {
          id: "horodatage",
          header: t("colonnes.date"),
          meta: { largeur: "moyenne", classe: "tabular-nums whitespace-nowrap" },
          cell: ({ row }) => formaterDateHeure(row.original.horodatage),
        }),
        colonne.accessor("projetNom", {
          id: "chantier",
          header: t("colonnes.chantier"),
          meta: { largeur: "principale", tronquer: "colonne" },
        }),
        colonne.display({
          id: "article",
          header: t("colonnes.article"),
          meta: { largeur: "secondaire" },
          cell: ({ row }) => (
            <TexteTronque texte={libelleArticle(row.original.articleId)} variante="colonne" />
          ),
        }),
        colonne.display({
          id: "type",
          header: t("colonnes.type"),
          meta: { largeur: "moyenne" },
          cell: ({ row }) => (
            <Badge variante={row.original.type === "SORTIE" ? "avertissement" : "information"}>
              {[t(`types.${row.original.type}`), row.original.source].join(SEP)}
            </Badge>
          ),
        }),
        colonne.accessor("quantite", {
          id: "quantite",
          header: t("colonnes.quantite"),
          meta: { largeur: "nombre", classe: "tabular-nums whitespace-nowrap font-semibold" },
          cell: ({ row }) => formaterQuantite(row.original.quantite),
        }),
        colonne.accessor("reference", {
          id: "reference",
          header: t("colonnes.reference"),
          meta: { largeur: "moyenne", classe: "tabular-nums" },
        }),
        ...(voirMontants
          ? [
              colonne.display({
                id: "cout",
                header: t("colonnes.cout"),
                meta: { largeur: "montant", classe: "tabular-nums whitespace-nowrap" },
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

  if (lectureDetaillee && journal.isPending) return <EtatChargement />;
  if (lectureDetaillee && journal.isError) {
    return (
      <EtatErreur
        message={tStock("erreurChargement")}
        onReessayer={() => void journal.refetch()}
      />
    );
  }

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
          filtresActifs={recherche.trim() !== ""}
          onReinitialiser={onReinitialiserRecherche ?? (() => undefined)}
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
