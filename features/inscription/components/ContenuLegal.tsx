"use client";

import { useTranslations } from "next-intl";

export type DocumentLegal = "cgu" | "confidentialite";

/**
 * Synthèse claire et lisible des documents légaux (CGU et Politique de confidentialité),
 * réutilisée aussi bien sur les pages dédiées que dans la modale d'inscription.
 */
export function ContenuLegal({ document }: { document: DocumentLegal }) {
  const t = useTranslations("legaux");

  const sections =
    document === "cgu"
      ? (["objet", "acces", "responsabilites", "resiliation"] as const)
      : (["donnees", "usage", "isolation", "droits"] as const);

  return (
    <div className="flex flex-col gap-5 text-sm leading-relaxed text-neutral-700">
      <div className="rounded-cadre border border-avertissement-bord bg-avertissement-fond px-4 py-3 text-xs leading-relaxed text-avertissement-texte">
        {t(`${document}.bandeauProvisoire`)}
      </div>

      <p className="text-neutral-600">{t(`${document}.introduction`)}</p>

      <div className="flex flex-col gap-4">
        {sections.map((cle) => (
          <section key={cle} className="flex flex-col gap-1">
            <h2 className="text-base font-semibold text-neutral-900">
              {t(`${document}.sections.${cle}.titre`)}
            </h2>
            <p className="text-neutral-600">{t(`${document}.sections.${cle}.texte`)}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
