"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { ChampTelephone } from "@/components/metier/ChampTelephone";
import { ComboboxVille } from "@/components/metier/ComboboxVille";
import { classesChamp, TiroirFormulaire } from "@/components/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";
import { ComboboxMultiple } from "@/components/ui/combobox-multiple";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ZoneDepotFichiers } from "@/components/ui/zone-depot-fichiers";
import { PAYS_TELEPHONE_DEFAUT } from "@/features/referentiels/telephone";
import { ErreurApi } from "@/lib/api";
import { cn } from "@/lib/utils";

import { creerTiers, modifierTiers, televerserContratTiers } from "../adaptateur";
import { CLES_TIERS } from "../cles";
import { ROLES_TIERS, TYPES_TIERS, type Tiers } from "../types";
import {
  LONGUEUR_MAX_ADRESSE,
  LONGUEUR_MAX_NIF,
  LONGUEUR_MAX_RAISON_SOCIALE,
  LONGUEUR_MAX_RCCM,
  saisieDepuisTiers,
  saisieTiersVide,
  schemaTiers,
  versDemandeTiers,
  type SaisieTiers,
  type ValeursTiers,
} from "../validations";

const FORM_TIERS_ID = "formulaire-tiers";

function Requis() {
  return (
    <span className="text-erreur" aria-hidden="true">
      *
    </span>
  );
}

/**
 * Tiroir de création ou d'édition d'un tiers.
 *
 * Utilise `ChampTelephone` (E.164 + indicatifs), `ComboboxVille` (référentiel
 * du pays de l'entreprise) et la sélection multi-rôles.
 */
