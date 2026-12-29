"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Check, CircleCheck, Eye, FileDown, LoaderCircle, TriangleAlert, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import {
  VisionneuseDocumentModal,
  type CibleApercuDocument,
} from "@/components/metier/ApercuDocument";
import { Badge, EtatChargement, EtatErreur } from "@/components/ui";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  annulerPaiementEnCours,
  chargerFacturePdfBlob,
  initierPaiementAbonnement,
  lireAbonnement,
  listerPlansCatalogue,
  telechargerFacturePdf,
  type CodePlan,
  type CycleFacturation,
  type InitierPaiementReponse,
  type PlanCatalogue,
} from "@/features/abonnement/api";
import { BasculePeriodicite, CadreForfait } from "@/features/abonnement/components/CadreForfait";
import { peutCode, useDroits } from "@/features/habilitations";
import { ErreurApi } from "@/lib/api";
import { ABSENT, formaterDate, formaterMontant } from "@/lib/format";
import { MIME_PDF } from "@/lib/format/apercuDocument";

function remiseCycleAnnuel(plan: PlanCatalogue): number {
  const plein = plan.prix_mensuel_montant * 12;
  if (plein <= 0 || plan.prix_annuel_montant >= plein) return 0;
  return Math.round(((plein - plan.prix_annuel_montant) / plein) * 100);
}

