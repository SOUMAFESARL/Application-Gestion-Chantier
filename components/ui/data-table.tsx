"use client";

import {
  createColumnHelper,
  createPaginatedRowModel,
  rowPaginationFeature,
  rowSelectionFeature,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import type { ColumnDef, RowData } from "@tanstack/react-table";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

import { Checkbox } from "./checkbox";
import { Pagination } from "./pagination";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./table";
import { TexteTronque } from "./texte-tronque";

/**
 * Data table shadcn — le tableau piloté par une définition de colonnes
 * (TanStack Table v9), posé sur les primitives `table.tsx`.
 *
 * **Volontairement sans barre de recherche ni tri.** Les fonctionnalités de
 * TanStack v9 se déclarent une par une (`tableFeatures`) : n'enregistrer ni
 * `rowSortingFeature` ni le filtrage n'est pas un oubli de câblage, c'est ce
 * qui garantit qu'aucun en-tête ne devient cliquable et qu'aucun état de tri
 * n'existe. Un tableau de cinq lignes déjà classées par le domaine n'a rien à
 * trier ; l'API v8 (`useReactTable` + `getCoreRowModel()`) ne s'applique plus
 * ici.
 *
 * **Il ne remplace pas `Tableau`** (colonnes figées, défilement horizontal,
 * états vides des grandes listes) : il sert les tableaux courts posés dans une
 * carte, là où `table.tsx` seul obligeait à réécrire l'entête à la main.
 */

export type LargeurColonneTableau =
  | "selection"
  | "icone"
  | "indicateur"
  | "nombre"
  | "date"
  | "courte"
  | "statut"
  | "montant"
  | "badges"
  | "circuit"
  | "moyenne"
  | "secondaire"
  | "principaleCompacte"
  | "principale"
  | "etendue"
  | "actionsCompactes"
  | "actions"
  | "actionsLarges";

const LARGEUR_COLONNE_PIXELS: Record<LargeurColonneTableau, number> = {
  selection: 40,
  icone: 76,
  indicateur: 82,
  nombre: 100,
  date: 108,
  courte: 110,
  statut: 76,
  montant: 130,
  badges: 140,
  circuit: 144,
  moyenne: 150,
  secondaire: 180,
  principaleCompacte: 212,
  principale: 260,
  etendue: 280,
  actionsCompactes: 104,
  actions: 168,
  actionsLarges: 176,
};

const LARGEUR_COLONNE_CLASSE: Record<LargeurColonneTableau, string> = {
  selection: "w-10",
  icone: "w-[76px]",
  indicateur: "w-[82px]",
  nombre: "w-[100px]",
  date: "w-[108px]",
  courte: "w-[110px]",
  statut: "w-[76px]",
  montant: "w-[130px]",
  badges: "w-[140px]",
  circuit: "w-[144px]",
  moyenne: "w-[150px]",
  secondaire: "w-[180px]",
  principaleCompacte: "w-[212px]",
  principale: "w-[260px]",
  etendue: "w-[280px]",
  actionsCompactes: "w-[104px]",
  actions: "w-[168px]",
  actionsLarges: "w-[176px]",
};

/** Le typage de `meta` est porté par la table elle-même, pas par une fusion globale. */
export interface MetaColonne {
  /** Classes posées sur l'en-tête *et* les cellules : alignement, gouttière. */
  classe?: string;
  /** Gabarit de largeur fixe de la colonne, indépendant du contenu. */
  largeur?: LargeurColonneTableau;
  /**
   * Limite automatiquement la largeur d'une colonne textuelle simple au
   * réglage de la colonne (`colonne` par défaut, ou `principale` / `secondaire`),
   * ou `false` pour désactiver la troncature automatique.
   */
  tronquer?: boolean | "principale" | "secondaire" | "colonne";
}

export const FONCTIONNALITES_TABLEAU = tableFeatures({
  columnMeta: {} as MetaColonne,
  rowPaginationFeature,
  paginatedRowModel: createPaginatedRowModel(),
  rowSelectionFeature,
});

export type ColonneDonnees<T extends RowData> = ColumnDef<typeof FONCTIONNALITES_TABLEAU, T>;

/**
 * Le constructeur de colonnes typées d'un domaine.
 *
 * S'appelle au niveau module (`const colonne = aideColonnes<Client>()`), les
 * définitions étant ensuite mémorisées dans le composant — elles capturent
 * `t()`, donc elles dépendent de la langue.
 */
export function aideColonnes<T extends RowData>() {
  return createColumnHelper<typeof FONCTIONNALITES_TABLEAU, T>();
}

interface Props<T extends RowData> {
  colonnes: ColonneDonnees<T>[];
  donnees: T[];
  /** Sans elle, l'index de ligne fait office d'identifiant. */
  cleLigne?: (ligne: T, index: number) => string;
  /** Affiché à la place du corps quand il n'y a rien à montrer. */
  messageVide: string;
  className?: string;
  /** Nombre de lignes par page. Sans elle, le tableau reste sans pagination. */
  tailleDePage?: number;
  /** Ajoute une colonne de case à cocher en tête, pour une sélection multiple. */
  selectionnable?: boolean;
  /** Classes de la colonne de sélection injectée — la gouttière de bord lui revient désormais. */
  classeSelection?: string;
  /** Vue cartes compacte en dessous de `768 px` : remplace le tableau large tout en gardant sa pagination. */
  renduCarteMobile?: (ligne: T, index: number) => ReactNode;
}

export function DataTable<T extends RowData>({
  colonnes,
  donnees,
  cleLigne,
  messageVide,
  className,
  tailleDePage,
  selectionnable,
  classeSelection,
  renduCarteMobile,
}: Props<T>) {
  const t = useTranslations("dataTable");

  const colonnesEffectives = useMemo(() => {
    if (!selectionnable) return colonnes;

    const colonneSelection: ColonneDonnees<T> = {
      id: "selection",
      header: ({ table }) => (
        <Checkbox
          checked={
            table.getIsAllPageRowsSelected()
              ? true
              : table.getIsSomePageRowsSelected()
                ? "indeterminate"
                : false
          }
          onCheckedChange={(valeur) => table.toggleAllPageRowsSelected(valeur === true)}
          aria-label={t("selectionnerTout")}
        />
      ),
      cell: ({ row }) => (
        <Checkbox
          checked={row.getIsSelected()}
          onCheckedChange={(valeur) => row.toggleSelected(valeur === true)}
          aria-label={t("selectionnerLigne")}
        />
      ),
      meta: { classe: cn("pr-0", classeSelection), largeur: "selection", tronquer: false },
    };

    return [colonneSelection, ...colonnes];
  }, [colonnes, selectionnable, classeSelection, t]);

  const largeurTotalePx = useMemo(
    () =>
      colonnesEffectives.reduce(
        (total, def) =>
          total + LARGEUR_COLONNE_PIXELS[def.meta?.largeur ?? "moyenne"],
        0,
      ),
    [colonnesEffectives],
  );

  const table = useTable(
    {
      features: FONCTIONNALITES_TABLEAU,
      columns: colonnesEffectives,
      data: donnees,
      getRowId: cleLigne,
      enableRowSelection: selectionnable,
      initialState: tailleDePage ? { pagination: { pageIndex: 0, pageSize: tailleDePage } } : undefined,
    },
    (state) => ({ pagination: state.pagination, rowSelection: state.rowSelection }),
  );

  const lignes = tailleDePage ? table.getPaginatedRowModel().rows : table.getRowModel().rows;

  return (
    <div className="flex flex-col">
      {renduCarteMobile && (
        <div className="divide-y divide-neutral-100 md:hidden">
          {lignes.length === 0 ? (
            <p className="m-0 px-4 py-6 text-center text-sm text-neutral-600">{messageVide}</p>
          ) : (
            lignes.map((ligne, idx) => (
              <div key={ligne.id}>{renduCarteMobile(ligne.original, idx)}</div>
            ))
          )}
        </div>
      )}

      <div className={cn(renduCarteMobile && "max-md:hidden")}>
        <Table
          className={cn("table-fixed", className)}
          style={{ minWidth: `${largeurTotalePx}px` }}
        >
        <TableHeader>
          {table.getHeaderGroups().map((groupe) => (
            <TableRow key={groupe.id} className="hover:bg-transparent">
              {groupe.headers.map((entete) => {
                const largeur = LARGEUR_COLONNE_CLASSE[entete.column.columnDef.meta?.largeur ?? "moyenne"];
                const headerDef = entete.column.columnDef.header;
                return (
                  <TableHead
                    key={entete.id}
                    className={cn("overflow-hidden", largeur, entete.column.columnDef.meta?.classe)}
                  >
                    {entete.isPlaceholder ? null : typeof headerDef === "string" ? (
                      <TexteTronque texte={headerDef} variante="colonne" />
                    ) : (
                      <table.FlexRender header={entete} />
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          ))}
        </TableHeader>

        <TableBody>
          {lignes.length === 0 ? (
            <TableRow className="hover:bg-transparent">
              <TableCell
                colSpan={table.getAllLeafColumns().length}
                className="py-6 text-center text-sm text-neutral-600"
              >
                {messageVide}
              </TableCell>
            </TableRow>
          ) : (
            lignes.map((ligne) => (
              <TableRow key={ligne.id}>
                {ligne.getAllCells().map((cellule) => {
                  const meta = cellule.column.columnDef.meta;
                  const largeur = LARGEUR_COLONNE_CLASSE[meta?.largeur ?? "moyenne"];
                  const tronquer = meta?.tronquer ?? (!cellule.column.columnDef.cell ? "colonne" : false);
                  const valeurTexte = tronquer ? cellule.getValue() : undefined;
                  return (
                    <TableCell
                      key={cellule.id}
                      className={cn("overflow-hidden", largeur, meta?.classe)}
                    >
                      {tronquer &&
                      (typeof valeurTexte === "string" || typeof valeurTexte === "number") ? (
                        <TexteTronque
                          texte={String(valeurTexte)}
                          variante={
                            tronquer === "secondaire"
                              ? "secondaire"
                              : tronquer === "principale"
                                ? "principale"
                                : "colonne"
                          }
                        />
                      ) : (
                        <table.FlexRender cell={cellule} />
                      )}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
      </div>

      {/* La pagination a son propre pied, aligné sur celui de `Tableau` : sans
          gouttière ni filet, elle se collait à la dernière ligne et débordait
          jusqu'aux bords de la carte. La condition reprend celle de
          `Pagination` (rien à paginer sur une seule page) — la laisser au
          composant laisserait ici une bande vide, filet compris. */}
      {tailleDePage && table.getPageCount() > 1 && (
        <div className="border-t border-neutral-200 px-4 py-3 sm:px-6">
          <Pagination
            pageIndex={table.state.pagination.pageIndex}
            nombrePages={table.getPageCount()}
            peutPagePrecedente={table.getCanPreviousPage()}
            peutPageSuivante={table.getCanNextPage()}
            allerPremierePage={table.firstPage}
            allerPagePrecedente={table.previousPage}
            allerPageSuivante={table.nextPage}
            allerDernierePage={table.lastPage}
          />
        </div>
      )}
    </div>
  );
}
