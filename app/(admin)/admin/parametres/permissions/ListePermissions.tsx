"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CircleX, Info, Link2, Pencil, Plus, Trash2, Unlink2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import {
  EtatChargement,
  EtatErreur,
  TexteTronque,
} from "@/components/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ChampFormulaire } from "@/components/ui/champ-formulaire";
import { Checkbox } from "@/components/ui/checkbox";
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
import {
  BORD_DROIT_TABLEAU,
  FiltreTableau,
  RechercheTableau,
  TableauListe,
} from "@/components/ui/tableau-liste";
import { Textarea } from "@/components/ui/textarea";
import {
  CRITERES_PERMISSIONS_VIDES,
  criteresPermissionsActifs,
  filtrerPermissions,
  moduleDeLaPermission,
  moduleDuCode,
  modulesPresentsDansPermissions,
  peutParametrerPlateforme,
  trierPermissions,
} from "@/features/administration";
import type {
  CriteresPermissions,
  DemandePermission,
  ModulePermission,
  ModulePlateforme,
  PermissionPlateforme,
} from "@/features/administration";
import {
  basculerPermission,
  creerPermission,
  listerModules,
  listerPermissions,
  modifierPermission,
  rattacherPermission,
  supprimerPermission,
} from "@/features/administration/adaptateur";
import {
  schemaModificationPermission,
  schemaPermission,
} from "@/features/administration/validations";
import type {
  SaisieModificationPermission,
  SaisiePermission,
  ValeursModificationPermission,
  ValeursPermission,
} from "@/features/administration/validations";
import { ErreurApi } from "@/lib/api";

import { useAdministrateur } from "../../ContexteAdministrateur";
import { CLES_ADMINISTRATION } from "../../cles";
import { BADGE } from "../../tons";

const colonne = aideColonnes<PermissionPlateforme>();

const ID_FORM_CREATION = "form-permission-creation";
const ID_FORM_MODIFICATION = "form-permission-modification";

type Action =
  | { type: "creer" }
  | { type: "modifier"; permission: PermissionPlateforme }
  | { type: "rattacher"; permission: PermissionPlateforme; module: ModulePlateforme }
  | { type: "detacher"; permission: PermissionPlateforme; moduleLibelle: string }
  | { type: "desactiver"; permission: PermissionPlateforme }
  | { type: "supprimer"; permission: PermissionPlateforme }
  | null;

