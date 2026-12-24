"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import {
  createColumnHelper,
  createExpandedRowModel,
  rowExpandingFeature,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import type { ColumnDef, ExpandedState, OnChangeFn } from "@tanstack/react-table";
import {
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Download,
  Eye,
  EyeOff,
  Lock,
  Pencil,
  Plus,
  Ruler,
  Settings2,
  TriangleAlert,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RefObject } from "react";
import { toast } from "sonner";

import { RechercheRapideElements } from "@/components/metier/RechercheRapideElements";
import {
  Badge,
  BoutonActionTableau,
  EtatChargement,
  EtatErreur,
  EtatVide,
  GroupeActionsTableau,
  TexteTronque,
  type ActionMenuTableau,
} from "@/components/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { lireVerrouEtudes } from "@/features/etudes/adaptateur";
import { cleVerrouEtudes } from "@/features/etudes/cles";
import { BoutonPermis, PERMISSIONS, useDroits } from "@/features/habilitations";
import {
  budgetEnVigueur,
  projetModifiable,
  sourcePlafondBudget,
} from "@/features/projets/regles";
import type { Projet } from "@/features/projets/types";
import { BandeauRupturesStock } from "@/features/stocks/components/BandeauRupturesStock";
import { ErreurApi } from "@/lib/api";
import { ABSENT, formaterMontant, formaterPourcentage } from "@/lib/format";
import { cn } from "@/lib/utils";

import { exporterArbre, lireArbre } from "../adaptateur";
import { cleArbre } from "../cles";
import {
  aCriteresRechercheActifs,
  aplatirArbreDecoupagePourRecherche,
  CRITERES_RECHERCHE_ELEMENTS_VIDES,
  filtrerArbreParIds,
  rechercherElements,
  type CriteresRechercheElements,
  type ElementRecherchable,
} from "../rechercheRapide";
import {
  arbreDepliable,
  arbreToutDeplie,
  codeDistinctDuNumero,
  compterCasesDesactivees,
  filtrerCasesActives,
  filtrerCasesParNature,
  sommeMontantsTravaux,
} from "../regles";
import type { CaseArbre } from "../types";
import { Ecart, Montant, Periode, Physique, Statut } from "./CellulesCase";
import { ReglagesNiveaux } from "./ReglagesNiveaux";
import { TiroirElement } from "./TiroirElement";

const FONCTIONNALITES = tableFeatures({
  rowExpandingFeature,
  expandedRowModel: createExpandedRowModel(),
});
const colonne = createColumnHelper<typeof FONCTIONNALITES, CaseArbre>();

/**
 * L'onglet Découpage d'un projet découpé : l'arbre en tableau (décision P6) — élément, niveau,
 * dates, montant, avancement physique, temporel, écart, statut — et le tiroir de la case.
 *
 * Chaque ligne s'ouvre et se replie ; un clic l'ouvre dans le tiroir, où sont les gestes. Les
 * cases que la personne voit seulement parce qu'elles mènent à son périmètre (`CHEMIN`) sont en
 * retrait, sans leurs données. Ordinateur et tablette ; sur téléphone, le tableau défile et le
 * tiroir se lit sans gestes (P16).
 */
