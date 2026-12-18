"use client";

import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export type TonTuileIndicateur = "neutre" | "primaire" | "succes" | "avertissement" | "erreur";
export type DensiteTuileIndicateur = "standard" | "compacte";

const ACCENT_TON: Record<TonTuileIndicateur, string> = {
  neutre: "bg-neutral-100 text-neutral-700",
  primaire: "bg-primary-50 text-primary-700",
  succes: "bg-succes-fond text-succes",
  avertissement: "bg-avertissement-fond text-avertissement",
  erreur: "bg-erreur-fond text-erreur",
};

interface TuileIndicateurProps {
  libelle: string;
  valeur: ReactNode;
  sousLigne?: ReactNode;
  icone?: LucideIcon;
  ton?: TonTuileIndicateur;
  /** « compacte » resserre marges et corps pour les tiroirs latéraux. */
  densite?: DensiteTuileIndicateur;
  href?: string;
  onClick?: () => void;
  actif?: boolean;
  className?: string;
}

/**
 * Tuile indicateur partagée (C0 / C7) : chiffre tabular-nums net, sous-ligne
 * lisible AA et navigation entière au clic lorsqu'un `href` ou `onClick` est fourni.
 */
export function TuileIndicateur({
  libelle,
  valeur,
  sousLigne,
  icone: Icone,
  ton = "neutre",
  densite = "standard",
  href,
  onClick,
  actif = false,
  className,
}: TuileIndicateurProps) {
  const interactive = Boolean(href || onClick);
  const compacte = densite === "compacte";
  const contenu = (
    <Card
      className={cn(
        "h-full gap-0 border-border shadow-none transition-colors",
        compacte ? "py-3" : "py-4",
        interactive && "hover:border-primary-300 hover:bg-neutral-50/70",
        actif && "border-primary-300 bg-primary-50/30",
        className,
      )}
    >
      <CardContent
        className={cn(
          "flex h-full flex-col justify-between",
          compacte ? "gap-2 px-3.5" : "gap-3 px-4 sm:px-5",
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <span className="text-xs font-semibold tracking-wide text-neutral-600 uppercase">
            {libelle}
          </span>
          {Icone && (
            <span
              className={cn(
                "flex shrink-0 items-center justify-center rounded-cadre-interne",
                compacte ? "size-7" : "size-8",
                ACCENT_TON[ton],
              )}
              aria-hidden="true"
            >
              <Icone className={compacte ? "size-3.5" : "size-4"} />
            </span>
          )}
        </div>

        <div className="min-w-0">
          <div
            className={cn(
              "truncate font-bold tracking-tight text-neutral-900 tabular-nums",
              compacte ? "text-xl sm:text-2xl" : "text-2xl sm:text-3xl",
            )}
          >
            {valeur}
          </div>
          {sousLigne && (
            <div className="mt-1 truncate text-xs font-medium text-neutral-600 tabular-nums">
              {sousLigne}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );

  if (href) {
    return (
      <Link
        href={href}
        className="block h-full rounded-cadre no-underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none hover:no-underline"
      >
        {contenu}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={actif}
        className="block h-full w-full cursor-pointer appearance-none rounded-cadre border-0 bg-transparent p-0 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        {contenu}
      </button>
    );
  }

  return contenu;
}
