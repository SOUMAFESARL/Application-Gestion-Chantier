"use client";

import type { RowData } from "@tanstack/react-table";
import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactNode, useMemo } from "react";

import { cn } from "@/lib/utils";

import { Button } from "./button";
import { Card } from "./card";
import { DataTable } from "./data-table";
import type { ColonneDonnees } from "./data-table";
import { MenuExport } from "./export-tableau";
import type { ExportTableau } from "./export-tableau";
import { Combobox, type OptionCombobox } from "./combobox";
import { Input } from "./input";
export {
  LARGEUR_MAX_CELLULE_LISTE,
  LARGEUR_MAX_CELLULE_SECONDAIRE,
  TexteTronque,
} from "./texte-tronque";

/**
 * Le tableau de liste de la plateforme — un seul gabarit, dans les deux
 * espaces.
 *
 * Il est né de la liste des chantiers (`app/(app)/projets/ListeProjets.tsx`),
 * qui en est la référence visuelle : une carte collée au tableau, une barre
 * d'outils (recherche, filtres, remise à zéro, export) et une pagination de
 * dix lignes, sans case à cocher sauf action groupée. Chaque liste recopiait ce montage à la main,
 * et chacune finissait par avoir sa largeur de recherche, sa hauteur de
 * champ, ses filtres en boutons ou en listes : **un tableau de liste passe
 * désormais par ici**, dans l'espace entreprise comme dans le back-office.
 *
 * Ce qui reste à l'écran : ses colonnes, et ses critères. Le filtrage lui-même
 * n'est pas ici — il vit dans le `regles.ts` du domaine, comme
 * `filtrerProjets`.
 *
 * Il ne remplace ni `Tableau` (colonnes figées, tableau de bord pleine
 * largeur sans pagination) ni le `DataTable` nu des blocs courts d'une carte
 * (les cinq derniers abonnements) : ceux-là ne sont pas des listes à parcourir.
 */

/** Dix lignes : la hauteur d'un écran de bureau sans défilement du tableau. */
export const TAILLE_DE_PAGE_LISTE = 10;

/**
 * La carte colle le tableau à ses bords : les colonnes extrêmes portent la
 * gouttière — resserrée sous 640 px, comme celle de la page. La gauche revient
 * à la case à cocher (si présente) ou à la première colonne de données ; la
 * droite à la dernière colonne de l'écran, qui la pose dans son `meta.classe`.
 */
export const BORD_GAUCHE_TABLEAU = "pl-4 sm:pl-6";
export const BORD_DROIT_TABLEAU = "pr-4 text-right sm:pr-6";

/**
 * Radix réserve la valeur vide au placeholder : « aucun filtre » a donc
 * besoin d'une valeur à lui, traduite en `""` à l'aller comme au retour.
 */
const TOUS = "__tous__";

interface PropsTableauListe<T extends RowData> {
  colonnes: ColonneDonnees<T>[];
  /** Les lignes **déjà filtrées** par le domaine. */
  donnees: T[];
  cleLigne: (ligne: T, index: number) => string;
  messageVide: string;
  /** Les contrôles de la barre : `RechercheTableau`, puis les `FiltreTableau`. */
  outils?: ReactNode;
  /**
   * L'export CSV / PDF des lignes filtrées. **Obligatoire** : tout tableau du
   * produit s'exporte — c'est une exigence produit, pas une option d'écran.
   */
  exporter: ExportTableau<T>;
  /** Actions supplémentaires placées en tête du menu déroulant Exporter (ex. modèle Excel). */
  actionsExportMenu?: ReactNode;
  /** Les actions de l'écran (« Nouvelle affectation »), au bout de la barre, après l'export. */
  actions?: ReactNode;
  /**
   * Remet les critères à zéro. Le bouton « Tout afficher » n'apparaît que si
   * `filtresActifs` : un filtre actif explique un tableau presque vide, et
   * c'est la sortie de secours de qui ne comprend pas pourquoi sa ligne a
   * disparu.
   */
  onReinitialiser?: () => void;
  filtresActifs?: boolean;
  /**
   * Une empreinte des critères. Elle sert de `key` au tableau : quand le
   * filtre change, la pagination revient à la première page — sans quoi un
   * filtre qui ramène trois lignes alors qu'on lisait la page 3 affiche un
   * tableau vide.
   */
  cleCriteres?: string;
  tailleDePage?: number;
  /** Cases à cocher par ligne — seulement quand une action groupée porte sur la sélection. */
  selectionnable?: boolean;
  /** Cartes compactes en dessous de `768 px` (partage les filtres, l'export et la pagination). */
  renduCarteMobile?: (ligne: T, index: number) => ReactNode;
}