export function VueArbre({ projet }: { projet: Projet }) {
  const t = useTranslations("decoupage.arbre");
  const tEtudesDevis = useTranslations("decoupage.etudesDevis");
  const tRecherche = useTranslations("rechercheElements");
  const { peutSurProjet, voitMontants } = useDroits();
  const [caseOuverte, setCaseOuverte] = useState<{ id: string; focusMesure?: boolean } | null>(
    null,
  );
  const [creationRacine, setCreationRacine] = useState(false);
  const [reglages, setReglages] = useState(false);
  const [deplie, setDeplie] = useState<ExpandedState>(true);
  const [afficherDesactivees, setAfficherDesactivees] = useState(true);
  const [criteresRecherche, setCriteresRecherche] = useState<CriteresRechercheElements>(
    CRITERES_RECHERCHE_ELEMENTS_VIDES,
  );
  const [elementSurligneId, setElementSurligneId] = useState<string | null>(null);
  const [demandeScroll, setDemandeScroll] = useState<{ id: string; nonce: number } | null>(null);

  const tableauConteneurRef = useRef<HTMLDivElement | null>(null);
  const timeoutSurligneRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const requete = useQuery({
    queryKey: cleArbre(projet.id),
    queryFn: ({ signal }) => lireArbre(projet.id, signal),
  });

  const requeteVerrou = useQuery({
    queryKey: cleVerrouEtudes(projet.id),
    queryFn: ({ signal }) => lireVerrouEtudes(projet.id, signal),
    enabled: projet.natureProjet === "PUBLIC",
  });

  const verrouEtudes = requeteVerrou.data ?? null;
  const bloqueGlobal = Boolean(verrouEtudes?.bloqueGlobal);
  const idsBloquesVerrou = useMemo(
    () => new Set(verrouEtudes?.elementsBloquesIds ?? []),
    [verrouEtudes],
  );

  const export_ = useMutation({
    mutationFn: async (format: "xlsx" | "csv") => {
      const fichier = await exporterArbre(projet.id, format);
      const lien = document.createElement("a");
      lien.href = URL.createObjectURL(fichier);
      lien.download = `decoupage-${projet.reference || projet.id}.${format}`;
      lien.click();
      URL.revokeObjectURL(lien.href);
    },
    onError: (erreur) =>
      toast.error(erreur instanceof ErreurApi && erreur.message ? erreur.message : t("erreurExport")),
  });

  useEffect(() => {
    return () => {
      if (timeoutSurligneRef.current) clearTimeout(timeoutSurligneRef.current);
    };
  }, []);

  useEffect(() => {
    if (!demandeScroll) return;
    const rafId = window.requestAnimationFrame(() => {
      const conteneur = tableauConteneurRef.current;
      if (!conteneur) return;
      const lignesElements = conteneur.querySelectorAll<HTMLElement>("[data-element-id]");
      for (const ligneEl of lignesElements) {
        if (ligneEl.dataset.elementId === demandeScroll.id) {
          ligneEl.scrollIntoView({ behavior: "smooth", block: "center" });
          break;
        }
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [demandeScroll]);

  const casesBrutes = useMemo(() => requete.data?.cases ?? [], [requete.data?.cases]);

  const casesTravaux = useMemo(
    () => filtrerCasesParNature(casesBrutes, "TRAVAUX"),
    [casesBrutes],
  );

  const elementsRecherchables = useMemo(
    () => aplatirArbreDecoupagePourRecherche(casesTravaux),
    [casesTravaux],
  );

  const resultatsRecherche = useMemo(
    () => rechercherElements(elementsRecherchables, criteresRecherche, { voitMontants }),
    [elementsRecherchables, criteresRecherche, voitMontants],
  );

  const idsCorrespondants = useMemo(
    () => new Set(resultatsRecherche.map((el) => el.id)),
    [resultatsRecherche],
  );

  const rechercheActive = useMemo(
    () => aCriteresRechercheActifs(criteresRecherche, { voitMontants }),
    [criteresRecherche, voitMontants],
  );

  const vueFiltreeActive = rechercheActive;

  const surAccederElement = useCallback(
    (el: ElementRecherchable) => {
      if (!el.estActif && !afficherDesactivees) {
        setAfficherDesactivees(true);
      }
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
    },
    [afficherDesactivees],
  );

  if (requete.isPending) return <EtatChargement />;
  if (requete.isError) return <EtatErreur onReessayer={() => void requete.refetch()} />;

  const arbre = requete.data;
  const peutDecouper = peutSurProjet(PERMISSIONS.DECOUPER, projet);
  const peutMesurer = peutSurProjet(PERMISSIONS.MESURER, projet) && projetModifiable(projet);
  const nbDesactivees = compterCasesDesactivees(casesTravaux);
  const casesApresActives = afficherDesactivees
    ? casesTravaux
    : filtrerCasesActives(casesTravaux);
  const casesVisibles = vueFiltreeActive
    ? filtrerArbreParIds(casesApresActives, idsCorrespondants)
    : casesApresActives;
  const deplieEffectif: ExpandedState = vueFiltreeActive ? true : deplie;
  const depliable = arbreDepliable(casesVisibles);
  const toutDeplie = arbreToutDeplie(casesVisibles, deplieEffectif);
  const plafondBudget = budgetEnVigueur(projet);
  const sourcePlafond = sourcePlafondBudget(projet);
  const totalTravaux = sommeMontantsTravaux(casesBrutes);
  const depassement =
    plafondBudget !== null && totalTravaux !== null && totalTravaux > plafondBudget
      ? totalTravaux - plafondBudget
      : null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="m-0 text-sm text-neutral-600">
          {arbre.avancementDisponible
            ? t(arbre.avancementPartiel ? "avancementPartiel" : "avancementProjet", {
                valeur: formaterPourcentage(arbre.avancement),
              })
            : t("avancementIndisponible")}
        </p>
        <div className="flex flex-wrap gap-2">
          {nbDesactivees > 0 && (
            <Button
              variant="outline"
              size="sm"
              aria-pressed={afficherDesactivees}
              onClick={() => setAfficherDesactivees((v) => !v)}
            >
              {afficherDesactivees ? <EyeOff /> : <Eye />}
              {afficherDesactivees
                ? t("masquerDesactivees", { nombre: nbDesactivees })
                : t("afficherDesactivees", { nombre: nbDesactivees })}
            </Button>
          )}
          {depliable && (
            <Button
              variant="outline"
              size="sm"
              disabled={vueFiltreeActive}
              onClick={() => setDeplie(toutDeplie ? {} : true)}
            >
              {toutDeplie ? <ChevronsDownUp /> : <ChevronsUpDown />}
              {toutDeplie ? t("toutReplier") : t("toutDeplier")}
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => setReglages((v) => !v)} aria-expanded={reglages}>
            <Settings2 />
            {t("reglagesNiveaux")}
          </Button>
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" disabled={export_.isPending}>
                <Download />
                {t("exporter")}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => export_.mutate("xlsx")}>{t("exporterExcel")}</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => export_.mutate("csv")}>{t("exporterCsv")}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <BoutonPermis
            size="sm"
            permis={peutDecouper}
            permission={PERMISSIONS.DECOUPER}
            onClick={() => setCreationRacine(true)}
          >
            <Plus />
            {t("ajouterRacine", {
              niveau: arbre.niveaux[0]?.libelle?.trim() || t("composantProjetDefaut"),
            })}
          </BoutonPermis>
        </div>
      </div>

      {!arbre.voitTout && (
        <Alert variant="information">
          <AlertDescription>{t("perimetreReduit")}</AlertDescription>
        </Alert>
      )}

      {voitMontants &&
        depassement !== null &&
        depassement > 0 &&
        plafondBudget !== null &&
        totalTravaux !== null &&
        sourcePlafond !== null && (
          <Alert variant="avertissement">
            <TriangleAlert />
            <AlertDescription>
              {t(
                sourcePlafond === "CONTRACTUEL"
                  ? "alerteDepassementContractuel"
                  : "alerteDepassementPrevisionnel",
                {
                  decoupage: formaterMontant(totalTravaux),
                  plafond: formaterMontant(plafondBudget),
                  ecart: formaterMontant(depassement),
                },
              )}
            </AlertDescription>
          </Alert>
        )}

      {reglages && <ReglagesNiveaux projet={projet} niveaux={arbre.niveaux} />}

      <BandeauRupturesStock projet={projet} />

      {casesTravaux.length > 0 && (
        <RechercheRapideElements
          elements={elementsRecherchables}
          criteres={criteresRecherche}
          onCriteresChange={setCriteresRecherche}
          voitMontants={voitMontants}
          onAccederElement={surAccederElement}
          resultatsPrecalcules={resultatsRecherche}
        />
      )}

      {casesVisibles.length === 0 ? (
        vueFiltreeActive ? (
          <EtatVide
            titre={tRecherche("aucunResultatVueFiltree")}
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setCriteresRecherche(CRITERES_RECHERCHE_ELEMENTS_VIDES);
                }}
              >
                {tRecherche("reinitialiserFiltres")}
              </Button>
            }
          />
        ) : (
          <EtatVide
            titre={tEtudesDevis("videTravauxTitre")}
            description={tEtudesDevis("videTravauxAide")}
            action={
              peutDecouper ? (
                <Button type="button" size="sm" onClick={() => setCreationRacine(true)}>
                  <Plus />
                  {tEtudesDevis("ajouterLotTravaux")}
                </Button>
              ) : undefined
            }
          />
        )
      ) : (
        <TableauArbre
          cases={casesVisibles}
          deplie={deplieEffectif}
          onDeplieChange={setDeplie}
          onOuvrir={(id) => setCaseOuverte({ id })}
          onOuvrirMesure={(id) => setCaseOuverte({ id, focusMesure: true })}
          peutMesurer={peutMesurer}
          bloqueGlobal={bloqueGlobal}
          idsBloquesVerrou={idsBloquesVerrou}
          elementSurligneId={elementSurligneId}
          conteneurRef={tableauConteneurRef}
        />
      )}

      <TiroirElement
        projet={projet}
        elementId={creationRacine ? null : (caseOuverte?.id ?? null)}
        creationSousParent={creationRacine ? { id: null, natureDefaut: "TRAVAUX" } : null}
        ongletInitial="general"
        focusMesure={caseOuverte?.focusMesure ?? false}
        onFermer={() => {
          setCaseOuverte(null);
          setCreationRacine(false);
        }}
      />
    </div>
  );
}

