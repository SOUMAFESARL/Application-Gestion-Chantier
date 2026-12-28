import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { MarqueurChargementPage } from "@/components/ui/spinner-chargement-page";

import { ListeProjets } from "./ListeProjets";

export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-4">
          <MarqueurChargementPage />
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-12 w-full rounded-cadre" />
          <Skeleton className="h-80 w-full rounded-cadre" />
        </div>
      }
    >
      <ListeProjets />
    </Suspense>
  );
}
