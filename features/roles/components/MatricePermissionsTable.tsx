"use client";

import { AlertCircle, Eye, Pencil, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui";
import { Button } from "@/components/ui/button";
import type { gestesSurRole } from "../regles";
import type { RoleItem } from "../types";

interface Props {
  roles: RoleItem[];
  onOuvrirRole: (role: RoleItem) => void;
  onSupprimerRole?: (role: RoleItem) => void;
  gestes: (role: RoleItem) => ReturnType<typeof gestesSurRole>;
}

export function MatricePermissionsTable({
  roles,
  onOuvrirRole,
  onSupprimerRole,
  gestes,
}: Props) {
  const t = useTranslations("roles");

  return (
    <div className="w-full overflow-x-auto rounded-cadre border border-neutral-200 bg-card shadow-sm">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr>
            <th className="border-b-2 border-neutral-200 bg-neutral-50 px-4 py-3 text-left text-xs font-semibold text-neutral-700">
              {t("role")}
            </th>
            <th className="w-28 border-b-2 border-neutral-200 bg-neutral-50 px-4 py-3 text-right text-xs font-semibold whitespace-nowrap text-neutral-700">
              {t("actions")}
            </th>
          </tr>
        </thead>
        <tbody>
          {roles.map((role) => {
            const g = gestes(role);
            const libelleAction = g.modifiable
              ? `${t("modifier")} ${role.libelle}`
              : `${t("consulter")} ${role.libelle}`;

            return (
              <tr
                key={role.id}
                className="group border-b border-neutral-200 transition-colors last:border-b-0 hover:bg-neutral-50"
              >
                <td className="px-4 py-3">
                  <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-neutral-900">
                      <span>{role.libelle}</span>
                      {role.est_systeme ? (
                        <Badge variante="neutre">{t("systeme")}</Badge>
                      ) : (
                        <Badge variante="secondaire">{t("personnalise")}</Badge>
                      )}
                      {role.avertissements && role.avertissements.length > 0 && (
                        <span
                          title={t("avertissementPresent")}
                          aria-label={t("avertissementPresent")}
                          className="inline-flex shrink-0"
                        >
                          <AlertCircle
                            size={16}
                            aria-hidden="true"
                            className="text-avertissement"
                          />
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500">
                      <span>{t("utilisateursCount", { n: role.nb_utilisateurs })}</span>
                      {role.description && (
                        <>
                          <span>•</span>
                          <span className="line-clamp-1">{role.description}</span>
                        </>
                      )}
                    </div>
                  </div>
                </td>

                <td className="px-4 py-3 text-right whitespace-nowrap">
                  <span className="flex items-center justify-end gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => onOuvrirRole(role)}
                      aria-label={libelleAction}
                      title={libelleAction}
                    >
                      {g.modifiable ? <Pencil /> : <Eye />}
                    </Button>
                    {onSupprimerRole && g.supprimable && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => onSupprimerRole(role)}
                        aria-label={`${t("supprimer")} ${role.libelle}`}
                        title={`${t("supprimer")} ${role.libelle}`}
                        className="text-erreur hover:text-erreur"
                      >
                        <Trash2 />
                      </Button>
                    )}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
