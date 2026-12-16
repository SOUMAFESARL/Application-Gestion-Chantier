"use client";

import { AlertTriangle, Info } from "lucide-react";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { TiroirFormulaire } from "@/components/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { ModificationRolePayload } from "../api";
import { codesDuRole, codesHorsCatalogue } from "../regles";
import type { ModuleCatalogue, RoleItem } from "../types";
import { EditeurPermissions } from "./EditeurPermissions";

/** Des exemples, pas des valeurs : le texte indicatif s'efface devant la saisie. */
const INDICATIF_LEGER = "placeholder:font-normal placeholder:text-neutral-400";

interface Props {
  ouverte: boolean;
  role: RoleItem | null;
  rolesExistant: RoleItem[];
  catalogue: ModuleCatalogue[];
  gestes: {
    modifiable: boolean; // intitulé, description
    matriceModifiable: boolean;
    supprimable: boolean;
    raison: "roleDg" | "roleSysteme" | "horsPerimetre" | null;
  };
  onEnregistrer: (roleId: string, data: ModificationRolePayload) => Promise<void>;
  onFermer: () => void;
  enCours?: boolean;
}

/** L'astérisque des champs obligatoires. */
function Requis() {
  return (
    <span className="ml-0.5 text-erreur" aria-hidden="true">
      *
    </span>
  );
}

