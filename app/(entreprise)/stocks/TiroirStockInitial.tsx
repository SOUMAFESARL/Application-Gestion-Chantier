"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";

import { TiroirFormulaire } from "@/components/ui";
import { Combobox } from "@/components/ui/combobox";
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
import { Textarea } from "@/components/ui/textarea";
import { enregistrerStockInitial } from "@/features/stocks/adaptateur";
import {
  lireQuantite,
  schemaStockInitial,
  type FormulaireStockInitial,
} from "@/features/stocks/validations";

import { Requis } from "./composants";
import { useEcriture, useStock } from "./contexte";

const FORM_ID = "form-stock-initial";

export function TiroirStockInitial({
  ouverte,
  onFermer,
}: {
  ouverte: boolean;
  onFermer: () => void;
}) {
  const t = useTranslations("stocks.stockInitial");
  const { donnees, projets, gestesDe, voirMontants } = useStock();
  const ecrire = useEcriture();

  const projetsPermis = projets.filter((p) => gestesDe(p.id).saisirStockInitial);
  const articles = donnees.articles.filter((a) => a.actif);

  const form = useForm<FormulaireStockInitial>({
    resolver: zodResolver(schemaStockInitial),
    defaultValues: {
      projetId: projetsPermis.length === 1 ? projetsPermis[0].id : "",
      articleId: "",
      quantite: "",
      coutUnitaireFcfa: "",
      motif: "",
    },
  });

  const enCours = form.formState.isSubmitting;

  async function soumettre(v: FormulaireStockInitial) {
    const cu = Number((v.coutUnitaireFcfa || "").replace(/\s+/g, ""));
    const fait = await ecrire(
      () =>
        enregistrerStockInitial({
          projetId: v.projetId,
          articleId: v.articleId,
          quantite: lireQuantite(v.quantite) ?? 0,
          coutUnitaireCentimes:
            voirMontants && v.coutUnitaireFcfa.trim() !== "" && !Number.isNaN(cu) && cu >= 0
              ? Math.round(cu * 100)
              : undefined,
          motif: v.motif,
        }),
      t("succes"),
    );
    if (fait !== null) onFermer();
  }

  return (
    <Form {...form}>
      <TiroirFormulaire
        ouverte={ouverte}
        onFermer={onFermer}
        modifie={form.formState.isDirty}
        confirmationAbandon={{
          titre: t("abandonTitre"),
          message: t("abandonMessage"),
          continuer: t("continuerEdition"),
          quitter: t("quitterSansEnregistrer"),
        }}
        taille="md"
        titre={t("titre")}
        description={t("sousTitre")}
        formId={FORM_ID}
        onSubmit={form.handleSubmit(soumettre)}
        enCours={enCours}
        libelleAnnuler={t("annuler")}
        libelleValider={t("enregistrer")}
      >
        <FormField
          control={form.control}
          name="projetId"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                {t("chantier")} <Requis />
              </FormLabel>
              <Select value={field.value} onValueChange={field.onChange} disabled={enCours}>
                <FormControl>
                  <SelectTrigger size="champ" className="w-full">
                    <SelectValue placeholder={t("choisir")} />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {projetsPermis.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.nom}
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
          name="articleId"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                {t("article")} <Requis />
              </FormLabel>
              <FormControl>
                <Combobox
                  options={articles.map((a) => ({
                    valeur: a.id,
                    libelle: `${a.code} - ${a.designation}`,
                  }))}
                  valeur={field.value}
                  onChange={field.onChange}
                  placeholder={t("articlePlaceholder")}
                  placeholderRecherche={t("articleRecherche")}
                  aucunResultat={t("aucunArticle")}
                  disabled={enCours}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="grid gap-3 sm:grid-cols-2">
          <FormField
            control={form.control}
            name="quantite"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  {t("quantite")} <Requis />
                </FormLabel>
                <FormControl>
                  <Input {...field} inputMode="decimal" disabled={enCours} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          {voirMontants && (
            <FormField
              control={form.control}
              name="coutUnitaireFcfa"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("coutUnitaire")}</FormLabel>
                  <FormControl>
                    <Input {...field} type="number" min={0} disabled={enCours} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          )}
        </div>

        <FormField
          control={form.control}
          name="motif"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                {t("motif")} <Requis />
              </FormLabel>
              <FormControl>
                <Textarea
                  {...field}
                  rows={3}
                  placeholder={t("motifPlaceholder")}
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
