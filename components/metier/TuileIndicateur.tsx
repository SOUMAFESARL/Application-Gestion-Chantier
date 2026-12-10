"use client";

import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export type TonTuileIndicateur = "neutre" | "primaire" | "succes" | "avertissement" | "erreur";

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
  href?: string;
  className?: string;
}

/**
 * Tuile indicateur partagée (C0 / C7) : chiffre tabular-nums net, sous-ligne
 * lisible AA et navigation entière au clic lorsqu'un `href` est fourni.
 */
export function TuileIndicateur({
  libelle,
  valeur,
  sousLigne,
  icone: Icone,
  ton = "neutre",
  href,
  className,
}: TuileIndicateurProps) {
  const contenu = (
    <Card
      className={cn(
        "h-full gap-0 border-border py-4 shadow-none transition-colors",
        href && "hover:border-primary-300 hover:bg-neutral-50/70",
        className,
      )}
    >
      <CardContent className="flex h-full flex-col justify-between gap-3 px-4 sm:px-5">
        <div className="flex items-start justify-between gap-2">
          <span className="text-xs font-semibold tracking-wide text-neutral-600 uppercase">
            {libelle}
          </span>
          {Icone && (
            <span
              className={cn(
                "flex size-8 shrink-0 items-center justify-center rounded-md",
                ACCENT_TON[ton],
              )}
              aria-hidden="true"
            >
              <Icone className="size-4" />
            </span>
          )}
        </div>

        <div className="min-w-0">
          <div className="truncate text-2xl font-bold tracking-tight text-neutral-900 tabular-nums sm:text-3xl">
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

  if (!href) return contenu;

  return (
    <Link
      href={href}
      className="block h-full rounded-xl no-underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none hover:no-underline"
    >
      {contenu}
    </Link>
  );
}
