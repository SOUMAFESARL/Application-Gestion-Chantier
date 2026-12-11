"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleX, Info, Pencil, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { EtatChargement, EtatErreur, TexteTronque } from "@/components/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ChampFormulaire } from "@/components/ui/champ-formulaire";
import { aideColonnes } from "@/components/ui/data-table";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DialogueConfirmation } from "@/components/ui/dialogue-confirmation";
import type { ExportTableau } from "@/components/ui/export-tableau";
import { Label } from "@/components/ui/label";
import { BORD_DROIT_TABLEAU, TableauListe } from "@/components/ui/tableau-liste";
import { Textarea } from "@/components/ui/textarea";
import { peutParametrerPlateforme, peutSupprimerRoleSysteme } from "@/features/administration";
import type {
  DemandeRoleSysteme,
  RoleSysteme,
} from "@/features/administration";
import {
  creerRoleSysteme,
  listerRolesSysteme,
  modifierRoleSysteme,
  supprimerRoleSysteme,
} from "@/features/administration/adaptateur";
import { ErreurApi } from "@/lib/api";

import { useAdministrateur } from "../../ContexteAdministrateur";
import { CLES_ADMINISTRATION } from "../../cles";

const colonne = aideColonnes<RoleSysteme>();

const SAISIE_VIDE: DemandeRoleSysteme = {
  code: "",
  libelle: "",
  description: "",
};

type Action =
  | { type: "formulaire"; role: RoleSysteme | null }
  | { type: "suppression"; role: RoleSysteme }
  | null;

/**
 * Les rôles système : gabarits de la plateforme recopiés dans chaque
 * entreprise. Créer propage partout, en portée Projet et sans permission ;
 * modifier réécrit libellé et description partout ; supprimer laisse le
 * rôle à chaque entreprise, devenu personnalisé. Le DG de chaque
 * entreprise attribue les permissions.
 */
