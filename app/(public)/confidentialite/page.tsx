import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";

import { LogoCCD } from "@/components/layout/MarqueCCD";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ContenuLegal } from "@/features/inscription/components/ContenuLegal";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("legaux.confidentialite");
  return { title: t("titre"), description: t("metaDescription") };
}

export default async function PageConfidentialite() {
  const t = await getTranslations("legaux.confidentialite");
  const tCommun = await getTranslations("legaux");

  return (
    <div className="min-h-screen bg-neutral-50 px-4 py-8 sm:px-8">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
        <header className="flex items-center justify-between gap-4">
          <LogoCCD taille={30} />
          <Link
            href="/inscription"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-primary-600 hover:text-primary-700 hover:underline"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            {tCommun("retourInscription")}
          </Link>
        </header>

        <Card className="shadow-sm">
          <CardHeader className="border-b border-border bg-neutral-100 px-6 py-6 sm:px-8">
            <h1 className="text-2xl font-bold tracking-tight text-neutral-900">{t("titre")}</h1>
            <p className="text-sm text-neutral-500">{t("miseAJour")}</p>
          </CardHeader>
          <CardContent className="px-6 py-6 sm:px-8">
            <ContenuLegal document="confidentialite" />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
