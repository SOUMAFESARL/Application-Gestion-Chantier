"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip";

/**
 * Largeurs maximales adaptatives des libellés dans les tableaux de liste,
 * pilotées par les jetons `--table-cell-max-width` (240 / 360 / 480 px) et
 * `--table-cell-secondary-max-width` (180 / 240 px) dans `styles/tokens.css`.
 * Modifier ces jetons met à jour toutes les listes du produit d'un seul geste.
 */
export const LARGEUR_MAX_CELLULE_LISTE = "max-w-[min(100%,var(--table-cell-max-width))]";
export const LARGEUR_MAX_CELLULE_SECONDAIRE = "max-w-[min(100%,var(--table-cell-secondary-max-width))]";
export const LARGEUR_MAX_CELLULE_COLONNE = "max-w-full";

export type VarianteLargeurTexteTronque = "principale" | "secondaire" | "colonne";

interface PropsTexteTronque {
  /** Texte intégral à afficher sur une ligne, coupé par points de suspension s'il dépasse. */
  texte: string;
  /** `principale`, `secondaire` ou `colonne` (borne exacte à 100 % de la colonne fixe). */
  variante?: VarianteLargeurTexteTronque;
  className?: string;
  /**
   * Indiquer `true` lorsque le texte se trouve déjà dans un `<button>` ou `<Link>`,
   * afin de ne pas imbriquer d'élément focusable.
   */
  dansElementInteractif?: boolean;
  /** Côté d'ouverture de l'infobulle lorsque le texte est coupé. */
  coteInfobulle?: "top" | "right" | "bottom" | "left";
}

/**
 * Affiche un texte sur une seule ligne bornée par les jetons responsive du
 * tableau (points de suspension si la largeur est dépassée) et n'ouvre
 * l'infobulle de l'application au survol ou au focus clavier que si le texte
 * est réellement tronqué.
 */
export function TexteTronque({
  texte,
  variante = "principale",
  className,
  dansElementInteractif = false,
  coteInfobulle = "top",
}: PropsTexteTronque) {
  const [estTronque, setEstTronque] = useState(false);
  const [ouvert, setOuvert] = useState(false);
  const refTexte = useRef<HTMLSpanElement>(null);

  const mesurer = useCallback(() => {
    const element = refTexte.current;
    if (!element) return false;
    const coupe = element.scrollWidth > element.clientWidth;
    setEstTronque(coupe);
    return coupe;
  }, []);

  useLayoutEffect(() => {
    const element = refTexte.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    // ResizeObserver déclenche une première mesure dès l'observation.
    const observateur = new ResizeObserver(() => {
      const coupe = mesurer();
      if (!coupe) setOuvert(false);
    });
    observateur.observe(element);
    return () => observateur.disconnect();
  }, [mesurer, texte, variante, className]);

  const surChangementOuverture = useCallback(
    (prochain: boolean) => {
      if (!prochain) {
        setOuvert(false);
        return;
      }
      if (mesurer()) {
        setOuvert(true);
      }
    },
    [mesurer],
  );

  return (
    <Tooltip open={ouvert} onOpenChange={surChangementOuverture}>
      <TooltipTrigger asChild>
        <span
          ref={refTexte}
          tabIndex={estTronque && !dansElementInteractif ? 0 : undefined}
          className={cn(
            "inline-block truncate align-bottom",
            variante === "colonne"
              ? LARGEUR_MAX_CELLULE_COLONNE
              : variante === "secondaire"
                ? LARGEUR_MAX_CELLULE_SECONDAIRE
                : LARGEUR_MAX_CELLULE_LISTE,
            estTronque && !dansElementInteractif && "cursor-help",
            className,
          )}
        >
          {texte}
        </span>
      </TooltipTrigger>
      {estTronque && (
        <TooltipContent side={coteInfobulle} className="max-w-sm whitespace-normal break-words">
          {texte}
        </TooltipContent>
      )}
    </Tooltip>
  );
}
