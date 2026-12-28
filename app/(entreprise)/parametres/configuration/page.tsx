import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { MarqueurChargementPage } from "@/components/ui/spinner-chargement-page";

import { IdentiteEntrepriseEcran } from "./IdentiteEntrepriseEcran";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("configuration.entreprise");
  return {
    title: t("metaTitre"),
    description: t("metaDescription"),
  };
}

export default function ConfigurationEntreprisePage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-4">
          <MarqueurChargementPage />
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-10 w-80" />
          <Skeleton className="h-72 w-full rounded-cadre" />
        </div>
      }
    >
      <IdentiteEntrepriseEcran />
    </Suspense>
  );
}
