"use client";

import { AlarmClock, CalendarOff, Eye, FilePen } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import { EtatVide, TexteTronque } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { aideColonnes } from "@/components/ui/data-table";
import type { ExportTableau } from "@/components/ui/export-tableau";
import {
  BORD_DROIT_TABLEAU,
  FiltreTableau,
  RechercheTableau,
  TableauListe,
} from "@/components/ui/tableau-liste";
import { lireProfilLocal } from "@/features/auth/api";
import {
  CRITERES_JOUR_INITIAUX,
  aUnDocument,
  codesLots,
  criteresJourActifs,
  estDepose,
  estManquant,
  filtrerEntreesDuJour,
  retardPoints,
  tauxPresence,
} from "@/features/chantier";
import type { CriteresJour, EntreeJournal, Journal, SituationRapport } from "@/features/chantier";
import { personneQuiSigne, useDroits } from "@/features/habilitations";
import { ABSENT } from "@/lib/format";
import { cn } from "@/lib/utils";

import {
  BoutonRelance,
  BoutonTelechargerRapport,
  CircuitCompact,
  IconeSituation,
} from "./composants";

const colonne = aideColonnes<EntreeJournal>();
const SITUATIONS: SituationRapport[] = ["NON_SOUMIS", "SOUMIS", "VALIDE", "APPROUVE", "REJETE"];

interface Props {
  journal: Journal;
  vueRedacteur: boolean;
  peutRediger: boolean;
  filtreSituationInitial?: SituationRapport | "";
}

