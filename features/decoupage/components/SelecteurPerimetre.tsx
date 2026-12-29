"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import { EtatChargement, EtatErreur } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { afficherRechercheListe, classesSelection } from "@/components/ui/champ-variantes";
import { Checkbox } from "@/components/ui/checkbox";
import { useMesureDebordement } from "@/components/ui/infobulle-debordement";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

import { lireArbre } from "../adaptateur";
import { cleArbre } from "../cles";
import { aplatirCases, filtrerCasesActives, filtrerCasesParNature, trouverCase } from "../regles";
import type { CaseArbre, NatureElement } from "../types";

interface LigneArbreSelection {
  une: CaseArbre;
  profondeur: number;
  aDesEnfants: boolean;
}

/** Filtre récursivement l'arbre sur le texte saisi en conservant les parents des correspondances. */
function filtrerArbreParTexte(cases: readonly CaseArbre[], terme: string): CaseArbre[] {
  const resultat: CaseArbre[] = [];
  for (const une of cases) {
    const correspond =
      une.libelle.toLowerCase().includes(terme) ||
      (une.numero ?? "").toLowerCase().includes(terme);
    const enfantsFiltres = filtrerArbreParTexte(une.enfants, terme);
    if (correspond || enfantsFiltres.length > 0) {
      resultat.push({ ...une, enfants: correspond ? une.enfants : enfantsFiltres });
    }
  }
  return resultat;
}

/** Collecte les identifiants de tous les nœuds ayant au moins un enfant dans l'arbre affiché. */
function collecterParentsIds(cases: readonly CaseArbre[], acc: Set<string> = new Set()): Set<string> {
  for (const une of cases) {
    if (une.enfants.length > 0) {
      acc.add(une.id);
      collecterParentsIds(une.enfants, acc);
    }
  }
  return acc;
}

/** Construit la liste visible des lignes en respectant l'état replié/déplié des parents. */
function aplatirArbreVisible(
  cases: readonly CaseArbre[],
  replies: ReadonlySet<string>,
  toutDeplier: boolean,
  profondeur = 0,
  acc: LigneArbreSelection[] = [],
): LigneArbreSelection[] {
  for (const une of cases) {
    const aDesEnfants = une.enfants.length > 0;
    acc.push({ une, profondeur, aDesEnfants });
    if (aDesEnfants && (toutDeplier || !replies.has(une.id))) {
      aplatirArbreVisible(une.enfants, replies, toutDeplier, profondeur + 1, acc);
    }
  }
  return acc;
}

/** Calcule, pour chaque nœud, l'ensemble de tous ses descendants directs et indirects. */
function indexerDescendants(
  cases: readonly CaseArbre[],
  carte: Map<string, Set<string>> = new Map(),
): Map<string, Set<string>> {
  const collecter = (noeud: CaseArbre): Set<string> => {
    const ensemble = new Set<string>();
    for (const enfant of noeud.enfants) {
      ensemble.add(enfant.id);
      for (const descId of collecter(enfant)) {
        ensemble.add(descId);
      }
    }
    carte.set(noeud.id, ensemble);
    return ensemble;
  };
  for (const racine of cases) {
    collecter(racine);
  }
  return carte;
}

/**
 * Sélecteur hiérarchique unifié dans l'arbre d'un chantier :
 * - rouler / dérouler par branche (+ Tout déplier / Tout replier) ;
 * - recherche avec seuil unique (`> 7`) qui déplie automatiquement les correspondances ;
 * - en multi-sélection, cocher un parent absorbe et verrouille ses descendants (« Inclus via le parent »).
 */
