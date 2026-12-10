"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";

import { EnTetePage } from "@/components/layout/EnTetePage";
import { Button } from "@/components/ui/button";
import { lireProfilLocal } from "@/features/auth/api";
import { calculerMetriquesDirection } from "@/features/tableauDeBord";
import type { TableauDeBord } from "@/features/tableauDeBord";

const sansAbonnement = () => () => {};
const lirePrenom = () => lireProfilLocal()?.prenom?.trim() || null;

interface Props {
  donnees: TableauDeBord;
  onNouveauProjet?: () => void;
}

/**
 * En-tête synthétique du tableau de bord des décideurs.
 */
export function EnTeteDirection({ donnees, onNouveauProjet }: Props) {
  const t = useTranslations("tableauDeBord");
  const prenom = useSyncExternalStore(sansAbonnement, lirePrenom, () => null);
  const metriques = calculerMetriquesDirection(donnees);

  return (
    <EnTetePage
      className="max-md:flex-col max-md:[&>div:last-child]:justify-start"
      titre={prenom ? t("salutation", { prenom }) : t("salutationAnonyme")}
      description={t("syntheseCompacte", {
        enCours: metriques.chantiersEnCours,
        enRetard: metriques.chantiersEnRetard,
      })}
      actions={
        onNouveauProjet ? (
          <Button type="button" size="sm" onClick={onNouveauProjet}>
            <Plus className="size-4" aria-hidden="true" />
            {t("actions.nouveauProjet")}
          </Button>
        ) : undefined
      }
    />
  );
}
