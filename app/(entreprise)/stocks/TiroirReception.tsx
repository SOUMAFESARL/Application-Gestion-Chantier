"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCheck, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";

import { Badge, TiroirFormulaire } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ZoneDepotFichiers } from "@/components/ui/zone-depot-fichiers";
import { compresserPhoto } from "@/features/chantier/photos";
import {
  PHOTOS_MAX,
  resteALivrerCommande,
  type BonCommande,
} from "@/features/stocks";
import { enregistrerReception } from "@/features/stocks/adaptateur";
import {
  lireQuantite,
  LONGUEUR_MAX_OBSERVATION,
  refusJustificatif,
  refusPhoto,
  schemaReception,
  type FormulaireReception,
} from "@/features/stocks/validations";
import { formaterQuantite } from "@/lib/format";

import { useEcriture, useStock } from "./contexte";

const FORM_ID = "form-reception";

export function TiroirReception({
  commande,
  onFermer,
}: {
  commande: BonCommande;
  onFermer: () => void;
}) {
  const t = useTranslations("stocks.reception");
  const tUi = useTranslations("uiGenerique");
  const { donnees, article, libelleArticle } = useStock();
  const ecrire = useEcriture();
  const [photos, setPhotos] = useState<File[]>([]);
  const [justificatif, setJustificatif] = useState<File[]>([]);
  const [regleMasquee, setRegleMasquee] = useState(false);

  const restesMap = resteALivrerCommande(commande, donnees.receptions);
  const reste = [...restesMap.entries()]
    .map(([articleId, quantite]) => ({ articleId, quantite }))
    .filter((l) => l.quantite > 0);

  const form = useForm<FormulaireReception>({
    resolver: zodResolver(schemaReception),
    mode: "onTouched",
    defaultValues: {
      observation: "",
      lignes: reste.map((l) => ({
        articleId: l.articleId,
        attendue: l.quantite,
        quantiteRecue: String(l.quantite),
        conforme: true,
        motif: "",
      })),
    },
  });

  const { fields } = useFieldArray({ control: form.control, name: "lignes" });
  const lignes = useWatch({ control: form.control, name: "lignes" }) ?? [];
  const enCours = form.formState.isSubmitting;
  const equipement = reste.some((l) => article(l.articleId)?.categorie === "EQUIPEMENT");

  function toutRecuConforme() {
    lignes.forEach((lig, index) => {
      form.setValue(`lignes.${index}.quantiteRecue`, String(lig.attendue), {
        shouldDirty: true,
        shouldValidate: true,
      });
      form.setValue(`lignes.${index}.conforme`, true, {
        shouldDirty: true,
        shouldValidate: true,
      });
      form.setValue(`lignes.${index}.motif`, "", {
        shouldDirty: true,
        shouldValidate: true,
      });
    });
  }

  async function soumettre(valeurs: FormulaireReception) {
    const apercus = await Promise.all(
      photos.map(async (photo) => ({
        nom: photo.name,
        url: await compresserPhoto(photo).catch(() => ""),
      })),
    );
    const estToutConforme = valeurs.lignes.every((l) => {
      const q = lireQuantite(l.quantiteRecue) ?? 0;
      return l.conforme && q === l.attendue;
    });
    const fait = await ecrire(
      () =>
        enregistrerReception({
          bonCommandeId: commande.id,
          toutConforme: estToutConforme,
          observation: valeurs.observation.trim(),
          photos: apercus,
          justificatif: justificatif[0] ?? null,
          lignes: valeurs.lignes.map((l) => ({
            articleId: l.articleId,
            quantiteRecue: lireQuantite(l.quantiteRecue) ?? 0,
            conforme: l.conforme,
            motif: l.motif.trim(),
          })),
        }),
      justificatif.length > 0 ? t("succesAvecBl") : t("succesSansBl"),
    );
    if (fait !== null) onFermer();
  }

  return (
    <Form {...form} preRempli>
      <TiroirFormulaire
        ouverte
        onFermer={onFermer}
        modifie={form.formState.isDirty || photos.length > 0 || justificatif.length > 0}
        confirmationAbandon={{
          titre: t("abandonTitre"),
          message: t("abandonMessage"),
          continuer: t("continuerEdition"),
          quitter: t("quitterSansEnregistrer"),
        }}
        taille="md"
        titre={
          <>
            {t("titre")} <Badge variante="primaire">{commande.reference}</Badge>
          </>
        }
        description={t("sousTitre", {
          fournisseur: commande.fournisseurNom || "-",
          chantier: commande.projetNom,
        })}
        formId={FORM_ID}
        onSubmit={form.handleSubmit(soumettre)}
        enCours={enCours}
        libelleAnnuler={t("annuler")}
        libelleValider={t("soumettre")}
      >
        {!regleMasquee && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-information-fond px-3 py-2 text-xs text-neutral-700">
            <span className="min-w-0 flex-1">
              {equipement ? t("regleEquipement") : t("regleMateriau")}
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={enCours}
                onClick={toutRecuConforme}
              >
                <CheckCheck aria-hidden="true" />
                <span>{t("toutRecuConforme")}</span>
              </Button>
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label={tUi("fermer")}
                onClick={() => setRegleMasquee(true)}
                className="text-neutral-600 hover:bg-black/5 hover:text-neutral-900"
              >
                <X className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}

        <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
          <legend className="mb-1 text-sm font-medium text-neutral-900">
            {t("lignes")}
          </legend>
          {fields.map((champ, index) => {
            const ligne = lignes[index];
            const qteSaisie = lireQuantite(ligne?.quantiteRecue ?? "") ?? 0;
            const estSurplus = ligne ? qteSaisie > ligne.attendue : false;
            const motifRequis = !ligne?.conforme || estSurplus;
            return (
              <div
                key={champ.id}
                className="flex flex-col gap-2 rounded-cadre border border-neutral-200 bg-neutral-50 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-neutral-900">
                    {libelleArticle(champ.articleId)}
                  </span>
                  <span className="text-xs text-neutral-500 tabular-nums">
                    {t("attendu", { n: formaterQuantite(champ.attendue) })}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <FormField
                    control={form.control}
                    name={`lignes.${index}.quantiteRecue`}
                    render={({ field }) => (
                      <FormItem className="w-36">
                        <FormLabel className="text-xs">{t("recue")}</FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            inputMode="decimal"
                            disabled={enCours}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name={`lignes.${index}.conforme`}
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-center gap-2 space-y-0 pt-5">
                        <FormControl>
                          <Checkbox
                            checked={field.value}
                            onCheckedChange={(c) => field.onChange(c === true)}
                            disabled={enCours}
                          />
                        </FormControl>
                        <FormLabel className="cursor-pointer font-normal">
                          {t("conforme")}
                        </FormLabel>
                      </FormItem>
                    )}
                  />
                </div>
                {motifRequis && (
                  <FormField
                    control={form.control}
                    name={`lignes.${index}.motif`}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs">
                          {estSurplus ? t("motifSurplus") : t("motifNonConforme")}
                        </FormLabel>
                        <FormControl>
                          <Textarea {...field} rows={2} disabled={enCours} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}
              </div>
            );
          })}
          {form.formState.errors.lignes?.message && (
            <p className="m-0 text-sm text-erreur">{form.formState.errors.lignes.message}</p>
          )}
        </fieldset>

        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-neutral-900">
            {t("photos", { max: PHOTOS_MAX })}
          </span>
          <ZoneDepotFichiers
            fichiers={photos}
            onChange={setPhotos}
            multiple
            maximum={PHOTOS_MAX}
            refuser={refusPhoto}
            consigne={t("consignePhotos", { max: PHOTOS_MAX })}
            accept="image/*"
            capture="environment"
            disabled={enCours}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-neutral-900">{t("justificatif")}</span>
          <p className="m-0 text-xs text-neutral-500">{t("justificatifAide")}</p>
          <ZoneDepotFichiers
            fichiers={justificatif}
            onChange={setJustificatif}
            refuser={refusJustificatif}
            consigne={t("consigneJustificatif")}
            accept="image/*,application/pdf"
            capture="environment"
            disabled={enCours}
          />
        </div>

        <FormField
          control={form.control}
          name="observation"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t("observation")}</FormLabel>
              <FormControl>
                <Textarea
                  {...field}
                  rows={2}
                  maxLength={LONGUEUR_MAX_OBSERVATION}
                  disabled={enCours}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </TiroirFormulaire>
    </Form>
  );
}
