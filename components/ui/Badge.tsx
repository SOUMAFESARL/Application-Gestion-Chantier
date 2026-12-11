import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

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
  children: ReactNode;
  icone?: ReactNode;
  title?: string;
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
export function Badge({ variante = "neutre", children, icone, title }: Props) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center gap-1 py-0.5 text-xs leading-relaxed font-semibold whitespace-nowrap",
        VARIANTES[variante],
      )}
    >
      {icone}
      {children}
    </span>
  );
}