export function ListeRolesSysteme() {
  const t = useTranslations("administration.parametres.rolesSysteme");
  const profil = useAdministrateur();
  const cache = useQueryClient();
  const peutAgir = peutParametrerPlateforme(profil);

  const [action, setAction] = useState<Action>(null);
  const [saisie, setSaisie] = useState<DemandeRoleSysteme>(SAISIE_VIDE);
  const [erreur, setErreur] = useState<string | null>(null);

  const requete = useQuery({
    queryKey: CLES_ADMINISTRATION.rolesSysteme(),
    queryFn: ({ signal }) => listerRolesSysteme(signal),
  });
  const enModification = action?.type === "formulaire" ? action.role : null;

  function ouvrirFormulaire(role: RoleSysteme | null) {
    setErreur(null);
    setSaisie(
      role
        ? {
            code: role.code,
            libelle: role.libelle,
            description: role.description,
          }
        : SAISIE_VIDE,
    );
    setAction({ type: "formulaire", role });
  }

  function fermer() {
    setAction(null);
    setErreur(null);
  }

  function surErreur(cause: unknown) {
    setErreur(cause instanceof ErreurApi ? cause.message : t("erreur"));
  }

  const enregistrement = useMutation({
    mutationFn: () => {
      if (enModification) {
        return modifierRoleSysteme(enModification.id, {
          libelle: saisie.libelle,
          description: saisie.description,
        });
      }
      return creerRoleSysteme(saisie);
    },
    onSuccess: () => {
      toast.success(enModification ? t("succesModification") : t("succesCreation"));
      void cache.invalidateQueries({ queryKey: CLES_ADMINISTRATION.rolesSysteme() });
      fermer();
    },
    onError: surErreur,
  });

  const suppression = useMutation({
    mutationFn: (role: RoleSysteme) => supprimerRoleSysteme(role.id),
    onSuccess: () => {
      toast.success(t("succesSuppression"));
      void cache.invalidateQueries({ queryKey: CLES_ADMINISTRATION.rolesSysteme() });
      fermer();
    },
    onError: surErreur,
  });

  const colonnes = useMemo(
    () =>
      colonne.columns([
        colonne.accessor("libelle", {
          id: "libelle",
          header: t("colonneRole"),
          cell: ({ row }) => (
            <div className="flex flex-col items-start">
              <TexteTronque
                texte={row.original.libelle}
                className="font-medium text-neutral-900"
              />
              <span className="text-xs text-neutral-500">{row.original.code}</span>
            </div>
          ),
        }),
        colonne.display({
          id: "actions",
          header: "",
          meta: { classe: BORD_DROIT_TABLEAU },
          cell: ({ row }) =>
            peutAgir && (
              <div className="flex justify-end gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={t("modifier")}
                  onClick={() => ouvrirFormulaire(row.original)}
                >
                  <Pencil className="size-4" aria-hidden="true" />
                </Button>
                {peutSupprimerRoleSysteme(row.original) && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-erreur"
                    aria-label={t("supprimer")}
                    onClick={() => {
                      setErreur(null);
                      setAction({ type: "suppression", role: row.original });
                    }}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </Button>
                )}
              </div>
            ),
        }),
      ]),
    [t, peutAgir],
  );

  const exporter = useMemo<ExportTableau<RoleSysteme>>(
    () => ({
      titre: t("titre"),
      nomFichier: t("nomFichier"),
      colonnes: [
        { entete: t("colonneRole"), valeur: (r) => r.libelle },
        { entete: t("code"), valeur: (r) => r.code },
      ],
    }),
    [t],
  );

  if (requete.isPending) return <EtatChargement />;
  if (requete.isError) return <EtatErreur onReessayer={() => void requete.refetch()} />;

  const valide = saisie.libelle.trim() !== "" && (enModification || saisie.code.trim() !== "");

  return (
    <>
      <TableauListe
        colonnes={colonnes}
        donnees={requete.data}
        cleLigne={(r) => r.id}
        messageVide={t("vide")}
        exporter={exporter}
        actions={
          peutAgir && (
            <Button type="button" size="sm" onClick={() => ouvrirFormulaire(null)}>
              <Plus className="size-4" aria-hidden="true" />
              {t("nouveau")}
            </Button>
          )
        }
      />

      <Dialog open={action?.type === "formulaire"} onOpenChange={(o) => !o && !enregistrement.isPending && fermer()}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>{enModification ? t("titreModification") : t("titreCreation")}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <Alert variant="information">
              <Info aria-hidden="true" />
              <AlertDescription>{enModification ? t("aideModification") : t("aideCreation")}</AlertDescription>
            </Alert>
            <ChampFormulaire
              libelle={t("code")}
              value={saisie.code}
              maxLength={30}
              disabled={Boolean(enModification) || enregistrement.isPending}
              aide={enModification ? undefined : t("aideCode")}
              onChange={(e) => setSaisie((s) => ({ ...s, code: e.target.value.toUpperCase() }))}
            />
            <ChampFormulaire
              libelle={t("libelle")}
              value={saisie.libelle}
              maxLength={100}
              disabled={enregistrement.isPending}
              onChange={(e) => setSaisie((s) => ({ ...s, libelle: e.target.value }))}
            />
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="role-systeme-description">{t("champDescription")}</Label>
              <Textarea
                id="role-systeme-description"
                value={saisie.description}
                disabled={enregistrement.isPending}
                onChange={(e) => setSaisie((s) => ({ ...s, description: e.target.value }))}
              />
            </div>
            {erreur && (
              <Alert variant="erreur">
                <CircleX aria-hidden="true" />
                <AlertDescription>{erreur}</AlertDescription>
              </Alert>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="ghost" onClick={fermer} disabled={enregistrement.isPending}>
              {t("annuler")}
            </Button>
            <Button
              type="button"
              disabled={!valide || enregistrement.isPending}
              enCours={enregistrement.isPending}
              onClick={() => enregistrement.mutate()}
            >
              {t("enregistrer")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <DialogueConfirmation
        ouvert={action?.type === "suppression"}
        onFermer={() => !suppression.isPending && fermer()}
        titre={t("titreSuppression")}
        description={t("confirmationSuppression", {
          role: action?.type === "suppression" ? action.role.libelle : "",
        })}
        libelleAnnuler={t("annuler")}
        libelleConfirmer={t("supprimer")}
        variante="destructive"
        enCours={suppression.isPending}
        onConfirmer={() => action?.type === "suppression" && suppression.mutate(action.role)}
      >
        {erreur && (
          <Alert variant="erreur">
            <CircleX aria-hidden="true" />
            <AlertDescription>{erreur}</AlertDescription>
          </Alert>
        )}
      </DialogueConfirmation>
    </>
  );
}
