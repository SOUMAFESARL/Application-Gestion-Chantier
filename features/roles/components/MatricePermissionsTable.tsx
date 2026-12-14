"use client";

import { AlertCircle, Eye, Pencil, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { aideColonnes } from "@/components/ui/data-table";
import type { ExportTableau } from "@/components/ui/export-tableau";
import {
  BORD_DROIT_TABLEAU,
  FiltreTableau,
  RechercheTableau,
  TableauListe,
} from "@/components/ui/tableau-liste";
import type { gestesSurRole } from "../regles";
import type { RoleItem } from "../types";

const colonne = aideColonnes<RoleItem>();
type TypeRoleFiltre = "" | "SYSTEME" | "PERSONNALISE";

function normaliser(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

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
  const [recherche, setRecherche] = useState("");
  const [typeFiltre, setTypeFiltre] = useState<TypeRoleFiltre>("");

  const rolesFiltres = useMemo(() => {
    const terme = normaliser(recherche);
    return roles.filter((role) => {
      if (typeFiltre === "SYSTEME" && !role.est_systeme) return false;
      if (typeFiltre === "PERSONNALISE" && role.est_systeme) return false;
      if (!terme) return true;
      const libellesModules = role.modules
        .filter((m) => m.permissions.length > 0)
        .map((m) => normaliser(m.libelle))
        .join(" ");
      return (
        normaliser(role.libelle).includes(terme) ||
        normaliser(role.description ?? "").includes(terme) ||
        libellesModules.includes(terme)
      );
    });
  }, [roles, recherche, typeFiltre]);

  const filtresActifs = recherche.trim() !== "" || typeFiltre !== "";

  const exporter = useMemo<ExportTableau<RoleItem>>(
    () => ({
      titre: t("export.titre"),
      nomFichier: t("export.nomFichier"),
      colonnes: [
        { entete: t("role"), valeur: (role) => role.libelle },
        {
          entete: t("export.type"),
          valeur: (role) => (role.est_systeme ? t("systeme") : t("personnalise")),
        },
        { entete: t("export.utilisateurs"), valeur: (role) => role.nb_utilisateurs },
        { entete: t("export.description"), valeur: (role) => role.description ?? "" },
      ],
    }),
    [t],
  );

  const colonnes = useMemo(
    () =>
      colonne.columns([
        colonne.display({
          id: "role",
          header: t("role"),
          cell: ({ row }) => {
            const role = row.original;
            const modulesActifs = [...role.modules]
              .filter((m) => m.permissions.length > 0)
              .sort((a, b) => a.ordre - b.ordre)
              .map((m) => m.libelle);

            return (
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
                  {modulesActifs.length > 0 && (
                    <>
                      <span>•</span>
                      <span className="text-neutral-600">{modulesActifs.join(", ")}</span>
                    </>
                  )}
                  {role.description && (
                    <>
                      <span>•</span>
                      <span className="line-clamp-1">{role.description}</span>
                    </>
                  )}
                </div>
              </div>
            );
          },
        }),
        colonne.display({
          id: "actions",
          header: t("actions"),
          meta: { classe: BORD_DROIT_TABLEAU },
          cell: ({ row }) => {
            const role = row.original;
            const g = gestes(role);
            const libelleAction = g.modifiable
              ? `${t("modifier")} ${role.libelle}`
              : `${t("consulter")} ${role.libelle}`;

            return (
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
            );
          },
        }),
      ]),
    [t, gestes, onOuvrirRole, onSupprimerRole],
  );

  return (
    <TableauListe
      colonnes={colonnes}
      donnees={rolesFiltres}
      cleLigne={(role) => role.id}
      cleCriteres={`${recherche}|${typeFiltre}`}
      exporter={exporter}
      messageVide={filtresActifs ? t("filtres.aucunResultat") : t("filtres.aucunRole")}
      filtresActifs={filtresActifs}
      onReinitialiser={() => {
        setRecherche("");
        setTypeFiltre("");
      }}
      outils={
        <>
          <RechercheTableau
            valeur={recherche}
            onChangement={setRecherche}
            libelle={t("filtres.rechercheLibelle")}
            placeholder={t("filtres.recherchePlaceholder")}
          />
          <FiltreTableau<Exclude<TypeRoleFiltre, "">>
            valeur={typeFiltre}
            onChangement={setTypeFiltre}
            libelle={t("filtres.typeLibelle")}
            libelleTous={t("filtres.tousTypes")}
            options={[
              { valeur: "SYSTEME", libelle: t("systeme") },
              { valeur: "PERSONNALISE", libelle: t("personnalise") },
            ]}
          />
        </>
      }
    />
  );
}
