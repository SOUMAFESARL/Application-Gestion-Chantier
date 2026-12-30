"use client";

import { Eye } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import { Badge, BoutonActionTableau, TexteTronque } from "@/components/ui";
import { aideColonnes } from "@/components/ui/data-table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { ExportTableau } from "@/components/ui/export-tableau";
import {
  BORD_DROIT_TABLEAU,
  FiltreTableau,
  RechercheTableau,
  TableauListe,
} from "@/components/ui/tableau-liste";
import {
  aUnDocument,
  codesLots,
  criteresActifs,
  CRITERES_JOURNAL_INITIAUX,
  CRITERES_JOURNAL_TOUT_AFFICHER,
  filtrerEntrees,
  libellePosteJournal,
  tauxPresence,
} from "@/features/chantier";
import type {
  CriteresJournal,
  EntreeJournal,
  FenetreHistorique,
  Journal,
  SituationRapport,
} from "@/features/chantier";
import { ABSENT, formaterDate, formaterJourMoisNumerique } from "@/lib/format";
import { cn } from "@/lib/utils";

import { BoutonTelechargerRapport, IconeSituation } from "./composants";

const colonne = aideColonnes<EntreeJournal>();

const SITUATIONS: SituationRapport[] = ["NON_SOUMIS", "SOUMIS", "VALIDE", "APPROUVE", "REJETE"];
const FENETRES: FenetreHistorique[] = ["SEMAINE", "MOIS", "TOUT"];

