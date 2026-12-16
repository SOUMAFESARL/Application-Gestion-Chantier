"use client";

import { CalendarRange, ExternalLink } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Suspense, useMemo, useState } from "react";

import { EnTetePage } from "@/components/layout/EnTetePage";
import { EtatChargement, EtatErreur, EtatVide } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { useProjetsVisibles } from "@/features/habilitations";
import { EspacePlanningProjet } from "@/features/planning/components/EspacePlanningProjet";

const CLE_DERNIER_PROJET_PLANNING = "ccd-planning-dernier-projet";

function lireDernierProjetLocal(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(CLE_DERNIER_PROJET_PLANNING) ?? "";
  } catch {
    return "";
  }
}

function memoriserDernierProjetLocal(id: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CLE_DERNIER_PROJET_PLANNING, id);
  } catch {
    // Stockage local indisponible
  }
}

/**
 * Écran transverse « Planning » de l'entreprise : sélectionne un chantier visible
 * par le compte connecté (synchronisé via `?projet=` et mémorisé localement)
 * et affiche son diagramme de Gantt interactif.
 */
export default function PlanningPage() {
  return (
    <Suspense fallback={<EtatChargement />}>
      <ContenuPlanningPage />
    </Suspense>
  );
}

function ContenuPlanningPage() {
  const t = useTranslations("planning");
  const chemin = usePathname();
  const routeur = useRouter();
  const params = useSearchParams();
  const requeteProjets = useProjetsVisibles();

  const [projetLocalId, setProjetLocalId] = useState<string>(() => lireDernierProjetLocal());
  const projetUrlId = params.get("projet") ?? "";

  const projets = useMemo(() => requeteProjets.data ?? [], [requeteProjets.data]);

  const projetActif = useMemo(() => {
    if (projets.length === 0) return null;
    if (projetUrlId) {
      const trouveUrl = projets.find((item) => item.id === projetUrlId);
      if (trouveUrl) return trouveUrl;
    }
    if (projetLocalId) {
      const trouveLocal = projets.find((item) => item.id === projetLocalId);
      if (trouveLocal) return trouveLocal;
    }
    return projets[0];
  }, [projets, projetUrlId, projetLocalId]);

  function changerProjet(id: string) {
    setProjetLocalId(id);
    memoriserDernierProjetLocal(id);
    const suivants = new URLSearchParams(params.toString());
    if (id) suivants.set("projet", id);
    else suivants.delete("projet");
    const suffixe = suivants.toString();
    routeur.replace(suffixe ? `${chemin}?${suffixe}` : chemin, { scroll: false });
  }

  return (
    <div className="flex w-full flex-col gap-6">
      <EnTetePage
        titre={t("page.titre")}
        description={t("page.description")}
        actions={
          projetActif ? (
            <Button asChild variant="outline" size="sm">
              <Link href={`/projets/${projetActif.id}/planning`}>
                <span>{t("page.ouvrirDansFiche")}</span>
                <ExternalLink className="size-3.5" aria-hidden="true" />
              </Link>
            </Button>
          ) : undefined
        }
      />

      {requeteProjets.isPending ? (
        <EtatChargement message={t("chargement")} />
      ) : requeteProjets.isError ? (
        <EtatErreur
          message={t("erreurChargement")}
          onReessayer={() => void requeteProjets.refetch()}
        />
      ) : projets.length === 0 || !projetActif ? (
        <div className="rounded-cadre border border-solid border-neutral-200 bg-neutral-0 p-6 shadow-sm">
          <EtatVide
            icone={<CalendarRange className="size-10 text-neutral-400" strokeWidth={1.5} aria-hidden="true" />}
            titre={t("page.aucunProjetTitre")}
            description={t("page.aucunProjetDescription")}
            action={
              <Button asChild size="sm">
                <Link href="/projets">{t("page.allerProjets")}</Link>
              </Button>
            }
          />
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3 rounded-cadre border border-solid border-neutral-200 bg-neutral-0 px-4 py-3 shadow-xs">
            <label htmlFor="selecteur-projet-planning" className="shrink-0 text-sm font-medium text-neutral-700">
              {t("page.selecteurProjet")}
            </label>
            <Combobox
              id="selecteur-projet-planning"
              largeur="selecteur"
              options={projets.map((projet) => ({
                valeur: projet.id,
                libelle: projet.nom,
              }))}
              valeur={projetActif.id}
              onChange={changerProjet}
              placeholder={t("page.selecteurPlaceholder")}
            />
          </div>

          <EspacePlanningProjet projet={projetActif} afficherLienDecoupage />
        </>
      )}
    </div>
  );
}
