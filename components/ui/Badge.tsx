"use client";

import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

import { TexteTronque } from "./texte-tronque";

export type VarianteBadge =
  | "primaire"
  | "secondaire"
  | "succes"
  | "erreur"
  | "avertissement"
  | "information"
  | "neutre";

interface Props {
  variante?: VarianteBadge;
  taille?: "sm" | "md";
  className?: string;
  children: ReactNode;
  icone?: ReactNode;
  title?: string;
  dansElementInteractif?: boolean;
}

/**
 * Les variantes sémantiques s'affichent uniquement par la couleur du texte,
 * sans fond coloré ni bordure (alignées sur la colonne ou le libellé voisin).
 */
const VARIANTES: Record<VarianteBadge, string> = {
  primaire: "text-primary-800",
  secondaire: "text-secondary-700",
  neutre: "text-neutral-600",
  succes: "text-succes",
  erreur: "text-erreur",
  avertissement: "text-avertissement",
  information: "text-information",
};

const TAILLES: Record<NonNullable<Props["taille"]>, string> = {
  sm: "text-xs leading-relaxed",
  md: "text-sm leading-snug",
};

/**
 * Badge — charte §7.7.
 *
 * Sert surtout à afficher un statut ou un niveau : `EN_RETARD`, `APPROUVE`,
 * `BLOQUANT`, `CRITIQUE`. Rendu en texte coloré semi-gras sans fond ni
 * bordure pour garder les tableaux et fiches lisibles sans surcharge visuelle.
 * Le libellé est **toujours** écrit en toutes lettres à côté de la couleur
 * (charte §8.4) : un chantier « en retard » doit se lire, pas se deviner
 * à la teinte d'une pastille.
 */
export function Badge({
  variante = "neutre",
  taille = "sm",
  className,
  children,
  icone,
  title,
  dansElementInteractif = false,
}: Props) {
  const contenu =
    typeof children === "string" || typeof children === "number" ? (
      <TexteTronque
        texte={String(children)}
        variante="colonne"
        dansElementInteractif={dansElementInteractif}
      />
    ) : (
      <span className="min-w-0 truncate">{children}</span>
    );

  return (
    <span
      title={title}
      className={cn(
        "inline-flex max-w-full min-w-0 items-center gap-1.5 py-0.5 font-semibold whitespace-nowrap",
        TAILLES[taille],
        VARIANTES[variante],
        className,
      )}
    >
      {icone && <span className="inline-flex shrink-0">{icone}</span>}
      {contenu}
    </span>
  );
}
