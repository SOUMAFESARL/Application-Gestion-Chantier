"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

import { EnTetePage } from "@/components/layout/EnTetePage";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { GestionCategoriesAlertes } from "@/features/alertes/components/GestionCategoriesAlertes";
import { useDroits, useProjetsVisibles } from "@/features/habilitations";

const VALEUR_ENTREPRISE = "__entreprise__";

export function EcranAlertesEntreprise() {
  const t = useTranslations("alertes.categories");
  const { estDirection, peutCode } = useDroits();
  const lectureSeule = !estDirection && !peutCode("projets.alertes_configurer");
  const [cible, setCible] = useState<string>(VALEUR_ENTREPRISE);
  const projets = useProjetsVisibles().data ?? [];
  const projetId = cible === VALEUR_ENTREPRISE ? null : cible;

  return (
    <div className="flex flex-col gap-6">
      <EnTetePage titre={t("titreEntreprise")} description={t("descriptionEntreprise")} />

      <div className="flex max-w-sm flex-col gap-1.5">
        <Label htmlFor="cible-regles-alertes">{t("porteeLabel")}</Label>
        <Select value={cible} onValueChange={setCible}>
          <SelectTrigger id="cible-regles-alertes">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={VALEUR_ENTREPRISE}>{t("porteeEntreprise")}</SelectItem>
            {projets.map((projet) => (
              <SelectItem key={projet.id} value={projet.id}>
                {`${projet.reference} — ${projet.nom}`}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <GestionCategoriesAlertes
        portee="entreprise"
        projetId={projetId}
        lectureSeule={lectureSeule}
      />
    </div>
  );
}