export function HistoriqueRapports({ journal }: { journal: Journal }) {
  const t = useTranslations("journal.historique");
  const tSituation = useTranslations("journal.situation");
  const [criteres, setCriteres] = useState<CriteresJournal>(CRITERES_JOURNAL_INITIAUX);

  const lignes = useMemo(
    () => filtrerEntrees(journal.entrees, criteres, journal.aujourdhui),
    [journal, criteres],
  );

  const chantiers = useMemo(() => {
    const connus = new Map<string, string>();
    for (const entree of journal.entrees) {
      connus.set(entree.chantier.projetId, entree.chantier.projetNom);
    }
    return [...connus.entries()]
      .map(([valeur, libelle]) => ({ valeur, libelle }))
      .sort((a, b) => a.libelle.localeCompare(b.libelle));
  }, [journal]);

  const exporter = useMemo<ExportTableau<EntreeJournal>>(
    () => ({
      titre: t("export.titre"),
      nomFichier: t("export.nomFichier"),
      colonnes: [
        { entete: t("export.date"), valeur: (entree) => entree.date },
        { entete: t("export.reference"), valeur: (entree) => entree.reference },
        { entete: t("export.chantier"), valeur: (entree) => entree.chantier.projetNom },
        { entete: t("export.lots"), valeur: (entree) => codesLots(entree.lots) },
        { entete: t("export.redacteur"), valeur: (entree) => entree.chantier.redacteur },
        { entete: t("export.presents"), valeur: (entree) => entree.effectifPresent },
        { entete: t("export.prevus"), valeur: (entree) => entree.effectifPrevu },
        { entete: t("export.avancement"), valeur: (entree) => entree.avancement },
        { entete: t("export.theorique"), valeur: (entree) => entree.avancementTheorique },
        { entete: t("export.incidents"), valeur: (entree) => entree.incidents },
        { entete: t("export.blocages"), valeur: (entree) => entree.blocages },
        { entete: t("export.statut"), valeur: (entree) => tSituation(entree.situation) },
        { entete: t("export.soumisLe"), valeur: (entree) => entree.soumisLe },
      ],
    }),
    [t, tSituation],
  );

  const colonnes = useMemo(
    () =>
      colonne.columns([
        colonne.accessor("date", {
          header: t("colonnes.date"),
          meta: { largeur: "date" },
          cell: ({ getValue }) => (
            <Tooltip>
              <TooltipTrigger asChild>
                <span tabIndex={0} className="cursor-help tabular-nums">
                  {formaterJourMoisNumerique(getValue())}
                </span>
              </TooltipTrigger>
              <TooltipContent className="tabular-nums">{formaterDate(getValue())}</TooltipContent>
            </Tooltip>
          ),
        }),
        colonne.display({
          id: "chantier",
          header: t("colonnes.chantier"),
          meta: { largeur: "principale" },
          cell: ({ row }) => (
            <span className="flex w-full min-w-0 flex-col items-start">
              <TexteTronque
                texte={row.original.chantier.projetNom}
                variante="colonne"
                className="font-medium text-neutral-900"
              />
              {row.original.lots.length > 0 && (
                <TexteTronque
                  texte={codesLots(row.original.lots)}
                  variante="colonne"
                  className="text-xs text-neutral-600"
                />
              )}
              {row.original.poste && row.original.poste !== "JOURNEE" && (
                <Badge variante="information">
                  {libellePosteJournal(
                    row.original.poste,
                    row.original.posteLibelle,
                    (famille) => t(`postes.${famille}`),
                  )}
                </Badge>
              )}
            </span>
          ),
        }),
        colonne.display({
          id: "redacteur",
          header: t("colonnes.redacteur"),
          meta: { largeur: "secondaire", classe: "text-neutral-700" },
          cell: ({ row }) => (
            <TexteTronque texte={row.original.chantier.redacteur} variante="colonne" />
          ),
        }),
        colonne.display({
          id: "effectifs",
          header: t("colonnes.effectifs"),
          meta: { largeur: "statut" },
          cell: ({ row }) => {
            const { effectifPresent, effectifPrevu } = row.original;
            if (effectifPresent === null) return ABSENT;
            return (
              <TexteTronque
                texte={t("effectifs", {
                  presents: effectifPresent,
                  prevus: effectifPrevu ?? 0,
                  taux: tauxPresence(effectifPresent, effectifPrevu) ?? 0,
                })}
                variante="colonne"
                className="tabular-nums"
              />
            );
          },
        }),
        colonne.accessor("avancement", {
          header: t("colonnes.avancement"),
          meta: { largeur: "nombre" },
          cell: ({ getValue }) =>
            getValue() === null ? (
              ABSENT
            ) : (
              <span className="tabular-nums">{t("pourcent", { valeur: getValue() ?? 0 })}</span>
            ),
        }),
        colonne.accessor("incidents", {
          header: t("colonnes.incidents"),
          meta: { largeur: "nombre" },
          cell: ({ getValue }) => (
            <span
              className={cn(
                "tabular-nums",
                (getValue() ?? 0) > 0 && "font-semibold text-avertissement",
              )}
            >
              {getValue() ?? ABSENT}
            </span>
          ),
        }),
        colonne.accessor("blocages", {
          header: t("colonnes.blocages"),
          meta: { largeur: "nombre" },
          cell: ({ getValue }) => (
            <span
              className={cn("tabular-nums", (getValue() ?? 0) > 0 && "font-semibold text-erreur")}
            >
              {getValue() ?? ABSENT}
            </span>
          ),
        }),
        colonne.accessor("situation", {
          header: t("colonnes.statut"),
          meta: { largeur: "icone", tronquer: false },
          cell: ({ getValue }) => <IconeSituation situation={getValue()} />,
        }),
        colonne.display({
          id: "actions",
          header: t("colonnes.actions"),
          meta: { largeur: "actionsCompactes", classe: BORD_DROIT_TABLEAU },
          cell: ({ row }) =>
            aUnDocument(row.original) ? (
              <div className="flex items-center justify-end gap-1">
                <BoutonTelechargerRapport id={row.original.id} reference={row.original.reference} />
                <BoutonActionTableau
                  href={`/rapports/${row.original.id}`}
                  icone={<Eye />}
                  libelle={t("voir", { reference: row.original.reference ?? "" })}
                />
              </div>
            ) : null,
        }),
      ]),
    [t],
  );

  const actifs = criteresActifs(criteres);

  return (
    <TableauListe
      colonnes={colonnes}
      donnees={lignes}
      cleLigne={(entree) => entree.id}
      messageVide={actifs ? t("aucunResultat") : t("aucuneLigne")}
      filtresActifs={actifs}
      onReinitialiser={() => setCriteres(CRITERES_JOURNAL_TOUT_AFFICHER)}
      cleCriteres={`${criteres.recherche}|${criteres.projetId}|${criteres.situation}|${criteres.fenetre}`}
      exporter={exporter}
      outils={
        <>
          <RechercheTableau
            valeur={criteres.recherche}
            onChangement={(recherche) => setCriteres({ ...criteres, recherche })}
            libelle={t("recherche")}
            placeholder={t("recherchePlaceholder")}
          />
          <FiltreTableau
            valeur={criteres.projetId}
            onChangement={(projetId) => setCriteres({ ...criteres, projetId })}
            libelle={t("filtreChantier")}
            libelleTous={t("filtreChantierTous")}
            options={chantiers}
          />
          <FiltreTableau
            valeur={criteres.situation}
            onChangement={(situation) => setCriteres({ ...criteres, situation })}
            libelle={t("filtreStatut")}
            libelleTous={t("filtreStatutTous")}
            options={SITUATIONS.map((situation) => ({
              valeur: situation,
              libelle: tSituation(situation),
            }))}
          />
          <FiltreTableau
            valeur={criteres.fenetre === "TOUT" ? "" : criteres.fenetre}
            onChangement={(fenetre) => setCriteres({ ...criteres, fenetre: fenetre || "TOUT" })}
            libelle={t("filtrePeriode")}
            libelleTous={t("fenetre.TOUT")}
            options={FENETRES.filter((fenetre) => fenetre !== "TOUT").map((fenetre) => ({
              valeur: fenetre,
              libelle: t(`fenetre.${fenetre}`),
            }))}
          />
        </>
      }
    />
  );
}
