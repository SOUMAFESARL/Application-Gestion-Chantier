import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { MarqueurChargementPage } from "@/components/ui/spinner-chargement-page";

import { GestionEquipements } from "./GestionEquipements";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("equipements.meta");
  return { title: t("titre") };
}

export default function EquipementsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-4">
          <MarqueurChargementPage />
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-40 w-full" />
        </div>
      }
    >
      <GestionEquipements />
    </Suspense>
  );
}
