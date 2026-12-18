import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { GestionReferentiel } from "@/features/projets/components/GestionReferentiel";
import { REFERENTIEL_CATEGORIES_PHOTOS } from "@/features/projets/referentiels";

import { NavigationListesModeles } from "../NavigationListesModeles";

/**
 * Écran dédié aux catégories de photos de chantier (`/parametres/listes/categories-photos`).
 */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("projets.referentiels.gestion");
  return { title: t(`titre.${REFERENTIEL_CATEGORIES_PHOTOS}`) };
}

export default async function PageCategoriesPhotos() {
  const t = await getTranslations("projets.referentiels.gestion");
  return (
    <div className="flex flex-col gap-5">
      <NavigationListesModeles titre={t("titrePage")} description={t("descriptionPage")} />
      <GestionReferentiel categorie={REFERENTIEL_CATEGORIES_PHOTOS} />
    </div>
  );
}
