"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Calendar, Check, FolderKanban, HardDrive, Sparkles, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { Badge, EtatChargement, EtatErreur } from "@/components/ui";
import type { VarianteBadge } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { lireAbonnement, type Abonnement } from "@/features/abonnement/api";
import { dureeRestanteDepuisDate } from "@/features/abonnement/regles";
import { peutCode, useDroits } from "@/features/habilitations";
import { ErreurApi } from "@/lib/api";
import { formaterDate } from "@/lib/format";
import { cn } from "@/lib/utils";

const TON_STATUT: Record<Abonnement["statut"], VarianteBadge> = {
  ESSAI: "information",
  ACTIF: "succes",
  IMPAYE: "avertissement",
  SUSPENDU: "erreur",
  RESILIE: "neutre",
};

interface JaugeQuotaProps {
  icone: ReactNode;
  libelle: string;
  utilise: number | null | undefined;
  limite: number | null;
  uniteLimite: string;
  affichageUtilise?: string;
  affichageLimite?: string;
  illimiteLabel: string;
  nonDisponibleLabel: string;
}

function JaugeQuota({
  icone,
  libelle,
  utilise,
  limite,
  uniteLimite,
  affichageUtilise,
  affichageLimite,
  illimiteLabel,
  nonDisponibleLabel,
}: JaugeQuotaProps) {
  const aUsage = typeof utilise === "number" && Number.isFinite(utilise);
  const ratio =
    aUsage && limite !== null && limite > 0
      ? Math.min(1, Math.max(0, utilise / limite))
      : 0;
  const alerte = aUsage && limite !== null && limite > 0 && ratio >= 0.85;
  const texteUtilise = affichageUtilise ?? (aUsage ? String(utilise) : "");
  const texteLimite =
    affichageLimite ??
    (limite === null ? illimiteLabel : `${limite}${uniteLimite ? ` ${uniteLimite}` : ""}`);

  return (
    <div className="flex flex-col gap-2.5 rounded-cadre border border-border bg-neutral-50/70 p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-sm font-medium text-neutral-700">
          <span className="text-neutral-500" aria-hidden="true">
            {icone}
          </span>
          {libelle}
        </span>
        <span className="text-sm font-semibold text-neutral-900 tabular-nums">
          {aUsage ? `${texteUtilise} / ${texteLimite}` : texteLimite}
        </span>
      </div>

      {aUsage && limite !== null && limite > 0 ? (
        <div
          className="h-2 w-full overflow-hidden rounded-full bg-neutral-200"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={limite}
          aria-valuenow={utilise}
          aria-label={libelle}
        >
          <div
            className={cn(
              "h-full w-full origin-left rounded-full transition-transform duration-300",
              alerte ? "bg-avertissement" : "bg-primary-500",
            )}
            style={{ transform: `scaleX(${ratio})` }}
          />
        </div>
      ) : (
        <p className="m-0 text-xs text-neutral-500">
          {limite === null ? illimiteLabel : nonDisponibleLabel}
        </p>
      )}
    </div>
  );
}

