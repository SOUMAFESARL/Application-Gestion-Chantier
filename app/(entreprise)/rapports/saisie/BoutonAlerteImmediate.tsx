"use client";

import { BellRing, CheckCircle2, LoaderCircle, WifiOff } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { LONGUEUR_MIN_DESCRIPTION_INCIDENT, cleAlerte } from "@/features/chantier";
import type { AlerteImmediate } from "@/features/chantier";

const LONGUEUR_MIN_ALERTE = LONGUEUR_MIN_DESCRIPTION_INCIDENT;

export type EtatAlerte = "EN_COURS" | "ENVOYEE" | "ECHEC";

/**
 * Bouton explicite d'alerte immédiate (`>= 20` caractères exigés dans la description).
 * Remplace tout envoi automatique pendant la frappe pour éviter les fausses alertes.
 */
export function BoutonAlerteImmediate({
  alerte,
  alertes,
  enLigne,
  longueurMesuree,
  onEnvoyerAlerte,
}: {
  alerte: AlerteImmediate | null;
  alertes: Record<string, EtatAlerte>;
  enLigne: boolean;
  /** Permet de mesurer le minimum de caractères sur un champ précis (ex. nature de panne sans le nom d'engin). */
  longueurMesuree?: number;
  onEnvoyerAlerte?: (alerte: AlerteImmediate) => void;
}) {
  const t = useTranslations("journal.saisie.alertes");
  if (!alerte || !onEnvoyerAlerte) return null;

  const cle = cleAlerte(alerte);
  const etat = alertes[cle];
  const longueur = longueurMesuree ?? alerte.description.trim().length;
  const prete = longueur >= LONGUEUR_MIN_ALERTE;

  if (etat === "ENVOYEE") {
    return (
      <div className="flex items-center gap-2 rounded-cadre border border-succes/30 bg-succes-fond px-3 py-2 text-xs font-medium text-succes">
        <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
        <span>{t("dejaEnvoyee")}</span>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-cadre border border-avertissement/35 bg-avertissement-fond px-3 py-2">
      <div className="min-w-0 flex-1 text-xs text-neutral-700">
        {!enLigne ? (
          <span className="inline-flex items-center gap-1.5 font-medium text-avertissement">
            <WifiOff className="size-3.5 shrink-0" aria-hidden="true" />
            {t("horsLigneImpossible")}
          </span>
        ) : !prete ? (
          <span>
            {t("descriptionCourte", {
              manque: LONGUEUR_MIN_ALERTE - longueur,
              min: LONGUEUR_MIN_ALERTE,
            })}
          </span>
        ) : (
          <span>{t("pretPourEnvoi")}</span>
        )}
      </div>

      <Button
        type="button"
        size="sm"
        variant="destructive"
        className="min-h-10 shrink-0"
        disabled={!enLigne || !prete || etat === "EN_COURS"}
        onClick={() => onEnvoyerAlerte(alerte)}
      >
        {etat === "EN_COURS" ? (
          <LoaderCircle className="animate-spin" aria-hidden="true" />
        ) : (
          <BellRing aria-hidden="true" />
        )}
        {etat === "EN_COURS"
          ? t("envoiEnCours")
          : etat === "ECHEC"
            ? t("reessayer")
            : t("bouton")}
      </Button>
    </div>
  );
}
