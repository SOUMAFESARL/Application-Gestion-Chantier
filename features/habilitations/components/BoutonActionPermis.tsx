"use client";

import { useTranslations } from "next-intl";

import {
  BoutonActionTableau,
  type PropsBoutonActionTableau,
} from "@/components/ui/actions-tableau";

import { cleLibellePermission, type CodePermission } from "../permissions";

type Props = Omit<PropsBoutonActionTableau, "disabled" | "infobulleDesactivee"> & {
  permis: boolean;
  permission: CodePermission;
  disabled?: boolean;
};

/**
 * Action de ligne de tableau soumise à permission : icône seule (jamais de texte),
 * grisée avec l'explication de la permission manquante dans l'info-bulle unifiée
 * lorsque le compte ne dispose pas du droit.
 */
export function BoutonActionPermis({ permis, permission, disabled, ...props }: Props) {
  const t = useTranslations("habilitations");
  return (
    <BoutonActionTableau
      {...props}
      disabled={!permis || disabled}
      infobulleDesactivee={
        !permis
          ? t("permissionManquante", {
              permission: t(`permissions.${cleLibellePermission(permission)}`),
            })
          : undefined
      }
    />
  );
}
