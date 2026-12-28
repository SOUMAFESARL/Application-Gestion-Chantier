"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createExpandedRowModel,
  rowExpandingFeature,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import type { ColumnDef, ExpandedState } from "@tanstack/react-table";
import {
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  CircleAlert,
  ClipboardCheck,
  Clock,
  FilePlus2,
  Lock,
  Pencil,
  Ruler,
  Search,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { RechercheRapideElements } from "@/components/metier/RechercheRapideElements";

import {
  Badge,
  BoutonActionTableau,
  DialogueConfirmation,
  EtatChargement,
  EtatErreur,
  EtatVide,
  GroupeActionsTableau,
  IconeStatutTableau,
  TexteTronque,
} from "@/components/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { MenuExport, type ExportTableau } from "@/components/ui/export-tableau";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { lireArbre } from "@/features/decoupage/adaptateur";
import { cleArbre } from "@/features/decoupage/cles";
import { Ecart, Periode, Physique, Statut } from "@/features/decoupage/components/CellulesCase";
import {
  aCriteresRechercheActifs,
  aplatirArbreDecoupagePourRecherche,
  CRITERES_RECHERCHE_ELEMENTS_VIDES,
  filtrerArbreParIds,
  rechercherElements,
  type CriteresRechercheElements,
  type ElementRecherchable,
} from "@/features/decoupage/rechercheRapide";
import {
  aplatirCases,
  arbreDepliable,
  arbreToutDeplie,
  filtrerCasesActives,
  filtrerCasesParNature,
} from "@/features/decoupage/regles";
import type { CaseArbre } from "@/features/decoupage/types";
import { CLE_TOUTES_LISTES_DOCUMENTS_GED } from "@/features/ged/cles";
import { PERMISSIONS, useDroits } from "@/features/habilitations";
import { projetModifiable } from "@/features/projets/regles";
import type { Projet } from "@/features/projets/types";
import { ErreurApi } from "@/lib/api";
import { ABSENT, centimesEnFrancs, formaterDate, formaterMontant } from "@/lib/format";

import { listerDossiersEtudes, supprimerDossierEtude } from "../adaptateur";
import { cleDossiersEtudes, cleVerrouEtudes } from "../cles";
import {
  filtrerDossiersEtudes,
  verdictPourEtape,
  type FiltreStatutDossierEtude,
} from "../regles";
import { ETAPES_VISA, type DossierEtude, type EtapeVisa } from "../types";
import { TiroirDossierEtudeFormulaire } from "./TiroirDossierEtudeFormulaire";
import {
  iconeVerdictVisa,
  TiroirExamenDossierEtude,
  varianteStatutDossier,
} from "./TiroirExamenDossierEtude";

const FILTRES_STATUT_DOSSIER: readonly FiltreStatutDossierEtude[] = [
  "TOUS",
  "EN_COURS_VISAS",
  "RESERVES_A_LEVER",
  "A_REPRENDRE",
  "VALIDEE_BPE",
  "FOURNIE_MOA",
  "BROUILLON",
  "EN_RETARD",
];

const FONCTIONNALITES_ARBRE_ETUDES = tableFeatures({
  rowExpandingFeature,
  expandedRowModel: createExpandedRowModel(),
});

export interface PropsEspaceEtudesProjet {
  projet: Projet;
  onOuvrirElement: (elementId: string, options?: { focusMesure?: boolean }) => void;
}

function libelleCourtEtape(etape: EtapeVisa): string {
  switch (etape) {
    case "NORMALISATION":
      return "NORM";
    case "MOE":
      return "MOE";
  }
}

function extraireMessageErreurEtude(e: unknown, repli: string): string {
  if (e instanceof ErreurApi) {
    const champs = Object.values(e.erreursParChamp ?? {});
    if (e.code === "validation" && champs.length > 0) {
      return champs.join(" ");
    }
    return e.message || repli;
  }
  if (e instanceof Error && e.message) return e.message;
  return repli;
}

/**
 * Espace Études & Visas d'un projet (source de vérité unique : découpage + circuit de visas) :
 * 1. Tâches d'études du découpage réel (`Element.nature = "ETUDE"`) avec statut de leur dossier.
 * 2. Circuit de visas techniques (BET → Normalisation → MOE) branché sur l'API réelle.
 */
export function EspaceEtudesProjet({
  projet,
  onOuvrirElement,
}: PropsEspaceEtudesProjet) {
  const params = useSearchParams();
  const dossierUrlId = params.get("dossier");

  const requeteArbre = useQuery({
    queryKey: cleArbre(projet.id),
    queryFn: ({ signal }) => lireArbre(projet.id, signal),
    enabled: projet.decoupageCree,
  });

  const requeteDossiers = useQuery({
    queryKey: cleDossiersEtudes(projet.id),
    queryFn: ({ signal }) => listerDossiersEtudes(projet.id, signal),
  });

  const [dossierExamineSelectionId, setDossierExamineSelectionId] = useState<string | null>(
    dossierUrlId,
  );
  const [dernierDossierUrlId, setDernierDossierUrlId] = useState<string | null>(dossierUrlId);
  if (dossierUrlId !== dernierDossierUrlId) {
    setDernierDossierUrlId(dossierUrlId);
    if (dossierUrlId) {
      setDossierExamineSelectionId(dossierUrlId);
    }
  }
  const [formulaireDossierOuvert, setFormulaireDossierOuvert] = useState(false);

  const casesActives = useMemo(
    () => (requeteArbre.data ? filtrerCasesActives(requeteArbre.data.cases) : []),
    [requeteArbre.data],
  );

  // Arbre hiérarchique des éléments d'études (parents + enfants conservés).
  const arbreEtudes = useMemo(
    () => filtrerCasesParNature(casesActives, "ETUDE"),
    [casesActives],
  );

  // Liste ordonnée des éléments de nature ETUDE (parents et feuilles) pour le sélecteur de dossiers.
  const casesEtudes = useMemo(
    () =>
      aplatirCases(arbreEtudes).filter(
        (une) => une.acces === "COMPLET" && une.nature === "ETUDE",
      ),
    [arbreEtudes],
  );

  // Lots et tâches de nature TRAVAUX (pour le ciblage explicite du verrou marché public).
  const elementsTravaux = useMemo(() => {
    const filtre = filtrerCasesParNature(casesActives, "TRAVAUX");
    return aplatirCases(filtre).filter(
      (une) => une.acces === "COMPLET" && une.nature === "TRAVAUX",
    );
  }, [casesActives]);

  const dossiers = useMemo(() => requeteDossiers.data ?? [], [requeteDossiers.data]);

  return (
    <div className="flex flex-col gap-6">
      <SectionTachesEtudes
        projet={projet}
        enChargement={projet.decoupageCree && requeteArbre.isPending}
        enErreur={projet.decoupageCree && requeteArbre.isError}
        onReessayer={() => void requeteArbre.refetch()}
        arbre={arbreEtudes}
        onOuvrirElement={onOuvrirElement}
      />

      <SectionCircuitVisas
        key={`visas-${projet.id}`}
        projet={projet}
        dossiers={dossiers}
        enChargement={requeteDossiers.isPending}
        enErreur={requeteDossiers.isError}
        onReessayer={() => void requeteDossiers.refetch()}
        elementsEtudes={casesEtudes}
        elementsTravaux={elementsTravaux}
        dossierExamineId={dossierExamineSelectionId}
        onDossierExamineIdChange={setDossierExamineSelectionId}
        formulaireCreationOuvert={formulaireDossierOuvert}
        onOuvrirCreation={() => {
          setFormulaireDossierOuvert(true);
        }}
        onFermerCreation={() => {
          setFormulaireDossierOuvert(false);
        }}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * 1. Tâches d'études du découpage réel (`nature = "ETUDE"`) en arbre dépliable.
 * ------------------------------------------------------------------ */

function SectionTachesEtudes({
  projet,
  enChargement,
  enErreur,
  onReessayer,
  arbre,
  onOuvrirElement,
}: {
  projet: Projet;
  enChargement: boolean;
  enErreur: boolean;
  onReessayer: () => void;
  arbre: CaseArbre[];
  onOuvrirElement: (id: string, options?: { focusMesure?: boolean }) => void;
}) {
  const t = useTranslations("etudes.livrablesDecoupage");
  const tRecherche = useTranslations("rechercheElements");
  const tStatuts = useTranslations("decoupage.statuts");
  const { peutSurProjet } = useDroits();
  const modifiable = projetModifiable(projet);
  const peutMesurer = peutSurProjet(PERMISSIONS.MESURER, projet) && modifiable;
  const [deplie, setDeplie] = useState<ExpandedState>(true);
  const [criteresRecherche, setCriteresRecherche] = useState<CriteresRechercheElements>(
    CRITERES_RECHERCHE_ELEMENTS_VIDES,
  );
  const [elementSurligneId, setElementSurligneId] = useState<string | null>(null);
  const [demandeScroll, setDemandeScroll] = useState<{ id: string; nonce: number } | null>(null);
  const conteneurTableauRef = useRef<HTMLDivElement | null>(null);
  const timeoutSurligneRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timeoutSurligneRef.current) clearTimeout(timeoutSurligneRef.current);
    };
  }, []);

  useEffect(() => {
    if (!demandeScroll) return;
    const conteneur = conteneurTableauRef.current;
    if (!conteneur) return;
    const cible = conteneur.querySelector<HTMLElement>(
      `[data-element-etude-id="${CSS.escape(demandeScroll.id)}"]`,
    );
    if (cible) {
      cible.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [demandeScroll]);

  const elementsRecherchables = useMemo(
    () => aplatirArbreDecoupagePourRecherche(arbre),
    [arbre],
  );

  const resultatsRecherche = useMemo(
    () => rechercherElements(elementsRecherchables, criteresRecherche, { voitMontants: false }),
    [elementsRecherchables, criteresRecherche],
  );

  const idsCorrespondants = useMemo(
    () => new Set(resultatsRecherche.map((el) => el.id)),
    [resultatsRecherche],
  );

  const rechercheActive = useMemo(
    () => aCriteresRechercheActifs(criteresRecherche, { voitMontants: false }),
    [criteresRecherche],
  );

  const surAccederElement = useCallback((el: ElementRecherchable) => {
    if (el.cheminAncetresIds.length > 0) {
      setDeplie((precedent) => {
        if (precedent === true) return true;
        const suivant = { ...precedent };
        for (const ancetreId of el.cheminAncetresIds) {
          suivant[ancetreId] = true;
        }
        return suivant;
      });
    }
    if (timeoutSurligneRef.current) clearTimeout(timeoutSurligneRef.current);
    setElementSurligneId(el.id);
    timeoutSurligneRef.current = setTimeout(() => {
      setElementSurligneId(null);
    }, 3000);
    setDemandeScroll((precedent) => ({ id: el.id, nonce: (precedent?.nonce ?? 0) + 1 }));
  }, []);

  const arbreFiltre = useMemo(
    () => (rechercheActive ? filtrerArbreParIds(arbre, idsCorrespondants) : arbre),
    [arbre, rechercheActive, idsCorrespondants],
  );

  const colonnes = useMemo(
    () =>
      [
        { id: "element" },
        { id: "dates" },
        { id: "physique" },
        { id: "ecart" },
        { id: "statut" },
        { id: "actions" },
      ] as ColumnDef<typeof FONCTIONNALITES_ARBRE_ETUDES, CaseArbre>[],
    [],
  );

  const deplieEffectif: ExpandedState = rechercheActive ? true : deplie;

  const tableau = useTable(
    {
      features: FONCTIONNALITES_ARBRE_ETUDES,
      data: arbreFiltre,
      columns: colonnes,
      state: { expanded: deplieEffectif },
      onExpandedChange: setDeplie,
      getSubRows: (une) => une.enfants,
      getRowId: (une) => une.id,
    },
    (state) => ({ expanded: state.expanded }),
  );

  const lignes = tableau.getExpandedRowModel().rows;
  const depliable = arbreDepliable(arbreFiltre);
  const toutDeplie = arbreToutDeplie(arbreFiltre, deplieEffectif);

  const lignesExportables = useMemo(
    () =>
      lignes
        .filter((l) => l.original.acces === "COMPLET")
        .map((l) => ({
          une: l.original,
          profondeur: l.depth,
        })),
    [lignes],
  );

  const exportTachesEtudes = useMemo<ExportTableau<{ une: CaseArbre; profondeur: number }>>(
    () => ({
      titre: t("exportTitre", { projet: projet.reference || projet.nom }),
      nomFichier: `etudes-decoupage-${projet.reference || projet.id}`,
      colonnes: [
        {
          entete: t("exportColCode"),
          valeur: ({ une }) => une.numero ?? "",
        },
        {
          entete: t("colonneElement"),
          valeur: ({ une, profondeur }) => `${"  ".repeat(profondeur)}${une.libelle}`,
        },
        {
          entete: t("exportColDebut"),
          valeur: ({ une }) => (une.dateDebutPrevue ? formaterDate(une.dateDebutPrevue) : ""),
        },
        {
          entete: t("exportColFin"),
          valeur: ({ une }) => (une.dateFinPrevue ? formaterDate(une.dateFinPrevue) : ""),
        },
        {
          entete: t("colonnePhysique"),
          valeur: ({ une }) => (une.avancement !== null ? Math.round(une.avancement) : ""),
        },
        {
          entete: t("colonneEcart"),
          valeur: ({ une }) => (une.ecart !== null ? Math.round(une.ecart) : ""),
        },
        {
          entete: t("colonneStatut"),
          valeur: ({ une }) => tStatuts(une.statut),
        },
      ],
    }),
    [projet.id, projet.nom, projet.reference, t, tStatuts],
  );

  return (
    <section className="flex flex-col gap-4 rounded-cadre border border-solid border-neutral-200 bg-neutral-0 p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="m-0 text-base font-semibold text-neutral-900">{t("titre")}</h2>
          <p className="m-0 text-sm text-neutral-600">{t("description")}</p>
        </div>
        {projet.decoupageCree && arbre.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {depliable && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={rechercheActive}
                onClick={() => setDeplie(toutDeplie ? {} : true)}
              >
                {toutDeplie ? (
                  <ChevronsDownUp className="size-4" aria-hidden="true" />
                ) : (
                  <ChevronsUpDown className="size-4" aria-hidden="true" />
                )}
                {toutDeplie ? t("toutReplier") : t("toutDeplier")}
              </Button>
            )}
            <MenuExport exporter={exportTachesEtudes} lignes={lignesExportables} />
          </div>
        )}
      </div>

      {!projet.decoupageCree ? (
        <Alert variant="information">
          <CircleAlert className="size-4" aria-hidden="true" />
          <AlertDescription>{t("sansDecoupage")}</AlertDescription>
        </Alert>
      ) : enChargement ? (
        <EtatChargement />
      ) : enErreur ? (
        <EtatErreur onReessayer={onReessayer} />
      ) : arbre.length === 0 ? (
        <EtatVide titre={t("vide")} />
      ) : (
        <div ref={conteneurTableauRef} className="flex flex-col gap-4">
          <RechercheRapideElements
            elements={elementsRecherchables}
            criteres={criteresRecherche}
            onCriteresChange={setCriteresRecherche}
            voitMontants={false}
            onAccederElement={surAccederElement}
            resultatsPrecalcules={resultatsRecherche}
          />

          {lignes.length === 0 ? (
            <EtatVide
              titre={tRecherche("aucunResultatVueFiltree")}
              action={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setCriteresRecherche(CRITERES_RECHERCHE_ELEMENTS_VIDES)}
                >
                  {tRecherche("reinitialiserFiltres")}
                </Button>
              }
            />
          ) : (
            <>
          <div className="hidden overflow-x-auto rounded-cadre border border-solid border-neutral-200 md:block">
            <Table className="w-full min-w-[780px] table-fixed">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-[340px]">
                    <TexteTronque texte={t("colonneElement")} variante="colonne" />
                  </TableHead>
                  <TableHead className="w-[180px]">
                    <TexteTronque texte={t("colonneDates")} variante="colonne" />
                  </TableHead>
                  <TableHead className="w-[95px]">
                    <TexteTronque texte={t("colonnePhysique")} variante="colonne" />
                  </TableHead>
                  <TableHead className="w-[82px]">
                    <TexteTronque texte={t("colonneEcart")} variante="colonne" />
                  </TableHead>
                  <TableHead className="w-[62px]">
                    <TexteTronque texte={t("colonneStatut")} variante="colonne" />
                  </TableHead>
                  <TableHead className="w-[96px] text-right">
                    <TexteTronque texte={t("colonneActions")} variante="colonne" />
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lignes.map((ligne) => {
                  const une = ligne.original;
                  const estChemin = une.acces !== "COMPLET";
                  const estParent = ligne.getCanExpand();
                  const peutMesurerLigne =
                    !estChemin && peutMesurer && une.estFeuille && une.estActif && !une.cloture;

                  return (
                    <TableRow
                      key={ligne.id}
                      data-element-etude-id={une.id}
                      onClick={estChemin ? undefined : () => onOuvrirElement(une.id)}
                      className={
                        elementSurligneId === une.id
                          ? "cursor-pointer bg-primary-50 transition-colors"
                          : estChemin
                            ? "bg-neutral-50/70 text-neutral-500 hover:bg-neutral-50/70"
                            : "cursor-pointer transition-colors"
                      }
                    >
                      <TableCell className="overflow-hidden">
                        <div
                          className="flex min-w-0 items-center gap-1.5"
                          style={{ paddingLeft: `${ligne.depth * 20}px` }}
                        >
                          {estParent ? (
                            <button
                              type="button"
                              aria-label={ligne.getIsExpanded() ? t("replier") : t("deplier")}
                              aria-expanded={ligne.getIsExpanded()}
                              onClick={(e) => {
                                e.stopPropagation();
                                ligne.toggleExpanded();
                              }}
                              className="flex size-5 shrink-0 cursor-pointer items-center justify-center rounded border-0 bg-transparent p-0 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
                            >
                              {ligne.getIsExpanded() ? (
                                <ChevronDown className="size-4" aria-hidden="true" />
                              ) : (
                                <ChevronRight className="size-4" aria-hidden="true" />
                              )}
                            </button>
                          ) : (
                            <span className="size-5 shrink-0" aria-hidden="true" />
                          )}
                          {une.numero && (
                            <span className="shrink-0 font-mono text-xs text-neutral-500">
                              {une.numero}
                            </span>
                          )}
                          <TexteTronque
                            texte={une.libelle}
                            className={estParent ? "font-semibold text-neutral-900" : undefined}
                          />
                        </div>
                      </TableCell>
                      <TableCell className="overflow-hidden">
                        {estChemin ? (
                          <span className="text-xs text-neutral-400">{ABSENT}</span>
                        ) : (
                          <Periode
                            debut={une.dateDebutPrevue}
                            fin={une.dateFinPrevue}
                            calculees={une.datesCalculees}
                          />
                        )}
                      </TableCell>
                      <TableCell className="overflow-hidden">
                        {estChemin ? (
                          <span className="text-xs text-neutral-400">{ABSENT}</span>
                        ) : (
                          <Physique une={une} />
                        )}
                      </TableCell>
                      <TableCell className="overflow-hidden">
                        {estChemin ? (
                          <span className="text-xs text-neutral-400">{ABSENT}</span>
                        ) : (
                          <Ecart valeur={une.ecart} />
                        )}
                      </TableCell>
                      <TableCell>
                        {estChemin ? (
                          <span className="text-xs text-neutral-400">{ABSENT}</span>
                        ) : (
                          <Statut une={une} variante="icone" />
                        )}
                      </TableCell>
                      <TableCell
                        className="text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {!estChemin && (
                          <GroupeActionsTableau
                            actions={[
                              ...(peutMesurerLigne
                                ? [
                                    {
                                      id: "mesurer",
                                      icone: <Ruler />,
                                      libelle: t("actionMesurer"),
                                      onClick: () =>
                                        onOuvrirElement(une.id, { focusMesure: true }),
                                    },
                                  ]
                                : []),
                              {
                                id: "ouvrir",
                                icone: <Pencil />,
                                libelle: t("actionOuvrir"),
                                onClick: () => onOuvrirElement(une.id),
                              },
                            ]}
                          />
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          <div className="flex flex-col gap-2.5 md:hidden">
            {lignes.map((ligne) => {
              const une = ligne.original;
              const estChemin = une.acces !== "COMPLET";
              const estParent = ligne.getCanExpand();
              const peutMesurerLigne =
                !estChemin && peutMesurer && une.estFeuille && une.estActif && !une.cloture;

              return (
                <div
                  key={ligne.id}
                  role={estChemin ? undefined : "button"}
                  tabIndex={estChemin ? undefined : 0}
                  onClick={estChemin ? undefined : () => onOuvrirElement(une.id)}
                  onKeyDown={
                    estChemin
                      ? undefined
                      : (e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            onOuvrirElement(une.id);
                          }
                        }
                  }
                  style={{ marginLeft: `${ligne.depth * 14}px` }}
                  className={
                    estChemin
                      ? "flex flex-col gap-1.5 rounded-cadre border border-solid border-neutral-200 bg-neutral-50/70 p-3 text-left text-neutral-500"
                      : "flex cursor-pointer flex-col gap-2 rounded-cadre border border-solid border-neutral-200 bg-neutral-0 p-3.5 text-left"
                  }
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-1 items-start gap-1.5">
                      {estParent && (
                        <button
                          type="button"
                          aria-label={ligne.getIsExpanded() ? t("replier") : t("deplier")}
                          aria-expanded={ligne.getIsExpanded()}
                          onClick={(e) => {
                            e.stopPropagation();
                            ligne.toggleExpanded();
                          }}
                          className="mt-0.5 flex size-5 shrink-0 cursor-pointer items-center justify-center rounded border-0 bg-transparent p-0 text-neutral-500"
                        >
                          {ligne.getIsExpanded() ? (
                            <ChevronDown className="size-4" aria-hidden="true" />
                          ) : (
                            <ChevronRight className="size-4" aria-hidden="true" />
                          )}
                        </button>
                      )}
                      <div className="min-w-0 flex-1">
                        {une.numero && (
                          <span className="mr-1.5 font-mono text-xs text-neutral-500">
                            {une.numero}
                          </span>
                        )}
                        <span
                          className={
                            estParent
                              ? "font-semibold text-neutral-900"
                              : "font-medium text-neutral-900"
                          }
                        >
                          {une.libelle}
                        </span>
                      </div>
                    </div>
                    {!estChemin && (
                      <div
                        className="flex shrink-0 items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {peutMesurerLigne && (
                          <BoutonActionTableau
                            icone={<Ruler />}
                            libelle={t("actionMesurer")}
                            onClick={() => onOuvrirElement(une.id, { focusMesure: true })}
                          />
                        )}
                        <Statut une={une} variante="icone" />
                      </div>
                    )}
                  </div>
                  {!estChemin && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-600">
                      <Periode
                        debut={une.dateDebutPrevue}
                        fin={une.dateFinPrevue}
                        calculees={une.datesCalculees}
                      />
                      <div className="flex items-center gap-2">
                        <Physique une={une} />
                        <Ecart valeur={une.ecart} />
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ *
 * 2. Circuit de Visas Techniques (`BET → Normalisation → MOE`, API réelle).
 * ------------------------------------------------------------------ */

function SectionCircuitVisas({
  projet,
  dossiers,
  enChargement,
  enErreur,
  onReessayer,
  elementsEtudes,
  elementsTravaux,
  dossierExamineId,
  onDossierExamineIdChange,
  formulaireCreationOuvert,
  onOuvrirCreation,
  onFermerCreation,
}: {
  projet: Projet;
  dossiers: DossierEtude[];
  enChargement: boolean;
  enErreur: boolean;
  onReessayer: () => void;
  elementsEtudes: CaseArbre[];
  elementsTravaux: CaseArbre[];
  dossierExamineId: string | null;
  onDossierExamineIdChange: (id: string | null) => void;
  formulaireCreationOuvert: boolean;
  onOuvrirCreation: () => void;
  onFermerCreation: () => void;
}) {
  const t = useTranslations("etudes.visas");
  const tGenerique = useTranslations("uiGenerique");
  const tDt = useTranslations("dataTable");
  const queryClient = useQueryClient();
  const { peutSurProjet, voitMontants } = useDroits();

  const modifiable = projetModifiable(projet);
  const peutCreer =
    modifiable &&
    (peutSurProjet(PERMISSIONS.ETUDES_GERER, projet) ||
      peutSurProjet(PERMISSIONS.ETUDES_DEPOSER, projet));
  const peutGerer = modifiable && peutSurProjet(PERMISSIONS.ETUDES_GERER, projet);

  const [recherche, setRecherche] = useState("");
  const [filtreStatut, setFiltreStatut] = useState<FiltreStatutDossierEtude>("TOUS");
  const [dossierEdition, setDossierEdition] = useState<DossierEtude | null>(null);
  const [dossierASupprimer, setDossierASupprimer] = useState<DossierEtude | null>(null);

  const invalidationComplete = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: cleDossiersEtudes(projet.id) }),
      queryClient.invalidateQueries({ queryKey: cleVerrouEtudes(projet.id) }),
      queryClient.invalidateQueries({ queryKey: cleArbre(projet.id) }),
      queryClient.invalidateQueries({ queryKey: CLE_TOUTES_LISTES_DOCUMENTS_GED }),
    ]);
  };

  const suppression = useMutation({
    mutationFn: (id: string) => supprimerDossierEtude(projet.id, id),
    onSuccess: async (_res, id) => {
      if (dossierExamineId === id) onDossierExamineIdChange(null);
      if (dossierASupprimer) {
        toast.success(t("suppression.succes", { code: dossierASupprimer.reference }));
      }
      setDossierASupprimer(null);
      await invalidationComplete();
    },
    onError: (e) => {
      toast.error(extraireMessageErreurEtude(e, t("erreurs.generique")));
      setDossierASupprimer(null);
    },
  });

  const dossiersFiltres = useMemo(
    () => filtrerDossiersEtudes(dossiers, recherche, filtreStatut),
    [dossiers, recherche, filtreStatut],
  );

  const dossierExamine = useMemo(
    () => dossiers.find((item) => item.id === dossierExamineId) ?? null,
    [dossiers, dossierExamineId],
  );

  const optionsFiltreStatut = useMemo(
    () =>
      FILTRES_STATUT_DOSSIER.map((cle) => ({
        valeur: cle,
        libelle: t(`filtresStatut.${cle}`),
      })),
    [t],
  );

  const filtresActifs = recherche.trim() !== "" || filtreStatut !== "TOUS";

  const exportDossiersVisas = useMemo<ExportTableau<DossierEtude>>(
    () => ({
      titre: t("colonnes.exportTitre", { projet: projet.reference || projet.nom }),
      nomFichier: `etudes-visas-${projet.reference || projet.id}`,
      colonnes: [
        { entete: t("colonnes.code"), valeur: (d) => d.reference },
        { entete: t("colonnes.titre"), valeur: (d) => d.titre },
        { entete: t("colonnes.betExport"), valeur: (d) => d.tiersBetNom ?? "" },
        {
          entete: t("colonnes.indice"),
          valeur: (d) => (d.versionCourante ? `v${d.versionCourante.numero}` : ""),
        },
        {
          entete: t("colonnes.normalisation"),
          valeur: (d) =>
            d.fournieParMoa ? "" : t(`verdicts.${verdictPourEtape(d, "NORMALISATION")}`),
        },
        {
          entete: t("colonnes.moe"),
          valeur: (d) => (d.fournieParMoa ? "" : t(`verdicts.${verdictPourEtape(d, "MOE")}`)),
        },
        { entete: t("colonnes.statut"), valeur: (d) => t(`statuts.${d.statut}`) },
        { entete: t("colonnes.portee"), valeur: (d) => t(`portees.${d.porteeVerrou}`) },
        ...(voitMontants
          ? [
              {
                entete: t("colonnes.honoraires"),
                valeur: (d: DossierEtude) =>
                  d.coutPrestataireCentimes !== null
                    ? centimesEnFrancs(d.coutPrestataireCentimes)
                    : "",
              },
            ]
          : []),
      ],
    }),
    [projet.id, projet.nom, projet.reference, t, voitMontants],
  );

  return (
    <section className="flex flex-col gap-4 rounded-cadre border border-solid border-neutral-200 bg-neutral-0 p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="m-0 text-base font-semibold text-neutral-900">{t("titre")}</h2>
          <p className="m-0 text-sm text-neutral-600">{t("description")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {dossiers.length > 0 && (
            <MenuExport exporter={exportDossiersVisas} lignes={dossiersFiltres} />
          )}
          {peutCreer && (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setDossierEdition(null);
                onOuvrirCreation();
              }}
            >
              <FilePlus2 className="size-4" aria-hidden="true" />
              {t("deposer")}
            </Button>
          )}
        </div>
      </div>

      {projet.natureProjet === "PUBLIC" && (
        <Alert variant="avertissement">
          <Lock className="size-4" aria-hidden="true" />
          <AlertDescription>{t("bandeauMarchePublic")}</AlertDescription>
        </Alert>
      )}

      {enChargement && <EtatChargement />}
      {enErreur && <EtatErreur onReessayer={onReessayer} />}

      {!enChargement && !enErreur && (
        <>
          {dossiers.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-60 max-w-sm flex-1">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-neutral-400"
                  aria-hidden="true"
                />
                <Input
                  value={recherche}
                  onChange={(e) => setRecherche(e.target.value)}
                  placeholder={t("filtreRecherchePlaceholder")}
                  className="pl-9"
                />
              </div>
              <Combobox
                options={optionsFiltreStatut}
                valeur={filtreStatut}
                onChange={(v) => setFiltreStatut((v || "TOUS") as FiltreStatutDossierEtude)}
                placeholder={t("filtresStatut.TOUS")}
                taille="sm"
                largeur="compacte"
                className="w-56"
                aria-label={t("colonnes.statut")}
              />
              {filtresActifs && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setRecherche("");
                    setFiltreStatut("TOUS");
                  }}
                >
                  {tDt("reinitialiserFiltres")}
                </Button>
              )}
            </div>
          )}

          {dossiersFiltres.length === 0 ? (
            <EtatVide titre={t("videTitre")} description={t("videAide")} />
          ) : (
            <>
              <div className="hidden overflow-x-auto rounded-cadre border border-solid border-neutral-200 md:block">
                <Table className="w-full min-w-[940px] table-fixed">
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="w-[100px]">
                        <TexteTronque texte={t("colonnes.code")} variante="colonne" />
                      </TableHead>
                      <TableHead className="w-[270px]">
                        <TexteTronque texte={t("colonnes.titre")} variante="colonne" />
                      </TableHead>
                      <TableHead className="w-[62px]">
                        <TexteTronque texte={t("colonnes.indice")} variante="colonne" />
                      </TableHead>
                      <TableHead className="w-[118px]">
                        <TexteTronque texte={t("colonnes.normalisation")} variante="colonne" />
                      </TableHead>
                      <TableHead className="w-[72px]">
                        <TexteTronque texte={t("colonnes.moe")} variante="colonne" />
                      </TableHead>
                      <TableHead className="w-[185px]">
                        <TexteTronque texte={t("colonnes.statut")} variante="colonne" />
                      </TableHead>
                      {voitMontants && (
                        <TableHead className="w-[110px] text-right">
                          <TexteTronque texte={t("colonnes.honoraires")} variante="colonne" />
                        </TableHead>
                      )}
                      <TableHead className="w-[116px] text-right">
                        <TexteTronque texte={t("colonnes.actions")} variante="colonne" />
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {dossiersFiltres.map((item) => {
                      const vNorm = verdictPourEtape(item, "NORMALISATION");
                      const vMoe = verdictPourEtape(item, "MOE");
                      const cfgNorm = iconeVerdictVisa(vNorm);
                      const cfgMoe = iconeVerdictVisa(vMoe);
                      return (
                        <TableRow
                          key={item.id}
                          onClick={() => onDossierExamineIdChange(item.id)}
                          className="cursor-pointer transition-colors"
                        >
                          <TableCell className="overflow-hidden font-mono text-xs">
                            <TexteTronque texte={item.reference} />
                          </TableCell>
                          <TableCell className="overflow-hidden">
                            <div className="flex flex-col gap-0.5">
                              <TexteTronque texte={item.titre} />
                              <div className="flex flex-wrap items-center gap-1.5">
                                {item.tiersBetNom && (
                                  <span className="inline-flex items-center gap-1 truncate text-xs text-neutral-600">
                                    <Building2 className="size-3 shrink-0" aria-hidden="true" />
                                    {item.tiersBetNom}
                                  </span>
                                )}
                                <span className="truncate text-xs text-neutral-500">
                                  {item.porteeVerrou === "CIBLEE" && item.elements.length > 0
                                    ? item.elements.map((e) => e.libelle).join(", ")
                                    : t(`portees.${item.porteeVerrou}`)}
                                </span>
                                {item.demarreSousDerogation && (
                                  <Badge variante="avertissement">
                                    {t("badges.sousDerogation")}
                                  </Badge>
                                )}
                                {item.suiviDelai.estEnRetardInstruction && (
                                  <Badge variante="erreur" icone={<Clock aria-hidden="true" />}>
                                    {t("delai.badgeRetard", {
                                      jours: item.suiviDelai.joursRetardInstruction,
                                    })}
                                  </Badge>
                                )}
                                {item.avertissementVerrouSansCible && (
                                  <Badge
                                    variante="avertissement"
                                    icone={<TriangleAlert aria-hidden="true" />}
                                  >
                                    {t("verrou.badgeSansCible")}
                                  </Badge>
                                )}
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variante="neutre">
                              {item.versionCourante ? `v${item.versionCourante.numero}` : ABSENT}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            {item.fournieParMoa ? (
                              <span className="text-xs text-neutral-400">{ABSENT}</span>
                            ) : (
                              <IconeStatutTableau
                                icone={cfgNorm.icone}
                                ton={cfgNorm.ton}
                                libelle={`${t("etapes.NORMALISATION")} : ${t(`verdicts.${vNorm}`)}`}
                              />
                            )}
                          </TableCell>
                          <TableCell>
                            {item.fournieParMoa ? (
                              <span className="text-xs text-neutral-400">{ABSENT}</span>
                            ) : (
                              <IconeStatutTableau
                                icone={cfgMoe.icone}
                                ton={cfgMoe.ton}
                                libelle={`${t("etapes.MOE")} : ${t(`verdicts.${vMoe}`)}`}
                              />
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variante={varianteStatutDossier(item.statut)}
                              icone={
                                item.statut === "VALIDEE_BPE" || item.statut === "FOURNIE_MOA" ? (
                                  <CheckCircle2 aria-hidden="true" />
                                ) : undefined
                              }
                            >
                              {t(`statuts.${item.statut}`)}
                            </Badge>
                          </TableCell>
                          {voitMontants && (
                            <TableCell className="text-right tabular-nums text-xs">
                              {item.coutPrestataireCentimes !== null
                                ? formaterMontant(item.coutPrestataireCentimes)
                                : ABSENT}
                            </TableCell>
                          )}
                          <TableCell
                            className="text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <GroupeActionsTableau
                              actions={[
                                {
                                  id: "examiner",
                                  icone: <ClipboardCheck />,
                                  libelle: t("actions.examiner"),
                                  onClick: () => onDossierExamineIdChange(item.id),
                                },
                                ...(peutGerer
                                  ? [
                                      {
                                        id: "modifier",
                                        icone: <Pencil />,
                                        libelle: t("actions.modifier"),
                                        onClick: () => setDossierEdition(item),
                                      },
                                      {
                                        id: "supprimer",
                                        icone: <Trash2 />,
                                        libelle: t("actions.supprimer"),
                                        ton: "erreur" as const,
                                        onClick: () => setDossierASupprimer(item),
                                      },
                                    ]
                                  : []),
                              ]}
                            />
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              <div className="flex flex-col gap-2.5 md:hidden">
                {dossiersFiltres.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => onDossierExamineIdChange(item.id)}
                    className="flex cursor-pointer flex-col gap-2.5 rounded-cadre border border-solid border-neutral-200 bg-neutral-0 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-neutral-500">
                          <span className="font-mono">{item.reference}</span>
                          <Badge variante="neutre">
                            {item.versionCourante ? `v${item.versionCourante.numero}` : ABSENT}
                          </Badge>
                          {item.suiviDelai.estEnRetardInstruction && (
                            <Badge variante="erreur">
                              {t("delai.badgeRetard", {
                                jours: item.suiviDelai.joursRetardInstruction,
                              })}
                            </Badge>
                          )}
                        </div>
                        <p className="m-0 mt-0.5 font-medium text-neutral-900">{item.titre}</p>
                        {item.tiersBetNom && (
                          <p className="m-0 mt-0.5 text-xs text-neutral-500">{item.tiersBetNom}</p>
                        )}
                      </div>
                      <Badge
                        variante={varianteStatutDossier(item.statut)}
                        icone={
                          item.statut === "VALIDEE_BPE" || item.statut === "FOURNIE_MOA" ? (
                            <CheckCircle2 aria-hidden="true" />
                          ) : undefined
                        }
                      >
                        {t(`statuts.${item.statut}`)}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 pt-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {!item.fournieParMoa &&
                          ETAPES_VISA.map((etape) => {
                            const v = verdictPourEtape(item, etape);
                            const cfg = iconeVerdictVisa(v);
                            return (
                              <div
                                key={etape}
                                className="flex items-center gap-1 text-xs text-neutral-600"
                              >
                                <span>{libelleCourtEtape(etape)}</span>
                                <IconeStatutTableau
                                  icone={cfg.icone}
                                  ton={cfg.ton}
                                  libelle={t(`verdicts.${v}`)}
                                />
                              </div>
                            );
                          })}
                        {item.demarreSousDerogation && (
                          <Badge variante="avertissement">{t("badges.sousDerogation")}</Badge>
                        )}
                      </div>
                      {peutGerer && (
                        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                          <BoutonActionTableau
                            icone={<Pencil />}
                            libelle={t("actions.modifier")}
                            onClick={() => setDossierEdition(item)}
                          />
                          <BoutonActionTableau
                            icone={<Trash2 />}
                            libelle={t("actions.supprimer")}
                            ton="erreur"
                            onClick={() => setDossierASupprimer(item)}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}

      <TiroirDossierEtudeFormulaire
        ouverte={formulaireCreationOuvert || dossierEdition !== null}
        projet={projet}
        dossierEdition={dossierEdition}
        elementsEtudes={elementsEtudes}
        elementsTravaux={elementsTravaux}
        onFermer={() => {
          setDossierEdition(null);
          onFermerCreation();
        }}
        onEnregistre={async (dossier, mode) => {
          setDossierEdition(null);
          onFermerCreation();
          toast.success(
            mode === "edition"
              ? t("edition.succes", { code: dossier.reference })
              : t("depot.succes", { code: dossier.reference }),
          );
          await invalidationComplete();
        }}
      />

      {dossierExamine && dossierEdition === null && (
        <TiroirExamenDossierEtude
          key={dossierExamine.id}
          projet={projet}
          dossier={dossierExamine}
          modifiable={modifiable}
          peutGerer={peutGerer}
          onModifier={() => setDossierEdition(dossierExamine)}
          onFermer={() => onDossierExamineIdChange(null)}
          onMaj={invalidationComplete}
        />
      )}

      <DialogueConfirmation
        ouvert={dossierASupprimer !== null}
        onFermer={() => setDossierASupprimer(null)}
        titre={
          dossierASupprimer
            ? t("suppression.titre", { code: dossierASupprimer.reference })
            : ""
        }
        description={t("suppression.description")}
        libelleConfirmer={t("suppression.action")}
        libelleAnnuler={tGenerique("annuler")}
        variante="destructive"
        enCours={suppression.isPending}
        onConfirmer={() => {
          if (dossierASupprimer) suppression.mutate(dossierASupprimer.id);
        }}
      />
    </section>
  );
}
