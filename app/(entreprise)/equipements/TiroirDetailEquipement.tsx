"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  CheckCircle2,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  Truck,
  Wrench,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { Badge, ChampMontant, TiroirFormulaire } from "@/components/ui";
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
import { Combobox } from "@/components/ui/combobox";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SelecteurDate } from "@/components/ui/SelecteurDate";
import { Textarea } from "@/components/ui/textarea";
import {
  CLES_EQUIPEMENTS,
  peutSupprimerEquipement,
  schemaIntervention,
  schemaMobilisation,
  TYPES_INTERVENTION_EQUIPEMENT,
  type EquipementParc,
  type ValeursIntervention,
  type ValeursMobilisation,
} from "@/features/equipements";
import {
  cloturerMobilisation,
  declarerIntervention,
  mobiliserEquipement,
  supprimerEquipement,
} from "@/features/equipements/adaptateur";
import { listerProjets } from "@/features/projets/adaptateur";
import { CLE_LISTE_PROJETS } from "@/features/projets/cles";
import { ErreurApi } from "@/lib/api";
import { formaterDate, formaterMontant } from "@/lib/format";
import { cn } from "@/lib/utils";

const SEP = " \u00b7 ";
type OngletDetail = "fiche" | "affectations" | "maintenance";

export function TiroirDetailEquipement({
  equipement,
  peutGerer,
  voirMontants,
  onModifier,
  onFermer,
}: {
  equipement: EquipementParc;
  peutGerer: boolean;
  voirMontants: boolean;
  onModifier: (equipement: EquipementParc) => void;
  onFermer: () => void;
}) {
  const t = useTranslations("equipements.detail");
  const tTypes = useTranslations("equipements.typesEquipement");
  const tStatuts = useTranslations("equipements.statuts");
  const tDetention = useTranslations("equipements.detention");
  const tInterventions = useTranslations("equipements.interventions");
  const cache = useQueryClient();

  const [onglet, setOnglet] = useState<OngletDetail>("fiche");
  const [formMobOuvert, setFormMobOuvert] = useState(false);
  const [formInterOuvert, setFormInterOuvert] = useState(false);
  const [confirmSuppression, setConfirmSuppression] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const requeteProjets = useQuery({
    queryKey: CLE_LISTE_PROJETS,
    queryFn: ({ signal }) => listerProjets(signal),
    enabled: onglet === "affectations" && formMobOuvert,
  });

  const formMob = useForm<ValeursMobilisation>({
    resolver: zodResolver(schemaMobilisation),
    defaultValues: {
      projetId: "",
      dateDebut: "",
      dateFinPrevue: "",
      tarifJournalierFcfa: "",
      observation: "",
    },
  });

  const formInter = useForm<ValeursIntervention>({
    resolver: zodResolver(schemaIntervention),
    defaultValues: {
      typeIntervention: "ENTRETIEN",
      dateIntervention: "",
      description: "",
      coutFcfa: "",
    },
  });

  const messageErreur = (cause: unknown) =>
    cause instanceof ErreurApi && cause.message ? cause.message : t("erreur");

  const mutMobiliser = useMutation({
    mutationFn: (v: ValeursMobilisation) => {
      const tarifNombre = Number(v.tarifJournalierFcfa.replace(/\s+/g, ""));
      return mobiliserEquipement(equipement.id, {
        projetId: v.projetId,
        dateDebut: v.dateDebut || null,
        dateFinPrevue: v.dateFinPrevue || null,
        tarifJournalierCentimes:
          voirMontants && v.tarifJournalierFcfa.trim() !== "" && !Number.isNaN(tarifNombre)
            ? Math.round(tarifNombre * 100)
            : undefined,
        observation: v.observation,
      });
    },
    onSuccess: () => {
      toast.success(t("succesMobilisation"));
      setFormMobOuvert(false);
      formMob.reset();
      void cache.invalidateQueries({ queryKey: CLES_EQUIPEMENTS.tous });
    },
    onError: (cause) => setErreur(messageErreur(cause)),
  });

  const mutCloturer = useMutation({
    mutationFn: (mobId: string) => cloturerMobilisation(equipement.id, mobId, {}),
    onSuccess: () => {
      toast.success(t("succesCloture"));
      void cache.invalidateQueries({ queryKey: CLES_EQUIPEMENTS.tous });
    },
    onError: (cause) => setErreur(messageErreur(cause)),
  });

  const mutIntervention = useMutation({
    mutationFn: (v: ValeursIntervention) => {
      const coutNombre = Number(v.coutFcfa.replace(/\s+/g, ""));
      return declarerIntervention(equipement.id, {
        typeIntervention: v.typeIntervention,
        dateIntervention: v.dateIntervention || null,
        description: v.description,
        coutCentimes:
          voirMontants && v.coutFcfa.trim() !== "" && !Number.isNaN(coutNombre)
            ? Math.round(coutNombre * 100)
            : undefined,
      });
    },
    onSuccess: () => {
      toast.success(t("succesIntervention"));
      setFormInterOuvert(false);
      formInter.reset();
      void cache.invalidateQueries({ queryKey: CLES_EQUIPEMENTS.tous });
    },
    onError: (cause) => setErreur(messageErreur(cause)),
  });

  const mutSupprimer = useMutation({
    mutationFn: () => supprimerEquipement(equipement.id),
    onSuccess: () => {
      toast.success(t("succesSuppression"));
      void cache.invalidateQueries({ queryKey: CLES_EQUIPEMENTS.tous });
      onFermer();
    },
    onError: (cause) => setErreur(messageErreur(cause)),
  });

  const suppressionAutorisee = peutSupprimerEquipement(equipement);

  return (
    <>
      <TiroirFormulaire
        ouverte
        onFermer={onFermer}
        taille="lg"
        titre={
          <span className="flex items-center gap-2">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-cadre bg-primary-50 text-primary-700">
              <Truck className="size-4" aria-hidden="true" />
            </span>
            <span className="truncate">{equipement.designation}</span>
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span className="tabular-nums">{equipement.code}</span>
            <Badge variante="neutre">{tTypes(equipement.typeEquipement)}</Badge>
            <Badge variante="information">{tStatuts(equipement.statut)}</Badge>
          </span>
        }
        afficherValidation={false}
        classeCorps="gap-5"
        sousEnTete={
          <div className="border-b border-neutral-200 px-6 pb-4 pt-3">
            {peutGerer && (
              <div className="mb-3 flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => onModifier(equipement)}
                >
                  <Pencil aria-hidden="true" />
                  <span>{t("modifier")}</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="text-erreur"
                  onClick={() => {
                    setErreur(null);
                    setConfirmSuppression(true);
                  }}
                >
                  <Trash2 aria-hidden="true" />
                  <span>{t("supprimer")}</span>
                </Button>
              </div>
            )}

            <div
              role="tablist"
              aria-label={t("ongletsAria")}
              className="grid grid-cols-3 gap-1 rounded-cadre border border-neutral-200 bg-neutral-100 p-1"
            >
              {(["fiche", "affectations", "maintenance"] as const).map((cle) => (
                <button
                  key={cle}
                  type="button"
                  role="tab"
                  aria-selected={onglet === cle}
                  onClick={() => setOnglet(cle)}
                  className={cn(
                    "min-h-[44px] cursor-pointer rounded-md border-0 px-2 py-1.5 text-xs font-medium transition-colors sm:text-sm",
                    onglet === cle
                      ? "bg-card text-neutral-900 shadow-xs"
                      : "bg-transparent text-neutral-600 hover:text-neutral-900",
                  )}
                >
                  {t(`onglets.${cle}`)}
                </button>
              ))}
            </div>
          </div>
        }
      >
            {erreur && !confirmSuppression && (
              <Alert variant="erreur">
                <AlertCircle aria-hidden="true" />
                <AlertDescription>{erreur}</AlertDescription>
              </Alert>
            )}

            {onglet === "fiche" && (
              <dl className="grid gap-4 rounded-cadre border border-neutral-200 bg-neutral-50/50 p-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-neutral-500">{t("typeEquipement")}</dt>
                  <dd className="font-medium text-neutral-900">
                    {tTypes(equipement.typeEquipement)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-neutral-500">{t("detention")}</dt>
                  <dd className="font-medium text-neutral-900">
                    {tDetention(equipement.typeDetention)}
                  </dd>
                </div>
                {equipement.typeDetention === "LOCATION" && (
                  <div>
                    <dt className="text-xs text-neutral-500">{t("loueur")}</dt>
                    <dd className="font-medium text-neutral-900">
                      {equipement.loueurNom || t("nonRenseigne")}
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="text-xs text-neutral-500">{t("categorie")}</dt>
                  <dd className="font-medium text-neutral-900">
                    {equipement.categorie || t("nonRenseigne")}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-neutral-500">{t("immatriculation")}</dt>
                  <dd className="font-medium text-neutral-900 tabular-nums">
                    {equipement.immatriculationSerie || t("nonRenseigne")}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-neutral-500">{t("chantierActuel")}</dt>
                  <dd className="font-medium text-neutral-900">
                    {equipement.projetActuelNom || t("nonAffecte")}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-neutral-500">{t("prochaineRevision")}</dt>
                  <dd className="font-medium text-neutral-900 tabular-nums">
                    {equipement.dateProchaineRevision
                      ? formaterDate(equipement.dateProchaineRevision)
                      : t("nonRenseigne")}
                  </dd>
                </div>
                {voirMontants && (
                  <div>
                    <dt className="text-xs text-neutral-500">{t("tarifJour")}</dt>
                    <dd className="font-semibold text-neutral-900 tabular-nums">
                      {equipement.tarifJournalierCentimes !== undefined &&
                      equipement.tarifJournalierCentimes !== null
                        ? formaterMontant(equipement.tarifJournalierCentimes)
                        : t("nonRenseigne")}
                    </dd>
                  </div>
                )}
                {equipement.observation && (
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-neutral-500">{t("observation")}</dt>
                    <dd className="font-medium text-neutral-900">{equipement.observation}</dd>
                  </div>
                )}
              </dl>
            )}

            {onglet === "affectations" && (
              <section className="flex flex-col gap-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">
                    {t("affectationsTitre")}
                  </h3>
                  {peutGerer && (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => setFormMobOuvert((v) => !v)}
                    >
                      <Plus aria-hidden="true" />
                      <span>{formMobOuvert ? t("annuler") : t("mobiliser")}</span>
                    </Button>
                  )}
                </div>

                {formMobOuvert && peutGerer && (
                  <Form {...formMob}>
                    <form
                      onSubmit={formMob.handleSubmit((v) => {
                        setErreur(null);
                        mutMobiliser.mutate(v);
                      })}
                      className="flex flex-col gap-3 rounded-cadre border border-neutral-200 bg-neutral-50 p-4"
                    >
                      <FormField
                        control={formMob.control}
                        name="projetId"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>{t("chantier")}</FormLabel>
                            <FormControl>
                              <Combobox
                                options={(requeteProjets.data ?? []).map((p) => ({
                                  valeur: p.id,
                                  libelle: p.nom,
                                }))}
                                valeur={field.value}
                                onChange={field.onChange}
                                placeholder={t("choisirChantier")}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <div className="grid gap-3 sm:grid-cols-2">
                        <FormField
                          control={formMob.control}
                          name="dateDebut"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>{t("dateDebut")}</FormLabel>
                              <FormControl>
                                <SelecteurDate
                                  valeur={field.value ?? ""}
                                  onChange={field.onChange}
                                  onBlur={field.onBlur}
                                  placeholder={t("choisirDate")}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={formMob.control}
                          name="dateFinPrevue"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>{t("dateFinPrevue")}</FormLabel>
                              <FormControl>
                                <SelecteurDate
                                  valeur={field.value ?? ""}
                                  onChange={field.onChange}
                                  onBlur={field.onBlur}
                                  placeholder={t("choisirDate")}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                      {voirMontants && (
                        <FormField
                          control={formMob.control}
                          name="tarifJournalierFcfa"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>{t("tarifJourOptionnel")}</FormLabel>
                              <FormControl>
                                <ChampMontant
                                  valeur={field.value}
                                  onChange={(_n, brut) => field.onChange(brut)}
                                  onBlur={field.onBlur}
                                  name={field.name}
                                  unite="FCFA"
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      )}
                      <FormField
                        control={formMob.control}
                        name="observation"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>{t("observation")}</FormLabel>
                            <FormControl>
                              <Textarea {...field} rows={2} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <div className="flex justify-end">
                        <Button type="submit" disabled={mutMobiliser.isPending}>
                          {t("validerMobilisation")}
                        </Button>
                      </div>
                    </form>
                  </Form>
                )}

                {equipement.mobilisations.length === 0 ? (
                  <p className="rounded-cadre border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-500">
                    {t("aucuneAffectation")}
                  </p>
                ) : (
                  <ul className="flex flex-col gap-3">
                    {equipement.mobilisations.map((mob) => (
                      <li
                        key={mob.id}
                        className="flex flex-col gap-2 rounded-cadre border border-neutral-200 bg-neutral-0 p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <MapPin className="size-4 text-primary-600" aria-hidden="true" />
                            <span className="text-sm font-semibold text-neutral-900">
                              {mob.projetNom}
                            </span>
                          </div>
                          <Badge variante={mob.estActive ? "succes" : "neutre"}>
                            {mob.estActive ? t("enCours") : t("cloturee")}
                          </Badge>
                        </div>
                        <p className="text-xs text-neutral-500 tabular-nums">
                          {[
                            mob.dateDebut ? formaterDate(mob.dateDebut) : "",
                            mob.dateFinReelle
                              ? formaterDate(mob.dateFinReelle)
                              : mob.dateFinPrevue
                                ? formaterDate(mob.dateFinPrevue)
                                : "",
                            voirMontants && mob.coutLocationCentimes !== undefined
                              ? formaterMontant(mob.coutLocationCentimes)
                              : "",
                          ]
                            .filter(Boolean)
                            .join(SEP)}
                        </p>
                        {mob.observation && (
                          <p className="text-xs text-neutral-700">{mob.observation}</p>
                        )}
                        {peutGerer && mob.estActive && (
                          <div className="flex justify-end pt-1">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={mutCloturer.isPending}
                              onClick={() => mutCloturer.mutate(mob.id)}
                            >
                              <CheckCircle2 aria-hidden="true" />
                              <span>{t("cloturerAffectation")}</span>
                            </Button>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {onglet === "maintenance" && (
              <section className="flex flex-col gap-4">
                {voirMontants && (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-cadre border border-neutral-200 bg-neutral-50 p-3">
                      <p className="text-xs text-neutral-500">{t("coutLocationCumule")}</p>
                      <p className="mt-1 text-base font-bold text-neutral-900 tabular-nums">
                        {formaterMontant(equipement.coutLocationCumuleCentimes ?? 0)}
                      </p>
                    </div>
                    <div className="rounded-cadre border border-neutral-200 bg-neutral-50 p-3">
                      <p className="text-xs text-neutral-500">{t("coutEntretienCumule")}</p>
                      <p className="mt-1 text-base font-bold text-neutral-900 tabular-nums">
                        {formaterMontant(equipement.coutEntretienCumuleCentimes ?? 0)}
                      </p>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">
                    {t("maintenanceTitre")}
                  </h3>
                  {peutGerer && (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => setFormInterOuvert((v) => !v)}
                    >
                      <Wrench aria-hidden="true" />
                      <span>{formInterOuvert ? t("annuler") : t("declarerIntervention")}</span>
                    </Button>
                  )}
                </div>

                {formInterOuvert && peutGerer && (
                  <Form {...formInter}>
                    <form
                      onSubmit={formInter.handleSubmit((v) => {
                        setErreur(null);
                        mutIntervention.mutate(v);
                      })}
                      className="flex flex-col gap-3 rounded-cadre border border-neutral-200 bg-neutral-50 p-4"
                    >
                      <div className="grid gap-3 sm:grid-cols-2">
                        <FormField
                          control={formInter.control}
                          name="typeIntervention"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>{t("typeIntervention")}</FormLabel>
                              <Select value={field.value} onValueChange={field.onChange}>
                                <FormControl>
                                  <SelectTrigger size="champ" className="w-full">
                                    <SelectValue />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                  {TYPES_INTERVENTION_EQUIPEMENT.map((tp) => (
                                    <SelectItem key={tp} value={tp}>
                                      {tInterventions(tp)}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={formInter.control}
                          name="dateIntervention"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>{t("dateIntervention")}</FormLabel>
                              <FormControl>
                                <SelecteurDate
                                  valeur={field.value ?? ""}
                                  onChange={field.onChange}
                                  onBlur={field.onBlur}
                                  placeholder={t("choisirDate")}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                      {voirMontants && (
                        <FormField
                          control={formInter.control}
                          name="coutFcfa"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>{t("coutIntervention")}</FormLabel>
                              <FormControl>
                                <ChampMontant
                                  valeur={field.value}
                                  onChange={(_n, brut) => field.onChange(brut)}
                                  onBlur={field.onBlur}
                                  name={field.name}
                                  unite="FCFA"
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      )}
                      <FormField
                        control={formInter.control}
                        name="description"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>{t("description")}</FormLabel>
                            <FormControl>
                              <Textarea {...field} rows={2} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <div className="flex justify-end">
                        <Button type="submit" disabled={mutIntervention.isPending}>
                          {t("enregistrerIntervention")}
                        </Button>
                      </div>
                    </form>
                  </Form>
                )}

                {equipement.interventions.length === 0 ? (
                  <p className="rounded-cadre border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-500">
                    {t("aucuneIntervention")}
                  </p>
                ) : (
                  <ul className="flex flex-col gap-3">
                    {equipement.interventions.map((inter) => (
                      <li
                        key={inter.id}
                        className="flex flex-col gap-1.5 rounded-cadre border border-neutral-200 bg-neutral-0 p-4"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <Badge
                            variante={
                              inter.typeIntervention === "PANNE" ? "erreur" : "avertissement"
                            }
                          >
                            {tInterventions(inter.typeIntervention)}
                          </Badge>
                          <div className="flex items-center gap-2 text-xs text-neutral-500 tabular-nums">
                            {inter.dateIntervention && (
                              <span>{formaterDate(inter.dateIntervention)}</span>
                            )}
                            {voirMontants &&
                              inter.coutCentimes !== undefined &&
                              inter.coutCentimes !== null && (
                                <span className="font-semibold text-neutral-900">
                                  {formaterMontant(inter.coutCentimes)}
                                </span>
                              )}
                          </div>
                        </div>
                        <p className="text-sm text-neutral-800">{inter.description}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
      </TiroirFormulaire>

      <AlertDialog open={confirmSuppression} onOpenChange={setConfirmSuppression}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("titreSuppression")}</AlertDialogTitle>
            <AlertDialogDescription>
              {suppressionAutorisee
                ? t("messageSuppression", { nom: equipement.designation })
                : t("messageSuppressionBloquee", { nom: equipement.designation })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={mutSupprimer.isPending}>
              {t("annuler")}
            </AlertDialogCancel>
            {suppressionAutorisee && (
              <AlertDialogAction
                className="bg-destructive text-white hover:bg-destructive/90"
                disabled={mutSupprimer.isPending}
                onClick={(e) => {
                  e.preventDefault();
                  mutSupprimer.mutate();
                }}
              >
                {t("confirmerSuppression")}
              </AlertDialogAction>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