export function ListePermissions() {
  const t = useTranslations("administration");
  const profil = useAdministrateur();
  const cache = useQueryClient();
  const peutAgir = peutParametrerPlateforme(profil);

  const [criteres, setCriteres] = useState<CriteresPermissions>(
    CRITERES_PERMISSIONS_VIDES,
  );
  const [action, setAction] = useState<Action>(null);
  const [erreurAction, setErreurAction] = useState<string | null>(null);

  // Pour la modale de suppression définitive
  const [codeConfirmation, setCodeConfirmation] = useState("");

  const requetePermissions = useQuery({
    queryKey: CLES_ADMINISTRATION.permissions(),
    queryFn: ({ signal }) => listerPermissions(signal),
  });

  const requeteModules = useQuery({
    queryKey: CLES_ADMINISTRATION.modules(),
    queryFn: ({ signal }) => listerModules(signal),
  });

  const toutesPermissions = useMemo(
    () => trierPermissions(requetePermissions.data ?? []),
    [requetePermissions.data],
  );

  const permissions = useMemo(
    () => filtrerPermissions(toutesPermissions, criteres),
    [toutesPermissions, criteres],
  );

  const modulesPresents = useMemo(
    () => modulesPresentsDansPermissions(toutesPermissions),
    [toutesPermissions],
  );

  const modulesCatalogue = useMemo(
    () => requeteModules.data ?? [],
    [requeteModules.data],
  );

  const formulaireCreation = useForm<SaisiePermission, unknown, ValeursPermission>({
    resolver: zodResolver(schemaPermission),
    defaultValues: {
      code: "",
      libelle: "",
      description: "",
    },
  });

  const codeSaisi = useWatch({
    control: formulaireCreation.control,
    name: "code",
  });
  const prefixeSaisi = moduleDuCode(codeSaisi ?? "");
  const moduleDeduit = useMemo(() => {
    if (!prefixeSaisi) return null;
    return (
      modulesCatalogue.find(
        (m) => m.code.toLowerCase() === prefixeSaisi.toLowerCase(),
      ) ?? null
    );
  }, [prefixeSaisi, modulesCatalogue]);

  const codeBienForme = /^[a-z0-9_]+(\.[a-z0-9_]+)+$/.test(
    codeSaisi?.trim() ?? "",
  );
  const prefixeInconnu = codeBienForme && !moduleDeduit && Boolean(prefixeSaisi);

  const formulaireModification = useForm<
    SaisieModificationPermission,
    unknown,
    ValeursModificationPermission
  >({
    resolver: zodResolver(schemaModificationPermission),
    defaultValues: {
      libelle: "",
      description: "",
    },
  });

  function fermer() {
    setAction(null);
    setErreurAction(null);
    setCodeConfirmation("");
    formulaireCreation.reset();
    formulaireModification.reset();
  }

  function invalider() {
    void cache.invalidateQueries({ queryKey: CLES_ADMINISTRATION.permissions() });
    void cache.invalidateQueries({ queryKey: CLES_ADMINISTRATION.modules() });
  }

  const activation = useMutation({
    mutationFn: (id: string) => basculerPermission(id, true),
    onSuccess: (p) => {
      toast.success(t("permissions.succes.activee", { code: p.code }));
      invalider();
    },
    onError: (cause) =>
      toast.error(cause instanceof Error ? cause.message : ""),
  });

  const desactivation = useMutation({
    mutationFn: (id: string) => basculerPermission(id, false),
    onSuccess: (p) => {
      toast.success(t("permissions.succes.desactivee", { code: p.code }));
      invalider();
      fermer();
    },
    onError: (cause) =>
      setErreurAction(
        cause instanceof ErreurApi
          ? cause.message
          : cause instanceof Error
            ? cause.message
            : "",
      ),
  });

  const creation = useMutation({
    mutationFn: (demande: DemandePermission) => creerPermission(demande),
    onSuccess: (p) => {
      toast.success(t("permissions.succes.creee", { code: p.code }));
      invalider();
      fermer();
    },
    onError: (cause) => {
      if (cause instanceof ErreurApi) {
        if (cause.erreursParChamp.code) {
          formulaireCreation.setError("code", {
            message: cause.erreursParChamp.code,
          });
          return;
        }
        if (
          cause.details &&
          typeof cause.details === "object" &&
          "detail" in cause.details
        ) {
          formulaireCreation.setError("code", {
            message: String(cause.details.detail),
          });
          return;
        }
        setErreurAction(cause.message);
      } else {
        setErreurAction(cause instanceof Error ? cause.message : "");
      }
    },
  });

  const modification = useMutation({
    mutationFn: ({
      id,
      valeurs,
    }: {
      id: string;
      valeurs: ValeursModificationPermission;
    }) => modifierPermission(id, valeurs),
    onSuccess: (p) => {
      toast.success(t("permissions.succes.modifiee", { code: p.code }));
      invalider();
      fermer();
    },
    onError: (cause) =>
      setErreurAction(
        cause instanceof ErreurApi
          ? cause.message
          : cause instanceof Error
            ? cause.message
            : "",
      ),
  });

  const affectationModules = useMutation({
    mutationFn: ({ id, modules }: { id: string; modules: string[] }) =>
      rattacherPermission(id, modules),
    onSuccess: (p) => {
      toast.success(t("permissions.succes.modules", { code: p.code }));
      invalider();
      fermer();
    },
    onError: (cause) =>
      setErreurAction(
        cause instanceof ErreurApi
          ? cause.message
          : cause instanceof Error
            ? cause.message
            : "",
      ),
  });

  const suppression = useMutation({
    mutationFn: ({ id, code }: { id: string; code: string }) =>
      supprimerPermission(id, code),
    onSuccess: (_, { code }) => {
      toast.success(t("permissions.succes.supprimee", { code }));
      invalider();
      fermer();
    },
    onError: (cause) =>
      setErreurAction(
        cause instanceof ErreurApi
          ? cause.message
          : cause instanceof Error
            ? cause.message
            : "",
      ),
  });

  const colonnes = useMemo(
    () =>
      colonne.columns([
        colonne.accessor("code", {
          id: "code",
          header: t("permissions.colonnes.code"),
          cell: ({ row }) => (
            <span className="font-mono text-xs font-semibold text-neutral-800">
              {row.original.code}
            </span>
          ),
        }),
        colonne.accessor("libelle", {
          id: "libelle",
          header: t("permissions.colonnes.libelle"),
          cell: ({ row }) => (
            <div className="flex flex-col items-start">
              <TexteTronque
                texte={row.original.libelle}
                className="font-medium text-neutral-900"
              />
              {row.original.description && (
                <TexteTronque
                  texte={row.original.description}
                  className="text-xs text-neutral-500"
                />
              )}
            </div>
          ),
        }),
        colonne.display({
          id: "modules",
          header: t("permissions.colonnes.modules"),
          cell: ({ row }) => (
            <div className="flex flex-wrap gap-x-2.5 gap-y-1">
              {row.original.modules.length > 0 ? (
                row.original.modules.map((m: ModulePermission) => (
                  <span
                    key={m.id || m.code}
                    className={`${BADGE} text-neutral-700`}
                  >
                    {m.libelle}
                  </span>
                ))
              ) : (
                <span className="text-xs text-neutral-400">
                  {t("permissions.aucunModule")}
                </span>
              )}
            </div>
          ),
        }),
        colonne.accessor("actif", {
          id: "active",
          header: t("permissions.colonnes.active"),
          cell: ({ row }) => (
            <Checkbox
              checked={row.original.actif}
              disabled={
                !peutAgir ||
                activation.isPending ||
                desactivation.isPending
              }
              onCheckedChange={(coche) => {
                if (coche) {
                  activation.mutate(row.original.id);
                } else {
                  setErreurAction(null);
                  setAction({
                    type: "desactiver",
                    permission: row.original,
                  });
                }
              }}
              aria-label={row.original.libelle}
            />
          ),
        }),
        colonne.display({
          id: "actions",
          header: t("permissions.colonnes.actions"),
          meta: { classe: BORD_DROIT_TABLEAU },
          cell: ({ row }) => {
            const perm = row.original;
            const modOfficiel = moduleDeLaPermission(
              perm.code,
              modulesCatalogue,
            );
            const estRattachee = perm.modules.length > 0;

            return (
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={!peutAgir}
                  onClick={() => {
                    setErreurAction(null);
                    formulaireModification.reset({
                      libelle: perm.libelle,
                      description: perm.description,
                    });
                    setAction({
                      type: "modifier",
                      permission: perm,
                    });
                  }}
                  aria-label={t("permissions.actions.modifier")}
                >
                  <Pencil className="size-4" aria-hidden="true" />
                </Button>

                {!estRattachee && modOfficiel && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={!peutAgir}
                    onClick={() => {
                      setErreurAction(null);
                      setAction({
                        type: "rattacher",
                        permission: perm,
                        module: modOfficiel,
                      });
                    }}
                    aria-label={t("permissions.rattacher", {
                      module: modOfficiel.libelle,
                    })}
                    title={t("permissions.rattacher", {
                      module: modOfficiel.libelle,
                    })}
                  >
                    <Link2 className="size-4" aria-hidden="true" />
                  </Button>
                )}

                {estRattachee && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={!peutAgir}
                    onClick={() => {
                      setErreurAction(null);
                      const libelleModule =
                        perm.modules.map((m) => m.libelle).join(", ") ||
                        (modOfficiel?.libelle ?? "");
                      setAction({
                        type: "detacher",
                        permission: perm,
                        moduleLibelle: libelleModule,
                      });
                    }}
                    aria-label={t("permissions.detacher", {
                      module: perm.modules.map((m) => m.libelle).join(", "),
                    })}
                    title={t("permissions.detacher", {
                      module: perm.modules.map((m) => m.libelle).join(", "),
                    })}
                  >
                    <Unlink2 className="size-4" aria-hidden="true" />
                  </Button>
                )}

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={!peutAgir}
                  onClick={() => {
                    setErreurAction(null);
                    setCodeConfirmation("");
                    setAction({
                      type: "supprimer",
                      permission: perm,
                    });
                  }}
                  aria-label={t("permissions.actions.supprimer")}
                  className="text-erreur hover:bg-erreur-fond hover:text-erreur"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </Button>
              </div>
            );
          },
        }),
      ]),
    [
      t,
      peutAgir,
      activation,
      desactivation.isPending,
      formulaireModification,
      modulesCatalogue,
    ],
  );

  const exporter = useMemo<ExportTableau<PermissionPlateforme>>(
    () => ({
      titre: t("permissions.export.titre"),
      nomFichier: t("permissions.export.nomFichier"),
      colonnes: [
        {
          entete: t("permissions.colonnes.code"),
          valeur: (p) => p.code,
        },
        {
          entete: t("permissions.colonnes.libelle"),
          valeur: (p) => p.libelle,
        },
        {
          entete: t("permissions.champs.description"),
          valeur: (p) => p.description,
        },
        {
          entete: t("permissions.colonnes.modules"),
          valeur: (p) => p.modules.map((m) => m.code).join(", "),
        },
        {
          entete: t("permissions.colonnes.active"),
          valeur: (p) =>
            p.actif ? t("permissions.oui") : t("permissions.non"),
        },
      ],
    }),
    [t],
  );

  if (requetePermissions.isPending) return <EtatChargement />;
  if (requetePermissions.isError) {
    return (
      <EtatErreur
        message={t("erreurs.chargement")}
        onReessayer={() => void requetePermissions.refetch()}
      />
    );
  }

  const { errors: erreursCreation } = formulaireCreation.formState;
  const { errors: erreursModification } = formulaireModification.formState;

  return (
    <>
      <TableauListe
        colonnes={colonnes}
        donnees={permissions}
        cleLigne={(p) => p.id}
        messageVide={t("permissions.vide")}
        filtresActifs={criteresPermissionsActifs(criteres)}
        onReinitialiser={() => setCriteres(CRITERES_PERMISSIONS_VIDES)}
        cleCriteres={`${criteres.recherche}|${criteres.module}|${criteres.etat}`}
        exporter={exporter}
        actions={
          <Button
            type="button"
            size="sm"
            disabled={!peutAgir}
            onClick={() => {
              setErreurAction(null);
              formulaireCreation.reset({
                code: "",
                libelle: "",
                description: "",
              });
              setAction({ type: "creer" });
            }}
          >
            <Plus className="size-4" aria-hidden="true" />
            {t("permissions.nouvelle")}
          </Button>
        }
        outils={
          <>
            <RechercheTableau
              valeur={criteres.recherche}
              onChangement={(recherche) =>
                setCriteres((c) => ({ ...c, recherche }))
              }
              libelle={t("permissions.filtres.recherche")}
              placeholder={t("permissions.filtres.recherchePlaceholder")}
            />
            <FiltreTableau
              valeur={criteres.module}
              onChangement={(module) =>
                setCriteres((c) => ({ ...c, module }))
              }
              libelle={t("permissions.filtres.module")}
              libelleTous={t("permissions.filtres.moduleTous")}
              options={modulesPresents.map((m) => ({
                valeur: m.code,
                libelle: m.libelle,
              }))}
            />
            <FiltreTableau
              valeur={criteres.etat}
              onChangement={(etat) =>
                setCriteres((c) => ({
                  ...c,
                  etat: etat as CriteresPermissions["etat"],
                }))
              }
              libelle={t("permissions.filtres.etat")}
              libelleTous={t("permissions.filtres.etatTous")}
              options={[
                {
                  valeur: "ACTIVE",
                  libelle: t("permissions.filtres.etatActive"),
                },
                {
                  valeur: "INACTIVE",
                  libelle: t("permissions.filtres.etatInactive"),
                },
              ]}
            />
          </>
        }
      />

      {/* Modale de création / rétablissement */}
      <Dialog open={action?.type === "creer"} onOpenChange={(o) => !o && fermer()}>
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>{t("permissions.creerTitre")}</DialogTitle>
          </DialogHeader>
          <form
            id={ID_FORM_CREATION}
            noValidate
            onSubmit={formulaireCreation.handleSubmit((valeurs) => {
              if (!moduleDeduit) return;
              setErreurAction(null);
              creation.mutate({
                code: valeurs.code,
                libelle: valeurs.libelle,
                description: valeurs.description,
                modules: [moduleDeduit.code],
              });
            })}
            className="flex flex-col gap-4"
          >
            <p className="text-sm text-neutral-600">
              {t("permissions.creerDescription")}
            </p>

            {erreurAction && (
              <Alert variant="erreur">
                <CircleX aria-hidden="true" />
                <AlertDescription>{erreurAction}</AlertDescription>
              </Alert>
            )}

            <div>
              <ChampFormulaire
                libelle={t("permissions.champs.code")}
                taille="md"
                required
                placeholder={t("permissions.placeholderCode")}
                aide={t("permissions.codeAide")}
                erreur={erreursCreation.code?.message}
                disabled={creation.isPending}
                {...formulaireCreation.register("code")}
              />
              {moduleDeduit && (
                <p className="mt-1 text-xs text-neutral-600">
                  {t("permissions.moduleDeduit", {
                    libelle: moduleDeduit.libelle,
                    code: moduleDeduit.code,
                  })}
                </p>
              )}
              {prefixeInconnu && (
                <p className="mt-1 text-xs text-erreur">
                  {t("permissions.moduleInconnu", {
                    code: prefixeSaisi ?? "",
                  })}
                </p>
              )}
            </div>

            <ChampFormulaire
              libelle={t("permissions.champs.libelle")}
              taille="md"
              required
              placeholder={t("permissions.champs.libelle")}
              erreur={erreursCreation.libelle?.message}
              disabled={creation.isPending}
              {...formulaireCreation.register("libelle")}
            />

            <div className="flex flex-col gap-1">
              <label className="text-sm font-semibold text-neutral-800">
                {t("permissions.champs.description")}
              </label>
              <Textarea
                rows={3}
                placeholder={t("permissions.placeholderDescription")}
                disabled={creation.isPending}
                {...formulaireCreation.register("description")}
              />
            </div>
          </form>
          <DialogFooter className="gap-2">
            <Button type="button" variant="ghost" onClick={fermer}>
              {t("permissions.annuler")}
            </Button>
            <Button
              type="submit"
              form={ID_FORM_CREATION}
              disabled={!moduleDeduit}
              enCours={creation.isPending}
            >
              {t("permissions.creerConfirmer")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modale de modification (libellé, description) */}
      <Dialog open={action?.type === "modifier"} onOpenChange={(o) => !o && fermer()}>
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>
              {action?.type === "modifier"
                ? t("permissions.modifierTitre", {
                    code: action.permission.code,
                  })
                : ""}
            </DialogTitle>
          </DialogHeader>
          {action?.type === "modifier" && (
            <form
              id={ID_FORM_MODIFICATION}
              noValidate
              onSubmit={formulaireModification.handleSubmit((valeurs) => {
                setErreurAction(null);
                modification.mutate({
                  id: action.permission.id,
                  valeurs,
                });
              })}
              className="flex flex-col gap-4"
            >
              <p className="text-sm text-neutral-600">
                {t("permissions.modifierDescription")}
              </p>

              {erreurAction && (
                <Alert variant="erreur">
                  <CircleX aria-hidden="true" />
                  <AlertDescription>{erreurAction}</AlertDescription>
                </Alert>
              )}

              <ChampFormulaire
                libelle={t("permissions.champs.libelle")}
                taille="md"
                required
                erreur={erreursModification.libelle?.message}
                disabled={modification.isPending}
                {...formulaireModification.register("libelle")}
              />

              <div className="flex flex-col gap-1">
                <label className="text-sm font-semibold text-neutral-800">
                  {t("permissions.champs.description")}
                </label>
                <Textarea
                  rows={3}
                  disabled={modification.isPending}
                  {...formulaireModification.register("description")}
                />
              </div>
            </form>
          )}
          <DialogFooter className="gap-2">
            <Button type="button" variant="ghost" onClick={fermer}>
              {t("permissions.annuler")}
            </Button>
            <Button
              type="submit"
              form={ID_FORM_MODIFICATION}
              enCours={modification.isPending}
            >
              {t("permissions.modifierConfirmer")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modale de confirmation de rattachement */}
      <DialogueConfirmation
        ouvert={action?.type === "rattacher"}
        onFermer={fermer}
        titre={
          action?.type === "rattacher"
            ? t("permissions.rattacherTitre", {
                code: action.permission.code,
                module: action.module.libelle,
              })
            : ""
        }
        libelleAnnuler={t("permissions.annuler")}
        libelleConfirmer={t("permissions.rattacherConfirmer")}
        variante="default"
        enCours={affectationModules.isPending}
        onConfirmer={() => {
          if (action?.type === "rattacher") {
            setErreurAction(null);
            affectationModules.mutate({
              id: action.permission.id,
              modules: [action.module.code],
            });
          }
        }}
      >
        {action?.type === "rattacher" && (
          <div className="flex flex-col gap-4">
            <Alert variant="information">
              <Info aria-hidden="true" />
              <AlertDescription>
                {t("permissions.rattacherTexte", {
                  code: action.permission.code,
                  module: action.module.libelle,
                })}
              </AlertDescription>
            </Alert>
            {erreurAction && (
              <Alert variant="erreur">
                <CircleX aria-hidden="true" />
                <AlertDescription>{erreurAction}</AlertDescription>
              </Alert>
            )}
          </div>
        )}
      </DialogueConfirmation>

      {/* Modale de confirmation de détachement */}
      <DialogueConfirmation
        ouvert={action?.type === "detacher"}
        onFermer={fermer}
        titre={
          action?.type === "detacher"
            ? t("permissions.detacherTitre", {
                code: action.permission.code,
                module: action.moduleLibelle,
              })
            : ""
        }
        libelleAnnuler={t("permissions.annuler")}
        libelleConfirmer={t("permissions.detacherConfirmer")}
        variante="destructive"
        enCours={affectationModules.isPending}
        onConfirmer={() => {
          if (action?.type === "detacher") {
            setErreurAction(null);
            affectationModules.mutate({
              id: action.permission.id,
              modules: [],
            });
          }
        }}
      >
        {action?.type === "detacher" && (
          <div className="flex flex-col gap-4">
            <Alert variant="avertissement">
              <AlertTriangle aria-hidden="true" />
              <AlertDescription>
                {t("permissions.detacherTexte", {
                  code: action.permission.code,
                  module: action.moduleLibelle,
                })}
              </AlertDescription>
            </Alert>
            {erreurAction && (
              <Alert variant="erreur">
                <CircleX aria-hidden="true" />
                <AlertDescription>{erreurAction}</AlertDescription>
              </Alert>
            )}
          </div>
        )}
      </DialogueConfirmation>

      {/* Modale de confirmation de désactivation */}
      <DialogueConfirmation
        ouvert={action?.type === "desactiver"}
        onFermer={fermer}
        titre={
          action?.type === "desactiver"
            ? t("permissions.desactiverTitre", {
                code: action.permission.code,
              })
            : ""
        }
        libelleAnnuler={t("permissions.annuler")}
        libelleConfirmer={t("permissions.desactiverConfirmer")}
        variante="destructive"
        enCours={desactivation.isPending}
        onConfirmer={() => {
          if (action?.type === "desactiver") {
            desactivation.mutate(action.permission.id);
          }
        }}
      >
        {action?.type === "desactiver" && (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-neutral-700">
              {t("permissions.desactiverTexte", {
                code: action.permission.code,
              })}
            </p>
            {erreurAction && (
              <Alert variant="erreur">
                <CircleX aria-hidden="true" />
                <AlertDescription>{erreurAction}</AlertDescription>
              </Alert>
            )}
          </div>
        )}
      </DialogueConfirmation>

      {/* Modale de suppression définitive avec saisie du code */}
      <Dialog open={action?.type === "supprimer"} onOpenChange={(o) => !o && fermer()}>
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>
              {action?.type === "supprimer"
                ? t("permissions.supprimerTitre", {
                    code: action.permission.code,
                  })
                : ""}
            </DialogTitle>
          </DialogHeader>
          {action?.type === "supprimer" && (
            <div className="flex flex-col gap-4">
              <p className="text-sm text-neutral-700">
                {t("permissions.supprimerTexte", {
                  code: action.permission.code,
                })}
              </p>
              <p className="text-sm font-medium text-neutral-800">
                {t("permissions.suppressionRoles")}
              </p>

              <ChampFormulaire
                libelle={t("permissions.supprimerSaisieLibelle")}
                taille="md"
                required
                placeholder={action.permission.code}
                aide={t("permissions.supprimerSaisieAide", {
                  code: action.permission.code,
                })}
                value={codeConfirmation}
                onChange={(e) => setCodeConfirmation(e.target.value)}
              />

              {erreurAction && (
                <Alert variant="erreur">
                  <CircleX aria-hidden="true" />
                  <AlertDescription>{erreurAction}</AlertDescription>
                </Alert>
              )}
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button type="button" variant="ghost" onClick={fermer}>
              {t("permissions.annuler")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={
                action?.type === "supprimer" &&
                codeConfirmation.trim() !== action.permission.code
              }
              enCours={suppression.isPending}
              onClick={() => {
                if (action?.type === "supprimer") {
                  suppression.mutate({
                    id: action.permission.id,
                    code: action.permission.code,
                  });
                }
              }}
            >
              {t("permissions.supprimerConfirmer")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
