"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { EnTetePage } from "@/components/layout/EnTetePage";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { ReglageDocumentsEntreprise } from "../documents/ReglageDocumentsEntreprise";
import { ConfigurationEntreprise } from "./ConfigurationEntreprise";

type OngletIdentite = "identite" | "documents";

/**
 * Écran unifié « Identité & Entreprise » regroupant :
 * - Identité & Marque (`/parametres/configuration`)
 * - En-têtes & PDF (`/parametres/configuration?onglet=documents`)
 */
export function IdentiteEntrepriseEcran() {
  const t = useTranslations("configuration.entreprise");
  const router = useRouter();
  const params = useSearchParams();

  const ongletUrl: OngletIdentite =
    params.get("onglet") === "documents" ? "documents" : "identite";
  const [selection, setSelection] = useState<{
    cible: OngletIdentite;
    depuisUrl: OngletIdentite;
  } | null>(null);
  const ongletActif =
    selection && selection.depuisUrl === ongletUrl ? selection.cible : ongletUrl;

  function changerOnglet(valeur: string) {
    const cible: OngletIdentite = valeur === "documents" ? "documents" : "identite";
    setSelection({ cible, depuisUrl: ongletUrl });
    router.replace(
      cible === "documents"
        ? "/parametres/configuration?onglet=documents"
        : "/parametres/configuration",
      { scroll: false },
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <EnTetePage titre={t("titre")} description={t("accroche")} />

      <Tabs value={ongletActif} onValueChange={changerOnglet} className="gap-5">
        <TabsList>
          <TabsTrigger value="identite">{t("onglets.identite")}</TabsTrigger>
          <TabsTrigger value="documents">{t("onglets.documents")}</TabsTrigger>
        </TabsList>

        <TabsContent value="identite">
          <ConfigurationEntreprise integre />
        </TabsContent>

        <TabsContent value="documents">
          <ReglageDocumentsEntreprise integre />
        </TabsContent>
      </Tabs>
    </div>
  );
}
