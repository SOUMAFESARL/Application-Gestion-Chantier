"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { ChampMontant, TiroirFormulaire } from "@/components/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
import { SelecteurDate } from "@/components/ui/SelecteurDate";
import { Textarea } from "@/components/ui/textarea";
import {
  CLES_EQUIPEMENTS,
  schemaEquipement,
  STATUTS_EQUIPEMENT_PARC,
  TYPES_DETENTION_EQUIPEMENT,
  TYPES_EQUIPEMENT_PARC,
  valeursEquipementInitiales,
  type EquipementParc,
  type ValeursEquipement,
} from "@/features/equipements";
import { creerEquipement, modifierEquipement } from "@/features/equipements/adaptateur";
import { ComboboxReferentiel } from "@/features/projets/components/ComboboxReferentiel";
import { REFERENTIEL_CATEGORIES_ENGINS } from "@/features/projets/referentiels";
import { ComboboxTiers } from "@/features/tiers/components/ComboboxTiers";
import { ErreurApi } from "@/lib/api";

const FORM_EQUIPEMENT = "form-equipement-parc";

export function TiroirEquipement({
  equipement,
  paysDefaut,
  voirMontants,
  onFermer,
}: {
  equipement: EquipementParc | null;
  paysDefaut: string;
  voirMontants: boolean;
  onFermer: () => void;
}) {
  const t = useTranslations("equipements.formulaire");
  const tTypes = useTranslations("equipements.typesEquipement");
  const tStatuts = useTranslations("equipements.statuts");
  const tDetention = useTranslations("equipements.detention");
  const cache = useQueryClient();

  const [erreur, setErreur] = useState<string | null>(null);

  const form = useForm<ValeursEquipement>({
    resolver: zodResolver(schemaEquipement),
    defaultValues: valeursEquipementInitiales(equipement),
  });

  const detention = useWatch({ control: form.control, name: "typeDetention" });
  const typeEquipement = useWatch({ control: form.control, name: "typeEquipement" });

  const mutation = useMutation({
    mutationFn: async (valeurs: ValeursEquipement) => {
      const tarifNombre = Number(valeurs.tarifJournalierFcfa.replace(/\s+/g, ""));
      const payload = {
        code: valeurs.code,
        typeEquipement: valeurs.typeEquipement,
        designation: valeurs.designation,
        categorie: valeurs.categorie,
        immatriculationSerie: valeurs.immatriculationSerie,
        typeDetention: valeurs.typeDetention,
        loueurId: valeurs.typeDetention === "LOCATION" ? valeurs.loueurId || null : null,
        tarifJournalierCentimes:
          voirMontants && valeurs.tarifJournalierFcfa.trim() !== "" && !Number.isNaN(tarifNombre)
            ? Math.round(tarifNombre * 100)
            : undefined,
        statut: valeurs.statut,
        dateProchaineRevision: valeurs.dateProchaineRevision || null,
        observation: valeurs.observation,
        estActif: valeurs.estActif,
      };
      return equipement
        ? modifierEquipement(equipement.id, payload)
        : creerEquipement(payload);
    },
    onSuccess: () => {
      toast.success(equipement ? t("succesModification") : t("succesCreation"));
      void cache.invalidateQueries({ queryKey: CLES_EQUIPEMENTS.tous });
      onFermer();
    },
    onError: (cause) =>
      setErreur(cause instanceof ErreurApi && cause.message ? cause.message : t("erreur")),
  });

  return (
    <Form {...form} preRempli={equipement !== null}>
      <TiroirFormulaire
        ouverte
        onFermer={onFermer}
        modifie={form.formState.isDirty}
        confirmationAbandon={{
          titre: t("abandonTitre"),
          message: t("abandonMessage"),
          continuer: t("continuerEdition"),
          quitter: t("quitterSansEnregistrer"),
        }}
        taille="md"
        titre={equipement ? t("titreModification") : t("titreCreation")}
        formId={FORM_EQUIPEMENT}
        onSubmit={form.handleSubmit((v) => {
          setErreur(null);
          mutation.mutate(v);
        })}
        enCours={mutation.isPending}
        libelleAnnuler={t("annuler")}
        libelleValider={t("enregistrer")}
      >
        {erreur && (
          <Alert variant="erreur">
            <AlertCircle aria-hidden="true" />
            <AlertDescription>{erreur}</AlertDescription>
          </Alert>
        )}

        <FormField
          control={form.control}
          name="typeEquipement"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t("typeEquipement")}</FormLabel>
              <Select
                value={field.value}
                onValueChange={field.onChange}
                disabled={mutation.isPending}
              >
                <FormControl>
                  <SelectTrigger size="champ" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {TYPES_EQUIPEMENT_PARC.map((tp) => (
                    <SelectItem key={tp} value={tp}>
                      {tTypes(tp)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="grid gap-3 sm:grid-cols-2">
          <FormField
            control={form.control}
            name="code"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t("code")}</FormLabel>
                <FormControl>
                  <Input {...field} maxLength={50} disabled={mutation.isPending} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="categorie"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t("categorie")}</FormLabel>
                <FormControl>
                  <ComboboxReferentiel
                    categorie={REFERENTIEL_CATEGORIES_ENGINS}
                    valeurPar="libelle"
                    valeur={field.value}
                    onChange={field.onChange}
                    placeholder={
                      typeEquipement === "MATERIEL"
                        ? t("categoriePlaceholderMateriel")
                        : t("categoriePlaceholderEngin")
                    }
                    optionVideLibelle={t("aucuneCategorie")}
                    longueurMax={100}
                    disabled={mutation.isPending}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <FormField
          control={form.control}
          name="designation"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t("designation")}</FormLabel>
              <FormControl>
                <Input {...field} maxLength={200} disabled={mutation.isPending} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="grid gap-3 sm:grid-cols-2">
          <FormField
            control={form.control}
            name="typeDetention"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t("detention")}</FormLabel>
                <Select
                  value={field.value}
                  onValueChange={field.onChange}
                  disabled={mutation.isPending}
                >
                  <FormControl>
                    <SelectTrigger size="champ" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {TYPES_DETENTION_EQUIPEMENT.map((d) => (
                      <SelectItem key={d} value={d}>
                        {tDetention(d)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="statut"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t("statut")}</FormLabel>
                <Select
                  value={field.value}
                  onValueChange={field.onChange}
                  disabled={mutation.isPending}
                >
                  <FormControl>
                    <SelectTrigger size="champ" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {STATUTS_EQUIPEMENT_PARC.map((s) => (
                      <SelectItem key={s} value={s}>
                        {tStatuts(s)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        {detention === "LOCATION" && (
          <FormField
            control={form.control}
            name="loueurId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t("loueur")}</FormLabel>
                <FormControl>
                  <ComboboxTiers
                    mode="id"
                    role="PRESTATAIRE"
                    valeur={field.value}
                    onChange={field.onChange}
                    paysDefaut={paysDefaut}
                    disabled={mutation.isPending}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <FormField
            control={form.control}
            name="immatriculationSerie"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  {typeEquipement === "MATERIEL"
                    ? t("immatriculationOptionnelle")
                    : t("immatriculation")}
                </FormLabel>
                <FormControl>
                  <Input {...field} maxLength={100} disabled={mutation.isPending} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="dateProchaineRevision"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t("prochaineRevision")}</FormLabel>
                <FormControl>
                  <SelecteurDate
                    valeur={field.value ?? ""}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    placeholder={t("choisirDate")}
                    disabled={mutation.isPending}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        {voirMontants && (
          <FormField
            control={form.control}
            name="tarifJournalierFcfa"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t("tarifJour")}</FormLabel>
                <FormControl>
                  <ChampMontant
                    valeur={field.value}
                    onChange={(_n, brut) => field.onChange(brut)}
                    onBlur={field.onBlur}
                    name={field.name}
                    largeur="demi"
                    disabled={mutation.isPending}
                    unite="FCFA"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        )}

        <FormField
          control={form.control}
          name="observation"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t("observation")}</FormLabel>
              <FormControl>
                <Textarea {...field} rows={3} disabled={mutation.isPending} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </TiroirFormulaire>
    </Form>
  );
}
