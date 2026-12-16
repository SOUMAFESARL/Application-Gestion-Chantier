"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Building2,
  Eye,
  Pencil,
  Plus,
  Power,
  PowerOff,
  Star,
  Trash2,
  UserRound,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { EnTetePage } from "@/components/layout/EnTetePage";
import { Badge, EtatChargement, EtatErreur, TexteTronque } from "@/components/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { aideColonnes } from "@/components/ui/data-table";
import type { ExportTableau } from "@/components/ui/export-tableau";
import {
  BORD_DROIT_TABLEAU,
  FiltreTableau,
  RechercheTableau,
  TableauListe,
} from "@/components/ui/tableau-liste";
import { paysEntreprise } from "@/features/configuration/api";
import { peutCode, useDroits } from "@/features/habilitations";
import { afficherTelephone, PAYS_TELEPHONE_DEFAUT } from "@/features/referentiels/telephone";
import {
  basculerStatutTiers,
  listerCatalogueTiers,
  supprimerTiers,
} from "@/features/tiers/adaptateur";
import { CLES_TIERS } from "@/features/tiers/cles";
import { TiroirDetailTiers } from "@/features/tiers/components/TiroirDetailTiers";
import { TiroirFormulaireTiers } from "@/features/tiers/components/TiroirFormulaireTiers";
import {
  CRITERES_TIERS_VIDES,
  criteresTiersActifs,
  filtrerTiers,
  formaterNoteEvaluation,
  initialesTiers,
  PERMISSION_TIERS_ECRIRE,
  rolesPresentsTiers,
  statutsPresentsTiers,
  typesPresentsTiers,
} from "@/features/tiers/regles";
import type { CriteresTiers, RoleTiers, Tiers, TypeTiers } from "@/features/tiers/types";
import { ErreurApi } from "@/lib/api";

const colonne = aideColonnes<Tiers>();

/**
 * Repertoire des fournisseurs et partenaires de l'entreprise (`/tiers`).
 */