function TableauArbre({
  cases,
  deplie,
  onDeplieChange,
  onOuvrir,
  onOuvrirMesure,
  peutMesurer,
  bloqueGlobal,
  idsBloquesVerrou,
  elementSurligneId,
  conteneurRef,
}: {
  cases: CaseArbre[];
  deplie: ExpandedState;
  onDeplieChange: OnChangeFn<ExpandedState>;
  onOuvrir: (id: string) => void;
  onOuvrirMesure: (id: string) => void;
  peutMesurer: boolean;
  bloqueGlobal: boolean;
  idsBloquesVerrou: Set<string>;
  elementSurligneId: string | null;
  conteneurRef: RefObject<HTMLDivElement | null>;
}) {
  const t = useTranslations("decoupage.arbre");
  const { voitMontants } = useDroits();

  const colonnes = useMemo(
    () =>
      [
        colonne.display({
          id: "element",
          header: () => <TexteTronque texte={t("colonnes.element")} variante="colonne" />,
          cell: ({ row }) => {
            const une = row.original;
            const estVerrouillee =
              une.estFeuille &&
              une.estActif &&
              !une.cloture &&
              une.nature === "TRAVAUX" &&
              (bloqueGlobal || idsBloquesVerrou.has(une.id));
            return (
              <div
                className="flex w-full min-w-0 items-center gap-1.5"
                style={{ paddingLeft: `calc(var(--spacing) * ${row.depth * 5})` }}
              >
                {row.getCanExpand() ? (
                  <button
                    type="button"
                    onClick={(evenement) => {
                      evenement.stopPropagation();
                      row.toggleExpanded();
                    }}
                    aria-label={row.getIsExpanded() ? t("replier") : t("deplier")}
                    aria-expanded={row.getIsExpanded()}
                    className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded border-0 bg-transparent p-0 text-neutral-500 hover:bg-neutral-100"
                  >
                    {row.getIsExpanded() ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                  </button>
                ) : (
                  <span className="size-6 shrink-0" aria-hidden="true" />
                )}
                <span className="shrink-0 font-mono text-xs text-neutral-500 tabular-nums">
                  {une.numero}
                </span>
                {codeDistinctDuNumero(une) && (
                  <Badge variante="neutre" className="max-w-20 shrink-0" dansElementInteractif>
                    {une.code}
                  </Badge>
                )}
                <TexteTronque
                  texte={une.libelle}
                  variante="colonne"
                  dansElementInteractif
                  className={cn(
                    "min-w-0 flex-1",
                    une.estFeuille ? "text-neutral-800" : "font-semibold text-neutral-900",
                    une.acces === "CHEMIN" && "text-neutral-400",
                    !une.estActif && "font-normal text-neutral-500 line-through",
                  )}
                />
                {estVerrouillee && (
                  <Lock
                    className="size-3.5 shrink-0 text-avertissement"
                    aria-label={t("mesureVerrouilleeEtude")}
                  />
                )}
                {!une.estActif && (
                  <Badge variante="neutre" className="max-w-28 shrink-0" dansElementInteractif>
                    {t("etats.desactivee")}
                  </Badge>
                )}
              </div>
            );
          },
        }),
        colonne.display({
          id: "niveau",
          header: () => <TexteTronque texte={t("colonnes.niveau")} variante="colonne" />,
          cell: ({ row }) => (
            <TexteTronque
              texte={row.original.niveau.libelle ?? ABSENT}
              variante="colonne"
              className="text-neutral-600"
            />
          ),
        }),
        colonne.display({
          id: "dates",
          header: () => <TexteTronque texte={t("colonnes.dates")} variante="colonne" />,
          cell: ({ row }) =>
            row.original.acces === "COMPLET" ? (
              <Periode
                debut={row.original.dateDebutPrevue}
                fin={row.original.dateFinPrevue}
                calculees={row.original.datesCalculees}
              />
            ) : (
              ABSENT
            ),
        }),
        ...(voitMontants
          ? [
              colonne.display({
                id: "montant",
                header: () => <TexteTronque texte={t("colonnes.montant")} variante="colonne" />,
                cell: ({ row }) => (
                  <Montant une={row.original} voitMontants={voitMontants} format="milliers" />
                ),
              }),
            ]
          : []),
        colonne.display({
          id: "physique",
          header: () => <TexteTronque texte={t("colonnes.physique")} variante="colonne" />,
          cell: ({ row }) => <Physique une={row.original} />,
        }),
        colonne.display({
          id: "temporel",
          header: () => <TexteTronque texte={t("colonnes.temporel")} variante="colonne" />,
          cell: ({ row }) =>
            row.original.avancementTemporel === null ? ABSENT : formaterPourcentage(row.original.avancementTemporel),
        }),
        colonne.display({
          id: "ecart",
          header: () => <TexteTronque texte={t("colonnes.ecart")} variante="colonne" />,
          cell: ({ row }) => <Ecart valeur={row.original.ecart} />,
        }),
        colonne.display({
          id: "statut",
          header: () => <TexteTronque texte={t("colonnes.statut")} variante="colonne" />,
          cell: ({ row }) => <Statut une={row.original} variante="icone" />,
        }),
        colonne.display({
          id: "actions",
          header: () => <TexteTronque texte={t("colonnes.actions")} variante="colonne" />,
          cell: ({ row }) => {
            const une = row.original;
            const estVerrouillee =
              une.estFeuille &&
              une.estActif &&
              !une.cloture &&
              une.nature === "TRAVAUX" &&
              (bloqueGlobal || idsBloquesVerrou.has(une.id));
            const peutMesurerLigne =
              peutMesurer && une.estFeuille && une.estActif && !une.cloture && une.acces === "COMPLET";
            const actions: ActionMenuTableau[] = [];
            if (peutMesurerLigne) {
              actions.push({
                id: "mesurer",
                icone: estVerrouillee ? <Lock /> : <Ruler />,
                libelle: estVerrouillee ? t("mesureVerrouilleeEtude") : t("mesurerElement"),
                ton: estVerrouillee ? "avertissement" : "primaire",
                onClick: () => onOuvrirMesure(une.id),
              });
            }
            actions.push({
              id: "ouvrir",
              icone: <Pencil />,
              libelle: t("ouvrirElement"),
              onClick: () => onOuvrir(une.id),
            });
            return (
              <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
                <GroupeActionsTableau actions={actions} />
              </div>
            );
          },
        }),
      ] as ColumnDef<typeof FONCTIONNALITES, CaseArbre>[],
    [bloqueGlobal, idsBloquesVerrou, onOuvrir, onOuvrirMesure, peutMesurer, t, voitMontants],
  );

  const table = useTable(
    {
      features: FONCTIONNALITES,
      columns: colonnes,
      data: cases,
      getRowId: (une) => une.id,
      getSubRows: (une) => une.enfants,
      state: { expanded: deplie },
      onExpandedChange: onDeplieChange,
    },
    (state) => ({ expanded: state.expanded }),
  );

  const largeursColonnes: Record<string, string> = {
    element: "w-[330px]",
    niveau: "w-[130px]",
    dates: "w-[195px]",
    montant: "w-[130px]",
    physique: "w-[100px]",
    temporel: "w-[96px]",
    ecart: "w-[92px]",
    statut: "w-[68px]",
    actions: "w-[96px]",
  };

  const lignesDepliees = table.getExpandedRowModel().rows;

  return (
    <div ref={conteneurRef}>
      <div className="hidden overflow-x-auto rounded-cadre border border-solid border-neutral-200 bg-neutral-0 md:block">
        <Table className={cn("w-full table-fixed", voitMontants ? "min-w-[1237px]" : "min-w-[1107px]")}>
          <TableHeader>
            {table.getHeaderGroups().map((groupe) => (
              <TableRow key={groupe.id} className="hover:bg-transparent">
                {groupe.headers.map((entete) => (
                  <TableHead
                    key={entete.id}
                    className={cn("overflow-hidden whitespace-nowrap", largeursColonnes[entete.column.id])}
                  >
                    {entete.isPlaceholder ? null : <table.FlexRender header={entete} />}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {lignesDepliees.map((ligne) => {
              const surlignee = elementSurligneId === ligne.original.id;
              return (
                <TableRow
                  key={ligne.id}
                  data-element-id={ligne.original.id}
                  onClick={() => onOuvrir(ligne.original.id)}
                  className={cn(
                    "cursor-pointer transition-colors",
                    ligne.depth === 0 && "bg-neutral-50",
                    !ligne.original.estActif && "bg-neutral-50/70 opacity-65",
                    surlignee && "bg-primary-50 opacity-100 ring-2 ring-inset ring-primary-500",
                  )}
                >
                  {ligne.getAllCells().map((cellule) => (
                    <TableCell
                      key={cellule.id}
                      className={cn("overflow-hidden py-2", largeursColonnes[cellule.column.id])}
                    >
                      <table.FlexRender cell={cellule} />
                    </TableCell>
                  ))}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <div className="flex flex-col gap-2 md:hidden">
        {lignesDepliees.map((ligne) => {
          const une = ligne.original;
          const surlignee = elementSurligneId === une.id;
          const estVerrouillee =
            une.estFeuille &&
            une.estActif &&
            !une.cloture &&
            une.nature === "TRAVAUX" &&
            (bloqueGlobal || idsBloquesVerrou.has(une.id));
          const peutMesurerLigne =
            peutMesurer && une.estFeuille && une.estActif && !une.cloture && une.acces === "COMPLET";
          return (
            <div
              key={ligne.id}
              data-element-id={une.id}
              role="button"
              tabIndex={0}
              onClick={() => onOuvrir(une.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onOuvrir(une.id);
                }
              }}
              style={{ marginLeft: `${Math.min(ligne.depth, 3) * 12}px` }}
              className={cn(
                "flex cursor-pointer flex-col gap-2 rounded-cadre border border-solid border-neutral-200 bg-neutral-0 p-3 text-left transition-colors",
                ligne.depth === 0 && "bg-neutral-50",
                !une.estActif && "opacity-65",
                surlignee && "border-primary-500 bg-primary-50",
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 flex-1 items-start gap-1.5">
                  {ligne.getCanExpand() && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        ligne.toggleExpanded();
                      }}
                      aria-label={ligne.getIsExpanded() ? t("replier") : t("deplier")}
                      className="flex size-7 shrink-0 items-center justify-center rounded border-0 bg-transparent p-0 text-neutral-600"
                    >
                      {ligne.getIsExpanded() ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                    </button>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-xs text-neutral-500">
                      {une.numero && <span className="font-mono">{une.numero}</span>}
                      <span>{une.niveau.libelle ?? ABSENT}</span>
                      {estVerrouillee && (
                        <Lock
                          className="size-3.5 shrink-0 text-avertissement"
                          aria-label={t("mesureVerrouilleeEtude")}
                        />
                      )}
                    </div>
                    <p
                      className={cn(
                        "m-0 mt-0.5 text-sm leading-snug",
                        une.estFeuille ? "text-neutral-800" : "font-semibold text-neutral-900",
                        !une.estActif && "line-through",
                      )}
                    >
                      {une.libelle}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1" onClick={(e) => e.stopPropagation()}>
                  {peutMesurerLigne && (
                    <BoutonActionTableau
                      icone={estVerrouillee ? <Lock /> : <Ruler />}
                      libelle={estVerrouillee ? t("mesureVerrouilleeEtude") : t("mesurerElement")}
                      ton={estVerrouillee ? "avertissement" : "primaire"}
                      onClick={() => onOuvrirMesure(une.id)}
                    />
                  )}
                  <Statut une={une} variante="icone" />
                </div>
              </div>

              {une.acces === "COMPLET" && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 pt-2 text-xs">
                  <Periode
                    debut={une.dateDebutPrevue}
                    fin={une.dateFinPrevue}
                    calculees={une.datesCalculees}
                  />
                  <div className="flex items-center gap-2 tabular-nums">
                    {voitMontants && <Montant une={une} voitMontants={voitMontants} format="milliers" />}
                    <Physique une={une} />
                    <Ecart valeur={une.ecart} />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