export function MonForfaitQuotas({
  onAllerChanger,
  onAllerFactures,
}: {
  onAllerChanger?: () => void;
  onAllerFactures?: () => void;
}) {
  const t = useTranslations("abonnement.monForfait");
  const { droits } = useDroits();
  const peutGerer = peutCode(droits, "administration.abonnement_gerer");

  const requete = useQuery({
    queryKey: ["abonnement", "courant"],
    queryFn: () => lireAbonnement(),
  });

  if (requete.isPending) {
    return <EtatChargement />;
  }

  if (requete.isError || !requete.data) {
    return (
      <EtatErreur
        message={(requete.error as ErreurApi)?.message ?? t("erreurChargement")}
        onReessayer={() => void requete.refetch()}
      />
    );
  }

  const abo = requete.data;
  const duree = dureeRestanteDepuisDate(abo.date_fin);
  const limiteStockageMo = abo.plan.limite_stockage_mo;
  const stockageGo =
    limiteStockageMo !== null
      ? Math.max(1, Math.round(limiteStockageMo / 1024))
      : null;
  const stockageUtiliseMo =
    typeof abo.stockage_utilise_mo === "number" ? abo.stockage_utilise_mo : null;
  const affichageStockageUtilise =
    stockageUtiliseMo === null
      ? undefined
      : stockageUtiliseMo >= 1024
        ? `${(stockageUtiliseMo / 1024).toFixed(1)} ${t("uniteGo")}`
        : `${Math.round(stockageUtiliseMo)} ${t("uniteMo")}`;
  const affichageStockageLimite =
    limiteStockageMo === null
      ? t("illimite")
      : limiteStockageMo >= 1024
        ? `${stockageGo} ${t("uniteGo")}`
        : `${limiteStockageMo} ${t("uniteMo")}`;

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <CardHeader className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <CardTitle className="text-xl font-bold text-neutral-900">
                {abo.plan.libelle}
              </CardTitle>
              <Badge variante={TON_STATUT[abo.statut]}>
                {t(`statuts.${abo.statut}`)}
              </Badge>
              {abo.plan.acces_ia && (
                <Badge variante="neutre">
                  <Sparkles className="mr-1 size-3.5" aria-hidden="true" />
                  {t("iaIncluse")}
                </Badge>
              )}
            </div>
            <p className="m-0 text-sm text-neutral-600">
              {abo.date_fin
                ? t("echeanceDate", { date: formaterDate(abo.date_fin) })
                : t("sansEcheance")}
              {duree && duree.totalJours > 0
                ? ` · ${t("joursRestantsCompte", { n: duree.totalJours })}`
                : ""}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {onAllerFactures && (
              <Button type="button" variant="outline" onClick={onAllerFactures}>
                {t("voirFactures")}
              </Button>
            )}
            {peutGerer && onAllerChanger && (
              <Button type="button" onClick={onAllerChanger}>
                {abo.statut === "ESSAI" ? t("activerForfait") : t("changerForfait")}
                <ArrowRight className="size-4" aria-hidden="true" />
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-5 pt-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <JaugeQuota
              icone={<FolderKanban className="size-4" />}
              libelle={t("quotas.chantiers")}
              utilise={abo.projets_utilises}
              limite={abo.plan.limite_projets}
              uniteLimite=""
              illimiteLabel={t("illimite")}
              nonDisponibleLabel={t("plafondInclus")}
            />
            <JaugeQuota
              icone={<Users className="size-4" />}
              libelle={t("quotas.utilisateurs")}
              utilise={abo.sieges_occupes}
              limite={abo.plan.limite_utilisateurs}
              uniteLimite=""
              illimiteLabel={t("illimite")}
              nonDisponibleLabel={t("plafondInclus")}
            />
            <JaugeQuota
              icone={<HardDrive className="size-4" />}
              libelle={t("quotas.stockage")}
              utilise={stockageUtiliseMo}
              limite={limiteStockageMo}
              uniteLimite={t("uniteGo")}
              affichageUtilise={affichageStockageUtilise}
              affichageLimite={affichageStockageLimite}
              illimiteLabel={t("illimite")}
              nonDisponibleLabel={t("plafondInclus")}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-cadre border border-border bg-neutral-50 px-4 py-3 text-sm text-neutral-700">
            <span className="inline-flex items-center gap-2">
              <Calendar className="size-4 text-neutral-500" aria-hidden="true" />
              {abo.date_debut
                ? t("periodeDuAu", {
                    debut: formaterDate(abo.date_debut),
                    fin: abo.date_fin ? formaterDate(abo.date_fin) : "—",
                  })
                : t("sansEcheance")}
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-succes">
              <Check className="size-3.5" aria-hidden="true" />
              {abo.lecture_seule ? t("accesLectureSeule") : t("accesComplet")}
            </span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
