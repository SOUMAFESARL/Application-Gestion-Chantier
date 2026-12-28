import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { MarqueurChargementPage } from "@/components/ui/spinner-chargement-page";
import { ONGLETS_STOCK } from "@/features/stocks";
import type { OngletStock } from "@/features/stocks";

import { GestionStock } from "./GestionStock";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("stocks");
  return { title: t("titre") };
}

export default async function StocksPage({
  searchParams,
}: {
  searchParams: Promise<{ onglet?: string; projet?: string }>;
}) {
  const { onglet, projet } = await searchParams;
  const ongletInitial =
    onglet && ONGLETS_STOCK.includes(onglet as OngletStock)
      ? (onglet as OngletStock)
      : "afaire";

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
      <GestionStock ongletInitial={ongletInitial} projetInitial={projet ?? ""} />
    </Suspense>
  );
}