export function ModalModificationRole({
  ouverte,
  role,
  rolesExistant,
  catalogue,
  gestes,
  onEnregistrer,
  onFermer,
  enCours = false,
}: Props) {
  const t = useTranslations("roles");
  const [libelle, setLibelle] = useState(role?.libelle ?? "");
  const [description, setDescription] = useState(role?.description ?? "");
  const [unique, setUnique] = useState(() => role?.unique_par_projet ?? false);
  const [codes, setCodes] = useState<string[]>(() => (role ? codesDuRole(role) : []));
  const [erreurs, setErreurs] = useState<Record<string, string>>({});

  if (!role) return null;

  const fige = enCours;
  const codesHors = codesHorsCatalogue(codesDuRole(role), catalogue);
  const permsHorsPerimetre = role.modules
    .flatMap((m) => m.permissions)
    .filter((p) => codesHors.includes(p.code.toLowerCase()));

  async function valider() {
    if (!role) return;
    const err: Record<string, string> = {};
    const libelleNettoye = libelle.trim();

    if (!libelleNettoye) {
      err.libelle = t("erreurIntituleRequis");
    } else if (
      libelleNettoye.toLowerCase().includes("directeur general") ||
      // eslint-disable-next-line no-restricted-syntax -- comparaison, pas affichage
      libelleNettoye.toLowerCase().includes("directeur général")
    ) {
      err.libelle = t("erreurDgUnique");
    } else if (
      rolesExistant.some(
        (r) => r.id !== role.id && r.libelle.trim().toLowerCase() === libelleNettoye.toLowerCase(),
      )
    ) {
      err.libelle = t("erreurCodeExistant");
    }

    setErreurs(err);
    if (Object.keys(err).length > 0) return;

    const payload: ModificationRolePayload = {
      libelle: libelleNettoye,
      description: description.trim(),
    };

    if (gestes.matriceModifiable) {
      payload.permissions = codes;
    }

    if (unique !== role.unique_par_projet) {
      payload.unique_par_projet = unique;
    }

    await onEnregistrer(role.id, payload);
  }

  const titre = !gestes.modifiable
    ? t("titreConsultation", { role: role.libelle })
    : t("titreModification", { role: role.libelle });

  const codesInitiaux = codesDuRole(role);
  const modifie =
    gestes.modifiable &&
    (libelle !== role.libelle ||
      description !== role.description ||
      unique !== role.unique_par_projet ||
      codes.length !== codesInitiaux.length ||
      codes.some((c, i) => c !== codesInitiaux[i]));

  return (
    <TiroirFormulaire
      ouverte={ouverte}
      onFermer={onFermer}
      modifie={modifie}
      taille="lg"
      titre={titre}
      description={gestes.modifiable ? t("sousTitreModification") : t("sousTitreConsultation")}
      onValider={() => void valider()}
      enCours={enCours}
      afficherValidation={gestes.modifiable}
      libelleAnnuler={t("annuler")}
      libelleValider={t("enregistrer")}
    >
          {/* Avertissements du rôle */}
          {role.avertissements.map((av) => {
            const cleAv = `avertissements.${av}`;
            const texte = t.has(cleAv)
              ? t(cleAv)
              : t("avertissements.inconnu", { code: av });
            return (
              <Alert key={av} variant="avertissement">
                <AlertTriangle aria-hidden="true" />
                <AlertDescription>{texte}</AlertDescription>
              </Alert>
            );
          })}

          {/* Raison de lecture seule le cas échéant */}
          {gestes.raison && (
            <Alert variant="information">
              <Info aria-hidden="true" />
              <AlertDescription>{t(`lectureSeule.${gestes.raison}`)}</AlertDescription>
            </Alert>
          )}

          <div className="grid grid-cols-[1.4fr_1fr] gap-3">
            <div className="flex flex-col gap-1">
              <Label htmlFor="role-modif-libelle" className="font-normal">
                {t("champIntitule")} {gestes.modifiable && <Requis />}
              </Label>
              <Input
                id="role-modif-libelle"
                type="text"
                value={libelle}
                placeholder={t("placeholderIntitule")}
                onChange={(e) => setLibelle(e.target.value)}
                disabled={!gestes.modifiable || fige}
                className={INDICATIF_LEGER}
                aria-invalid={Boolean(erreurs.libelle)}
              />
              {erreurs.libelle && <span className="text-xs text-erreur">{erreurs.libelle}</span>}
            </div>

            <div className="flex flex-col gap-1">
              <Label htmlFor="role-modif-code" className="font-normal">
                {t("champCode")}
              </Label>
              <Input id="role-modif-code" type="text" value={role.code} disabled className="font-mono" />
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <Label htmlFor="role-modif-description" className="font-normal">
              {t("champDescription")}
            </Label>
            <Textarea
              id="role-modif-description"
              value={description}
              rows={2}
              placeholder={t("placeholderDescription")}
              onChange={(e) => setDescription(e.target.value)}
              disabled={!gestes.modifiable || fige}
              className={INDICATIF_LEGER}
            />
          </div>

          {role.code.toUpperCase() !== "DG" && (
            <label className="flex cursor-pointer items-start gap-2 text-sm text-neutral-800">
              <Checkbox
                checked={unique}
                onCheckedChange={(valeur) => setUnique(valeur === true)}
                disabled={!gestes.modifiable || fige}
                className="mt-0.5"
              />
              <span className="flex flex-col gap-0.5">
                <span className="font-medium">{t("uniqueParProjet")}</span>
                <span className="text-xs text-neutral-500">{t("uniqueParProjetAide")}</span>
              </span>
            </label>
          )}

          <div className="flex flex-col gap-2">
            <Label className="font-normal">{t("matriceDroitsTitre")}</Label>
            <EditeurPermissions
              catalogue={catalogue}
              codes={codes}
              onChange={gestes.matriceModifiable && !fige ? setCodes : undefined}
              disabled={!gestes.matriceModifiable || fige}
            />
          </div>

          {/* Permissions hors périmètre de l'utilisateur le cas échéant */}
          {permsHorsPerimetre.length > 0 && (
            <div className="flex flex-col gap-2 rounded-md border border-neutral-200 p-4 bg-neutral-50">
              <h4 className="m-0 text-sm font-semibold text-neutral-800">{t("horsPerimetreTitre")}</h4>
              <ul className="m-0 flex flex-col gap-1 p-0 list-none">
                {permsHorsPerimetre.map((p) => (
                  <li key={p.id || p.code} className="text-xs text-neutral-600 flex items-center gap-1.5">
                    <span className="font-medium text-neutral-800">{p.libelle}</span>
                    <span className="font-mono text-neutral-400">{p.code}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
    </TiroirFormulaire>
  );
}