export function ChangerForfait({
  onVoirFactures,
}: {
  onVoirFactures?: () => void;
}) {
  const t = useTranslations("abonnement.tarifs");
  const tChanger = useTranslations("abonnement.changer");
  const tPlans = useTranslations("abonnement.plan");
  const tApercu = useTranslations("uiGenerique.apercuDocument");
  const queryClient = useQueryClient();
  const { droits } = useDroits();
  const peutGerer = peutCode(droits, "administration.abonnement_gerer");

  const [cycle, setCycle] = useState<CycleFacturation>("MENSUEL");
  const [planEnCours, setPlanEnCours] = useState<CodePlan | null>(null);
  const [conflitTx, setConflitTx] = useState<{
    message: string;
    transactionId?: string;
    planCode: CodePlan;
  } | null>(null);
  const [annulationEnCours, setAnnulationEnCours] = useState(false);
  const [confirmation, setConfirmation] = useState<InitierPaiementReponse | null>(null);
  const [telechargementPdf, setTelechargementPdf] = useState(false);
  const [apercuFacture, setApercuFacture] = useState<CibleApercuDocument | null>(null);

  const reqPlans = useQuery({
    queryKey: ["abonnement", "plans"],
    queryFn: () => listerPlansCatalogue(),
  });

  const reqAbo = useQuery({
    queryKey: ["abonnement", "courant"],
    queryFn: () => lireAbonnement(),
  });

  async function activerForfait(planCode: CodePlan) {
    if (!peutGerer || planEnCours) return;
    setPlanEnCours(planCode);
    setConflitTx(null);

    try {
      const returnUrl =
        typeof window !== "undefined"
          ? `${window.location.origin}/abonnement?onglet=changer`
          : undefined;
      const reponse = await initierPaiementAbonnement({
        plan_code: planCode,
        cycle,
        return_url: returnUrl,
      });

      if (reponse.active_immediatement || reponse.statut === "CONFIRME") {
        setConfirmation(reponse);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["abonnement"] }),
        ]);
        toast.success(tChanger("activationReussie", { forfait: reponse.forfait }));
        return;
      }

      if (reponse.payment_url) {
        window.location.assign(reponse.payment_url);
        return;
      }

      setConfirmation(reponse);
    } catch (cause) {
      const erreur = cause as ErreurApi;
      if (erreur.statut === 409) {
        const tx =
          typeof erreur.details?.transaction_en_cours === "string"
            ? erreur.details.transaction_en_cours
            : undefined;
        setConflitTx({
          message: erreur.message || tChanger("conflitMessage"),
          transactionId: tx,
          planCode,
        });
        return;
      }
      toast.error(erreur.message || tChanger("erreurActivation"));
    } finally {
      setPlanEnCours(null);
    }
  }

  async function annulerEtReessayer() {
    if (!conflitTx || annulationEnCours) return;
    setAnnulationEnCours(true);
    try {
      await annulerPaiementEnCours(conflitTx.transactionId);
      const planARessayer = conflitTx.planCode;
      setConflitTx(null);
      await activerForfait(planARessayer);
    } catch (cause) {
      const erreur = cause as ErreurApi;
      toast.error(erreur.message || tChanger("erreurAnnulation"));
    } finally {
      setAnnulationEnCours(false);
    }
  }

  async function telechargerFactureConfirmation() {
    if (!confirmation?.facture_id || telechargementPdf) return;
    setTelechargementPdf(true);
    try {
      await telechargerFacturePdf(confirmation.facture_id, confirmation.numero_facture);
    } catch (cause) {
      const erreur = cause as ErreurApi;
      toast.error(erreur.message || tChanger("erreurTelechargement"));
    } finally {
      setTelechargementPdf(false);
    }
  }

  if (reqPlans.isPending || reqAbo.isPending) {
    return <EtatChargement />;
  }

  if (reqPlans.isError) {
    return (
      <EtatErreur
        message={(reqPlans.error as ErreurApi)?.message ?? tChanger("erreurChargement")}
        onReessayer={() => void reqPlans.refetch()}
      />
    );
  }

  const plans = (reqPlans.data ?? []).filter((p) => p.est_actif);
  const aboCourant = reqAbo.data;
  const codeActuel = aboCourant?.plan.code ?? null;

  return (
    <div className="flex flex-col gap-6">
      {confirmation && (
        <Alert variant="succes">
          <CircleCheck aria-hidden="true" />
          <AlertTitle>
            {tChanger("confirmationTitre", { forfait: confirmation.forfait })}
          </AlertTitle>
          <AlertDescription className="flex flex-col gap-3 pt-1">
            <p className="m-0">
              {tChanger("confirmationDetails", {
                numero: confirmation.numero_facture,
                montant: formaterMontant(confirmation.montant_fcfa * 100),
                date: confirmation.date_fin ? formaterDate(confirmation.date_fin) : ABSENT,
              })}
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              {confirmation.facture_id && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setApercuFacture({
                        id: `facture-conf:${confirmation.facture_id}`,
                        nom: confirmation.numero_facture || tChanger("telechargerFacture"),
                        nomFichier: `${confirmation.numero_facture || "facture"}.pdf`,
                        mimeType: MIME_PDF,
                        chargerApercu: (signal) =>
                          chargerFacturePdfBlob(confirmation.facture_id!, signal),
                        onTelecharger: () => void telechargerFactureConfirmation(),
                        autoriserImpression: true,
                      })
                    }
                  >
                    <Eye className="size-4" aria-hidden="true" />
                    {tApercu("apercu")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    enCours={telechargementPdf}
                    onClick={() => void telechargerFactureConfirmation()}
                  >
                    <FileDown className="size-4" aria-hidden="true" />
                    {tChanger("telechargerFacture")}
                  </Button>
                </>
              )}
              {onVoirFactures && (
                <Button type="button" size="sm" variant="outline" onClick={onVoirFactures}>
                  {tChanger("voirMesFactures")}
                </Button>
              )}
            </div>
          </AlertDescription>
        </Alert>
      )}

      {conflitTx && (
        <Alert variant="avertissement">
          <TriangleAlert aria-hidden="true" />
          <AlertTitle>{tChanger("conflitTitre")}</AlertTitle>
          <AlertDescription className="flex flex-col gap-3 pt-1">
            <p className="m-0">{conflitTx.message}</p>
            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                type="button"
                size="sm"
                enCours={annulationEnCours}
                onClick={() => void annulerEtReessayer()}
              >
                {tChanger("annulerEtActiver")}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={annulationEnCours}
                onClick={() => setConflitTx(null)}
              >
                {tChanger("fermer")}
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      )}

      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex flex-col gap-1">
          <h2 className="m-0 text-lg font-semibold text-neutral-900">{t("titre")}</h2>
          <p className="m-0 text-sm text-neutral-600">{t("accroche")}</p>
        </div>

        <BasculePeriodicite
          valeur={cycle}
          options={[
            { valeur: "MENSUEL", libelle: t("facturationMensuelle") },
            { valeur: "ANNUEL", libelle: t("facturationAnnuelle") },
          ]}
          onChange={setCycle}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 lg:pt-9">
        {plans.map((plan) => {
          const populaire = plan.code === "MAITRE_OEUVRE";
          const estPlanActuel = codeActuel === plan.code && aboCourant?.statut === "ACTIF";
          const montantCentimes =
            cycle === "ANNUEL" ? plan.prix_annuel_montant : plan.prix_mensuel_montant;
          const remise = cycle === "ANNUEL" ? remiseCycleAnnuel(plan) : 0;
          const stockageGo =
            plan.limite_stockage_mo !== null
              ? Math.max(1, Math.round(plan.limite_stockage_mo / 1024))
              : 0;
          const enActivation = planEnCours === plan.code;

          return (
            <CadreForfait
              key={plan.id}
              populaire={populaire}
              libellePopulaire={t("populaire")}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="m-0 text-sm font-semibold text-neutral-700">
                    {plan.libelle}
                  </h3>
                  {estPlanActuel ? (
                    <Badge variante="succes">{tChanger("forfaitActif")}</Badge>
                  ) : (
                    plan.code === "PROMOTEUR" && (
                      <Badge variante="secondaire">{t("grandsComptes")}</Badge>
                    )
                  )}
                </div>

                <div className="mt-3 flex items-baseline gap-1">
                  <span className="text-4xl font-semibold tracking-tight text-neutral-900 tabular-nums">
                    {formaterMontant(montantCentimes)}
                  </span>
                  <span className="text-xs text-neutral-600">
                    {cycle === "ANNUEL" ? t("parAn") : t("parMois")}
                  </span>
                </div>

                {remise > 0 && (
                  <p className="mt-2 inline-flex py-0.5 text-xs font-semibold text-succes">
                    {t("remiseAnnuelle", { valeur: remise })}
                  </p>
                )}

                <p className="mt-2 text-sm text-neutral-700">
                  {tPlans(`${plan.code}.accroche`)}
                </p>
              </div>

              <Button
                type="button"
                size="sm"
                variant={estPlanActuel ? "outline" : "default"}
                className="w-full font-medium"
                disabled={!peutGerer || (planEnCours !== null && !enActivation)}
                aria-busy={enActivation}
                onClick={() => void activerForfait(plan.code)}
              >
                {enActivation && <LoaderCircle className="size-4 animate-spin" />}
                {estPlanActuel
                  ? tChanger("renouvelerForfait")
                  : aboCourant?.statut === "ESSAI"
                    ? tChanger("souscrireForfait", { plan: plan.libelle })
                    : t("choisir", { plan: plan.libelle })}
                {!enActivation && <ArrowRight className="size-3.5" aria-hidden="true" />}
              </Button>

              <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
                <li className="flex items-start gap-2.5 text-sm text-neutral-800">
                  <Check size={16} className="mt-0.5 shrink-0 text-neutral-700" aria-hidden="true" />
                  <span>
                    {plan.limite_projets === null
                      ? t("chantiersIllimites")
                      : t("chantiersLimite", { n: plan.limite_projets })}
                  </span>
                </li>
                <li className="flex items-start gap-2.5 text-sm text-neutral-800">
                  <Check size={16} className="mt-0.5 shrink-0 text-neutral-700" aria-hidden="true" />
                  <span>
                    {plan.limite_utilisateurs === null
                      ? t("utilisateursIllimites")
                      : t("utilisateursLimite", { n: plan.limite_utilisateurs })}
                  </span>
                </li>
                <li className="flex items-start gap-2.5 text-sm text-neutral-800">
                  <Check size={16} className="mt-0.5 shrink-0 text-neutral-700" aria-hidden="true" />
                  <span>{t("stockage", { go: stockageGo })}</span>
                </li>
                <li
                  className={
                    plan.acces_ia
                      ? "flex items-start gap-2.5 text-sm text-neutral-800"
                      : "flex items-start gap-2.5 text-sm text-neutral-400"
                  }
                >
                  {plan.acces_ia ? (
                    <Check size={16} className="mt-0.5 shrink-0 text-neutral-700" aria-hidden="true" />
                  ) : (
                    <X size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>{tChanger("assistantIa")}</span>
                </li>
              </ul>
            </CadreForfait>
          );
        })}
      </div>

      <VisionneuseDocumentModal
        cible={apercuFacture}
        onFermer={() => setApercuFacture(null)}
      />
    </div>
  );
}