export function TableauListe<T extends RowData>({
  colonnes,
  donnees,
  cleLigne,
  messageVide,
  outils,
  exporter,
  actionsExportMenu,
  actions,
  onReinitialiser,
  filtresActifs = false,
  cleCriteres,
  tailleDePage = TAILLE_DE_PAGE_LISTE,
  selectionnable = false,
  renduCarteMobile,
}: PropsTableauListe<T>) {
  const t = useTranslations("dataTable");

  const colonnesAffichees = useMemo(() => {
    if (selectionnable || colonnes.length === 0) return colonnes;
    const [premiere, ...reste] = colonnes;
    const premiereEnrichie: ColonneDonnees<T> = {
      ...premiere,
      meta: {
        ...premiere.meta,
        classe: cn(BORD_GAUCHE_TABLEAU, premiere.meta?.classe),
      },
    };
    return [premiereEnrichie, ...reste];
  }, [colonnes, selectionnable]);

  return (
    <Card className="gap-0 overflow-hidden p-0">
      <div className="flex flex-wrap items-center justify-end gap-3 border-b border-neutral-200 px-4 py-3 sm:px-6">
        <MenuExport exporter={exporter} lignes={donnees} actionsMenuHaut={actionsExportMenu} />
        {actions}
      </div>

      {(outils || (onReinitialiser && filtresActifs)) && (
        <div className="flex flex-wrap items-center gap-3 border-b border-neutral-200 bg-neutral-50/40 px-4 py-3 sm:px-6">
          {outils}
          {onReinitialiser && filtresActifs && (
            <Button type="button" variant="ghost" size="sm" onClick={onReinitialiser}>
              {t("reinitialiserFiltres")}
            </Button>
          )}
        </div>
      )}

      <DataTable
        key={cleCriteres}
        colonnes={colonnesAffichees}
        donnees={donnees}
        cleLigne={cleLigne}
        messageVide={messageVide}
        selectionnable={selectionnable}
        classeSelection={BORD_GAUCHE_TABLEAU}
        tailleDePage={tailleDePage}
        renduCarteMobile={renduCarteMobile}
        className="[&_td]:py-3"
      />
    </Card>
  );
}

interface PropsRechercheTableau {
  valeur: string;
  onChangement: (valeur: string) => void;
  /** Le nom accessible du champ — le placeholder n'en tient pas lieu. */
  libelle: string;
  placeholder: string;
}

/**
 * La recherche de la barre d'outils.
 *
 * Elle ne s'étire pas (`flex-1`) : une barre de 600 px pour une référence de
 * douze caractères repoussait les filtres contre le bord droit de la carte.
 * Elle prend la ligne sous 640 px, une largeur fixe au-delà.
 */
export function RechercheTableau({
  valeur,
  onChangement,
  libelle,
  placeholder,
}: PropsRechercheTableau) {
  return (
    <div className="relative flex w-full items-center sm:w-72">
      <Search
        size={16}
        className="pointer-events-none absolute left-3 text-neutral-500"
        aria-hidden="true"
      />
      <Input
        type="search"
        className="h-[var(--button-height-sm)] pr-3 pl-9"
        placeholder={placeholder}
        aria-label={libelle}
        value={valeur}
        onChange={(evenement) => onChangement(evenement.target.value)}
      />
    </div>
  );
}

export interface OptionFiltre<V extends string> {
  valeur: V;
  libelle: string;
}

interface PropsFiltreTableau<V extends string> {
  /** `""` : aucun filtre. */
  valeur: V | "";
  onChangement: (valeur: V | "") => void;
  /** Le nom accessible de la liste (« Filtrer par statut »). */
  libelle: string;
  /** La première entrée, qui retire le filtre (« Tous les statuts »). */
  libelleTous: string;
  /**
   * Ne proposer que ce que la liste contient réellement : une valeur
   * qu'aucune ligne ne porte ne donnerait qu'un tableau vide.
   */
  options: OptionFiltre<V>[];
}

/**
 * Un filtre de la barre d'outils.
 *
 * Passe par `Combobox` en taille `sm` : aucune barre de recherche jusqu'à 7
 * choix au total (« Tous » inclus), puis barre de recherche automatique dès
 * 8 choix, sur les deux espaces de la plateforme.
 */
export function FiltreTableau<V extends string>({
  valeur,
  onChangement,
  libelle,
  libelleTous,
  options,
}: PropsFiltreTableau<V>) {
  const optionsFiltre: OptionCombobox[] = useMemo(
    () => [
      { valeur: TOUS, libelle: libelleTous },
      ...options.map((option) => ({ valeur: option.valeur, libelle: option.libelle })),
    ],
    [libelleTous, options],
  );

  return (
    <Combobox
      taille="sm"
      largeur="filtre"
      options={optionsFiltre}
      valeur={valeur || TOUS}
      onChange={(choisie) => onChangement(choisie === TOUS ? "" : (choisie as V))}
      placeholder={libelleTous}
      aria-label={libelle}
      className="bg-card sm:flex-none"
    />
  );
}