export function SelecteurPerimetre({
  projetId,
  valeur,
  onChange,
  unique = false,
  desactive = false,
  feuillesUniquement = false,
  exclureEtudes = false,
  nature,
  texteVide,
  occupationsParElementId,
}: {
  projetId: string;
  valeur: string[];
  onChange: (ids: string[]) => void;
  /** Une seule case (radio) plutôt qu'un ensemble. */
  unique?: boolean;
  desactive?: boolean;
  /** Restreint la sélection aux tâches finales actives (sans sous-tâches). */
  feuillesUniquement?: boolean;
  /** Exclut les tâches de nature étude technique (équivalent à `nature="TRAVAUX"`). */
  exclureEtudes?: boolean;
  /** Filtre l'arbre sur une nature précise (`"ETUDE"` ou `"TRAVAUX"`). */
  nature?: NatureElement;
  /** Libellé affiché lorsque aucune case n'est cochée (remplace « tout le projet »). */
  texteVide?: string;
  /** Cases déjà attribuées à un autre titulaire exclusif ({ elementId: nomTitulaire }). */
  occupationsParElementId?: Record<string, string>;
}) {
  const t = useTranslations("decoupage.perimetre");
  const [recherche, setRecherche] = useState("");
  // Stocke les IDs des parents repliés : par défaut tout est déplié.
  const [replies, setReplies] = useState<Set<string>>(() => new Set());
  const requete = useQuery({
    queryKey: cleArbre(projetId),
    queryFn: ({ signal }) => lireArbre(projetId, signal),
  });

  const natureEffective: NatureElement | undefined =
    nature ?? (exclureEtudes ? "TRAVAUX" : undefined);

  const arbreFiltre = useMemo(() => {
    const actives = filtrerCasesActives(requete.data?.cases ?? []);
    return natureEffective ? filtrerCasesParNature(actives, natureEffective) : actives;
  }, [requete.data, natureEffective]);

  const toutesCases = useMemo(() => aplatirCases(arbreFiltre), [arbreFiltre]);
  const parentsIds = useMemo(() => collecterParentsIds(arbreFiltre), [arbreFiltre]);
  const descendantsParId = useMemo(() => indexerDescendants(arbreFiltre), [arbreFiltre]);
  const parentParId = useMemo(
    () => new Map(toutesCases.map((c) => [c.id, c.parentId])),
    [toutesCases],
  );

  const valeursSet = useMemo(() => new Set(valeur), [valeur]);

  const inclusViaParentIds = useMemo(() => {
    const ensemble = new Set<string>();
    if (unique || valeur.length === 0) return ensemble;
    for (const id of valeur) {
      for (const descId of descendantsParId.get(id) ?? []) {
        ensemble.add(descId);
      }
    }
    return ensemble;
  }, [unique, valeur, descendantsParId]);

  const conflitsParId = useMemo(() => {
    const conflits = new Map<string, string>();
    if (!occupationsParElementId || Object.keys(occupationsParElementId).length === 0) {
      return conflits;
    }
    const idsOccupes = Object.keys(occupationsParElementId);
    const ancetres = (id: string): string[] => {
      const liste: string[] = [];
      let courant = parentParId.get(id) ?? null;
      while (courant) {
        liste.push(courant);
        courant = parentParId.get(courant) ?? null;
      }
      return liste;
    };
    for (const occId of idsOccupes) {
      const titulaire = occupationsParElementId[occId];
      conflits.set(occId, titulaire);
      for (const ancId of ancetres(occId)) {
        if (!conflits.has(ancId)) conflits.set(ancId, titulaire);
      }
    }
    for (const c of toutesCases) {
      if (conflits.has(c.id)) continue;
      const ancOcc = ancetres(c.id).find((ancId) => occupeDirect(ancId, occupationsParElementId));
      if (ancOcc) {
        conflits.set(c.id, occupationsParElementId[ancOcc]);
      }
    }
    return conflits;
  }, [toutesCases, parentParId, occupationsParElementId]);

  const rechercheVisible = afficherRechercheListe(toutesCases.length);
  const filtre = rechercheVisible ? recherche.trim().toLowerCase() : "";

  const arbreAffiche = useMemo(
    () => (filtre ? filtrerArbreParTexte(arbreFiltre, filtre) : arbreFiltre),
    [arbreFiltre, filtre],
  );

  const lignesVisibles = useMemo(
    () => aplatirArbreVisible(arbreAffiche, replies, Boolean(filtre)),
    [arbreAffiche, replies, filtre],
  );

  if (requete.isPending) return <EtatChargement />;
  if (requete.isError) return <EtatErreur onReessayer={() => void requete.refetch()} />;

  const aDesParents = parentsIds.size > 0;
  const toutReplie = aDesParents && Array.from(parentsIds).every((id) => replies.has(id));

  function basculerBranche(id: string) {
    setReplies((precedent) => {
      const suivant = new Set(precedent);
      if (suivant.has(id)) suivant.delete(id);
      else suivant.add(id);
      return suivant;
    });
  }

  function basculerTout() {
    setReplies(toutReplie ? new Set() : new Set(parentsIds));
  }

  function basculer(id: string, coche: boolean) {
    if (unique) {
      onChange(coche ? [id] : []);
      return;
    }
    if (coche) {
      const descendants = descendantsParId.get(id);
      const nettoye = valeur.filter((autre) => autre !== id && !descendants?.has(autre));
      onChange([...nettoye, id]);
    } else {
      onChange(valeur.filter((autre) => autre !== id));
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {rechercheVisible && (
        <Input
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
          placeholder={t("rechercher")}
          aria-label={t("rechercher")}
          disabled={desactive}
        />
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="m-0 text-xs text-neutral-500">
          {valeur.length === 0
            ? texteVide ?? (unique ? t("aucuneCase") : t("toutLeProjet"))
            : t("casesChoisies", { nombre: valeur.length })}
        </p>
        {aDesParents && !filtre && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 px-2 text-xs text-neutral-600"
            onClick={basculerTout}
          >
            {toutReplie ? (
              <ChevronsUpDown className="size-3.5" aria-hidden="true" />
            ) : (
              <ChevronsDownUp className="size-3.5" aria-hidden="true" />
            )}
            {toutReplie ? t("toutDeplier") : t("toutReplier")}
          </Button>
        )}
      </div>
      <ul className="m-0 flex max-h-72 list-none flex-col gap-0.5 overflow-y-auto rounded-md border border-solid border-neutral-200 p-1">
        {lignesVisibles.length === 0 && (
          <li className="p-2 text-sm text-neutral-500">{t("aucunResultat")}</li>
        )}
        {lignesVisibles.map(({ une, profondeur, aDesEnfants }) => {
          const estReplie = !filtre && replies.has(une.id);
          const estChemin = une.acces !== "COMPLET";
          const horsNature = natureEffective !== undefined && une.nature !== natureEffective;
          const inclusViaParent = inclusViaParentIds.has(une.id);
          const titulaireConflit = conflitsParId.get(une.id);
          const occupe = Boolean(titulaireConflit) && !valeursSet.has(une.id);
          const coche = valeursSet.has(une.id) || inclusViaParent;
          const nonSelectionnable =
            desactive ||
            estChemin ||
            horsNature ||
            inclusViaParent ||
            (feuillesUniquement && !une.estFeuille) ||
            occupe;

          return (
            <li key={une.id}>
              <div
                className={cn(
                  "flex items-center gap-1.5 rounded px-2 py-1.5 text-sm",
                  nonSelectionnable ? "opacity-65" : "hover:bg-neutral-50",
                  valeursSet.has(une.id) && "bg-primary-50",
                  inclusViaParent && "bg-neutral-50",
                )}
                style={{ paddingLeft: `calc(var(--spacing) * ${2 + profondeur * 4})` }}
              >
                {aDesEnfants ? (
                  <button
                    type="button"
                    aria-label={estReplie ? t("deplier") : t("replier")}
                    aria-expanded={!estReplie}
                    onClick={() => basculerBranche(une.id)}
                    className="flex size-5 shrink-0 cursor-pointer items-center justify-center rounded border-0 bg-transparent p-0 text-neutral-500 hover:bg-neutral-200/60 hover:text-neutral-900"
                  >
                    {estReplie ? (
                      <ChevronRight className="size-3.5" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="size-3.5" aria-hidden="true" />
                    )}
                  </button>
                ) : (
                  <span className="size-5 shrink-0" aria-hidden="true" />
                )}

                <label
                  className={cn(
                    "flex min-w-0 flex-1 items-center gap-2",
                    nonSelectionnable ? "cursor-not-allowed" : "cursor-pointer",
                  )}
                >
                  <Checkbox
                    checked={coche}
                    onCheckedChange={(etat) => {
                      if (nonSelectionnable) return;
                      basculer(une.id, etat === true);
                    }}
                    disabled={nonSelectionnable}
                  />
                  {une.numero && (
                    <span className="shrink-0 font-mono text-xs text-neutral-500">
                      {une.numero}
                    </span>
                  )}
                  <span
                    className={cn(
                      "truncate",
                      une.estFeuille ? "text-neutral-700" : "font-medium text-neutral-900",
                    )}
                  >
                    {une.libelle}
                  </span>
                  <span className="ml-auto flex shrink-0 items-center gap-2">
                    {inclusViaParent && (
                      <span className="text-xs text-neutral-500">{t("inclusViaParent")}</span>
                    )}
                    {titulaireConflit && (
                      <span className="text-xs text-avertissement">
                        {t("occupePar", { nom: titulaireConflit })}
                      </span>
                    )}
                    {une.niveau.libelle && (
                      <span className="text-xs text-neutral-400">{une.niveau.libelle}</span>
                    )}
                  </span>
                </label>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function occupeDirect(id: string, occupations: Record<string, string>): boolean {
  return Object.prototype.hasOwnProperty.call(occupations, id);
}

function filtrerArbreCourbeNoeuds(cases: readonly CaseArbre[]): CaseArbre[] {
  const resultat: CaseArbre[] = [];
  for (const une of cases) {
    if (!une.estActif) continue;
    const enfantsEligibles = filtrerArbreCourbeNoeuds(une.enfants);
    const eligible = une.acces === "COMPLET";
    if (eligible || enfantsEligibles.length > 0) {
      resultat.push({ ...une, enfants: enfantsEligibles });
    }
  }
  return resultat;
}

/**
 * Conserve la hiérarchie complète des nœuds de travaux éligibles à la courbe en S :
 * racines, regroupements intermédiaires et tâches feuilles actives de travaux.
 * Les branches d'études sont exclues (suivies dans l'espace Études & Visas).
 */
function filtrerArbreCourbe(cases: readonly CaseArbre[]): CaseArbre[] {
  const travauxActifs = filtrerCasesParNature(filtrerCasesActives(cases), "TRAVAUX");
  return filtrerArbreCourbeNoeuds(travauxActifs);
}

/**
 * Sélecteur déroulant hiérarchique en arbre à choix unique (modèle `SelecteurPerimetre`
 * utilisé dans Études & Visas, replié derrière un bouton compact pour la Courbe en S) :
 * - première entrée « Projet entier » ;
 * - arbre des lots et sous-lots avec indentation, plier/déplier par branche, Tout déplier / Tout replier ;
 * - barre de recherche automatique au-delà du seuil unique (`> 7`).
 */
export function SelecteurArbreCourbe({
  cases,
  valeur,
  onChange,
  libelleTout,
  ariaLabel,
  desactive = false,
}: {
  cases: readonly CaseArbre[];
  valeur: string | null;
  onChange: (id: string | null) => void;
  libelleTout: string;
  ariaLabel: string;
  desactive?: boolean;
}) {
  const t = useTranslations("decoupage.perimetre");
  const [ouvert, setOuvert] = useState(false);
  const [recherche, setRecherche] = useState("");
  const [replies, setReplies] = useState<Set<string>>(() => new Set());

  const arbreCourbe = useMemo(() => filtrerArbreCourbe(cases), [cases]);
  const toutesCases = useMemo(() => aplatirCases(arbreCourbe), [arbreCourbe]);
  const parentsIds = useMemo(() => collecterParentsIds(arbreCourbe), [arbreCourbe]);

  const rechercheVisible = afficherRechercheListe(toutesCases.length + 1);
  const filtre = rechercheVisible ? recherche.trim().toLowerCase() : "";

  const arbreAffiche = useMemo(
    () => (filtre ? filtrerArbreParTexte(arbreCourbe, filtre) : arbreCourbe),
    [arbreCourbe, filtre],
  );
  const lignesVisibles = useMemo(
    () => aplatirArbreVisible(arbreAffiche, replies, Boolean(filtre)),
    [arbreAffiche, replies, filtre],
  );
  const toutCorrespond = !filtre || libelleTout.toLowerCase().includes(filtre);

  const caseSelectionnee = useMemo(
    () => (valeur ? trouverCase(arbreCourbe, valeur) : null),
    [arbreCourbe, valeur],
  );
  const texteDeclencheur = caseSelectionnee
    ? caseSelectionnee.numero
      ? `${caseSelectionnee.numero} ${caseSelectionnee.libelle}`
      : caseSelectionnee.libelle
    : libelleTout;

  const { refTexte, estTronque, infobulleOuverte, surChangementOuverture } =
    useMesureDebordement(texteDeclencheur, ouvert);

  const aDesParents = parentsIds.size > 0;
  const toutReplie = aDesParents && Array.from(parentsIds).every((id) => replies.has(id));

  function changerOuverture(prochain: boolean) {
    setOuvert(prochain);
    if (!prochain) setRecherche("");
  }

  function choisir(id: string | null) {
    onChange(id);
    setRecherche("");
    setOuvert(false);
  }

  function basculerBranche(id: string) {
    setReplies((precedent) => {
      const suivant = new Set(precedent);
      if (suivant.has(id)) suivant.delete(id);
      else suivant.add(id);
      return suivant;
    });
  }

  function basculerTout() {
    setReplies(toutReplie ? new Set() : new Set(parentsIds));
  }

  return (
    <Tooltip open={infobulleOuverte} onOpenChange={surChangementOuverture}>
      <Popover open={ouvert} onOpenChange={changerOuverture} modal>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              data-champ=""
              type="button"
              variant="outline"
              role="combobox"
              aria-expanded={ouvert}
              aria-label={ariaLabel}
              disabled={desactive}
              className={cn(
                classesSelection({ taille: "md", largeur: "selecteur" }),
                "justify-between overflow-hidden rounded-md border-input bg-card px-[var(--input-padding-x)] text-base font-normal shadow-none hover:bg-card",
              )}
            >
              <span ref={refTexte} className="min-w-0 flex-1 truncate text-left">
                {texteDeclencheur}
              </span>
              <ChevronsUpDown className="size-4 shrink-0 text-neutral-500" aria-hidden="true" />
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        {estTronque && !ouvert && (
          <TooltipContent className="max-w-sm whitespace-normal break-words">
            {texteDeclencheur}
          </TooltipContent>
        )}

        <PopoverContent
          align="end"
          className="flex w-[min(calc(100vw-2rem),460px)] flex-col gap-2 p-2.5"
        >
          {rechercheVisible && (
            <Input
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder={t("rechercher")}
              aria-label={t("rechercher")}
              autoFocus
            />
          )}

          {aDesParents && !filtre && (
            <div className="flex items-center justify-end">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-xs text-neutral-600"
                onClick={basculerTout}
              >
                {toutReplie ? (
                  <ChevronsUpDown className="size-3.5" aria-hidden="true" />
                ) : (
                  <ChevronsDownUp className="size-3.5" aria-hidden="true" />
                )}
                {toutReplie ? t("toutDeplier") : t("toutReplier")}
              </Button>
            </div>
          )}

          <ul
            role="listbox"
            aria-label={ariaLabel}
            className="m-0 flex max-h-72 list-none flex-col gap-0.5 overflow-y-auto rounded-md border border-solid border-neutral-200 p-1"
          >
            {toutCorrespond && (
              <li
                role="option"
                aria-selected={valeur === null}
                className="border-0 border-b border-solid border-neutral-100 pb-1 mb-0.5"
              >
                <button
                  type="button"
                  onClick={() => choisir(null)}
                  className={cn(
                    "flex w-full cursor-pointer items-center gap-2 rounded border-0 bg-transparent px-2 py-1.5 text-left text-sm transition-colors hover:bg-neutral-50",
                    valeur === null && "bg-primary-50 font-medium text-primary-700",
                  )}
                >
                  <Check
                    className={cn(
                      "size-4 shrink-0 text-primary-600",
                      valeur === null ? "opacity-100" : "opacity-0",
                    )}
                    aria-hidden="true"
                  />
                  <span className="truncate">{libelleTout}</span>
                </button>
              </li>
            )}

            {!toutCorrespond && lignesVisibles.length === 0 && (
              <li className="p-2 text-sm text-neutral-500">{t("aucunResultat")}</li>
            )}

            {lignesVisibles.map(({ une, profondeur, aDesEnfants }) => {
              const estReplie = !filtre && replies.has(une.id);
              const selectionnable = une.acces === "COMPLET";
              const actif = valeur === une.id;

              return (
                <li key={une.id} role="option" aria-selected={actif}>
                  <div
                    className={cn(
                      "flex items-center gap-1 rounded px-2 py-1 text-sm transition-colors",
                      selectionnable ? "hover:bg-neutral-50" : "opacity-60",
                      actif && "bg-primary-50",
                    )}
                    style={{ paddingLeft: `calc(var(--spacing) * ${2 + profondeur * 4})` }}
                  >
                    {aDesEnfants ? (
                      <button
                        type="button"
                        aria-label={estReplie ? t("deplier") : t("replier")}
                        aria-expanded={!estReplie}
                        onClick={() => basculerBranche(une.id)}
                        className="flex size-5 shrink-0 cursor-pointer items-center justify-center rounded border-0 bg-transparent p-0 text-neutral-500 hover:bg-neutral-200/60 hover:text-neutral-900"
                      >
                        {estReplie ? (
                          <ChevronRight className="size-3.5" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="size-3.5" aria-hidden="true" />
                        )}
                      </button>
                    ) : (
                      <span className="size-5 shrink-0" aria-hidden="true" />
                    )}

                    <button
                      type="button"
                      disabled={!selectionnable}
                      onClick={() => selectionnable && choisir(une.id)}
                      className={cn(
                        "flex min-w-0 flex-1 items-center gap-2 border-0 bg-transparent py-0.5 text-left text-sm",
                        selectionnable ? "cursor-pointer" : "cursor-not-allowed",
                      )}
                    >
                      <Check
                        className={cn(
                          "size-3.5 shrink-0 text-primary-600",
                          actif ? "opacity-100" : "opacity-0",
                        )}
                        aria-hidden="true"
                      />
                      {une.numero && (
                        <span className="shrink-0 font-mono text-xs text-neutral-500">
                          {une.numero}
                        </span>
                      )}
                      <span
                        className={cn(
                          "truncate",
                          actif
                            ? "font-semibold text-primary-700"
                            : une.estFeuille
                              ? "text-neutral-700"
                              : "font-medium text-neutral-900",
                        )}
                      >
                        {une.libelle}
                      </span>
                      {une.niveau.libelle && (
                        <span className="ml-auto shrink-0 text-xs text-neutral-400">
                          {une.niveau.libelle}
                        </span>
                      )}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </PopoverContent>
      </Popover>
    </Tooltip>
  );
}
