import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { GestionReferentiel } from "@/features/projets/components/GestionReferentiel";
import { REFERENTIEL_CORPS_ETAT } from "@/features/projets/referentiels";

import { NavigationListesModeles } from "../NavigationListesModeles";

/**
 * Écran dédié aux corps d'état des équipes chantier (`/parametres/listes/corps-etat`).
 */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("projets.referentiels.gestion");
  return { title: t(`titre.${REFERENTIEL_CORPS_ETAT}`) };
}

export default async function PageCorpsEtat() {
  const t = await getTranslations("projets.referentiels.gestion");
  return (
    <div className="flex flex-col gap-5">
      <NavigationListesModeles titre={t("titrePage")} description={t("descriptionPage")} />
      <GestionReferentiel categorie={REFERENTIEL_CORPS_ETAT} />
    </div>
  );
}
