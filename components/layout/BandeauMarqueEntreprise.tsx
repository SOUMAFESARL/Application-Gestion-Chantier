"use client";

import Link from "next/link";

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

interface BandeauMarqueEntrepriseProps {
  /** Nom commercial ou raison sociale de l'entreprise connectée. */
  nom?: string | null;
  /** Logo normalisé (1x). */
  logoUrl?: string | null;
  /** Logo haute densité (2x) pour les écrans Retina. */
  logoUrlRetina?: string | null;
  /** Destination optionnelle quand le bandeau sert de lien d'accueil. */
  href?: string;
  /** Masque le libellé texte lorsque la barre latérale est repliée en icônes. */
  masquerNomEnModeIcone?: boolean;
  enChargement?: boolean;
  className?: string;
}

function initialesEntreprise(nom: string | null | undefined): string {
  const propre = (nom ?? "").trim();
  if (!propre) return "";
  const mots = propre.split(/\s+/).filter(Boolean);
  if (mots.length >= 2) {
    return `${mots[0][0] ?? ""}${mots[1][0] ?? ""}`.toUpperCase();
  }
  return propre.slice(0, 2).toUpperCase();
}

/**
 * Marque blanche de l'entreprise dans les barres de navigation (sidebar + mobile).
 *
 * Affiche le logo de l'entreprise en proportions naturelles (`object-contain`), ou à défaut
 * un monogramme à deux initiales aux couleurs de sa charte — sans jamais mentionner
 * ni afficher la marque de la plateforme.
 */
export function BandeauMarqueEntreprise({
  nom,
  logoUrl,
  logoUrlRetina,
  href,
  masquerNomEnModeIcone = false,
  enChargement = false,
  className,
}: BandeauMarqueEntrepriseProps) {
  const nomAffiche = (nom ?? "").trim();
  const initiales = initialesEntreprise(nomAffiche);

  if (enChargement && !nomAffiche && !logoUrl) {
    return (
      <div className={cn("flex min-w-0 items-center gap-2.5", className)} aria-hidden="true">
        <Skeleton className="size-8 shrink-0 rounded-cadre" />
        <Skeleton className={cn("h-4 w-28", masquerNomEnModeIcone && "group-data-[collapsible=icon]:hidden")} />
      </div>
    );
  }

  const contenu = (
    <>
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={logoUrl}
          srcSet={logoUrlRetina ? `${logoUrl} 1x, ${logoUrlRetina} 2x` : undefined}
          alt=""
          className={cn(
            "max-h-9 max-w-[140px] shrink-0 object-contain",
            masquerNomEnModeIcone && "group-data-[collapsible=icon]:max-h-7 group-data-[collapsible=icon]:max-w-7",
          )}
        />
      ) : (
        <span
          className="flex size-8 shrink-0 items-center justify-center rounded-cadre bg-primary text-xs font-bold tracking-tight text-primary-foreground shadow-xs"
          aria-hidden="true"
        >
          {initiales || "?"}
        </span>
      )}
      {nomAffiche && (
        <span
          className={cn(
            "min-w-0 truncate text-sm leading-tight font-bold tracking-tight text-foreground",
            masquerNomEnModeIcone && "group-data-[collapsible=icon]:hidden",
          )}
        >
          {nomAffiche}
        </span>
      )}
    </>
  );

  if (href) {
    return (
      <Link
        href={href}
        title={nomAffiche || undefined}
        className={cn("flex min-w-0 items-center gap-2.5 no-underline hover:no-underline", className)}
      >
        {contenu}
      </Link>
    );
  }

  return (
    <div title={nomAffiche || undefined} className={cn("flex min-w-0 items-center gap-2.5", className)}>
      {contenu}
    </div>
  );
}