export function TiroirFormulaireTiers({
  tiers,
  pays,
  onFermer,
  onEnregistre,
}: {
  /** `null` pour une création, l'objet tiers pour une modification. */
  tiers: Tiers | null;
  pays: string;
  onFermer: () => void;
  onEnregistre?: (tiers: Tiers) => void;
}) {
  const t = useTranslations("tiers.formulaire");
  const tTypes = useTranslations("tiers.types");
  const tRoles = useTranslations("tiers.roles");
  const cache = useQueryClient();

  const paysEffectif = pays || PAYS_TELEPHONE_DEFAUT;
  const enModification = tiers !== null;
  const [erreurServeur, setErreurServeur] = useState<string | null>(null);
  const [fichiersContrat, setFichiersContrat] = useState<File[]>([]);

  const resolver = useMemo(
    () => zodResolver(schemaTiers(paysEffectif)),
    [paysEffectif],
  );

  const form = useForm<SaisieTiers, unknown, ValeursTiers>({
    resolver,
    defaultValues: tiers ? saisieDepuisTiers(tiers) : saisieTiersVide(),
  });

  const mutation = useMutation({
    mutationFn: async (valeurs: ValeursTiers) => {
      const demande = versDemandeTiers(valeurs);
      const sauvegarde = enModification
        ? await modifierTiers(tiers.id, demande)
        : await creerTiers(demande);
      if (fichiersContrat[0]) {
        return televerserContratTiers(sauvegarde.id, fichiersContrat[0]);
      }
      return sauvegarde;
    },
    onSuccess: (resultat) => {
      toast.success(
        enModification
          ? t("succesModification", { nom: resultat.raisonSociale })
          : t("succesCreation", { nom: resultat.raisonSociale }),
      );
      void cache.invalidateQueries({ queryKey: CLES_TIERS.tous });
      onEnregistre?.(resultat);
      onFermer();
    },
    onError: (cause) => {
      if (cause instanceof ErreurApi) {
        const champsServeur: Record<string, keyof SaisieTiers> = {
          type_tiers: "typeTiers",
          raison_sociale: "raisonSociale",
          roles: "roles",
          telephone: "telephone",
          email: "email",
          rccm: "rccm",
          nif: "nif",
          adresse: "adresse",
          ville: "ville",
          note_evaluation: "noteEvaluation",
        };
        let auMoinsUnChamp = false;
        for (const [cleServeur, cleForm] of Object.entries(champsServeur)) {
          const msg = cause.details[cleServeur];
          if (msg) {
            const texteMsg = Array.isArray(msg) ? msg[0] : msg;
            if (texteMsg) {
              form.setError(cleForm, { message: texteMsg });
              auMoinsUnChamp = true;
            }
          }
        }
        if (auMoinsUnChamp) {
          setErreurServeur(null);
          return;
        }
        setErreurServeur(cause.message || t("erreur"));
        return;
      }
      setErreurServeur(t("erreur"));
    },
  });

  const enCours = mutation.isPending;

  return (
    <Form {...form} preRempli={enModification}>
      <TiroirFormulaire
        ouverte
        onFermer={onFermer}
        modifie={form.formState.isDirty}
        taille="lg"
        titre={
          enModification
            ? t("titreModification", { nom: tiers.raisonSociale })
            : t("titreCreation")
        }
        description={t("description")}
        formId={FORM_TIERS_ID}
        onSubmit={form.handleSubmit((valeurs) => {
          setErreurServeur(null);
          mutation.mutate(valeurs);
        })}
        enCours={enCours}
        libelleAnnuler={t("annuler")}
        libelleValider={enModification ? t("enregistrer") : t("creer")}
        libelleEnCours={t("enregistrement")}
      >
              {/* Type de tiers */}
              <FormField
                control={form.control}
                name="typeTiers"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      {t("typeTiers")} <Requis />
                    </FormLabel>
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={enCours}
                    >
                      <FormControl>
                        <SelectTrigger size="champ" largeur="pleine">
                          <SelectValue placeholder={t("typePlaceholder")} />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {TYPES_TIERS.map((typeOption) => (
                          <SelectItem key={typeOption} value={typeOption}>
                            {tTypes(typeOption)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Raison sociale / Nom complet */}
              <FormField
                control={form.control}
                name="raisonSociale"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      {t("raisonSociale")} <Requis />
                    </FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        maxLength={LONGUEUR_MAX_RAISON_SOCIALE}
                        placeholder={t("raisonSocialePlaceholder")}
                        disabled={enCours}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Multi-rôles */}
              <FormField
                control={form.control}
                name="roles"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      {t("roles")} <Requis />
                    </FormLabel>
                    <FormControl>
                      <ComboboxMultiple
                        options={ROLES_TIERS.map((role) => ({
                          valeur: role,
                          libelle: tRoles(role),
                        }))}
                        valeurs={field.value ?? []}
                        onChange={field.onChange}
                        onBlur={field.onBlur}
                        placeholder={t("rolesPlaceholder")}
                        placeholderRecherche={t("rolesRecherche")}
                        disabled={enCours}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Téléphone & Email */}
              <div className="grid items-start gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="telephone"
                  render={({ field, fieldState }) => (
                    <FormItem>
                      <FormLabel>
                        {t("telephone")} <Requis />
                      </FormLabel>
                      <FormControl>
                        <ChampTelephone
                          paysDefaut={paysEffectif}
                          international
                          required
                          valeur={field.value}
                          onChange={field.onChange}
                          erreur={fieldState.error?.message}
                          disabled={enCours}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("email")}</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          type="email"
                          inputMode="email"
                          autoCapitalize="none"
                          spellCheck={false}
                          placeholder={t("emailPlaceholder")}
                          disabled={enCours}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              {/* Ville & Adresse */}
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="ville"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("ville")}</FormLabel>
                      <FormControl>
                        <ComboboxVille
                          pays={pays}
                          valeur={field.value}
                          onChange={field.onChange}
                          onBlur={field.onBlur}
                          disabled={enCours}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="adresse"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("adresse")}</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          maxLength={LONGUEUR_MAX_ADRESSE}
                          placeholder={t("adressePlaceholder")}
                          disabled={enCours}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              {/* RCCM & NIF */}
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="rccm"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("rccm")}</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          maxLength={LONGUEUR_MAX_RCCM}
                          placeholder={t("rccmPlaceholder")}
                          disabled={enCours}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="nif"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("nif")}</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          maxLength={LONGUEUR_MAX_NIF}
                          placeholder={t("nifPlaceholder")}
                          disabled={enCours}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              {/* Note d'évaluation & Statut */}
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="noteEvaluation"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("noteEvaluation")}</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          type="number"
                          inputMode="decimal"
                          min={0}
                          max={5}
                          step={0.1}
                          placeholder={t("notePlaceholder")}
                          disabled={enCours}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {enModification && (
                  <FormField
                    control={form.control}
                    name="estActif"
                    render={({ field }) => (
                      <FormItem className="flex flex-col justify-end">
                        <label className={cn(classesChamp(), "flex cursor-pointer items-center gap-2 rounded-md border border-input bg-card px-3 text-sm font-medium text-neutral-800")}>
                          <Checkbox
                            checked={field.value}
                            disabled={enCours}
                            onCheckedChange={(v) => field.onChange(v === true)}
                          />
                          <span>{t("estActif")}</span>
                        </label>
                      </FormItem>
                    )}
                  />
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-neutral-800">
                  {t("contratLabel")}
                </label>
                <ZoneDepotFichiers
                  fichiers={fichiersContrat}
                  onChange={setFichiersContrat}
                  multiple={false}
                  accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                  consigne={t("contratAide")}
                  disabled={enCours}
                />
                {fichiersContrat.length === 0 && tiers?.contratNom && (
                  <p className="m-0 text-xs text-neutral-600">
                    {t("contratActuel", { nom: tiers.contratNom })}
                  </p>
                )}
              </div>

              {erreurServeur && (
                <Alert variant="erreur">
                  <AlertCircle aria-hidden="true" />
                  <AlertDescription>{erreurServeur}</AlertDescription>
                </Alert>
              )}
      </TiroirFormulaire>
    </Form>
  );
}
