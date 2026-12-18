"use client";

import {
  ArrowLeftRight,
  Boxes,
  CircleAlert,
  CircleCheck,
  PackageMinus,
  PackagePlus,
  SlidersHorizontal,
  TriangleAlert,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import {
  Badge,
  BoutonActionTableau,
  EtatVide,
  IconeStatutTableau,
  TexteTronque,
} from "@/components/ui";
import { Button } from "@/components/ui/button";
import { aideColonnes } from "@/components/ui/data-table";
import type { ExportTableau } from "@/components/ui/export-tableau";
import {
  BORD_DROIT_TABLEAU,
  RechercheTableau,
  TableauListe,
} from "@/components/ui/tableau-liste";
import { correspondRechercheStock, type SoldeChantier } from "@/features/stocks";
import { reglerSeuilChantier } from "@/features/stocks/adaptateur";
import { formaterMontant, formaterQuantite } from "@/lib/format";
import { cn } from "@/lib/utils";

import { ModaleSeuil, SEP } from "./composants";
import { useEcriture, useStock } from "./contexte";
import { OngletInventaires } from "./OngletInventaires";
import { TiroirMouvement } from "./TiroirMouvement";
import { TiroirStockInitial } from "./TiroirStockInitial";
import { TiroirTransfert } from "./TiroirTransfert";

const colonne = aideColonnes<SoldeChantier>();

export function OngletStockChantier({
  sousVueInitiale = "soldes",
}: {
  sousVueInitiale?: "soldes" | "inventaires";
}) {
  const t = useTranslations("stocks.stockChantier");
  const tDt = useTranslations("dataTable");
  const {
    donnees,
    gestes,
    gestesDe,
    voirMontants,
    article,
    libelleArticle,
  } = useStock();
  const ecrire = useEcriture();

  const [sousVue, setSousVue] = useState<"soldes" | "inventaires">(sousVueInitiale);
  const [recherche, setRecherche] = useState("");
  const [seuilCible, setSeuilCible] = useState<SoldeChantier | null>(null);
  const [tiroirInitial, setTiroirInitial] = useState(false);
  const [tiroirSortie, setTiroirSortie] = useState(false);
  const [tiroirTransfert, setTiroirTransfert] = useState(false);

  const soldesFiltres = useMemo(
    () =>
      donnees.soldes.filter((s) => {
        const art = article(s.articleId);
        return correspondRechercheStock(
          recherche,
          s.projetNom,
          art?.code,
          art?.designation,
        );
      }),
    [donnees.soldes, recherche, article],
  );

  const colonnes = useMemo(
    () =>
      colonne.columns([
        colonne.accessor("projetNom", {
          id: "chantier",
          header: t("colonnes.chantier"),
          meta: { largeur: "principale" },
          cell: ({ row }) => (
            <TexteTronque
              texte={row.original.projetNom}
              variante="colonne"
              className="font-medium text-neutral-900"
            />
          ),
        }),
        colonne.display({
          id: "article",
          header: t("colonnes.article"),
          meta: { largeur: "secondaire" },
          cell: ({ row }) => {
            const art = article(row.original.articleId);
            return (
              <div className="flex w-full min-w-0 flex-col items-start">
                <TexteTronque
                  texte={art?.designation ?? libelleArticle(row.original.articleId)}
                  variante="colonne"
                  className="font-semibold text-neutral-900"
                />
                {art && (
                  <TexteTronque
                    texte={[art.code, art.unite].join(SEP)}
                    variante="colonne"
                    className="text-xs text-neutral-500 tabular-nums"
                  />
                )}
              </div>
            );
          },
        }),
        colonne.accessor("quantite", {
          id: "quantite",
          header: t("colonnes.quantite"),
          meta: { largeur: "nombre", classe: "tabular-nums whitespace-nowrap font-semibold" },
          cell: ({ row }) => formaterQuantite(row.original.quantite),
        }),
        colonne.accessor("seuilMinimum", {
          id: "seuil",
          header: t("colonnes.seuil"),
          meta: { largeur: "nombre", classe: "tabular-nums whitespace-nowrap" },
          cell: ({ row }) => formaterQuantite(row.original.seuilMinimum),
        }),
        colonne.display({
          id: "etat",
          header: t("colonnes.etat"),
          meta: { largeur: "statut" },
          cell: ({ row }) => {
            const s = row.original;
            if (s.enRupture) {
              return (
                <IconeStatutTableau
                  icone={CircleAlert}
                  ton="erreur"
                  libelle={t("etat.rupture")}
                />
              );
            }
            if (s.enAlerte) {
              return (
                <IconeStatutTableau
                  icone={TriangleAlert}
                  ton="avertissement"
                  libelle={t("etat.alerte")}
                />
              );
            }
            return (
              <IconeStatutTableau
                icone={CircleCheck}
                ton="succes"
                libelle={t("etat.normal")}
              />
            );
          },
        }),
        ...(voirMontants
          ? [
              colonne.display({
                id: "valorisation",
                header: t("colonnes.valorisation"),
                meta: { largeur: "montant", classe: "tabular-nums whitespace-nowrap" },
                cell: ({ row }) =>
                  row.original.valorisationCentimes != null
                    ? formaterMontant(row.original.valorisationCentimes)
                    : "-",
              }),
            ]
          : []),
        colonne.display({
          id: "actions",
          header: t("colonnes.actions"),
          meta: { largeur: "actionsCompactes", classe: BORD_DROIT_TABLEAU },
          cell: ({ row }) => {
            const s = row.original;
            if (!gestesDe(s.projetId).reglerSeuil) return null;
            return (
              <BoutonActionTableau
                icone={<SlidersHorizontal />}
                libelle={t("reglerSeuil")}
                onClick={() => setSeuilCible(s)}
              />
            );
          },
        }),
      ]),
    [t, article, libelleArticle, voirMontants, gestesDe],
  );

  const exporter = useMemo<ExportTableau<SoldeChantier>>(
    () => ({
      nomFichier: t("export.nomFichier"),
      titre: t("titre"),
      colonnes: [
        { entete: t("colonnes.chantier"), valeur: (s) => s.projetNom },
        { entete: t("colonnes.article"), valeur: (s) => libelleArticle(s.articleId) },
        { entete: t("colonnes.quantite"), valeur: (s) => s.quantite },
        { entete: t("colonnes.seuil"), valeur: (s) => s.seuilMinimum },
        ...(voirMontants
          ? [
              {
                entete: t("colonnes.valorisation"),
                valeur: (s: SoldeChantier) =>
                  s.valorisationCentimes != null ? Math.round(s.valorisationCentimes / 100) : "",
              },
            ]
          : []),
      ],
    }),
    [t, libelleArticle, voirMontants],
  );

  const artSeuil = seuilCible ? article(seuilCible.articleId) : undefined;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label={t("sousVuesAria")}
          className="inline-flex rounded-cadre border border-neutral-200 bg-neutral-100 p-1"
        >
          {(["soldes", "inventaires"] as const).map((cle) => (
            <button
              key={cle}
              type="button"
              role="tab"
              aria-selected={sousVue === cle}
              onClick={() => setSousVue(cle)}
              className={cn(
                "min-h-[44px] cursor-pointer rounded-md border-0 px-4 py-1.5 text-sm font-medium transition-colors",
                sousVue === cle
                  ? "bg-card text-neutral-900 shadow-xs"
                  : "bg-transparent text-neutral-600 hover:text-neutral-900",
              )}
            >
              {t(`sousVues.${cle}`)}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          {gestes.saisirStockInitial && (
            <Button type="button" size="sm" variant="outline" onClick={() => setTiroirInitial(true)}>
              <PackagePlus aria-hidden="true" />
              <span>{t("actions.stockInitial")}</span>
            </Button>
          )}
          {gestes.mouvementManuel && (
            <Button type="button" size="sm" variant="outline" onClick={() => setTiroirSortie(true)}>
              <PackageMinus aria-hidden="true" />
              <span>{t("actions.sortieManuelle")}</span>
            </Button>
          )}
          {gestes.transfertInterChantiers && (
            <Button type="button" size="sm" onClick={() => setTiroirTransfert(true)}>
              <ArrowLeftRight aria-hidden="true" />
              <span>{t("actions.transferer")}</span>
            </Button>
          )}
        </div>
      </div>

      {sousVue === "inventaires" ? (
        <OngletInventaires />
      ) : soldesFiltres.length === 0 && !recherche ? (
        <EtatVide
          titre={t("vide.titre")}
          description={t("vide.description")}
          icone={<Boxes className="size-8 text-neutral-400" aria-hidden="true" />}
        />
      ) : (
        <>
          <div className="hidden md:block">
            <TableauListe
              colonnes={colonnes}
              donnees={soldesFiltres}
              cleLigne={(s) => `${s.projetId}-${s.articleId}`}
              messageVide={t("vide.filtre")}
              exporter={exporter}
              filtresActifs={recherche.trim() !== ""}
              onReinitialiser={() => setRecherche("")}
              cleCriteres={recherche}
              outils={
                <RechercheTableau
                  valeur={recherche}
                  onChangement={setRecherche}
                  libelle={t("rechercheLabel")}
                  placeholder={t("recherchePlaceholder")}
                />
              }
            />
          </div>

          <div className="flex flex-col gap-3 md:hidden">
            <div className="flex flex-wrap items-center gap-2">
              <RechercheTableau
                valeur={recherche}
                onChangement={setRecherche}
                libelle={t("rechercheLabel")}
                placeholder={t("recherchePlaceholder")}
              />
              {recherche.trim() !== "" && (
                <Button type="button" variant="ghost" size="sm" onClick={() => setRecherche("")}>
                  {tDt("reinitialiserFiltres")}
                </Button>
              )}
            </div>
            {soldesFiltres.map((s) => {
              const art = article(s.articleId);
              return (
                <div
                  key={`${s.projetId}-${s.articleId}`}
                  className="flex flex-col gap-2 rounded-cadre border border-neutral-200 bg-card p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-neutral-900">
                        {art?.designation ?? libelleArticle(s.articleId)}
                      </p>
                      <p className="text-xs text-neutral-500">
                        {[s.projetNom, art?.code ?? ""].filter(Boolean).join(SEP)}
                      </p>
                    </div>
                    <Badge
                      variante={
                        s.enRupture ? "erreur" : s.enAlerte ? "avertissement" : "succes"
                      }
                    >
                      {s.enRupture
                        ? t("etat.rupture")
                        : s.enAlerte
                          ? t("etat.alerte")
                          : t("etat.normal")}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between text-xs text-neutral-600 tabular-nums">
                    <span>
                      {t("mobileQuantite", {
                        qte: formaterQuantite(s.quantite),
                        unite: art?.unite ?? "",
                        seuil: formaterQuantite(s.seuilMinimum),
                      })}
                    </span>
                    {voirMontants && s.valorisationCentimes != null && (
                      <span className="font-semibold text-neutral-900">
                        {formaterMontant(s.valorisationCentimes)}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {seuilCible && (
        <ModaleSeuil
          ouverte
          designation={artSeuil?.designation ?? libelleArticle(seuilCible.articleId)}
          unite={artSeuil?.unite ?? ""}
          seuilActuel={seuilCible.seuilMinimum}
          onFermer={() => setSeuilCible(null)}
          onValider={async (val) => {
            await ecrire(
              () => reglerSeuilChantier(seuilCible.projetId, seuilCible.articleId, val),
              t("succesSeuil"),
            );
          }}
        />
      )}

      {tiroirInitial && (
        <TiroirStockInitial ouverte onFermer={() => setTiroirInitial(false)} />
      )}
      {tiroirSortie && <TiroirMouvement ouverte onFermer={() => setTiroirSortie(false)} />}
      {tiroirTransfert && <TiroirTransfert ouverte onFermer={() => setTiroirTransfert(false)} />}
    </div>
  );
}
