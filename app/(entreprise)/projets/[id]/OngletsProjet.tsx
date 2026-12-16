"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";

import { ONGLETS_PROJET, ongletDuChemin, type OngletProjet } from "@/features/projets/regles";
import { cn } from "@/lib/utils";

/**
 * Les onglets de la fiche projet, portés par l'URL : 7 entrées claires,
 * défilement horizontal centré automatiquement sur l'onglet actif sur téléphone
 * et fondu latéral discret pour signaler le défilement possible.
 */
export function OngletsProjet({
  projetId,
  compteurs,
}: {
  projetId: string;
  compteurs?: Partial<Record<OngletProjet, number>>;
}) {
  const t = useTranslations("ficheProjet.onglets");
  const actif = ongletDuChemin(usePathname());
  const refActif = useRef<HTMLAnchorElement | null>(null);

  useEffect(() => {
    const el = refActif.current;
    if (!el) return;
    const reduit =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({
      behavior: reduit ? "auto" : "smooth",
      inline: "center",
      block: "nearest",
    });
  }, [actif]);

  return (
    <div className="relative">
      <nav
        aria-label={t("libelle")}
        className="flex gap-1 overflow-x-auto border-0 border-b border-solid border-neutral-200 pr-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {ONGLETS_PROJET.map((onglet: OngletProjet) => {
          const estActif = actif === onglet;
          const compteur = compteurs?.[onglet];
          return (
            <Link
              key={onglet}
              ref={estActif ? refActif : undefined}
              href={onglet === "synthese" ? `/projets/${projetId}` : `/projets/${projetId}/${onglet}`}
              aria-current={estActif ? "page" : undefined}
              className={cn(
                "-mb-px inline-flex min-h-11 shrink-0 items-center gap-1.5 border-0 border-b-2 border-solid px-4 py-2.5 text-sm font-medium whitespace-nowrap no-underline transition-colors",
                estActif
                  ? "border-primary text-neutral-900"
                  : "border-transparent text-neutral-500 hover:text-neutral-800",
              )}
            >
              <span>{t(onglet)}</span>
              {typeof compteur === "number" && compteur > 0 && (
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                    estActif
                      ? "bg-primary-100 text-primary-800"
                      : "bg-neutral-100 text-neutral-600",
                  )}
                >
                  {compteur}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-0 right-0 bottom-px w-8 bg-gradient-to-l from-background to-transparent sm:hidden"
      />
    </div>
  );
}
