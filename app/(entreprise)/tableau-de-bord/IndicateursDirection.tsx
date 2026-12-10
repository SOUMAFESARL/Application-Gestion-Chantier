"use client";

import { AlertTriangle, Banknote, CheckCircle2, HardHat, TrendingUp } from "lucide-react";
import { useTranslations } from "next-intl";

import { TuileIndicateur } from "@/components/metier/TuileIndicateur";
import { calculerMetriquesDirection } from "@/features/tableauDeBord";
import type { TableauDeBord } from "@/features/tableauDeBord";
import { ABSENT, formaterMontantCourt, formaterPourcentage } from "@/lib/format";

interface Props {
  donnees: TableauDeBord;
  voitMontants: boolean;
}

/**
 * Zone 1 du tableau de bord : 4 indicateurs cliquables vers les vues filtrées.
 */
export function IndicateursDirection({ donnees, voitMontants }: Props) {
  const t = useTranslations("tableauDeBord.indicateurs");
  const metriques = calculerMetriquesDirection(donnees);

  return (
    <section
      aria-label={t("aria")}
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      <TuileIndicateur
        libelle={t("enCours.titre")}
        valeur={metriques.chantiersEnCours}
        sousLigne={t("enCours.sousLigne")}
        icone={HardHat}
        ton="primaire"
        href="/projets?statut=ACTIFS"
      />

      <TuileIndicateur
        libelle={t("enRetard.titre")}
        valeur={metriques.chantiersEnRetard}
        sousLigne={
          metriques.chantiersEnRetard > 0 ? t("enRetard.avecRetard") : t("enRetard.aucun")
        }
        icone={AlertTriangle}
        ton={metriques.chantiersEnRetard > 0 ? "erreur" : "neutre"}
        href="/projets?statut=EN_RETARD"
      />

      <TuileIndicateur
        libelle={t("termines.titre")}
        valeur={metriques.chantiersTermines}
        sousLigne={t("termines.sousLigne")}
        icone={CheckCircle2}
        ton="succes"
        href="/projets?statut=TERMINES"
      />

      {voitMontants ? (
        <TuileIndicateur
          libelle={t("montantTotal.titre")}
          valeur={formaterMontantCourt(metriques.montantTotal)}
          sousLigne={
            metriques.nbProjetsSansBudget > 0
              ? t("montantTotal.sansBudget", { n: metriques.nbProjetsSansBudget })
              : t("montantTotal.complet")
          }
          icone={Banknote}
          ton="neutre"
          href="/projets"
        />
      ) : (
        <TuileIndicateur
          libelle={t("avancementMoyen.titre")}
          valeur={
            metriques.avancementMoyen !== null
              ? formaterPourcentage(metriques.avancementMoyen)
              : ABSENT
          }
          sousLigne={t("avancementMoyen.sousLigne")}
          icone={TrendingUp}
          ton="neutre"
          href="/projets"
        />
      )}
    </section>
  );
}
