"use client";

import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  CalendarRange,
  CheckCircle2,
  ExternalLink,
  FileCode2,
  GitBranch,
  GitCompareArrows,
  Link2,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import { TuileIndicateur } from "@/components/metier/TuileIndicateur";
import { Badge, EtatChargement, EtatErreur, EtatVide } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { TiroirElement } from "@/features/decoupage/components/TiroirElement";
import { PERMISSIONS, useDroits } from "@/features/habilitations";
import { BandeauRupturesStock } from "@/features/stocks/components/BandeauRupturesStock";
import { lireProjet } from "@/features/projets/adaptateur";
import { cleProjet } from "@/features/projets/cles";
import { HistoriqueDatesProjet } from "@/features/projets/components/HistoriqueDatesProjet";
import { projetModifiable } from "@/features/projets/regles";
import type { Projet } from "@/features/projets/types";
import { ABSENT, formaterDate } from "@/lib/format";

import { lirePlanningGantt } from "../adaptateur";
import { clePlanningGantt } from "../cles";
import { calculerIndicateursPlanning } from "../regles";
import { DiagrammeGantt } from "./DiagrammeGantt";
import { ModaleImportMsProject } from "./ModaleImportMsProject";

export interface PropsEspacePlanningProjet {
  projet: Projet;
  /** Affiche un accès direct vers l'onglet Découpage de la fiche projet. */
  afficherLienDecoupage?: boolean;
}

/**
 * Charge le projet depuis son cache React Query (`cleProjet`) puis affiche l'espace planning.
 * Utilisé par l'onglet `/projets/[id]/planning` où `CadreFicheProjet` a déjà peuplé ce cache.
 */
export function OngletPlanningProjet({ projetId }: { projetId: string }) {
  const requete = useQuery({
    queryKey: cleProjet(projetId),
    queryFn: () => lireProjet(projetId),
  });

  if (requete.isPending) return <EtatChargement />;
  if (requete.isError) return <EtatErreur onReessayer={() => void requete.refetch()} />;

  return <EspacePlanningProjet projet={requete.data} />;
}

/**
 * Espace complet du planning (diagramme de Gantt) d'un projet :
 * - KPIs synthétiques (tâches planifiées, retards, terminées, dépendances FS) ;
 * - Bouton d'import MS Project `.xml` avec verrou explicite lorsque le chantier est démarré ;
 * - État vide guidant vers la construction du découpage ou l'import MS Project `.xml` ;
 * - Diagramme de Gantt interactif, tiroir d'édition des dates/dépendances et modale d'import.
 */
