"use client";

import {
  AlertTriangle,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Crosshair,
  Diamond,
  FileCode2,
  GanttChart,
  Maximize2,
  Minimize2,
  Printer,
} from "lucide-react";
import { useTranslations } from "next-intl";
import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { MouseEvent, PointerEvent as ReactPointerEvent, ReactNode } from "react";

import { RechercheRapideElements } from "@/components/metier/RechercheRapideElements";
import { Badge, EtatVide, TexteTronque } from "@/components/ui";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MenuExport, type ExportTableau } from "@/components/ui/export-tableau";
import {
  aCriteresRechercheActifs,
  aplatirArbrePlanningPourRecherche,
  CRITERES_RECHERCHE_ELEMENTS_VIDES,
  filtrerArbreParIds,
  rechercherElements,
  type CriteresRechercheElements,
  type ElementRecherchable,
} from "@/features/decoupage/rechercheRapide";
import { useDroits } from "@/features/habilitations";
import {
  ABSENT,
  ecartDepuisRetard,
  formaterDate,
  formaterEcartAvancement,
  formaterPourcentage,
  tonEcartAvancement,
} from "@/lib/format";
import { cn } from "@/lib/utils";

import {
  aplatirArbrePlanning,
  calculerBornesGantt,
  calculerFlechesDependances,
  calculerGeometrieBarre,
  calculerPositionAujourdhui,
  collecterIdsParents,
  construireLignesExportPlanning,
  datesEffectivesCase,
  ECHELLES_GANTT,
  estCaseEnRetard,
  filtrerArbrePlanning,
  formaterEtiquetteDependance,
  genererGraduationsGantt,
  HAUTEUR_ENTETE_GANTT,
  HAUTEUR_LIGNE_GANTT,
  trouverCaseParId,
} from "../regles";
import type {
  CasePlanning,
  EchelleGantt,
  FormatPdfPlanning,
  GeometrieBarreGantt,
  LigneExportPlanning,
  LigneGantt,
  PlanningGantt,
} from "../types";
import { ModaleApercuPdfPlanning } from "./ModaleApercuPdfPlanning";
import { ModaleExportMsProject } from "./ModaleExportMsProject";

const VIEWBOX_MARQUEUR = "0 0 8 8";
const CHEMIN_MARQUEUR = "M 0 1 L 7 4 L 0 7 Z";
const POINTILLES_AUJOURDHUI = "4 3";
const POINTILLES_DEPENDANCE = "3 3";
const ORIENTATION_AUTO = "auto";
const ANCRAGE_DEBUT = "start";
const ANCRAGE_MILIEU = "middle";
const LIGNE_BASE_CENTRE = "central";
const LARGEUR_COLONNE_ARBRE_DEFAUT = 320;
const LARGEUR_COLONNE_MIN = 220;
const LARGEUR_COLONNE_MAX = 520;
const MEDIA_MOBILE = "(max-width: 767px)";