export function SituationDuJour({
  journal,
  vueRedacteur,
  peutRediger,
  filtreSituationInitial = "",
}: Props) {
  const t = useTranslations("journal.jour");
  const tHist = useTranslations("journal.historique");
  const tSituation = useTranslations("journal.situation");
  const router = useRouter();
  const { droits } = useDroits();

  const [criteres, setCriteres] = useState<CriteresJour>(() => ({
    ...CRITERES_JOUR_INITIAUX,
    situation: filtreSituationInitial,
  }));

  const moi = vueRedacteur ? personneQuiSigne(droits, lireProfilLocal()) : null;

  const baseDuJour = useMemo(() => {
    const duJour = journal.entrees.filter((entree) => entree.date === journal.aujourdhui);
    if (!vueRedacteur || !moi) return duJour;
    return duJour.filter(
      (entree) => !entree.chantier.redacteurId || entree.chantier.redacteurId === moi,
    );
  }, [journal.entrees, journal.aujourdhui, vueRedacteur, moi]);

  const lignes = useMemo(() => filtrerEntreesDuJour(baseDuJour, criteres), [baseDuJour, criteres]);

  const chantiers = useMemo(() => {
    const connus = new Map<string, string>();
    for (const entree of baseDuJour) {
      connus.set(entree.chantier.projetId, entree.chantier.projetNom);
    }
    return [...connus.entries()]
      .map(([valeur, libelle]) => ({ valeur, libelle }))
      .sort((a, b) => a.libelle.localeCompare(b.libelle));
  }, [baseDuJour]);

  const exporter = useMemo<ExportTableau<EntreeJournal>>(
    () => ({
      titre: t("export.titre"),
      nomFichier: t("export.nomFichier"),
      colonnes: [
        { entete: tHist("export.date"), valeur: (entree) => entree.date },
        { entete: tHist("export.reference"), valeur: (entree) => entree.reference },
        { entete: tHist("export.chantier"), valeur: (entree) => entree.chantier.projetNom },
        { entete: tHist("export.lots"), valeur: (entree) => codesLots(entree.lots) },
        { entete: tHist("export.redacteur"), valeur: (entree) => entree.chantier.redacteur },
        { entete: tHist("export.presents"), valeur: (entree) => entree.effectifPresent },
        { entete: tHist("export.prevus"), valeur: (entree) => entree.effectifPrevu },
        { entete: tHist("export.avancement"), valeur: (entree) => entree.avancement },
        { entete: tHist("export.incidents"), valeur: (entree) => entree.incidents },
        { entete: tHist("export.blocages"), valeur: (entree) => entree.blocages },
        { entete: tHist("export.statut"), valeur: (entree) => tSituation(entree.situation) },
      ],
    }),
    [t, tHist, tSituation],
  );

  const colonnes = useMemo(
    () =>
      colonne.columns([
        colonne.display({
          id: "chantier",
          header: t("colonnes.chantier"),
          cell: ({ row }) => (
            <span className="flex flex-col items-start">
              <Link
                href={`/projets/${row.original.chantier.projetId}`}
                className="no-underline hover:underline"
              >
                <TexteTronque
                  texte={row.original.chantier.projetNom}
                  dansElementInteractif
                  className="font-medium text-neutral-900 hover:text-primary-600 hover:underline"
                />
              </Link>
              <TexteTronque
                texte={
                  row.original.lots.length > 0
                    ? codesLots(row.original.lots)
                    : row.original.chantier.projetReference
                }
                className="text-xs text-neutral-600"
              />
            </span>
          ),
        }),
        colonne.display({
          id: "redacteur",
          header: t("colonnes.redacteur"),
          meta: { classe: "text-neutral-700" },
          cell: ({ row }) => (
            <TexteTronque texte={row.original.chantier.redacteur} variante="secondaire" />
          ),
        }),
        colonne.display({
          id: "effectifs",
          header: t("colonnes.effectifs"),
          cell: ({ row }) => {
            const { effectifPresent, effectifPrevu, situation } = row.original;
            if (estManquant(situation) || effectifPresent === null) return ABSENT;
            return (
              <span className="tabular-nums">
                {tHist("effectifs", {
                  presents: effectifPresent,
                  prevus: effectifPrevu ?? 0,
                  taux: tauxPresence(effectifPresent, effectifPrevu) ?? 0,
                })}
              </span>
            );
          },
        }),
        colonne.display({
          id: "avancement",
          header: t("colonnes.avancement"),
          cell: ({ row }) => {
            const { avancement, situation } = row.original;
            if (estManquant(situation) || avancement === null) return ABSENT;
            const retard = retardPoints(row.original);
            return (
              <span
                className={cn(
                  "tabular-nums",
                  retard !== null && retard >= 10 && "font-semibold text-erreur",
                )}
              >
                {tHist("pourcent", { valeur: avancement })}
              </span>
            );
          },
        }),
        colonne.display({
          id: "incidents",
          header: t("colonnes.incidents"),
          cell: ({ row }) => {
            if (estManquant(row.original.situation)) return ABSENT;
            const valeur = row.original.incidents ?? 0;
            return (
              <span
                className={cn(
                  "tabular-nums",
                  valeur > 0 && "font-semibold text-avertissement",
                )}
              >
                {valeur}
              </span>
            );
          },
        }),
        colonne.display({
          id: "blocages",
          header: t("colonnes.blocages"),
          cell: ({ row }) => {
            if (estManquant(row.original.situation)) return ABSENT;
            const valeur = row.original.blocages ?? 0;
            return (
              <span className={cn("tabular-nums", valeur > 0 && "font-semibold text-erreur")}>
                {valeur}
              </span>
            );
          },
        }),
        colonne.accessor("situation", {
          header: t("colonnes.statut"),
          cell: ({ getValue }) => <IconeSituation situation={getValue()} />,
        }),
        colonne.display({
          id: "circuit",
          header: t("colonnes.circuit"),
          cell: ({ row }) =>
            estManquant(row.original.situation) ? (
              <span className="text-neutral-500">{ABSENT}</span>
            ) : (
              <CircuitCompact circuit={row.original.circuit} aujourdhui={journal.aujourdhui} />
            ),
        }),
        colonne.display({
          id: "actions",
          header: t("colonnes.actions"),
          meta: { classe: BORD_DROIT_TABLEAU },
          cell: ({ row }) => {
            const entree = row.original;
            return (
              <div className="flex items-center justify-end gap-1">
                {estManquant(entree.situation) && (
                  <BoutonRelance
                    entree={entree}
                    libelle={t("relancerCourt")}
                    aujourdhui={journal.aujourdhui}
                  />
                )}
                {aUnDocument(entree) && (
                  <>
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
                  </>
                )}
              </div>
            );
          },
        }),
      ]),
    [t, tHist, journal.aujourdhui],
  );

  const boutonRediger = peutRediger ? (
    <Button
      type="button"
      size="sm"
      variant={journal.estJourOuvre ? "default" : "secondary"}
      onClick={() => router.push("/rapports/saisie")}
    >
      <FilePen className="size-4" aria-hidden="true" />
      {journal.estJourOuvre ? t("redacteur.rediger") : t("redacteur.rattraperOuvre")}
    </Button>
  ) : undefined;

  if (baseDuJour.length === 0) {
    return (
      <EtatVide
        icone={
          vueRedacteur && journal.estJourOuvre ? (
            <FilePen className="size-8" aria-hidden="true" />
          ) : (
            <CalendarOff className="size-8" aria-hidden="true" />
          )
        }
        titre={
          !journal.estJourOuvre
            ? vueRedacteur
              ? t("redacteur.jourNonOuvreTitre")
              : t("jourNonOuvreTitre")
            : vueRedacteur
              ? t("redacteur.videTitre")
              : t("videTitre")
        }
        description={
          !journal.estJourOuvre
            ? vueRedacteur
              ? t("redacteur.jourNonOuvreDescription")
              : t("jourNonOuvreDescription")
            : vueRedacteur
              ? t("redacteur.videDescription", { heure: journal.heureAlerteNonSoumis })
              : t("videDescription")
        }
        action={boutonRediger}
      />
    );
  }

  const deposes = baseDuJour.filter((entree) => estDepose(entree.situation)).length;
  const actifs = criteresJourActifs(criteres);

  return (
    <div className="flex flex-col gap-4">
      <p className="m-0 text-sm text-neutral-600">
        {t("deposesChantiers", { deposes, total: baseDuJour.length })}
      </p>

      <TableauListe
        colonnes={colonnes}
        donnees={lignes}
        cleLigne={(entree) => entree.id}
        messageVide={actifs ? t("aucunResultat") : tHist("aucuneLigne")}
        filtresActifs={actifs}
        onReinitialiser={() => setCriteres(CRITERES_JOUR_INITIAUX)}
        cleCriteres={`${criteres.recherche}|${criteres.projetId}|${criteres.situation}`}
        exporter={exporter}
        actions={boutonRediger}
        outils={
          <>
            <RechercheTableau
              valeur={criteres.recherche}
              onChangement={(recherche) => setCriteres({ ...criteres, recherche })}
              libelle={tHist("recherche")}
              placeholder={tHist("recherchePlaceholder")}
            />
            <FiltreTableau
              valeur={criteres.projetId}
              onChangement={(projetId) => setCriteres({ ...criteres, projetId })}
              libelle={tHist("filtreChantier")}
              libelleTous={tHist("filtreChantierTous")}
              options={chantiers}
            />
            <FiltreTableau
              valeur={criteres.situation}
              onChangement={(situation) =>
                setCriteres({ ...criteres, situation: situation as SituationRapport | "" })
              }
              libelle={tHist("filtreStatut")}
              libelleTous={tHist("filtreStatutTous")}
              options={SITUATIONS.map((situation) => ({
                valeur: situation,
                libelle: tSituation(situation),
              }))}
            />
          </>
        }
      />

      <p className="m-0 flex items-start gap-2 rounded-cadre border border-information/20 bg-information-fond px-4 py-3 text-sm text-neutral-700">
        <AlarmClock className="mt-0.5 size-4 shrink-0 text-information" aria-hidden="true" />
        <span>
          {t("alerteAutomatique", {
            heure: journal.heureAlerteNonSoumis,
            escalade: journal.heureEscalade,
          })}
        </span>
      </p>
    </div>
  );
}