export function EspacePlanningProjet({
  projet,
  afficherLienDecoupage = false,
}: PropsEspacePlanningProjet) {
  const t = useTranslations("planning");
  const { peutSurProjet } = useDroits();

  const [caseSelectionneeId, setCaseSelectionneeId] = useState<string | null>(null);
  const [modaleImportOuverte, setModaleImportOuverte] = useState(false);

  const requetePlanning = useQuery({
    queryKey: clePlanningGantt(projet.id),
    queryFn: ({ signal }) => lirePlanningGantt(projet.id, signal),
  });

  const planning = requetePlanning.data ?? null;

  const indicateurs = useMemo(
    () => (planning ? calculerIndicateursPlanning(planning) : null),
    [planning],
  );

  const peutImporter =
    projetModifiable(projet) &&
    (peutSurProjet(PERMISSIONS.DECOUPER, projet) || peutSurProjet(PERMISSIONS.PLANIFIER, projet));

  if (requetePlanning.isPending) {
    return <EtatChargement message={t("chargement")} />;
  }

  if (requetePlanning.isError || !planning || !indicateurs) {
    return (
      <EtatErreur
        message={t("erreurChargement")}
        onReessayer={() => void requetePlanning.refetch()}
      />
    );
  }

  const importAutorise = planning.importMsProject.autorise;

  const boutonImportMsProject = peutImporter ? (
    importAutorise ? (
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setModaleImportOuverte(true)}
        className="gap-1.5"
      >
        <Upload className="size-4" aria-hidden="true" />
        <span>{t("actions.importerMsProject")}</span>
      </Button>
    ) : (
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setModaleImportOuverte(true)}
            className="gap-1.5"
          >
            <GitCompareArrows className="size-4 text-primary-600" aria-hidden="true" />
            <span>{t("actions.comparerMsProject")}</span>
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom" className="max-w-xs">
          {t("importMsProject.verrouille.infoBouton")}
        </TooltipContent>
      </Tooltip>
    )
  ) : null;

  // État vide : aucune case active dans le découpage du projet
  if (planning.cases.length === 0) {
    return (
      <div className="rounded-cadre border border-solid border-neutral-200 bg-neutral-0 p-6 shadow-sm">
        <EtatVide
          icone={<CalendarRange className="size-10 text-neutral-400" strokeWidth={1.5} aria-hidden="true" />}
          titre={t("etatVide.titre")}
          description={t("etatVide.description")}
          action={
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button asChild size="sm">
                <Link href={`/projets/${projet.id}/etudes-dqe`}>
                  <GitBranch className="size-4" aria-hidden="true" />
                  <span>{t("etatVide.allerDecoupage")}</span>
                </Link>
              </Button>
              {peutImporter && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setModaleImportOuverte(true)}
                >
                  {importAutorise ? (
                    <FileCode2 className="size-4" aria-hidden="true" />
                  ) : (
                    <GitCompareArrows className="size-4" aria-hidden="true" />
                  )}
                  <span>
                    {importAutorise
                      ? t("actions.importerMsProject")
                      : t("actions.comparerMsProject")}
                  </span>
                </Button>
              )}
            </div>
          }
        />

        <ModaleImportMsProject
          projetId={projet.id}
          nomProjet={projet.nom}
          etatImport={planning.importMsProject}
          planningActuel={planning}
          ouverte={modaleImportOuverte}
          onFermer={() => setModaleImportOuverte(false)}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {/* KPIs synthétiques du planning */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <TuileIndicateur
          libelle={t("kpis.tachesPlanifiees")}
          valeur={t("kpis.ratioPlanifiees", {
            planifiees: indicateurs.feuillesPlanifiees,
            total: indicateurs.totalFeuilles,
          })}
          sousLigne={t("kpis.detailStructure", {
            cases: indicateurs.totalCases,
            jalons: indicateurs.jalons,
          })}
          icone={CalendarRange}
          ton="primaire"
        />

        <TuileIndicateur
          libelle={t("kpis.tachesEnRetard")}
          valeur={indicateurs.feuillesEnRetard}
          sousLigne={
            indicateurs.feuillesEnRetard > 0
              ? t("kpis.retardsDetectes")
              : t("kpis.aucunRetard")
          }
          icone={AlertTriangle}
          ton={indicateurs.feuillesEnRetard > 0 ? "erreur" : "neutre"}
        />

        <TuileIndicateur
          libelle={t("kpis.tachesTerminees")}
          valeur={indicateurs.feuillesTerminees}
          sousLigne={t("kpis.surFeuilles", { total: indicateurs.totalFeuilles })}
          icone={CheckCircle2}
          ton={indicateurs.feuillesTerminees > 0 ? "succes" : "neutre"}
        />

        <TuileIndicateur
          libelle={t("kpis.dependances")}
          valeur={indicateurs.dependancesTotal}
          sousLigne={
            indicateurs.dependancesNonRespectees > 0
              ? t("kpis.dependancesEnConflit", {
                  nombre: indicateurs.dependancesNonRespectees,
                })
              : t("kpis.dependancesConformes")
          }
          icone={Link2}
          ton={indicateurs.dependancesNonRespectees > 0 ? "avertissement" : "neutre"}
        />
      </div>

      {/* Bandeau d'actions du planning (horizon + import MS Project + lien découpage) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-cadre border border-solid border-neutral-200 bg-neutral-0 px-4 py-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-2 text-sm text-neutral-600">
          <span className="font-medium text-neutral-900">{t("bandeau.horizon")}</span>
          <Badge variante="neutre">
            {indicateurs.dateDebutMin || indicateurs.dateFinMax
              ? t("infobulle.intervalle", {
                  debut: formaterDate(indicateurs.dateDebutMin),
                  fin: formaterDate(indicateurs.dateFinMax),
                })
              : ABSENT}
          </Badge>
          {!importAutorise && (
            <Badge
              variante="information"
              icone={<GitCompareArrows className="size-3" aria-hidden="true" />}
            >
              {t("bandeau.comparaisonDisponibleBadge")}
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {afficherLienDecoupage && (
            <Button asChild variant="ghost" size="sm">
              <Link href={`/projets/${projet.id}/etudes-dqe`}>
                <span>{t("actions.voirDecoupage")}</span>
                <ExternalLink className="size-3.5" aria-hidden="true" />
              </Link>
            </Button>
          )}
          {boutonImportMsProject}
        </div>
      </div>

      {/* Alertes de rupture prévisionnelle avec DA en 1 clic */}
      <BandeauRupturesStock projet={projet} />

      {/* Diagramme de Gantt interactif */}
      <DiagrammeGantt
        planning={planning}
        projetId={projet.id}
        nomProjet={projet.nom}
        caseSelectionneeId={caseSelectionneeId}
        onSelectionnerCase={(caseItem) => setCaseSelectionneeId(caseItem.id)}
      />

      {/* Tiroir unifié d'édition de la tâche (dates, dépendances, mesure, équipes) */}
      <TiroirElement
        projet={projet}
        elementId={caseSelectionneeId}
        ongletInitial="planning"
        uniteAvancement={planning.uniteAvancement}
        onFermer={() => setCaseSelectionneeId(null)}
      />

      {/* Journal des reprogrammations déplacé depuis Synthèse */}
      <HistoriqueDatesProjet projet={projet} />

      {/* Modale d'import MS Project .xml */}
      <ModaleImportMsProject
        projetId={projet.id}
        nomProjet={projet.nom}
        etatImport={planning.importMsProject}
        planningActuel={planning}
        ouverte={modaleImportOuverte}
        onFermer={() => setModaleImportOuverte(false)}
      />
    </div>
  );
}