export function ListeTiers() {
  const t = useTranslations("tiers");
  const cache = useQueryClient();
  const { droits } = useDroits();
  const peutEcrire = peutCode(droits, PERMISSION_TIERS_ECRIRE);

  const [pays, setPays] = useState("");
  const [criteres, setCriteres] = useState<CriteresTiers>(CRITERES_TIERS_VIDES);
  const [tiersDetail, setTiersDetail] = useState<Tiers | null>(null);
  const [tiroirFormulaire, setTiroirFormulaire] = useState<
    { mode: "creer" } | { mode: "modifier"; tiers: Tiers } | null
  >(null);
  const [tiersASupprimer, setTiersASupprimer] = useState<Tiers | null>(null);
  const [erreurSuppression, setErreurSuppression] = useState<string | null>(null);

  useEffect(() => {
    let vivant = true;
    paysEntreprise().then((code) => {
      if (vivant) setPays(code);
    });
    return () => {
      vivant = false;
    };
  }, []);

  const requete = useQuery({
    queryKey: CLES_TIERS.liste(true),
    queryFn: ({ signal }) => listerCatalogueTiers({ inclureInactifs: true }, signal),
  });

  const tousTiers = useMemo(() => requete.data ?? [], [requete.data]);
  const tiersFiltres = useMemo(
    () => filtrerTiers(tousTiers, criteres),
    [tousTiers, criteres],
  );
  const filtresActifs = criteresTiersActifs(criteres);

  const rolesPresents = useMemo(() => rolesPresentsTiers(tousTiers), [tousTiers]);
  const typesPresents = useMemo(() => typesPresentsTiers(tousTiers), [tousTiers]);
  const statutsPresents = useMemo(() => statutsPresentsTiers(tousTiers), [tousTiers]);

  function messageErreur(cause: unknown): string {
    return cause instanceof ErreurApi && cause.message ? cause.message : t("erreurAction");
  }

  const basculeStatut = useMutation({
    mutationFn: (cible: { id: string; actifCible: boolean }) =>
      basculerStatutTiers(cible.id, cible.actifCible),
    onSuccess: (misAJour) => {
      if (!misAJour.estActif) {
        toast.success(t("detail.succesDesactivation", { nom: misAJour.raisonSociale }), {
          duration: 5000,
          action: {
            label: t("detail.annulerDesactivation"),
            onClick: () =>
              void basculeStatut.mutate({ id: misAJour.id, actifCible: true }),
          },
        });
      } else {
        toast.success(t("detail.succesActivation", { nom: misAJour.raisonSociale }));
      }
      setTiersASupprimer(null);
      setErreurSuppression(null);
      void cache.invalidateQueries({ queryKey: CLES_TIERS.tous });
    },
    onError: (cause) => toast.error(messageErreur(cause)),
  });

  const suppression = useMutation({
    mutationFn: (cible: Tiers) => supprimerTiers(cible.id),
    onSuccess: (_res, cible) => {
      setTiersASupprimer(null);
      setErreurSuppression(null);
      toast.success(t("detail.succesSuppression", { nom: cible.raisonSociale }));
      void cache.invalidateQueries({ queryKey: CLES_TIERS.tous });
    },
    onError: (cause) => setErreurSuppression(messageErreur(cause)),
  });

  const paysEffectif = pays || PAYS_TELEPHONE_DEFAUT;
  const suppressionBloquee =
    tiersASupprimer !== null &&
    (tiersASupprimer.estReference || tiersASupprimer.nombreProjetsLies > 0);

  const colonnes = useMemo(
    () =>
      colonne.columns([
        colonne.accessor("raisonSociale", {
          id: "raisonSociale",
          header: t("colonnes.tiers"),
          meta: { largeur: "principale" },
          cell: ({ row }) => {
            const item = row.original;
            const IconeType = item.typeTiers === "ENTREPRISE" ? Building2 : UserRound;
            return (
              <div className="flex w-full min-w-0 items-center gap-3">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-100 text-xs font-bold text-primary-700">
                  {initialesTiers(item.raisonSociale)}
                </div>
                <div className="flex min-w-0 flex-1 flex-col items-start">
                  <button
                    type="button"
                    onClick={() => setTiersDetail(item)}
                    className="max-w-full cursor-pointer border-0 bg-transparent p-0 text-left font-semibold text-neutral-900 hover:text-primary-600 hover:underline"
                  >
                    <TexteTronque texte={item.raisonSociale} variante="colonne" dansElementInteractif />
                  </button>
                  <span className="inline-flex max-w-full min-w-0 items-center gap-1 text-xs text-neutral-500">
                    <IconeType className="size-3 shrink-0" aria-hidden="true" />
                    <TexteTronque texte={t(`types.${item.typeTiers}`)} variante="colonne" />
                  </span>
                </div>
              </div>
            );
          },
        }),
        colonne.display({
          id: "roles",
          header: t("colonnes.roles"),
          meta: { largeur: "secondaire" },
          cell: ({ row }) => {
            const roles = row.original.roles;
            if (roles.length === 0) {
              return <span className="text-neutral-400">{t("sansDonnee")}</span>;
            }
            const visibles = roles.slice(0, 2);
            const reste = roles.length - visibles.length;
            return (
              <div className="flex w-full min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                {visibles.map((role) => (
                  <Badge key={role} variante="information">
                    {t(`roles.${role}`)}
                  </Badge>
                ))}
                {reste > 0 && (
                  <Badge variante="neutre">{t("rolesSupplementaires", { n: reste })}</Badge>
                )}
              </div>
            );
          },
        }),
        colonne.accessor("telephone", {
          id: "contact",
          header: t("colonnes.contact"),
          meta: { largeur: "secondaire" },
          cell: ({ row }) => {
            const item = row.original;
            const tel = afficherTelephone(item.telephone, paysEffectif);
            return (
              <div className="flex w-full min-w-0 flex-col items-start">
                <TexteTronque
                  texte={tel || t("sansDonnee")}
                  variante="colonne"
                  className="text-sm text-neutral-900 tabular-nums"
                />
                {item.email && (
                  <TexteTronque
                    texte={item.email}
                    variante="colonne"
                    className="text-xs text-neutral-500"
                  />
                )}
              </div>
            );
          },
        }),
        colonne.accessor("ville", {
          id: "ville",
          header: t("colonnes.ville"),
          meta: { largeur: "moyenne" },
          cell: ({ row }) =>
            row.original.ville ? (
              <TexteTronque texte={row.original.ville} variante="colonne" />
            ) : (
              <span className="text-neutral-400">{t("sansDonnee")}</span>
            ),
        }),
        colonne.accessor("noteEvaluation", {
          id: "noteEvaluation",
          header: t("colonnes.note"),
          meta: { largeur: "nombre", classe: "tabular-nums whitespace-nowrap" },
          cell: ({ row }) => {
            const note = formaterNoteEvaluation(row.original.noteEvaluation);
            if (!note) return <span className="text-neutral-400">{t("sansDonnee")}</span>;
            return (
              <span className="inline-flex items-center gap-1 text-sm font-medium text-neutral-800">
                <Star className="size-3.5 text-avertissement" aria-hidden="true" />
                <span>{note}</span>
              </span>
            );
          },
        }),
        colonne.accessor("estActif", {
          id: "statut",
          header: t("colonnes.statut"),
          meta: { largeur: "statut" },
          cell: ({ row }) => (
            <Badge variante={row.original.estActif ? "succes" : "neutre"}>
              {t(`statuts.${row.original.estActif ? "ACTIF" : "INACTIF"}`)}
            </Badge>
          ),
        }),
        colonne.display({
          id: "actions",
          header: t("colonnes.actions"),
          meta: { largeur: "actions", classe: BORD_DROIT_TABLEAU },
          cell: ({ row }) => {
            const item = row.original;
            return (
              <span className="inline-flex items-center justify-end gap-1">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t("actions.consulter", { nom: item.raisonSociale })}
                  title={t("actions.consulter", { nom: item.raisonSociale })}
                  onClick={() => setTiersDetail(item)}
                >
                  <Eye />
                </Button>
                {peutEcrire && (
                  <>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t("actions.modifier", { nom: item.raisonSociale })}
                      title={t("actions.modifier", { nom: item.raisonSociale })}
                      onClick={() => setTiroirFormulaire({ mode: "modifier", tiers: item })}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t(
                        item.estActif ? "actions.desactiver" : "actions.activer",
                        { nom: item.raisonSociale },
                      )}
                      title={t(
                        item.estActif ? "actions.desactiver" : "actions.activer",
                        { nom: item.raisonSociale },
                      )}
                      disabled={basculeStatut.isPending}
                      onClick={() =>
                        basculeStatut.mutate({ id: item.id, actifCible: !item.estActif })
                      }
                    >
                      {item.estActif ? <PowerOff /> : <Power />}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="text-erreur"
                      aria-label={t("actions.supprimer", { nom: item.raisonSociale })}
                      title={t("actions.supprimer", { nom: item.raisonSociale })}
                      onClick={() => {
                        setErreurSuppression(null);
                        setTiersASupprimer(item);
                      }}
                    >
                      <Trash2 />
                    </Button>
                  </>
                )}
              </span>
            );
          },
        }),
      ]),
    [t, paysEffectif, peutEcrire, basculeStatut],
  );

  const exporter = useMemo<ExportTableau<Tiers>>(
    () => ({
      nomFichier: t("export.nomFichier"),
      titre: t("titre"),
      colonnes: [
        { entete: t("export.raisonSociale"), valeur: (item) => item.raisonSociale },
        { entete: t("export.type"), valeur: (item) => t(`types.${item.typeTiers}`) },
        {
          entete: t("export.roles"),
          valeur: (item) => item.roles.map((r) => t(`roles.${r}`)).join(", "),
        },
        {
          entete: t("export.telephone"),
          valeur: (item) => afficherTelephone(item.telephone, paysEffectif),
        },
        { entete: t("export.email"), valeur: (item) => item.email },
        { entete: t("export.ville"), valeur: (item) => item.ville },
        { entete: t("export.adresse"), valeur: (item) => item.adresse },
        { entete: t("export.rccm"), valeur: (item) => item.rccm },
        { entete: t("export.nif"), valeur: (item) => item.nif },
        {
          entete: t("export.note"),
          valeur: (item) => (item.noteEvaluation !== null ? item.noteEvaluation : ""),
        },
        {
          entete: t("export.statut"),
          valeur: (item) => t(`statuts.${item.estActif ? "ACTIF" : "INACTIF"}`),
        },
      ],
    }),
    [t, paysEffectif],
  );

  const outilsFiltres = (
    <>
      <RechercheTableau
        valeur={criteres.recherche}
        onChangement={(recherche) =>
          setCriteres((courant) => ({ ...courant, recherche }))
        }
        libelle={t("filtres.rechercheLabel")}
        placeholder={t("filtres.recherchePlaceholder")}
      />
      {rolesPresents.length > 0 && (
        <FiltreTableau<RoleTiers>
          valeur={criteres.role}
          onChangement={(role) => setCriteres((courant) => ({ ...courant, role }))}
          libelle={t("filtres.roleLabel")}
          libelleTous={t("filtres.roleTous")}
          options={rolesPresents.map((r) => ({ valeur: r, libelle: t(`roles.${r}`) }))}
        />
      )}
      {typesPresents.length > 1 && (
        <FiltreTableau<TypeTiers>
          valeur={criteres.typeTiers}
          onChangement={(typeTiers) =>
            setCriteres((courant) => ({ ...courant, typeTiers }))
          }
          libelle={t("filtres.typeLabel")}
          libelleTous={t("filtres.typeTous")}
          options={typesPresents.map((tp) => ({
            valeur: tp,
            libelle: t(`types.${tp}`),
          }))}
        />
      )}
      {statutsPresents.length > 1 && (
        <FiltreTableau<"ACTIF" | "INACTIF">
          valeur={criteres.statut}
          onChangement={(statut) =>
            setCriteres((courant) => ({ ...courant, statut }))
          }
          libelle={t("filtres.statutLabel")}
          libelleTous={t("filtres.statutTous")}
          options={statutsPresents.map((st) => ({
            valeur: st,
            libelle: t(`statuts.${st}`),
          }))}
        />
      )}
    </>
  );

  return (
    <div className="flex flex-col gap-5">
      <EnTetePage titre={t("titre")} description={t("sousTitre")} />

      {requete.isPending ? (
        <EtatChargement message={t("chargement")} />
      ) : requete.isError ? (
        <EtatErreur onReessayer={() => void requete.refetch()} />
      ) : (
        <>
          <div className="hidden md:block">
            <TableauListe
              colonnes={colonnes}
              donnees={tiersFiltres}
              cleLigne={(item) => item.id}
              messageVide={filtresActifs ? t("aucunResultatFiltre") : t("aucunTiers")}
              exporter={exporter}
              filtresActifs={filtresActifs}
              onReinitialiser={() => setCriteres(CRITERES_TIERS_VIDES)}
              cleCriteres={`${criteres.recherche}|${criteres.role}|${criteres.typeTiers}|${criteres.statut}`}
              outils={outilsFiltres}
              actions={
                peutEcrire && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setTiroirFormulaire({ mode: "creer" })}
                  >
                    <Plus aria-hidden="true" />
                    <span>{t("boutonAjouter")}</span>
                  </Button>
                )
              }
            />
          </div>

          <div className="flex flex-col gap-3 md:hidden">
            <div className="flex flex-wrap items-center gap-2">
              {outilsFiltres}
              {peutEcrire && (
                <Button
                  type="button"
                  size="sm"
                  className="min-h-[44px] w-full"
                  onClick={() => setTiroirFormulaire({ mode: "creer" })}
                >
                  <Plus aria-hidden="true" />
                  <span>{t("boutonAjouter")}</span>
                </Button>
              )}
            </div>

            {tiersFiltres.length === 0 ? (
              <p className="rounded-cadre border border-neutral-200 bg-card p-4 text-center text-sm text-neutral-500">
                {filtresActifs ? t("aucunResultatFiltre") : t("aucunTiers")}
              </p>
            ) : (
              <ul className="flex flex-col gap-3">
                {tiersFiltres.map((item) => {
                  const tel = afficherTelephone(item.telephone, paysEffectif);
                  const note = formaterNoteEvaluation(item.noteEvaluation);
                  return (
                    <li
                      key={item.id}
                      className="flex flex-col gap-3 rounded-cadre border border-neutral-200 bg-card p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setTiersDetail(item)}
                          className="min-w-0 flex-1 cursor-pointer border-0 bg-transparent p-0 text-left"
                        >
                          <p className="truncate text-sm font-semibold text-neutral-900">
                            {item.raisonSociale}
                          </p>
                          <p className="text-xs text-neutral-500">
                            {t(`types.${item.typeTiers}`)}
                          </p>
                        </button>
                        <Badge variante={item.estActif ? "succes" : "neutre"}>
                          {t(`statuts.${item.estActif ? "ACTIF" : "INACTIF"}`)}
                        </Badge>
                      </div>

                      {item.roles.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {item.roles.map((r) => (
                            <Badge key={r} variante="information">
                              {t(`roles.${r}`)}
                            </Badge>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-600 tabular-nums">
                        <span>{tel || t("sansDonnee")}</span>
                        {note && (
                          <span className="inline-flex items-center gap-1 font-medium text-neutral-800">
                            <Star className="size-3.5 text-avertissement" aria-hidden="true" />
                            <span>{note}</span>
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-end gap-1 border-t border-neutral-100 pt-2">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="min-h-[44px]"
                          onClick={() => setTiersDetail(item)}
                        >
                          <Eye aria-hidden="true" />
                          <span>{t("actions.consulterCourt")}</span>
                        </Button>
                        {peutEcrire && (
                          <>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={t("actions.modifier", { nom: item.raisonSociale })}
                              onClick={() =>
                                setTiroirFormulaire({ mode: "modifier", tiers: item })
                              }
                            >
                              <Pencil />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={t(
                                item.estActif ? "actions.desactiver" : "actions.activer",
                                { nom: item.raisonSociale },
                              )}
                              disabled={basculeStatut.isPending}
                              onClick={() =>
                                basculeStatut.mutate({
                                  id: item.id,
                                  actifCible: !item.estActif,
                                })
                              }
                            >
                              {item.estActif ? <PowerOff /> : <Power />}
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="text-erreur"
                              aria-label={t("actions.supprimer", { nom: item.raisonSociale })}
                              onClick={() => {
                                setErreurSuppression(null);
                                setTiersASupprimer(item);
                              }}
                            >
                              <Trash2 />
                            </Button>
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </>
      )}

      {tiroirFormulaire && (
        <TiroirFormulaireTiers
          tiers={tiroirFormulaire.mode === "modifier" ? tiroirFormulaire.tiers : null}
          pays={pays}
          onFermer={() => setTiroirFormulaire(null)}
          onEnregistre={(enregistre) => {
            if (tiersDetail && tiersDetail.id === enregistre.id) {
              setTiersDetail(enregistre);
            }
          }}
        />
      )}

      {tiersDetail && (
        <TiroirDetailTiers
          tiersInitial={tiersDetail}
          pays={pays}
          peutEcrire={peutEcrire}
          onFermer={() => setTiersDetail(null)}
          onModifier={(cible) => {
            setTiersDetail(null);
            setTiroirFormulaire({ mode: "modifier", tiers: cible });
          }}
        />
      )}

      <AlertDialog
        open={tiersASupprimer !== null}
        onOpenChange={(ouvert) => {
          if (!ouvert && !suppression.isPending && !basculeStatut.isPending) {
            setTiersASupprimer(null);
            setErreurSuppression(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("detail.titreSuppression")}</AlertDialogTitle>
            <AlertDialogDescription>
              {suppressionBloquee
                ? t("detail.messageSuppressionBloquee", {
                    nom: tiersASupprimer?.raisonSociale ?? "",
                  })
                : t("detail.messageSuppression", {
                    nom: tiersASupprimer?.raisonSociale ?? "",
                  })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {erreurSuppression && (
            <Alert variant="erreur">
              <AlertCircle aria-hidden="true" />
              <AlertDescription>{erreurSuppression}</AlertDescription>
            </Alert>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={suppression.isPending || basculeStatut.isPending}>
              {t("detail.annuler")}
            </AlertDialogCancel>
            {tiersASupprimer?.estActif && (suppressionBloquee || erreurSuppression !== null) && (
              <Button
                type="button"
                variant="secondary"
                disabled={basculeStatut.isPending || suppression.isPending}
                onClick={() =>
                  tiersASupprimer &&
                  basculeStatut.mutate({ id: tiersASupprimer.id, actifCible: false })
                }
              >
                <PowerOff aria-hidden="true" />
                <span>{t("detail.desactiverPlutot")}</span>
              </Button>
            )}
            {!suppressionBloquee && (
              <AlertDialogAction
                className="bg-destructive text-white hover:bg-destructive/90"
                disabled={suppression.isPending || basculeStatut.isPending}
                onClick={(e) => {
                  e.preventDefault();
                  if (tiersASupprimer) suppression.mutate(tiersASupprimer);
                }}
              >
                {t("detail.confirmerSuppression")}
              </AlertDialogAction>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
