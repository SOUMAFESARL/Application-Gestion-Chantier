"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleCheck, LoaderCircle } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect } from "react";

import { EnTetePage } from "@/components/layout/EnTetePage";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { verifierStatutPaiement } from "@/features/abonnement/api";
import { peutCode, useDroits } from "@/features/habilitations";

import { ChangerForfait } from "./ChangerForfait";
import { HistoriquePaiements } from "./historique/HistoriquePaiements";
import { MonForfaitQuotas } from "./MonForfaitQuotas";

type OngletAbonnement = "forfait" | "changer" | "factures";

export function AbonnementUnifie() {
  const t = useTranslations("abonnement");
  const router = useRouter();
  const params = useSearchParams();
  const queryClient = useQueryClient();
  const { droits } = useDroits();

  const peutGerer = peutCode(droits, "administration.abonnement_gerer");
  const peutVoirForfait =
    peutCode(droits, "administration.abonnement_voir") || peutGerer;
  const peutVoirFactures =
    peutCode(droits, "administration.factures_voir") || peutVoirForfait;

  const transactionRetour = params.get("transaction_id");

  const reqStatutRetour = useQuery({
    queryKey: ["abonnement", "statut-retour", transactionRetour],
    queryFn: () => verifierStatutPaiement(transactionRetour!),
    enabled: Boolean(transactionRetour),
    retry: false,
  });

  useEffect(() => {
    if (reqStatutRetour.data?.statut === "CONFIRME") {
      void queryClient.invalidateQueries({ queryKey: ["abonnement"] });
    }
  }, [reqStatutRetour.data?.statut, queryClient]);

  const demande = params.get("onglet");
  const ongletActif: OngletAbonnement =
    demande === "factures" && peutVoirFactures
      ? "factures"
      : demande === "changer" && peutGerer
        ? "changer"
        : peutVoirForfait
          ? "forfait"
          : peutVoirFactures
            ? "factures"
            : "changer";

  function changerOnglet(valeur: string) {
    const cible: OngletAbonnement =
      valeur === "factures"
        ? "factures"
        : valeur === "changer"
          ? "changer"
          : "forfait";
    router.replace(
      cible === "forfait" ? "/abonnement" : `/abonnement?onglet=${cible}`,
      { scroll: false },
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <EnTetePage titre={t("titreUnifie")} description={t("sousTitreUnifie")} />

      {transactionRetour && reqStatutRetour.isPending && (
        <Alert variant="information">
          <LoaderCircle className="animate-spin" aria-hidden="true" />
          <AlertDescription>{t("retourPaiementVerification")}</AlertDescription>
        </Alert>
      )}

      {transactionRetour && reqStatutRetour.data?.statut === "CONFIRME" && (
        <Alert variant="succes">
          <CircleCheck aria-hidden="true" />
          <AlertTitle>{t("retourPaiementConfirmeTitre")}</AlertTitle>
          <AlertDescription>{t("retourPaiementConfirmeCorps")}</AlertDescription>
        </Alert>
      )}

      <Tabs value={ongletActif} onValueChange={changerOnglet} className="gap-5">
        <TabsList>
          {peutVoirForfait && (
            <TabsTrigger value="forfait">{t("onglets.forfait")}</TabsTrigger>
          )}
          {peutGerer && (
            <TabsTrigger value="changer">{t("onglets.changer")}</TabsTrigger>
          )}
          {peutVoirFactures && (
            <TabsTrigger value="factures">{t("onglets.factures")}</TabsTrigger>
          )}
        </TabsList>

        {peutVoirForfait && (
          <TabsContent value="forfait">
            <MonForfaitQuotas
              onAllerChanger={peutGerer ? () => changerOnglet("changer") : undefined}
              onAllerFactures={peutVoirFactures ? () => changerOnglet("factures") : undefined}
            />
          </TabsContent>
        )}

        {peutGerer && (
          <TabsContent value="changer">
            <ChangerForfait
              onVoirFactures={peutVoirFactures ? () => changerOnglet("factures") : undefined}
            />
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
