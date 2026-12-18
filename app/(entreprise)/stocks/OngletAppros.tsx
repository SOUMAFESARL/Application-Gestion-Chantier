"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { RechercheTableau } from "@/components/ui/tableau-liste";
import { cn } from "@/lib/utils";

import { useStock } from "./contexte";
import { OngletCommandes } from "./OngletCommandes";
import { OngletDemandes } from "./OngletDemandes";

export function OngletAppros({
  sousVueInitiale = "commandes",
}: {
  sousVueInitiale?: "demandes" | "commandes";
}) {
  const t = useTranslations("stocks.appros");
  const tDt = useTranslations("dataTable");
  const { gestes } = useStock();
  const [sousVue, setSousVue] = useState<"demandes" | "commandes">(
    gestes.voirDemandes ? sousVueInitiale : "commandes",
  );
  const [recherche, setRecherche] = useState("");

  const onglets = gestes.voirDemandes
    ? (["demandes", "commandes"] as const)
    : (["commandes"] as const);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label={t("sousVuesAria")}
          className="inline-flex rounded-cadre border border-neutral-200 bg-neutral-100 p-1"
        >
          {onglets.map((cle) => (
            <button
              key={cle}
              type="button"
              role="tab"
              aria-selected={sousVue === cle}
              onClick={() => setSousVue(cle)}
              className={cn(
                "min-h-[44px] cursor-pointer rounded-md border-0 px-4 py-1.5 text-sm font-medium transition-colors",
                sousVue === cle
                  ? "bg-card text-neutral-900 shadow-xs"
                  : "bg-transparent text-neutral-600 hover:text-neutral-900",
              )}
            >
              {t(`sousVues.${cle}`)}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <RechercheTableau
            valeur={recherche}
            onChangement={setRecherche}
            libelle={t("rechercheLabel")}
            placeholder={t("recherchePlaceholder")}
          />
          {recherche.trim() !== "" && (
            <Button type="button" variant="ghost" size="sm" onClick={() => setRecherche("")}>
              {tDt("reinitialiserFiltres")}
            </Button>
          )}
        </div>
      </div>

      {sousVue === "demandes" && gestes.voirDemandes ? (
        <OngletDemandes recherche={recherche} />
      ) : (
        <OngletCommandes recherche={recherche} />
      )}
    </div>
  );
}
