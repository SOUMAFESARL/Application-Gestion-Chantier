"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";

import { EnTetePage } from "@/components/layout/EnTetePage";
import { Combobox, type OptionCombobox } from "@/components/ui/combobox";
import { Label } from "@/components/ui/label";
import { GestionCategoriesAlertes } from "@/features/alertes/components/GestionCategoriesAlertes";
import { useDroits, useProjetsVisibles } from "@/features/habilitations";

const VALEUR_ENTREPRISE = "__entreprise__";

export function EcranAlertesEntreprise() {
  const t = useTranslations("alertes.categories");
  const { estDirection, peutCode } = useDroits();
  const lectureSeule = !estDirection && !peutCode("projets.alertes_configurer");
  const [cible, setCible] = useState<string>(VALEUR_ENTREPRISE);
  const requeteProjets = useProjetsVisibles();
  const projetId = cible === VALEUR_ENTREPRISE ? null : cible;

  const optionsPortee = useMemo<OptionCombobox[]>(
    () => [
      { valeur: VALEUR_ENTREPRISE, libelle: t("porteeEntreprise") },
      ...(requeteProjets.data ?? []).map((projet) => ({
        valeur: projet.id,
        libelle: `${projet.reference} — ${projet.nom}`,
      })),
    ],
    [requeteProjets.data, t],
  );

  return (
    <div className="flex flex-col gap-6">
      <EnTetePage titre={t("titreEntreprise")} description={t("descriptionEntreprise")} />

      <div className="flex max-w-sm flex-col gap-1.5">
        <Label htmlFor="cible-regles-alertes">{t("porteeLabel")}</Label>
        <Combobox
          id="cible-regles-alertes"
          options={optionsPortee}
          valeur={cible}
          onChange={setCible}
          placeholder={t("porteeEntreprise")}
          placeholderRecherche={t("porteeRecherche")}
          aucunResultat={t("porteeAucunResultat")}
        />
      </div>

      <GestionCategoriesAlertes
        portee="entreprise"
        projetId={projetId}
        lectureSeule={lectureSeule}
      />
    </div>
  );
}
