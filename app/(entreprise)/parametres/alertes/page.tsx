import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { EcranAlertesEntreprise } from "./EcranAlertesEntreprise";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("alertes.categories");
  return { title: t("titreEntreprise") };
}

export default function PageParametresAlertes() {
  return <EcranAlertesEntreprise />;
}
