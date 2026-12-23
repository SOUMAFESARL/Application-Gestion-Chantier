"use client";

import { Info, Plus, RefreshCw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { EnTetePage } from "@/components/layout/EnTetePage";
import { DialogueConfirmation, EtatChargement, EtatErreur } from "@/components/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useDroits } from "@/features/habilitations";
import {
  alignerRolesSysteme,
  creerRole,
  gestesSurRole,
  listerModulesEntreprise,
  listerRoles,
  MatricePermissionsTable,
  ModalModificationRole,
  ModalNouveauRole,
  ModalReassignationRole,
  modifierRole,
  supprimerRole,
} from "@/features/roles";
import type {
  CreationRolePayload,
  ModificationRolePayload,
  ModuleCatalogue,
  RoleItem,
} from "@/features/roles";
import { ErreurApi } from "@/lib/api";

export default function ParametresRolesPage() {
  const t = useTranslations("roles");
  const { estDirection, peutCode } = useDroits();
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [catalogue, setCatalogue] = useState<ModuleCatalogue[]>([]);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);

  const [modalNouveauOuverte, setModalNouveauOuverte] = useState(false);
  const [roleAEditer, setRoleAEditer] = useState<RoleItem | null>(null);
  const [roleASupprimer, setRoleASupprimer] = useState<RoleItem | null>(null);
  const [confirmAlignementOuverte, setConfirmAlignementOuverte] = useState(false);
  const [actionEnCours, setActionEnCours] = useState(false);

  const chargerDonnees = useCallback(async () => {
    try {
      setChargement(true);
      setErreur(null);
      const [dataRoles, dataCatalogue] = await Promise.all([
        listerRoles(),
        listerModulesEntreprise(),
      ]);
      setRoles(dataRoles);
      setCatalogue(dataCatalogue);
    } catch (err: unknown) {
      setErreur(err instanceof Error ? err.message : t("chargement"));
    } finally {
      setChargement(false);
    }
  }, [t]);

  useEffect(() => {
    let vivant = true;
    Promise.all([listerRoles(), listerModulesEntreprise()])
      .then(([dataRoles, dataCatalogue]) => {
        if (vivant) {
          setRoles(dataRoles);
          setCatalogue(dataCatalogue);
          setChargement(false);
        }
      })
      .catch((err: unknown) => {
        if (vivant) {
          setErreur(err instanceof Error ? err.message : t("chargement"));
          setChargement(false);
        }
      });
    return () => {
      vivant = false;
    };
  }, [t]);

  async function handleAlignerRolesSysteme() {
    setActionEnCours(true);
    try {
      const res = await alignerRolesSysteme();
      setConfirmAlignementOuverte(false);
      toast.success(t("succesAlignement", { nombre: res.roles_alignes }));
      await chargerDonnees();
    } catch (err: unknown) {
      toast.error(err instanceof ErreurApi && err.message ? err.message : t("erreurAction"));
    } finally {
      setActionEnCours(false);
    }
  }

  async function handleCreationRole(payload: CreationRolePayload) {
    setActionEnCours(true);
    try {
      await creerRole(payload);
      setModalNouveauOuverte(false);
      toast.success(t("succesCreation", { role: payload.libelle }));
      await chargerDonnees();
    } catch (err: unknown) {
      toast.error(err instanceof ErreurApi && err.message ? err.message : t("erreurAction"));
    } finally {
      setActionEnCours(false);
    }
  }

  async function handleModificationRole(
    roleId: string,
    payload: ModificationRolePayload,
  ) {
    setActionEnCours(true);
    try {
      const modifie = await modifierRole(roleId, payload);
      setRoleAEditer(null);
      toast.success(t("succesModification", { role: payload.libelle ?? "" }));
      // Un rôle devenu unique : les projets qui ont déjà plusieurs titulaires restent tels quels.
      const depassements = modifie.projets_en_depassement ?? [];
      if (payload.unique_par_projet && depassements.length > 0) {
        toast.warning(
          t("dejaPlusieursTitulaires", {
            projets: depassements.map((p) => `${p.projet_nom} (${p.nombre})`).join(", "),
          }),
        );
      }
      await chargerDonnees();
    } catch (err: unknown) {
      toast.error(err instanceof ErreurApi && err.message ? err.message : t("erreurAction"));
    } finally {
      setActionEnCours(false);
    }
  }

  function handleDemandeSuppression(role: RoleItem) {
    const g = gestesSurRole(role, { estDirection }, catalogue);
    if (!g.supprimable) return;
    setRoleASupprimer(role);
  }

  async function handleConfirmationSuppression(roleCibleId: string) {
    if (!roleASupprimer) return;

    setActionEnCours(true);
    try {
      const res = await supprimerRole(roleASupprimer.id, {
        role_substitution_id: roleCibleId,
        reassigner_vers_role_id: roleCibleId,
      });
      setRoleASupprimer(null);
      toast.success(
        t("succesSuppression", {
          users: res.utilisateurs_reassignes,
          aff: res.affectations_reassignees,
        }),
      );
      await chargerDonnees();
    } catch (err: unknown) {
      toast.error(err instanceof ErreurApi && err.message ? err.message : t("erreurAction"));
    } finally {
      setActionEnCours(false);
    }
  }

  if (chargement) {
    return (
      <div className="flex flex-col gap-6">
        <EtatChargement message={t("chargement")} />
      </div>
    );
  }

  if (erreur) {
    return (
      <div className="flex flex-col gap-6">
        <EtatErreur message={erreur} onReessayer={chargerDonnees} />
      </div>
    );
  }

  const peutGerer = peutCode("administration.roles_gerer");
  const gestesRole = (r: RoleItem) => gestesSurRole(r, { estDirection }, catalogue);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-6">
        <EnTetePage
          titre={t("titre")}
          description={t("sousTitre")}
          actions={
            peutGerer && (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={actionEnCours}
                  onClick={() => setConfirmAlignementOuverte(true)}
                >
                  <RefreshCw className="size-4" aria-hidden="true" />
                  {t("alignerSysteme")}
                </Button>
                <Button
                  type="button"
                  onClick={() => setModalNouveauOuverte(true)}
                >
                  <Plus className="size-4" aria-hidden="true" />
                  {t("nouveauRole")}
                </Button>
              </div>
            )
          }
        />

        {!estDirection && (
          <Alert variant="information">
            <Info aria-hidden="true" />
            <AlertDescription>{t("perimetreNonDg")}</AlertDescription>
          </Alert>
        )}
      </div>

      <MatricePermissionsTable
        roles={roles}
        gestes={gestesRole}
        onOuvrirRole={setRoleAEditer}
        onSupprimerRole={handleDemandeSuppression}
      />

      <DialogueConfirmation
        ouvert={confirmAlignementOuverte}
        onFermer={() => !actionEnCours && setConfirmAlignementOuverte(false)}
        onConfirmer={() => void handleAlignerRolesSysteme()}
        titre={t("alignerSystemeTitre")}
        description={t("alignerSystemeMessage")}
        libelleConfirmer={t("alignerSystemeConfirmer")}
        libelleAnnuler={t("alignerSystemeAnnuler")}
        variante="default"
        enCours={actionEnCours}
      />

      <ModalNouveauRole
        ouverte={modalNouveauOuverte}
        rolesExistant={roles}
        catalogue={catalogue}
        enCours={actionEnCours}
        onEnregistrer={handleCreationRole}
        onFermer={() => setModalNouveauOuverte(false)}
      />

      <ModalModificationRole
        key={`edition-${roleAEditer?.id ?? "vide"}`}
        ouverte={Boolean(roleAEditer)}
        role={roleAEditer}
        rolesExistant={roles}
        catalogue={catalogue}
        gestes={gestesSurRole(roleAEditer, { estDirection }, catalogue)}
        enCours={actionEnCours}
        onEnregistrer={handleModificationRole}
        onFermer={() => setRoleAEditer(null)}
      />

      <ModalReassignationRole
        key={`suppression-${roleASupprimer?.id ?? "vide"}`}
        ouverte={Boolean(roleASupprimer)}
        roleASupprimer={roleASupprimer}
        rolesDisponibles={roles}
        enCours={actionEnCours}
        onConfirmer={handleConfirmationSuppression}
        onFermer={() => setRoleASupprimer(null)}
      />
    </div>
  );
}
