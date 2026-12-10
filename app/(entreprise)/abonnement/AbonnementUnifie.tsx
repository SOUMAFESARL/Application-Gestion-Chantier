"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";

import { EnTetePage } from "@/components/layout/EnTetePage";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { peutCode, useDroits } from "@/features/habilitations";

import { HistoriquePaiements } from "./historique/HistoriquePaiements";
import { AssistantAbonnement } from "./tarifs/AssistantAbonnement";

type OngletAbonnement = "forfait" | "factures";

/**
 * Écran unifié « Abonnement & Factures » à 2 onglets :
 * - Mon forfait (`/abonnement`)
 * - Factures & Paiements (`/abonnement?onglet=factures`)
 */
export function AbonnementUnifie() {
  const t = useTranslations("abonnement");
  const router = useRouter();
  const params = useSearchParams();
  const { droits } = useDroits();

  const peutVoirForfait =
    peutCode(droits, "administration.abonnement_voir") ||
    peutCode(droits, "administration.abonnement_gerer");
  const peutVoirFactures =
    peutCode(droits, "administration.factures_voir") ||
    peutCode(droits, "administration.abonnement_voir");

  const demande = params.get("onglet");
  const ongletActif: OngletAbonnement =
    demande === "factures" && peutVoirFactures
      ? "factures"
      : peutVoirForfait
        ? "forfait"
        : "factures";

  function changerOnglet(valeur: string) {
    const cible: OngletAbonnement = valeur === "factures" ? "factures" : "forfait";
    router.replace(cible === "factures" ? "/abonnement?onglet=factures" : "/abonnement", {
      scroll: false,
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <EnTetePage titre={t("titreUnifie")} description={t("sousTitreUnifie")} />

      <Tabs value={ongletActif} onValueChange={changerOnglet} className="gap-5">
        <TabsList>
          {peutVoirForfait && (
            <TabsTrigger value="forfait">{t("onglets.forfait")}</TabsTrigger>
          )}
          {peutVoirFactures && (
            <TabsTrigger value="factures">{t("onglets.factures")}</TabsTrigger>
          )}
        </TabsList>

        {peutVoirForfait && (
          <TabsContent value="forfait">
            <AssistantAbonnement integre />
          </TabsContent>
        )}

        {peutVoirFactures && (
          <TabsContent value="factures">
            <HistoriquePaiements integre />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
