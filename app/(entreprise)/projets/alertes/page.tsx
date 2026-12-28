import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { MarqueurChargementPage } from "@/components/ui/spinner-chargement-page";

import { ListeAlertes } from "./ListeAlertes";

/**
 * Écran « Alertes de retard » : liste filtrable synchronisée par l'URL avec tiroir de détail et clôture en ligne.
 */
export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-4">
          <MarqueurChargementPage />
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-24 w-full rounded-cadre" />
          <Skeleton className="h-80 w-full rounded-cadre" />
        </div>
      }
    >
      <ListeAlertes />
    </Suspense>
  );
}
