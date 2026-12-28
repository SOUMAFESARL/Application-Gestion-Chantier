"use client";

import { useTranslations } from "next-intl";
import { useEffect, useSyncExternalStore } from "react";

import { Skeleton } from "./skeleton";

/**
 * Indicateur central de chargement avant l'apparition d'une page.
 *
 * Un seul cercle qui tourne, centré dans la fenêtre au z-index le plus élevé
 * (`--z-chargement-page`), sans modale, sans boîte et sans fond. Le compteur
 * partagé garantit qu'un seul cercle s'affiche même si plusieurs zones de
 * chargement (garde de route, Suspense, requête initiale) se montent ensemble.
 */

type Ecouteur = () => void;

let compteurActif = 0;
const ecouteurs = new Set<Ecouteur>();

function notifier(): void {
  ecouteurs.forEach((ecouteur) => ecouteur());
}

function abonner(ecouteur: Ecouteur): () => void {
  ecouteurs.add(ecouteur);
  return () => {
    ecouteurs.delete(ecouteur);
  };
}

function lireCompteur(): number {
  return compteurActif;
}

function lireCompteurServeur(): number {
  return 0;
}

function incrementerChargementPage(): void {
  compteurActif += 1;
  notifier();
}

function decrementerChargementPage(): void {
  compteurActif = Math.max(0, compteurActif - 1);
  notifier();
}

/**
 * Monté une seule fois dans `app/providers.tsx` pour couvrir tous les espaces
 * (entreprise, administration, authentification, public).
 */
export function IndicateurChargementPage() {
  const t = useTranslations("etats");
  const actifs = useSyncExternalStore(abonner, lireCompteur, lireCompteurServeur);

  if (actifs === 0) return null;

  return (
    <div
      data-slot="spinner-chargement-page"
      role="status"
      aria-live="polite"
      aria-label={t("chargement")}
      className="pointer-events-none fixed inset-0 z-chargement-page flex items-center justify-center print:hidden"
    >
      <span
        className="size-10 animate-spin rounded-full border-4 border-neutral-200 border-t-primary-500 [animation-duration:0.7s] motion-reduce:animate-none motion-reduce:border-t-neutral-400"
        aria-hidden="true"
      />
    </div>
  );
}

/**
 * Déclare qu'une page est en cours de chargement avant son apparition.
 * Ne rend rien à l'endroit où il est posé : le cercle tourne au centre de
 * l'écran via `IndicateurChargementPage`, par-dessus les blocs gris éventuels.
 */
export function MarqueurChargementPage() {
  useEffect(() => {
    incrementerChargementPage();
    return () => {
      decrementerChargementPage();
    };
  }, []);

  return null;
}

/**
 * Squelette gris de page standard accompagné du cercle central de chargement.
 * Utilisé par les fichiers `loading.tsx` et les `<Suspense>` de niveau page.
 */
export function SquelettePageStandard() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true">
      <MarqueurChargementPage />
      <Skeleton className="h-9 w-64" />
      <Skeleton className="h-12 w-full rounded-cadre" />
      <Skeleton className="h-80 w-full rounded-cadre" />
    </div>
  );
}
