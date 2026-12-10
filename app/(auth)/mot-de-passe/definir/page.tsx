import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { EcranDefinition } from "./EcranDefinition";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("motDePasseDefinir");
  return {
    title: t("titre"),
    description: t("metaDescription"),
    robots: { index: false, follow: false },
  };
}

export default function Page() {
  return <EcranDefinition />;
}
