"use client";

import { Eye, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import { Badge, EtatVide, TexteTronque } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { aideColonnes } from "@/components/ui/data-table";
import type { ExportTableau } from "@/components/ui/export-tableau";
import {
  BORD_DROIT_TABLEAU,
  FiltreTableau,
  RechercheTableau,
  TableauListe,
} from "@/components/ui/tableau-liste";
import {
  CRITERES_VALIDATION_INITIAUX,
  codesLots,
  criteresValidationActifs,
  filtrerCircuitValidation,
  lignesCircuitValidation,
} from "@/features/chantier";
import type {
  CriteresValidation,
  FiltreCircuitValidation,
  Journal,
  LigneCircuitValidation,
} from "@/features/chantier";
import { formaterDate, formaterJourMoisNumerique } from "@/lib/format";

import { BadgeSituation, BoutonRelance, BoutonTelechargerRapport, CircuitCompact } from "./composants";

const colonne = aideColonnes<LigneCircuitValidation>();

const FILTRES_ETAT: Exclude<FiltreCircuitValidation, "TOUS">[] = [
  "EN_ATTENTE",
  "HORS_DELAI",
  "REJETE",
];

export function FileValidation({ journal, maintenant }: { journal: Journal; maintenant: Date }) {
  const t = useTranslations("journal.validations");
  const tHist = useTranslations("journal.historique");
  const tSituation = useTranslations("journal.situation");
  const tCircuit = useTranslations("journal.circuit");

  const [criteres, setCriteres] = useState<CriteresValidation>(CRITERES_VALIDATION_INITIAUX);

  const toutesLignes = useMemo(
    () => lignesCircuitValidation(journal.entrees, maintenant),
    [journal.entrees, maintenant],
  );

  const lignes = useMemo(
    () => filtrerCircuitValidation(toutesLignes, criteres),
    [toutesLignes, criteres],
  );

  const chantiers = useMemo(() => {
    const connus = new Map<string, string>();
    for (const { entree } of toutesLignes) {
      connus.set(entree.chantier.projetId, entree.chantier.projetNom);
    }
    return [...connus.entries()]
      .map(([valeur, libelle]) => ({ valeur, libelle }))
      .sort((a, b) => a.libelle.localeCompare(b.libelle));
  }, [toutesLignes]);

  const enAttente = useMemo(
    () => toutesLignes.filter((ligne) => ligne.etape !== null),
    [toutesLignes],
  );
  const enAttenteValidation = enAttente.filter((ligne) => ligne.etape?.role === "VALIDATION").length;
  const horsDelaiCount = enAttente.filter((ligne) => ligne.horsDelai).length;

  const exporter = useMemo<ExportTableau<LigneCircuitValidation>>(
    () => ({
      titre: t("export.titre"),
      nomFichier: t("export.nomFichier"),
      colonnes: [
        { entete: tHist("export.date"), valeur: ({ entree }) => entree.date },
        { entete: tHist("export.reference"), valeur: ({ entree }) => entree.reference },
        { entete: tHist("export.chantier"), valeur: ({ entree }) => entree.chantier.projetNom },
        { entete: tHist("export.lots"), valeur: ({ entree }) => codesLots(entree.lots) },
        { entete: tHist("export.redacteur"), valeur: ({ entree }) => entree.chantier.redacteur },
        { entete: tHist("export.statut"), valeur: ({ entree }) => tSituation(entree.situation) },
        {
          entete: t("export.etatDelai"),
          valeur: (ligne) =>
            ligne.horsDelai ? t("horsDelai") : ligne.etape ? t("export.aTemps") : "",
        },
        {
          entete: t("export.motifRejet"),
          valeur: (ligne) => ligne.motifRejet ?? "",
        },
      ],
    }),
    [t, tHist, tSituation],
  );

  const colonnes = useMemo(
    () =>
      colonne.columns([
        colonne.display({
          id: "date",
          header: t("colonnes.date"),
          cell: ({ row }) => (
            <span className="tabular-nums" title={formaterDate(row.original.entree.date)}>
              {formaterJourMoisNumerique(row.original.entree.date)}
            </span>
          ),
        }),
        colonne.display({
          id: "chantier",
          header: t("colonnes.chantier"),
          cell: ({ row }) => {
            const { entree, motifRejet, signataireRejet } = row.original;
            return (
              <span className="flex flex-col items-start">
                <TexteTronque
                  texte={entree.chantier.projetNom}
                  className="font-medium text-neutral-900"
                />
                {entree.lots.length > 0 && (
                  <TexteTronque
                    texte={codesLots(entree.lots)}
                    className="text-xs text-neutral-600"
                  />
                )}
                {motifRejet && (
                  <TexteTronque
                    texte={t("motif", { nom: signataireRejet ?? "", motif: motifRejet })}
                    className="mt-0.5 text-xs text-erreur"
                  />
                )}
              </span>
            );
          },
        }),
        colonne.display({
          id: "redacteur",
          header: t("colonnes.redacteur"),
          meta: { classe: "text-neutral-700" },
          cell: ({ row }) => (
            <TexteTronque texte={row.original.entree.chantier.redacteur} variante="secondaire" />
          ),
        }),
        colonne.display({
          id: "statut",
          header: t("colonnes.statut"),
          cell: ({ row }) => (
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <BadgeSituation situation={row.original.entree.situation} />
              {row.original.horsDelai && <Badge variante="erreur">{t("horsDelai")}</Badge>}
            </div>
          ),
        }),
        colonne.display({
          id: "circuit",
          header: t("colonnes.circuit"),
          cell: ({ row }) => (
            <CircuitCompact
              circuit={row.original.entree.circuit}
              aujourdhui={journal.aujourdhui}
            />
          ),
        }),
        colonne.display({
          id: "actions",
          header: t("colonnes.actions"),
          meta: { classe: BORD_DROIT_TABLEAU },
          cell: ({ row }) => {
            const { entree, etape } = row.original;
            return (
              <div className="flex items-center justify-end gap-1">
                {etape && (
                  <BoutonRelance
                    entree={entree}
                    libelle={t("relancer", { role: tCircuit(`court.${etape.role}`) })}
                    aujourdhui={journal.aujourdhui}
                  />
                )}
                <BoutonTelechargerRapport id={entree.id} reference={entree.reference} />
                <Button variant="ghost" size="icon-sm" asChild>
                  <Link
                    href={`/rapports/${entree.id}`}
                    aria-label={tHist("voir", { reference: entree.reference ?? "" })}
                    title={tHist("voir", { reference: entree.reference ?? "" })}
                  >
                    <Eye />
                  </Link>
                </Button>
              </div>
            );
          },
        }),
      ]),
    [t, tHist, tCircuit, journal.aujourdhui],
  );

  if (toutesLignes.length === 0) {
    return (
      <EtatVide
        icone={<ShieldCheck className="size-8" aria-hidden="true" />}
        titre={t("videTitre")}
        description={t("videDescription")}
      />
    );
  }

  const actifs = criteresValidationActifs(criteres);

  return (
    <div className="flex flex-col gap-4">
      <p className="m-0 text-sm text-neutral-600">
        {t("resume", {
          total: enAttente.length,
          validation: enAttenteValidation,
          approbation: enAttente.length - enAttenteValidation,
          horsDelai: horsDelaiCount,
        })}
      </p>

      <TableauListe
        colonnes={colonnes}
        donnees={lignes}
        cleLigne={(ligne) => ligne.entree.id}
        messageVide={actifs ? t("aucunResultat") : t("aucuneLigne")}
        filtresActifs={actifs}
        onReinitialiser={() => setCriteres(CRITERES_VALIDATION_INITIAUX)}
        cleCriteres={`${criteres.recherche}|${criteres.projetId}|${criteres.filtre}`}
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
              valeur={criteres.filtre === "TOUS" ? "" : criteres.filtre}
              onChangement={(valeur) =>
                setCriteres({
                  ...criteres,
                  filtre: (valeur || "TOUS") as FiltreCircuitValidation,
                })
              }
              libelle={t("filtreEtat")}
              libelleTous={t("filtreEtatTous")}
              options={FILTRES_ETAT.map((etat) => ({
                valeur: etat,
                libelle: t(`etat.${etat}`),
              }))}
            />
          </>
        }
      />
    </div>
  );
}