function abonnerMobile(callback: () => void): () => void {
  const mql = window.matchMedia(MEDIA_MOBILE);
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function lireEstMobile(): boolean {
  return typeof window !== "undefined" && window.matchMedia(MEDIA_MOBILE).matches;
}

interface EtatInfobulle {
  ligne: LigneGantt;
  geometrie: GeometrieBarreGantt;
  clientX: number;
  clientY: number;
}

interface ControleurInfobulle {
  afficher: (
    ligne: LigneGantt,
    geometrie: GeometrieBarreGantt,
    clientX: number,
    clientY: number,
  ) => void;
  deplacer: (clientX: number, clientY: number) => void;
  masquer: () => void;
}

export interface PropsDiagrammeGantt {
  planning: PlanningGantt;
  /** Identifiant du projet permettant les exports PDF A3 et Microsoft Project (.xml). */
  projetId?: string;
  /** Nom du projet utilisé pour le titre et le nom de fichier de l'export CSV/PDF. */
  nomProjet?: string;
  /** Mode aperçu sans édition au clic (ex. prévisualisation d'un import MS Project). */
  lectureSeule?: boolean;
  /** Masque le menu d'export CSV/PDF (utile dans la modale d'aperçu). */
  masquerExport?: boolean;
  /** Échelle initiale (par défaut `SEMAINE`). */
  echelleInitiale?: EchelleGantt;
  /** Hauteur de la zone défilante (`normal` sur écran dédié, `compact` en aperçu). */
  taille?: "normal" | "compact";
  /** Identifiant de la tâche actuellement ouverte dans le tiroir d'édition. */
  caseSelectionneeId?: string | null;
  /** Appelé au clic sur une case accessible en mode interactif. */
  onSelectionnerCase?: (caseItem: CasePlanning) => void;
  /** Boutons supplémentaires placés dans la barre d'outils du Gantt. */
  actionsBarreOutils?: ReactNode;
}

function cheminEnveloppeParent(x: number, yHaut: number, largeur: number): string {
  const xFin = x + largeur;
  const hBarre = 7;
  const hPatte = 13;
  const lPatte = Math.min(6, largeur / 3);
  return (
    `M ${x} ${yHaut} ` +
    `L ${xFin} ${yHaut} ` +
    `L ${xFin} ${yHaut + hPatte} ` +
    `L ${xFin - lPatte} ${yHaut + hBarre} ` +
    `L ${x + lPatte} ${yHaut + hBarre} ` +
    `L ${x} ${yHaut + hPatte} Z`
  );
}

function cheminLosange(cx: number, cy: number, rayon: number): string {
  return (
    `M ${cx} ${cy - rayon} ` +
    `L ${cx + rayon} ${cy} ` +
    `L ${cx} ${cy + rayon} ` +
    `L ${cx - rayon} ${cy} Z`
  );
}

function cheminTriangleTheorique(cx: number, yHaut: number): string {
  return `M ${cx - 4} ${yHaut - 4} L ${cx + 4} ${yHaut - 4} L ${cx} ${yHaut} Z`;
}

function estTerminee(item: CasePlanning): boolean {
  return item.statut === "TERMINE" || item.statut === "CLOTURE" || item.avancement === 100;
}

/**
 * Diagramme de Gantt SVG interactif avec panneau d'arborescence synchronisé.
 *
 * Un seul conteneur défilant porte la colonne gauche en `sticky left-0` et l'en-tête
 * temporel en `sticky top-0` : l'alignement vertical entre lignes de l'arbre et barres SVG
 * reste exact au pixel près sans synchronisation JavaScript sujette aux décalages.
 */
export function DiagrammeGantt({
  planning,
  projetId,
  nomProjet,
  lectureSeule = false,
  masquerExport = false,
  echelleInitiale = "SEMAINE",
  taille = "normal",
  caseSelectionneeId = null,
  onSelectionnerCase,
  actionsBarreOutils,
}: PropsDiagrammeGantt) {
  const t = useTranslations("planning");
  const { voitMontants: droitVoirMontants, connus: droitsConnus } = useDroits();
  const voitMontants = droitsConnus
    ? droitVoirMontants && planning.importMsProject.peutVoirMontants
    : planning.importMsProject.peutVoirMontants;

  const prefixeId = useId();
  const conteneurRef = useRef<HTMLDivElement | null>(null);
  const infobulleRef = useRef<ControleurInfobulle | null>(null);
  const timeoutSurligneRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const estMobile = useSyncExternalStore(abonnerMobile, lireEstMobile, () => false);
  const [vueForcee, setVueForcee] = useState<"agenda" | "frise" | null>(null);
  const modeVue: "agenda" | "frise" = vueForcee ?? (estMobile ? "agenda" : "frise");

  const [largeurColonne, setLargeurColonne] = useState<number>(LARGEUR_COLONNE_ARBRE_DEFAUT);
  const [echelle, setEchelle] = useState<EchelleGantt>(echelleInitiale);
  const [criteresRecherche, setCriteresRecherche] = useState<CriteresRechercheElements>(
    CRITERES_RECHERCHE_ELEMENTS_VIDES,
  );
  const [retardsUniquement, setRetardsUniquement] = useState(false);
  const [noeudsReplies, setNoeudsReplies] = useState<Set<string>>(() => new Set());
  const [elementSurligneId, setElementSurligneId] = useState<string | null>(null);
  const [demandeScroll, setDemandeScroll] = useState<{ id: string; nonce: number } | null>(null);
  const [survolId, setSurvolId] = useState<string | null>(null);
  const [formatPdfOuvert, setFormatPdfOuvert] = useState<FormatPdfPlanning | null>(null);
  const [exportMsProjectOuvert, setExportMsProjectOuvert] = useState(false);
  const [pleinEcran, setPleinEcran] = useState(false);

  useEffect(() => {
    if (!pleinEcran) return;
    const ancienOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !formatPdfOuvert && !exportMsProjectOuvert) {
        setPleinEcran(false);
      }
    };
    window.addEventListener("keydown", surTouche);
    return () => {
      document.body.style.overflow = ancienOverflow;
      window.removeEventListener("keydown", surTouche);
    };
  }, [exportMsProjectOuvert, formatPdfOuvert, pleinEcran]);

  useEffect(() => {
    return () => {
      if (timeoutSurligneRef.current) clearTimeout(timeoutSurligneRef.current);
    };
  }, []);

  const tousIdsParents = useMemo(() => collecterIdsParents(planning.cases), [planning.cases]);

  const elementsRecherchables = useMemo(
    () => aplatirArbrePlanningPourRecherche(planning.cases),
    [planning.cases],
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

  const casesFiltrees = useMemo(() => {
    const base = vueFiltreeActive
      ? filtrerArbreParIds(planning.cases, idsCorrespondants)
      : planning.cases;
    return retardsUniquement
      ? filtrerArbrePlanning(base, { recherche: "", retardsUniquement: true })
      : base;
  }, [idsCorrespondants, planning.cases, retardsUniquement, vueFiltreeActive]);

  // En présence d'un filtre actif sur la vue ou d'un filtre retard, on déplie toutes les branches correspondantes.
  const filtreActif = vueFiltreeActive || retardsUniquement;
  const noeudsDeplies = useMemo(() => {
    if (filtreActif) return new Set(collecterIdsParents(casesFiltrees));
    const resultat = new Set<string>();
    for (const id of tousIdsParents) {
      if (!noeudsReplies.has(id)) resultat.add(id);
    }
    return resultat;
  }, [casesFiltrees, filtreActif, noeudsReplies, tousIdsParents]);

  const lignes = useMemo(
    () => aplatirArbrePlanning(casesFiltrees, noeudsDeplies),
    [casesFiltrees, noeudsDeplies],
  );

  const nombreRetardsTotal = useMemo(() => {
    let compteur = 0;
    function compter(liste: readonly CasePlanning[]) {
      for (const item of liste) {
        if (item.estFeuille && estCaseEnRetard(item)) compteur += 1;
        compter(item.enfants);
      }
    }
    compter(planning.cases);
    return compteur;
  }, [planning.cases]);

  const bornes = useMemo(
    () =>
      calculerBornesGantt(
        planning.cases,
        planning.aujourdhui,
        planning.projetDebut,
        planning.projetFin,
        echelle,
      ),
    [planning.cases, planning.aujourdhui, planning.projetDebut, planning.projetFin, echelle],
  );

  const graduations = useMemo(() => genererGraduationsGantt(bornes, echelle), [bornes, echelle]);

  const geometrieParId = useMemo(() => {
    const carte = new Map<string, GeometrieBarreGantt>();
    for (const ligne of lignes) {
      const geo = calculerGeometrieBarre(ligne.caseItem, bornes);
      if (geo) carte.set(ligne.caseItem.id, geo);
    }
    return carte;
  }, [lignes, bornes]);

  const fleches = useMemo(
    () => calculerFlechesDependances(planning.dependances, lignes, geometrieParId, HAUTEUR_LIGNE_GANTT),
    [planning.dependances, lignes, geometrieParId],
  );

  const xAujourdhui = useMemo(
    () => calculerPositionAujourdhui(planning.aujourdhui, bornes),
    [planning.aujourdhui, bornes],
  );

  const hauteurCorps = Math.max(HAUTEUR_LIGNE_GANTT, lignes.length * HAUTEUR_LIGNE_GANTT);

  const toutReplie = tousIdsParents.length > 0 && noeudsReplies.size >= tousIdsParents.length;

  const basculerNoeud = useCallback((id: string) => {
    setNoeudsReplies((precedent) => {
      const suivant = new Set(precedent);
      if (suivant.has(id)) suivant.delete(id);
      else suivant.add(id);
      return suivant;
    });
  }, []);

  const basculerTout = useCallback(() => {
    if (toutReplie) {
      setNoeudsReplies(new Set());
    } else {
      setNoeudsReplies(new Set(tousIdsParents));
    }
  }, [toutReplie, tousIdsParents]);

  const centrerSurAujourdhui = useCallback(() => {
    const conteneur = conteneurRef.current;
    if (!conteneur || xAujourdhui === null) return;
    const largeurVisibleFrise = Math.max(200, conteneur.clientWidth - largeurColonne);
    const cibleScroll = Math.max(0, xAujourdhui - largeurVisibleFrise / 2);
    conteneur.scrollTo({ left: cibleScroll, behavior: "smooth" });
  }, [largeurColonne, xAujourdhui]);

  const demarrerRedimensionnement = useCallback(
    (evenement: ReactPointerEvent<HTMLDivElement>) => {
      evenement.preventDefault();
      const xDepart = evenement.clientX;
      const largeurDepart = largeurColonne;

      function surDeplacement(e: PointerEvent) {
        const delta = e.clientX - xDepart;
        setLargeurColonne(
          Math.min(LARGEUR_COLONNE_MAX, Math.max(LARGEUR_COLONNE_MIN, largeurDepart + delta)),
        );
      }

      function arreter() {
        window.removeEventListener("pointermove", surDeplacement);
        window.removeEventListener("pointerup", arreter);
      }

      window.addEventListener("pointermove", surDeplacement);
      window.addEventListener("pointerup", arreter);
    },
    [largeurColonne],
  );

  const lignesRef = useRef(lignes);
  const geometrieParIdRef = useRef(geometrieParId);

  useEffect(() => {
    lignesRef.current = lignes;
    geometrieParIdRef.current = geometrieParId;
  }, [lignes, geometrieParId]);

  const surAccederElement = useCallback(
    (el: ElementRecherchable) => {
      if (el.cheminAncetresIds.length > 0) {
        setNoeudsReplies((precedent) => {
          const suivant = new Set(precedent);
          for (const idAncetre of el.cheminAncetresIds) {
            suivant.delete(idAncetre);
          }
          return suivant;
        });
      }
      if (retardsUniquement && !trouverCaseParId(casesFiltrees, el.id)) {
        setRetardsUniquement(false);
      }
      if (timeoutSurligneRef.current) clearTimeout(timeoutSurligneRef.current);
      setElementSurligneId(el.id);
      timeoutSurligneRef.current = setTimeout(() => {
        setElementSurligneId(null);
      }, 3000);
      setDemandeScroll((precedent) => ({ id: el.id, nonce: (precedent?.nonce ?? 0) + 1 }));
    },
    [casesFiltrees, retardsUniquement],
  );

  useEffect(() => {
    if (!demandeScroll) return;
    const rafId = window.requestAnimationFrame(() => {
      const conteneur = conteneurRef.current;
      if (!conteneur) return;
      const indexLigne = lignesRef.current.findIndex(
        (ligne) => ligne.caseItem.id === demandeScroll.id,
      );
      if (indexLigne === -1) return;

      const hauteurVisibleCorps = Math.max(
        HAUTEUR_LIGNE_GANTT,
        conteneur.clientHeight - HAUTEUR_ENTETE_GANTT,
      );
      const topCible = Math.max(
        0,
        indexLigne * HAUTEUR_LIGNE_GANTT - hauteurVisibleCorps / 2 + HAUTEUR_LIGNE_GANTT / 2,
      );
      const geo = geometrieParIdRef.current.get(demandeScroll.id);
      const largeurVisibleFrise = Math.max(200, conteneur.clientWidth - largeurColonne);
      const leftCible = geo
        ? Math.max(0, geo.x - largeurVisibleFrise / 3)
        : conteneur.scrollLeft;

      conteneur.scrollTo({
        top: topCible,
        left: leftCible,
        behavior: "smooth",
      });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [demandeScroll, largeurColonne]);

  const lignesExport = useMemo(() => construireLignesExportPlanning(lignes), [lignes]);
  const idsVueActuellePdf = useMemo(
    () => lignes.map((ligne) => ligne.caseItem.id),
    [lignes],
  );
  const vueActuelleDifferente = filtreActif || noeudsReplies.size > 0;

  const configurationExport = useMemo<ExportTableau<LigneExportPlanning>>(
    () => ({
      titre: nomProjet
        ? t("export.titreProjet", { projet: nomProjet })
        : t("export.titreDefaut"),
      nomFichier: t("export.nomFichier"),
      colonnes: [
        { entete: t("export.colonnes.numero"), valeur: (ligne) => ligne.numero },
        { entete: t("export.colonnes.libelle"), valeur: (ligne) => ligne.libelle },
        { entete: t("export.colonnes.niveau"), valeur: (ligne) => ligne.niveau },
        { entete: t("export.colonnes.type"), valeur: (ligne) => t(`export.types.${ligne.type}`) },
        { entete: t("export.colonnes.debut"), valeur: (ligne) => ligne.debut },
        { entete: t("export.colonnes.fin"), valeur: (ligne) => ligne.fin },
        { entete: t("export.colonnes.debutBaseline"), valeur: (ligne) => ligne.debutBaseline },
        { entete: t("export.colonnes.finBaseline"), valeur: (ligne) => ligne.finBaseline },
        { entete: t("export.colonnes.avancement"), valeur: (ligne) => ligne.avancement },
        {
          entete: t("export.colonnes.avancementTemporel"),
          valeur: (ligne) => ligne.avancementTemporel,
        },
        { entete: t("export.colonnes.deltaRetard"), valeur: (ligne) => ecartDepuisRetard(ligne.deltaRetard) },
        {
          entete: t("export.colonnes.statut"),
          valeur: (ligne) =>
            t.has(`statuts.${ligne.statut}`) ? t(`statuts.${ligne.statut}`) : ligne.statut,
        },
      ],
    }),
    [nomProjet, t],
  );

  const surEntreeBarre = useCallback(
    (evenement: MouseEvent<SVGGElement>, ligne: LigneGantt, geometrie: GeometrieBarreGantt) => {
      setSurvolId(ligne.caseItem.id);
      infobulleRef.current?.afficher(ligne, geometrie, evenement.clientX, evenement.clientY);
    },
    [],
  );

  const surMouvementBarre = useCallback((evenement: MouseEvent<SVGGElement>) => {
    infobulleRef.current?.deplacer(evenement.clientX, evenement.clientY);
  }, []);

  const surSortieBarre = useCallback(() => {
    setSurvolId(null);
    infobulleRef.current?.masquer();
  }, []);

  const ouvrirTache = useCallback(
    (caseItem: CasePlanning) => {
      if (lectureSeule || caseItem.acces !== "COMPLET" || !onSelectionnerCase) return;
      onSelectionnerCase(caseItem);
    },
    [lectureSeule, onSelectionnerCase],
  );

  const ouvrirPdfA3 = useCallback(() => setFormatPdfOuvert("A3"), []);
  const ouvrirPdfA4 = useCallback(() => setFormatPdfOuvert("A4"), []);

  const idMarqueurOk = `${prefixeId}-fleche-ok`;
  const idMarqueurKo = `${prefixeId}-fleche-ko`;
  const idMarqueurNeutre = `${prefixeId}-fleche-neutre`;

  return (
    <div
      className={cn(
        "flex flex-col overflow-hidden border border-solid border-neutral-200 bg-neutral-0 shadow-sm",
        pleinEcran ? "fixed inset-0 z-50 rounded-none" : "rounded-cadre",
      )}
    >
      {/* Barre d'outils du Gantt */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-0 border-b border-solid border-neutral-200 bg-neutral-50 px-4 py-3">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          {/* Recherche rapide multicritères */}
          <RechercheRapideElements
            elements={elementsRecherchables}
            criteres={criteresRecherche}
            onCriteresChange={setCriteresRecherche}
            voitMontants={voitMontants}
            onAccederElement={surAccederElement}
            resultatsPrecalcules={resultatsRecherche}
            className="min-w-0 flex-1 sm:flex-initial"
          />

          {/* Filtre retards */}
          <Button
            type="button"
            variant={retardsUniquement ? "default" : "outline"}
            size="sm"
            aria-pressed={retardsUniquement}
            onClick={() => setRetardsUniquement((v) => !v)}
            className={cn(
              "h-9 gap-1.5",
              retardsUniquement && "bg-erreur text-neutral-0 hover:bg-erreur/90",
            )}
          >
            <AlertTriangle className="size-4" aria-hidden="true" />
            <span>{t("barreOutils.filtreRetards")}</span>
            {nombreRetardsTotal > 0 && (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-xs font-semibold tabular-nums",
                  retardsUniquement
                    ? "bg-neutral-0/20 text-neutral-0"
                    : "bg-erreur-fond text-erreur",
                )}
              >
                {nombreRetardsTotal}
              </span>
            )}
          </Button>

          {/* Replier / Déplier tout */}
          {tousIdsParents.length > 0 && modeVue === "frise" && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={basculerTout}
              disabled={filtreActif}
              aria-label={toutReplie ? t("barreOutils.deplierTout") : t("barreOutils.replierTout")}
              className="h-9 gap-1.5"
            >
              {toutReplie ? (
                <ChevronsUpDown className="size-4" aria-hidden="true" />
              ) : (
                <ChevronsDownUp className="size-4" aria-hidden="true" />
              )}
              <span className="max-md:hidden">
                {toutReplie ? t("barreOutils.deplierTout") : t("barreOutils.replierTout")}
              </span>
            </Button>
          )}
        </div>

        {/* Mode Agenda/Frise sur mobile + Zoom + Aujourd'hui + Export */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label={t("agenda.basculerVueAria")}
            className="inline-flex items-center rounded-md border border-solid border-neutral-200 bg-neutral-0 p-0.5 md:hidden"
          >
            <button
              type="button"
              aria-pressed={modeVue === "agenda"}
              onClick={() => setVueForcee("agenda")}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1 rounded border-0 px-2.5 py-1 text-xs font-medium transition-colors",
                modeVue === "agenda"
                  ? "bg-primary-500 text-neutral-0 shadow-xs"
                  : "bg-transparent text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900",
              )}
            >
              <CalendarDays className="size-3.5" aria-hidden="true" />
              <span>{t("agenda.modeAgenda")}</span>
            </button>
            <button
              type="button"
              aria-pressed={modeVue === "frise"}
              onClick={() => setVueForcee("frise")}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1 rounded border-0 px-2.5 py-1 text-xs font-medium transition-colors",
                modeVue === "frise"
                  ? "bg-primary-500 text-neutral-0 shadow-xs"
                  : "bg-transparent text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900",
              )}
            >
              <GanttChart className="size-3.5" aria-hidden="true" />
              <span>{t("agenda.modeFrise")}</span>
            </button>
          </div>

          {modeVue === "frise" && (
            <>
              <div
                role="group"
                aria-label={t("barreOutils.echelleAria")}
                className="inline-flex items-center rounded-md border border-solid border-neutral-200 bg-neutral-0 p-0.5"
              >
                {ECHELLES_GANTT.map((option) => {
                  const active = echelle === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setEchelle(option)}
                      className={cn(
                        "cursor-pointer rounded border-0 px-2.5 py-1 text-xs font-medium transition-colors",
                        active
                          ? "bg-primary-500 text-neutral-0 shadow-xs"
                          : "bg-transparent text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900",
                      )}
                    >
                      {t(`echelles.${option}`)}
                    </button>
                  );
                })}
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={centrerSurAujourdhui}
                disabled={xAujourdhui === null}
                className="h-9 gap-1.5"
              >
                <Crosshair className="size-4" aria-hidden="true" />
                <span>{t("barreOutils.aujourdhui")}</span>
              </Button>
            </>
          )}

          {!masquerExport && (
            <>
              {projetId && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button type="button" variant="outline" size="sm" className="h-9 gap-1.5">
                      <Printer className="size-4" aria-hidden="true" />
                      <span>{t("barreOutils.actions")}</span>
                      <ChevronDown className="size-3.5 text-neutral-500" aria-hidden="true" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={ouvrirPdfA3}>
                      <Printer className="size-4" aria-hidden="true" />
                      {t("export.imprimerA3")}
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={ouvrirPdfA4}>
                      <Printer className="size-4" aria-hidden="true" />
                      {t("export.imprimerA4")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              <MenuExport
                exporter={configurationExport}
                lignes={lignesExport}
                actionsMenuHaut={
                  projetId ? (
                    <DropdownMenuItem onSelect={() => setExportMsProjectOuvert(true)}>
                      <FileCode2 className="size-4" aria-hidden="true" />
                      {t("export.exporterMsProject")}
                    </DropdownMenuItem>
                  ) : undefined
                }
              />
              {projetId && (
                <>
                  {formatPdfOuvert !== null && (
                    <ModaleApercuPdfPlanning
                      key={formatPdfOuvert}
                      projetId={projetId}
                      nomProjet={nomProjet}
                      formatInitial={formatPdfOuvert}
                      echelleInitiale={echelle}
                      aujourdhui={planning.aujourdhui}
                      projetDebut={planning.projetDebut}
                      projetFin={planning.projetFin}
                      elementsIdsVueActuelle={idsVueActuellePdf}
                      vueActuelleDifferente={vueActuelleDifferente}
                      ouverte
                      onFermer={() => setFormatPdfOuvert(null)}
                    />
                  )}
                  <ModaleExportMsProject
                    projetId={projetId}
                    nomProjet={nomProjet}
                    voitMontants={voitMontants}
                    ouverte={exportMsProjectOuvert}
                    onFermer={() => setExportMsProjectOuvert(false)}
                  />
                </>
              )}
            </>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-pressed={pleinEcran}
            onClick={() => setPleinEcran((v) => !v)}
            className="h-9 gap-1.5"
          >
            {pleinEcran ? (
              <Minimize2 className="size-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="size-4" aria-hidden="true" />
            )}
            <span className="max-sm:hidden">
              {pleinEcran ? t("barreOutils.quitterPleinEcran") : t("barreOutils.pleinEcran")}
            </span>
          </Button>

          {actionsBarreOutils}
        </div>
      </div>

      {/* Corps du Gantt : état vide filtré, Vue Agenda mobile ou frise SVG synchronisée */}
      {lignes.length === 0 ? (
        <EtatVide
          titre={t("gantt.aucunResultatTitre")}
          description={t("gantt.aucunResultatDescription")}
          action={
            filtreActif ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setCriteresRecherche(CRITERES_RECHERCHE_ELEMENTS_VIDES);
                  setRetardsUniquement(false);
                }}
              >
                {t("barreOutils.reinitialiserFiltres")}
              </Button>
            ) : undefined
          }
        />
      ) : modeVue === "agenda" ? (
        <VueAgendaChantier
          cases={casesFiltrees}
          uniteAvancement={planning.uniteAvancement}
          lectureSeule={lectureSeule}
          caseSelectionneeId={caseSelectionneeId}
          onSelectionnerCase={ouvrirTache}
        />
      ) : (
        <div
          ref={conteneurRef}
          className={cn(
            "relative w-full overflow-auto bg-neutral-0",
            pleinEcran
              ? "min-h-0 flex-1"
              : taille === "compact"
                ? "max-h-[380px]"
                : "max-h-[68vh]",
          )}
        >
          <div
            className="relative flex flex-col"
            style={{ width: largeurColonne + bornes.largeurTotalePx }}
          >
            {/* En-tête collant en haut */}
            <div
              className="sticky top-0 z-30 flex border-0 border-b border-solid border-neutral-200 bg-neutral-50"
              style={{ height: HAUTEUR_ENTETE_GANTT }}
            >
              {/* Coin supérieur gauche (collant à gauche et en haut + poignée de redimensionnement) */}
              <div
                className="sticky left-0 z-40 flex shrink-0 items-center justify-between border-0 border-r border-solid border-neutral-200 bg-neutral-50 px-3 text-xs font-semibold tracking-wide text-neutral-600 uppercase"
                style={{ width: largeurColonne, height: HAUTEUR_ENTETE_GANTT }}
              >
                <span>{t("gantt.colonneTache")}</span>
                <span>{t("gantt.colonneAvancement")}</span>
                <div
                  role="separator"
                  aria-orientation="vertical"
                  aria-label={t("gantt.redimensionnerColonne")}
                  aria-valuenow={largeurColonne}
                  aria-valuemin={LARGEUR_COLONNE_MIN}
                  aria-valuemax={LARGEUR_COLONNE_MAX}
                  tabIndex={0}
                  onPointerDown={demarrerRedimensionnement}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowLeft") {
                      e.preventDefault();
                      setLargeurColonne((l) => Math.max(LARGEUR_COLONNE_MIN, l - 20));
                    } else if (e.key === "ArrowRight") {
                      e.preventDefault();
                      setLargeurColonne((l) => Math.min(LARGEUR_COLONNE_MAX, l + 20));
                    }
                  }}
                  className="hidden h-full w-1.5 shrink-0 cursor-col-resize touch-none bg-transparent transition-colors hover:bg-primary-300 md:block"
                />
              </div>

              {/* Bandeau double niveau de graduations */}
              <div
                className="relative shrink-0 bg-neutral-50"
                style={{ width: bornes.largeurTotalePx, height: HAUTEUR_ENTETE_GANTT }}
              >
                {/* Niveau supérieur (Mois/Année ou Année) */}
                <div className="relative h-6 border-0 border-b border-solid border-neutral-200">
                  {graduations.groupes.map((groupe) => (
                    <div
                      key={groupe.cle}
                      className="absolute top-0 bottom-0 flex items-center overflow-hidden border-0 border-r border-solid border-neutral-200 px-2 text-xs font-semibold whitespace-nowrap text-neutral-700"
                      style={{ left: groupe.x, width: groupe.largeur }}
                    >
                      <span className="truncate">{groupe.libelle}</span>
                    </div>
                  ))}
                </div>

                {/* Niveau inférieur (Jours / Semaines / Mois / Trimestres) */}
                <div className="relative h-7">
                  {graduations.cellules.map((cellule) => (
                    <div
                      key={cellule.cle}
                      className={cn(
                        "absolute top-0 bottom-0 flex flex-col items-center justify-center overflow-hidden border-0 border-r border-solid border-neutral-200 text-[11px] leading-tight whitespace-nowrap",
                        cellule.estWeekEnd
                          ? "bg-neutral-100 text-neutral-400"
                          : "text-neutral-600",
                      )}
                      style={{ left: cellule.x, width: cellule.largeur }}
                    >
                      <span className="font-medium tabular-nums">{cellule.libelle}</span>
                      {cellule.sousLibelle && cellule.largeur >= 26 && (
                        <span className="text-[10px] text-neutral-400 tabular-nums">
                          {cellule.sousLibelle}
                        </span>
                      )}
                    </div>
                  ))}
                </div>

                {/* Repère « Aujourd'hui » dans l'en-tête */}
                {xAujourdhui !== null && (
                  <div
                    className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-primary-600"
                    style={{ left: xAujourdhui }}
                  />
                )}
              </div>
            </div>

            {/* Zone synchronisée : Panneau arbre à gauche + SVG Gantt à droite */}
            <div className="relative flex">
              {/* Panneau arbre gauche (sticky left-0) */}
              <div
                className="sticky left-0 z-20 shrink-0 border-0 border-r border-solid border-neutral-200 bg-neutral-0 shadow-xs"
                style={{ width: largeurColonne }}
              >
                {lignes.map((ligne) => {
                  const item = ligne.caseItem;
                  const interactive = !lectureSeule && item.acces === "COMPLET" && Boolean(onSelectionnerCase);
                  const selectionnee = caseSelectionneeId === item.id;
                  const surlignee = elementSurligneId === item.id;
                  const survolee = survolId === item.id;
                  const dates = datesEffectivesCase(item);
                  const decale = Math.min(ligne.profondeur, 6) * 16;

                  const contenuTache = (
                    <>
                      {item.numero && (
                        <span className="shrink-0 font-mono text-[11px] text-neutral-400">
                          {item.numero}
                        </span>
                      )}

                      <TexteTronque
                        texte={item.libelle}
                        variante="colonne"
                        dansElementInteractif={interactive}
                        className={cn(
                          "min-w-0 flex-1",
                          !item.estFeuille
                            ? "font-semibold text-neutral-900"
                            : "font-normal text-neutral-800",
                          item.acces === "CHEMIN" && "font-normal text-neutral-400 italic",
                        )}
                      />

                      <span className="flex shrink-0 items-center gap-1.5 pl-1">
                        {ligne.estEnRetard && (
                          <span
                            className="size-2 rounded-full bg-erreur"
                            aria-label={t("gantt.enRetard")}
                          />
                        )}
                        {item.acces === "COMPLET" ? (
                          dates.debut || dates.fin ? (
                            <span className="min-w-9 text-right text-xs font-medium text-neutral-600 tabular-nums">
                              {item.avancement !== null
                                ? formaterPourcentage(item.avancement, planning.uniteAvancement)
                                : ABSENT}
                            </span>
                          ) : (
                            <Badge variante="neutre" dansElementInteractif={interactive}>
                              {t("gantt.sansDatesCourt")}
                            </Badge>
                          )
                        ) : (
                          <span className="text-xs text-neutral-400">{ABSENT}</span>
                        )}
                      </span>
                    </>
                  );

                  return (
                    <div
                      key={item.id}
                      data-gantt-ligne="true"
                      onMouseEnter={() => setSurvolId(item.id)}
                      onMouseLeave={() => setSurvolId(null)}
                      className={cn(
                        "flex min-h-0 items-center gap-1 border-0 border-b border-solid border-neutral-100 px-2 text-sm transition-colors",
                        ligne.indexLigne % 2 === 1 && "bg-neutral-50/60",
                        survolee && "bg-primary-50/70",
                        selectionnee && "bg-primary-50 ring-1 ring-inset ring-primary-300",
                        surlignee && "bg-primary-100/80 ring-2 ring-inset ring-primary-500",
                        item.acces === "CHEMIN" && "text-neutral-400",
                      )}
                      style={{ height: HAUTEUR_LIGNE_GANTT, paddingLeft: 8 + decale }}
                    >
                      {ligne.aEnfants ? (
                        <button
                          type="button"
                          data-gantt-ligne="true"
                          onClick={() => basculerNoeud(item.id)}
                          aria-label={
                            ligne.depliee
                              ? t("gantt.replierNoeud", { libelle: item.libelle })
                              : t("gantt.deplierNoeud", { libelle: item.libelle })
                          }
                          className="flex size-5 min-h-0 shrink-0 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-neutral-500 hover:bg-neutral-200/70 hover:text-neutral-900"
                        >
                          {ligne.depliee ? (
                            <ChevronDown className="size-3.5" aria-hidden="true" />
                          ) : (
                            <ChevronRight className="size-3.5" aria-hidden="true" />
                          )}
                        </button>
                      ) : (
                        <span className="flex size-5 shrink-0 items-center justify-center">
                          {ligne.estJalon ? (
                            <Diamond
                              className="size-3 fill-avertissement text-avertissement"
                              aria-hidden="true"
                            />
                          ) : (
                            <span
                              className={cn(
                                "size-1.5 rounded-full",
                                ligne.estEnRetard
                                  ? "bg-erreur"
                                  : estTerminee(item)
                                    ? "bg-succes"
                                    : "bg-primary-400",
                              )}
                              aria-hidden="true"
                            />
                          )}
                        </span>
                      )}

                      {interactive ? (
                        <button
                          type="button"
                          data-gantt-ligne="true"
                          onClick={() => ouvrirTache(item)}
                          className="flex min-h-0 min-w-0 flex-1 cursor-pointer items-center gap-1.5 border-0 bg-transparent p-0 text-left text-inherit"
                        >
                          {contenuTache}
                        </button>
                      ) : (
                        <div className="flex min-w-0 flex-1 items-center gap-1.5">
                          {contenuTache}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Frise SVG dynamique */}
              <div
                className="relative shrink-0"
                style={{ width: bornes.largeurTotalePx, height: hauteurCorps }}
              >
                <svg
                  width={bornes.largeurTotalePx}
                  height={hauteurCorps}
                  role="img"
                  aria-label={t("gantt.diagrammeAria")}
                  className="block select-none"
                >
                  <defs>
                    <marker
                      id={idMarqueurOk}
                      viewBox={VIEWBOX_MARQUEUR}
                      refX={7}
                      refY={4}
                      markerWidth={6}
                      markerHeight={6}
                      orient={ORIENTATION_AUTO}
                    >
                      <path d={CHEMIN_MARQUEUR} className="fill-succes" />
                    </marker>
                    <marker
                      id={idMarqueurKo}
                      viewBox={VIEWBOX_MARQUEUR}
                      refX={7}
                      refY={4}
                      markerWidth={6}
                      markerHeight={6}
                      orient={ORIENTATION_AUTO}
                    >
                      <path d={CHEMIN_MARQUEUR} className="fill-erreur" />
                    </marker>
                    <marker
                      id={idMarqueurNeutre}
                      viewBox={VIEWBOX_MARQUEUR}
                      refX={7}
                      refY={4}
                      markerWidth={6}
                      markerHeight={6}
                      orient={ORIENTATION_AUTO}
                    >
                      <path d={CHEMIN_MARQUEUR} className="fill-neutral-400" />
                    </marker>
                  </defs>

                  {/* Fond des colonnes (week-ends + filets verticaux) */}
                  <g aria-hidden="true">
                    {graduations.cellules.map((cellule) => (
                      <g key={cellule.cle}>
                        {cellule.estWeekEnd && (
                          <rect
                            x={cellule.x}
                            y={0}
                            width={cellule.largeur}
                            height={hauteurCorps}
                            className="fill-neutral-100/80"
                          />
                        )}
                        <line
                          x1={cellule.x + cellule.largeur}
                          y1={0}
                          x2={cellule.x + cellule.largeur}
                          y2={hauteurCorps}
                          className="stroke-neutral-200/70"
                          strokeWidth={1}
                        />
                      </g>
                    ))}
                  </g>

                  {/* Bandes horizontales synchronisées (alternance + survol + sélection + surbrillance) */}
                  <g aria-hidden="true">
                    {lignes.map((ligne) => {
                      const y = ligne.indexLigne * HAUTEUR_LIGNE_GANTT;
                      const selectionnee = caseSelectionneeId === ligne.caseItem.id;
                      const surlignee = elementSurligneId === ligne.caseItem.id;
                      const survolee = survolId === ligne.caseItem.id;
                      return (
                        <g key={ligne.caseItem.id}>
                          {(surlignee || selectionnee || survolee || ligne.indexLigne % 2 === 1) && (
                            <rect
                              x={0}
                              y={y}
                              width={bornes.largeurTotalePx}
                              height={HAUTEUR_LIGNE_GANTT}
                              className={cn(
                                surlignee
                                  ? "fill-primary-100/80"
                                  : selectionnee
                                    ? "fill-primary-50/90"
                                    : survolee
                                      ? "fill-primary-50/50"
                                      : "fill-neutral-50/50",
                              )}
                            />
                          )}
                          {surlignee && (
                            <>
                              <line
                                x1={0}
                                y1={y + 1}
                                x2={bornes.largeurTotalePx}
                                y2={y + 1}
                                className="stroke-primary-500"
                                strokeWidth={2}
                              />
                              <line
                                x1={0}
                                y1={y + HAUTEUR_LIGNE_GANTT - 1}
                                x2={bornes.largeurTotalePx}
                                y2={y + HAUTEUR_LIGNE_GANTT - 1}
                                className="stroke-primary-500"
                                strokeWidth={2}
                              />
                            </>
                          )}
                          <line
                            x1={0}
                            y1={y + HAUTEUR_LIGNE_GANTT}
                            x2={bornes.largeurTotalePx}
                            y2={y + HAUTEUR_LIGNE_GANTT}
                            className="stroke-neutral-100"
                            strokeWidth={1}
                          />
                        </g>
                      );
                    })}
                  </g>

                  {/* Flèches de dépendances (FS, SS, FF, SF + décalage) */}
                  <g>
                    {fleches.map((fleche) => {
                      const estViole = fleche.respectee === false;
                      const estOk = fleche.respectee === true;
                      const marqueur = estViole
                        ? `url(#${idMarqueurKo})`
                        : estOk
                          ? `url(#${idMarqueurOk})`
                          : `url(#${idMarqueurNeutre})`;
                      const etiquetteComplete = formaterEtiquetteDependance(
                        fleche.typeLien,
                        fleche.decalageJours,
                      );
                      const largeurEtiquette = Math.max(24, fleche.etiquette.length * 5.6 + 8);
                      return (
                        <g key={fleche.id}>
                          <title>{etiquetteComplete}</title>
                          <path
                            d={fleche.cheminSvg}
                            fill="none"
                            strokeWidth={estViole ? 1.8 : 1.4}
                            strokeDasharray={
                              fleche.respectee === null ? POINTILLES_DEPENDANCE : undefined
                            }
                            markerEnd={marqueur}
                            className={cn(
                              estViole
                                ? "stroke-erreur"
                                : estOk
                                  ? "stroke-succes"
                                  : "stroke-neutral-400",
                            )}
                          />
                          {fleche.etiquette !== "" && (
                            <g className="pointer-events-none">
                              <rect
                                x={fleche.xEtiquette - largeurEtiquette / 2}
                                y={fleche.yEtiquette - 7}
                                width={largeurEtiquette}
                                height={14}
                                rx={3}
                                strokeWidth={0.75}
                                className="fill-neutral-0/95 stroke-neutral-200"
                              />
                              <text
                                x={fleche.xEtiquette}
                                y={fleche.yEtiquette}
                                textAnchor={ANCRAGE_MILIEU}
                                dominantBaseline={LIGNE_BASE_CENTRE}
                                className={cn(
                                  "text-[9px] font-semibold",
                                  estViole
                                    ? "fill-erreur"
                                    : estOk
                                      ? "fill-succes"
                                      : "fill-neutral-600",
                                )}
                              >
                                {fleche.etiquette}
                              </text>
                            </g>
                          )}
                        </g>
                      );
                    })}
                  </g>

                  {/* Ligne verticale « Aujourd'hui » */}
                  {xAujourdhui !== null && (
                    <line
                      x1={xAujourdhui}
                      y1={0}
                      x2={xAujourdhui}
                      y2={hauteurCorps}
                      strokeWidth={1.5}
                      strokeDasharray={POINTILLES_AUJOURDHUI}
                      className="stroke-primary-600"
                      aria-hidden="true"
                    />
                  )}

                  {/* Barres et jalons des tâches */}
                  <g>
                    {lignes.map((ligne) => {
                      const item = ligne.caseItem;
                      const geo = geometrieParId.get(item.id);
                      if (!geo) return null;

                      const yLigne = ligne.indexLigne * HAUTEUR_LIGNE_GANTT;
                      const yCentre = yLigne + HAUTEUR_LIGNE_GANTT / 2;
                      const interactive =
                        !lectureSeule && item.acces === "COMPLET" && Boolean(onSelectionnerCase);
                      const terminee = estTerminee(item);

                      return (
                        <g
                          key={item.id}
                          className={cn(interactive && "cursor-pointer")}
                          onMouseEnter={(evenement) => surEntreeBarre(evenement, ligne, geo)}
                          onMouseMove={surMouvementBarre}
                          onMouseLeave={surSortieBarre}
                          onClick={() => interactive && ouvrirTache(item)}
                        >
                          {/* Repère baseline (dates d'origine) sous la barre */}
                          {geo.xDebutBaseline !== null && geo.largeurBaseline !== null && (
                            <rect
                              x={geo.xDebutBaseline}
                              y={yLigne + 31}
                              width={geo.largeurBaseline}
                              height={4}
                              rx={2}
                              className="fill-neutral-400/75"
                            />
                          )}

                          {/* Cas 1 : Barre enveloppe de tâche parente */}
                          {!item.estFeuille && (
                            <g>
                              <path
                                d={cheminEnveloppeParent(geo.x, yLigne + 11, geo.largeur)}
                                className="fill-secondary-700"
                              />
                              {geo.largeurAvancement > 0 && (
                                <rect
                                  x={geo.x}
                                  y={yLigne + 11}
                                  width={geo.largeurAvancement}
                                  height={5}
                                  rx={1}
                                  className={cn(
                                    ligne.estEnRetard
                                      ? "fill-erreur"
                                      : terminee
                                        ? "fill-succes"
                                        : "fill-primary-500",
                                  )}
                                />
                              )}
                              {geo.xMarqueurTheorique !== null && (
                                <line
                                  x1={geo.xMarqueurTheorique}
                                  y1={yLigne + 8}
                                  x2={geo.xMarqueurTheorique}
                                  y2={yLigne + 22}
                                  strokeWidth={1.75}
                                  className="stroke-neutral-900"
                                />
                              )}
                            </g>
                          )}

                          {/* Cas 2 : Jalon (losange) */}
                          {item.estFeuille && geo.estJalon && (
                            <path
                              d={cheminLosange(geo.x, yCentre, 8)}
                              strokeWidth={1.5}
                              className={cn(
                                ligne.estEnRetard
                                  ? "fill-erreur stroke-neutral-900"
                                  : terminee
                                    ? "fill-succes stroke-neutral-900"
                                    : "fill-avertissement stroke-primary-800",
                              )}
                            />
                          )}

                          {/* Cas 3 : Barre de tâche feuille */}
                          {item.estFeuille && !geo.estJalon && (
                            <g>
                              <rect
                                x={geo.x}
                                y={yLigne + 10}
                                width={geo.largeur}
                                height={18}
                                rx={4}
                                strokeWidth={1}
                                className={cn(
                                  ligne.estEnRetard
                                    ? "fill-erreur-fond stroke-erreur/40"
                                    : terminee
                                      ? "fill-succes-fond stroke-succes/40"
                                      : "fill-primary-100 stroke-primary-300",
                                )}
                              />
                              {geo.largeurAvancement > 0 && (
                                <rect
                                  x={geo.x}
                                  y={yLigne + 10}
                                  width={Math.min(geo.largeur, geo.largeurAvancement)}
                                  height={18}
                                  rx={4}
                                  className={cn(
                                    ligne.estEnRetard
                                      ? "fill-erreur"
                                      : terminee
                                        ? "fill-succes"
                                        : "fill-primary-500",
                                  )}
                                />
                              )}
                              {geo.xMarqueurTheorique !== null && (
                                <g>
                                  <line
                                    x1={geo.xMarqueurTheorique}
                                    y1={yLigne + 9}
                                    x2={geo.xMarqueurTheorique}
                                    y2={yLigne + 29}
                                    strokeWidth={2}
                                    className="stroke-neutral-900"
                                  />
                                  <path
                                    d={cheminTriangleTheorique(geo.xMarqueurTheorique, yLigne + 10)}
                                    className="fill-neutral-900"
                                  />
                                </g>
                              )}
                            </g>
                          )}

                          {/* Étiquette d'avancement discrète à droite de la barre */}
                          {item.avancement !== null && (
                            <text
                              x={(geo.estJalon ? geo.x + 12 : geo.x + geo.largeur + 6)}
                              y={yCentre}
                              textAnchor={ANCRAGE_DEBUT}
                              dominantBaseline={LIGNE_BASE_CENTRE}
                              className="fill-neutral-600 text-[11px] font-medium"
                            >
                              {formaterPourcentage(item.avancement, planning.uniteAvancement)}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </g>
                </svg>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Légende compacte en mode Frise */}
      {modeVue === "frise" && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-0 border-t border-solid border-neutral-200 bg-neutral-50 px-4 py-2.5 text-xs text-neutral-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded-xs bg-secondary-700" aria-hidden="true" />
            {t("legende.parent")}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded-xs border border-solid border-primary-300 bg-primary-500" aria-hidden="true" />
            {t("legende.avancementPhysique")}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-0.5 bg-neutral-900" aria-hidden="true" />
            {t("legende.marqueurTheorique")}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-4 rounded-full bg-neutral-400" aria-hidden="true" />
            {t("legende.baseline")}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rotate-45 bg-avertissement" aria-hidden="true" />
            {t("legende.jalon")}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 bg-succes" aria-hidden="true" />
            {t("legende.lienRespecte")}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 bg-erreur" aria-hidden="true" />
            {t("legende.lienNonRespecte")}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-0.5 border-0 border-l-2 border-dashed border-primary-600" aria-hidden="true" />
            {t("legende.aujourdhui")}
          </span>
        </div>
      )}

      {/* Infobulle flottante isolée : zéro re-render de la grille à 60 Hz */}
      <InfobulleFlottanteGantt
        ref={infobulleRef}
        lectureSeule={lectureSeule}
        aEdition={Boolean(onSelectionnerCase)}
        uniteAvancement={planning.uniteAvancement}
      />
    </div>
  );
}

interface TacheAgendaGroupe {
  groupeCle: string;
  groupeTitre: string;
  taches: { item: CasePlanning; chemin: string }[];
}

function VueAgendaChantier({
  cases,
  uniteAvancement,
  lectureSeule,
  caseSelectionneeId,
  onSelectionnerCase,
}: {
  cases: CasePlanning[];
  uniteAvancement: string;
  lectureSeule: boolean;
  caseSelectionneeId: string | null;
  onSelectionnerCase: (item: CasePlanning) => void;
}) {
  const t = useTranslations("planning");
  const [groupement, setGroupement] = useState<"lot" | "chrono">("lot");

  const groupes = useMemo<TacheAgendaGroupe[]>(() => {
    const feuilles: { lotNom: string; chemin: string; item: CasePlanning }[] = [];

    function parcourir(liste: readonly CasePlanning[], cheminParents: string[]) {
      for (const item of liste) {
        if (item.estFeuille && item.acces === "COMPLET") {
          feuilles.push({
            lotNom: cheminParents[0] ?? t("agenda.sansLot"),
            chemin: cheminParents.join(" › "),
            item,
          });
        } else {
          parcourir(item.enfants, [...cheminParents, item.libelle]);
        }
      }
    }
    parcourir(cases, []);

    if (groupement === "lot") {
      const carte = new Map<string, { item: CasePlanning; chemin: string }[]>();
      for (const entree of feuilles) {
        const existants = carte.get(entree.lotNom) ?? [];
        existants.push({ item: entree.item, chemin: entree.chemin });
        carte.set(entree.lotNom, existants);
      }
      return [...carte.entries()].map(([titre, taches], idx) => ({
        groupeCle: `lot-${idx}-${titre}`,
        groupeTitre: titre,
        taches,
      }));
    }

    const triees = [...feuilles].sort((a, b) => {
      const da = datesEffectivesCase(a.item).debut ?? "9999-99-99";
      const db = datesEffectivesCase(b.item).debut ?? "9999-99-99";
      return da.localeCompare(db);
    });
    const carte = new Map<string, { item: CasePlanning; chemin: string }[]>();
    const formateur = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" });
    for (const entree of triees) {
      const { debut } = datesEffectivesCase(entree.item);
      let titre = t("agenda.nonPlanifiees");
      if (debut) {
        const ts = Date.parse(`${debut.slice(0, 10)}T00:00:00Z`);
        if (Number.isFinite(ts)) titre = formateur.format(new Date(ts));
      }
      const existants = carte.get(titre) ?? [];
      existants.push({ item: entree.item, chemin: entree.chemin });
      carte.set(titre, existants);
    }
    return [...carte.entries()].map(([titre, taches], idx) => ({
      groupeCle: `chrono-${idx}-${titre}`,
      groupeTitre: titre,
      taches,
    }));
  }, [cases, groupement, t]);

  return (
    <div className="flex flex-col gap-3 p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-neutral-500">{t("agenda.groupement")}</span>
        <div className="inline-flex items-center rounded-md border border-solid border-neutral-200 bg-neutral-50 p-0.5">
          <button
            type="button"
            aria-pressed={groupement === "lot"}
            onClick={() => setGroupement("lot")}
            className={cn(
              "cursor-pointer rounded border-0 px-2.5 py-1 text-xs font-medium",
              groupement === "lot"
                ? "bg-primary-500 text-neutral-0"
                : "bg-transparent text-neutral-600",
            )}
          >
            {t("agenda.parLot")}
          </button>
          <button
            type="button"
            aria-pressed={groupement === "chrono"}
            onClick={() => setGroupement("chrono")}
            className={cn(
              "cursor-pointer rounded border-0 px-2.5 py-1 text-xs font-medium",
              groupement === "chrono"
                ? "bg-primary-500 text-neutral-0"
                : "bg-transparent text-neutral-600",
            )}
          >
            {t("agenda.chronologique")}
          </button>
        </div>
      </div>

      {groupes.map((groupe) => (
        <section key={groupe.groupeCle} className="flex flex-col gap-2">
          <h3 className="m-0 text-xs font-semibold tracking-wide text-neutral-500 uppercase">
            {groupe.groupeTitre}
          </h3>
          <div className="flex flex-col gap-2">
            {groupe.taches.map(({ item, chemin }) => {
              const dates = datesEffectivesCase(item);
              const ecartSigne = ecartDepuisRetard(item.deltaRetard);
              const tonEcart = tonEcartAvancement(ecartSigne);
              const selectionnee = caseSelectionneeId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={lectureSeule}
                  onClick={() => !lectureSeule && onSelectionnerCase(item)}
                  className={cn(
                    "flex w-full cursor-pointer flex-col gap-2 rounded-cadre border border-solid border-neutral-200 bg-neutral-0 p-3 text-left transition-colors",
                    selectionnee && "border-primary-500 bg-primary-50/70",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      {chemin && (
                        <p className="m-0 truncate text-[11px] text-neutral-500">{chemin}</p>
                      )}
                      <p className="m-0 mt-0.5 text-sm font-semibold text-neutral-900">
                        {item.numero ? `${item.numero} ` : ""}
                        {item.libelle}
                      </p>
                    </div>
                    {item.avancement !== null && (
                      <Badge variante={estTerminee(item) ? "succes" : "neutre"}>
                        {formaterPourcentage(item.avancement, uniteAvancement)}
                      </Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 pt-2 text-xs text-neutral-600 tabular-nums">
                    <span>
                      {dates.debut || dates.fin
                        ? t("infobulle.intervalle", {
                            debut: formaterDate(dates.debut),
                            fin: formaterDate(dates.fin),
                          })
                        : t("gantt.sansDatesCourt")}
                    </span>
                    {ecartSigne !== null && (
                      <span
                        className={cn(
                          "font-semibold",
                          tonEcart === "erreur" && "text-erreur",
                          tonEcart === "succes" && "text-succes",
                          tonEcart === "neutre" && "text-neutral-700",
                        )}
                      >
                        {formaterEcartAvancement(ecartSigne, { unite: uniteAvancement })}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

const InfobulleFlottanteGantt = forwardRef<
  ControleurInfobulle,
  {
    lectureSeule: boolean;
    aEdition: boolean;
    uniteAvancement: string;
  }
>(function InfobulleFlottanteGantt({ lectureSeule, aEdition, uniteAvancement }, ref) {
  const t = useTranslations("planning");
  const [infobulle, setInfobulle] = useState<EtatInfobulle | null>(null);

  useImperativeHandle(
    ref,
    () => ({
      afficher: (ligne, geometrie, clientX, clientY) =>
        setInfobulle({ ligne, geometrie, clientX, clientY }),
      deplacer: (clientX, clientY) =>
        setInfobulle((courant) => (courant ? { ...courant, clientX, clientY } : null)),
      masquer: () => setInfobulle(null),
    }),
    [],
  );

  if (!infobulle) return null;

  const ecartSigne = ecartDepuisRetard(infobulle.ligne.caseItem.deltaRetard);
  const tonEcart = tonEcartAvancement(ecartSigne);

  return (
    <div
      role="tooltip"
      className="pointer-events-none fixed z-50 w-72 rounded-cadre border border-solid border-neutral-200 bg-neutral-900 p-3 text-xs text-neutral-0 shadow-lg"
      style={{
        left: Math.min(
          typeof window !== "undefined" ? window.innerWidth - 304 : infobulle.clientX + 14,
          infobulle.clientX + 14,
        ),
        top: Math.max(12, infobulle.clientY - 12),
      }}
    >
      <div className="mb-1.5 flex items-start justify-between gap-2">
        <span className="font-semibold text-neutral-0">
          {infobulle.ligne.caseItem.numero ? `${infobulle.ligne.caseItem.numero} ` : ""}
          {infobulle.ligne.caseItem.libelle}
        </span>
        {infobulle.ligne.caseItem.niveau && (
          <span className="shrink-0 rounded bg-neutral-700 px-1.5 py-0.5 text-[10px] text-neutral-200">
            {infobulle.ligne.caseItem.niveau}
          </span>
        )}
      </div>

      <div className="flex flex-col gap-1 text-neutral-200">
        <div className="flex justify-between gap-2">
          <span className="text-neutral-400">{t("infobulle.periode")}</span>
          <span className="font-medium tabular-nums">
            {t("infobulle.intervalle", {
              debut: formaterDate(infobulle.geometrie.debutIso),
              fin: formaterDate(infobulle.geometrie.finIso),
            })}
          </span>
        </div>

        {infobulle.ligne.caseItem.debutBaseline && infobulle.ligne.caseItem.finBaseline && (
          <div className="flex justify-between gap-2">
            <span className="text-neutral-400">{t("infobulle.baseline")}</span>
            <span className="tabular-nums">
              {t("infobulle.intervalle", {
                debut: formaterDate(infobulle.ligne.caseItem.debutBaseline),
                fin: formaterDate(infobulle.ligne.caseItem.finBaseline),
              })}
            </span>
          </div>
        )}

        <div className="flex justify-between gap-2">
          <span className="text-neutral-400">{t("infobulle.avancementPhysique")}</span>
          <span className="font-semibold tabular-nums">
            {formaterPourcentage(infobulle.ligne.caseItem.avancement, uniteAvancement)}
          </span>
        </div>

        {infobulle.ligne.caseItem.avancementTemporel !== null && (
          <div className="flex justify-between gap-2">
            <span className="text-neutral-400">{t("infobulle.avancementTemporel")}</span>
            <span className="tabular-nums">
              {formaterPourcentage(infobulle.ligne.caseItem.avancementTemporel, uniteAvancement)}
            </span>
          </div>
        )}

        {ecartSigne !== null && (
          <div className="flex justify-between gap-2">
            <span className="text-neutral-400">{t("infobulle.ecart")}</span>
            <span
              className={cn(
                "font-semibold tabular-nums",
                tonEcart === "erreur" && "text-primary-300",
                tonEcart === "succes" && "text-succes",
                tonEcart === "neutre" && "text-neutral-0",
              )}
            >
              {formaterEcartAvancement(ecartSigne, { unite: uniteAvancement })}
            </span>
          </div>
        )}
      </div>

      {!lectureSeule && infobulle.ligne.caseItem.acces === "COMPLET" && aEdition && (
        <p className="mt-2 mb-0 border-0 border-t border-solid border-neutral-700 pt-1.5 text-[11px] text-neutral-400">
          {t("infobulle.indiceEdition")}
        </p>
      )}
    </div>
  );
});
