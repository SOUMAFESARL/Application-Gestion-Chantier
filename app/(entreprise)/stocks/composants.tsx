"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { useFieldArray, useForm, useFormContext, useWatch } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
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
import type { ArticleCatalogue } from "@/features/stocks";
import {
  lireQuantite,
  schemaMotif,
  schemaSeuil,
  type FormulaireMotif,
  type FormulaireSeuil,
} from "@/features/stocks/validations";
import { formaterMontant, formaterQuantite } from "@/lib/format";

export const SEP = " \u00b7 ";
export const FLECHE = " \u2192 ";
export const TIROIR_ENTETE = "border-b border-neutral-200 px-6 py-5 pr-14";
export const TIROIR_CORPS = "flex flex-1 flex-col gap-4 overflow-y-auto px-6 py-5";
export const TIROIR_PIED = "border-t border-neutral-200 px-6 py-4";

export function Requis() {
  return (
    <span className="text-erreur" aria-hidden="true">
      *
    </span>
  );
}

export function useLibellesArticle() {
  const t = useTranslations("stocks");
  return useMemo(
    () => ({
      categorie: (valeur: string) =>
        t.has(`categories.${valeur}`) ? t(`categories.${valeur}`) : valeur,
      unite: (valeur: string) =>
        t.has(`unites.${valeur}`) ? t(`unites.${valeur}`) : valeur,
    }),
    [t],
  );
}

interface LigneFormulaire {
  articleId: string;
  quantite: string;
  prixUnitaireFcfa?: string;
}

export function LignesArticles({
  articles,
  plafonds,
  avecPrix = false,
  prixSuggeres,
  desactive = false,
}: {
  articles: ArticleCatalogue[];
  plafonds?: Map<string, number>;
  avecPrix?: boolean;
  prixSuggeres?: Map<string, number>;
  desactive?: boolean;
}) {
  const t = useTranslations("stocks.lignes");
  const { control, setValue } = useFormContext<{ lignes: LigneFormulaire[] }>();
  const { fields, append, remove } = useFieldArray({ control, name: "lignes" });
  const lignes = useWatch({ control, name: "lignes" }) ?? [];
  const choisis = new Set(lignes.map((l) => l.articleId));

  return (
    <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
      <legend className="mb-1 text-sm font-medium text-neutral-900">
        {t("titre")} <Requis />
      </legend>
      {fields.map((champ, index) => {
        const articleCourant = articles.find((m) => m.id === lignes[index]?.articleId);
        const plafond = articleCourant ? plafonds?.get(articleCourant.id) : undefined;
        const prixSuggere = articleCourant
          ? prixSuggeres?.get(articleCourant.id)
          : undefined;
        const options = articles
          .filter((m) => m.id === lignes[index]?.articleId || !choisis.has(m.id))
          .map((m) => ({
            valeur: m.id,
            libelle: `${m.code} - ${m.designation}`,
            groupe: m.categorie,
          }));
        return (
          <div
            key={champ.id}
            className="flex flex-col gap-2 rounded-cadre border border-neutral-200 bg-neutral-50/70 p-3"
          >
            <div className="flex flex-wrap items-start gap-2">
              <FormField
                control={control}
                name={`lignes.${index}.articleId`}
                render={({ field }) => (
                  <FormItem className="min-w-0 flex-1 basis-52">
                    <FormControl>
                      <Combobox
                        options={options}
                        valeur={field.value}
                        onChange={(val) => {
                          field.onChange(val);
                          if (avecPrix && prixSuggeres?.has(val)) {
                            const sugg = prixSuggeres.get(val);
                            if (sugg !== undefined) {
                              setValue(
                                `lignes.${index}.prixUnitaireFcfa`,
                                String(Math.round(sugg / 100)),
                              );
                            }
                          }
                        }}
                        placeholder={t("articlePlaceholder")}
                        placeholderRecherche={t("articleRecherche")}
                        aucunResultat={t("aucunArticle")}
                        disabled={desactive}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={control}
                name={`lignes.${index}.quantite`}
                render={({ field }) => (
                  <FormItem className="w-28 shrink-0">
                    <FormControl>
                      <Input
                        {...field}
                        inputMode="decimal"
                        placeholder={t("quantitePlaceholder")}
                        aria-label={t("quantiteAria")}
                        disabled={desactive}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {avecPrix && (
                <FormField
                  control={control}
                  name={`lignes.${index}.prixUnitaireFcfa`}
                  render={({ field }) => (
                    <FormItem className="w-32 shrink-0">
                      <FormControl>
                        <Input
                          {...field}
                          type="number"
                          min={0}
                          placeholder={t("prixPlaceholder")}
                          aria-label={t("prixAria")}
                          disabled={desactive}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}
              {fields.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => remove(index)}
                  disabled={desactive}
                  aria-label={t("retirerLigne")}
                >
                  <Trash2 className="text-erreur" />
                </Button>
              )}
            </div>
            {(articleCourant || plafond !== undefined || prixSuggere !== undefined) && (
              <p className="m-0 flex flex-wrap gap-3 text-xs text-neutral-500 tabular-nums">
                {articleCourant && (
                  <span>{t("unite", { unite: articleCourant.unite })}</span>
                )}
                {plafond !== undefined && (
                  <span>{t("resteACommander", { n: formaterQuantite(plafond) })}</span>
                )}
                {avecPrix && prixSuggere !== undefined && (
                  <span>
                    {t("prixSuggere", { montant: formaterMontant(prixSuggere) })}
                  </span>
                )}
              </p>
            )}
          </div>
        );
      })}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="self-start"
        disabled={desactive || choisis.size >= articles.length}
        onClick={() => append({ articleId: "", quantite: "", ...(avecPrix ? { prixUnitaireFcfa: "" } : {}) })}
      >
        <Plus aria-hidden="true" />
        <span>{t("ajouterLigne")}</span>
      </Button>
    </fieldset>
  );
}

export function ModaleMotif({
  ouverte,
  titre,
  description,
  labelBouton,
  ton = "defaut",
  onFermer,
  onValider,
}: {
  ouverte: boolean;
  titre: string;
  description?: string;
  labelBouton: string;
  ton?: "defaut" | "destructeur";
  onFermer: () => void;
  onValider: (motif: string) => Promise<void> | void;
}) {
  const t = useTranslations("stocks.motif");
  const [enCours, setEnCours] = useState(false);

  const form = useForm<FormulaireMotif>({
    resolver: zodResolver(schemaMotif),
    defaultValues: { motif: "" },
  });

  async function soumettre(v: FormulaireMotif) {
    setEnCours(true);
    try {
      await onValider(v.motif.trim());
      form.reset();
      onFermer();
    } finally {
      setEnCours(false);
    }
  }

  return (
    <Dialog
      open={ouverte}
      onOpenChange={(o) => {
        if (!o && !enCours) {
          form.reset();
          onFermer();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{titre}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(soumettre)} className="flex flex-col gap-4">
            <FormField
              control={form.control}
              name="motif"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    {t("libelle")} <Requis />
                  </FormLabel>
                  <FormControl>
                    <Textarea {...field} rows={3} placeholder={t("placeholder")} disabled={enCours} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onFermer} disabled={enCours}>
                {t("annuler")}
              </Button>
              <Button
                type="submit"
                variant={ton === "destructeur" ? "destructive" : "default"}
                disabled={enCours}
              >
                {enCours && <LoaderCircle className="animate-spin" />}
                <span>{labelBouton}</span>
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export function ModaleSeuil({
  ouverte,
  designation,
  unite,
  seuilActuel,
  onFermer,
  onValider,
}: {
  ouverte: boolean;
  designation: string;
  unite: string;
  seuilActuel: number;
  onFermer: () => void;
  onValider: (seuil: number) => Promise<void> | void;
}) {
  const t = useTranslations("stocks.seuil");
  const [enCours, setEnCours] = useState(false);

  const form = useForm<FormulaireSeuil>({
    resolver: zodResolver(schemaSeuil),
    values: { seuil: String(seuilActuel) },
  });

  async function soumettre(v: FormulaireSeuil) {
    const val = lireQuantite(v.seuil);
    if (val === null) return;
    setEnCours(true);
    try {
      await onValider(val);
      onFermer();
    } finally {
      setEnCours(false);
    }
  }

  return (
    <Sheet open={ouverte} onOpenChange={(o) => !o && !enCours && onFermer()}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-lg">
        <SheetHeader className={TIROIR_ENTETE}>
          <SheetTitle>{t("titre", { nom: designation })}</SheetTitle>
          <SheetDescription>{t("description", { unite })}</SheetDescription>
        </SheetHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(soumettre)} className="flex min-h-0 flex-1 flex-col">
            <div className={TIROIR_CORPS}>
              <FormField
                control={form.control}
                name="seuil"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      {t("libelle")} <Requis />
                    </FormLabel>
                    <FormControl>
                      <Input {...field} inputMode="decimal" disabled={enCours} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <SheetFooter className={TIROIR_PIED}>
              <div className="flex w-full items-center justify-end gap-2">
                <Button type="button" variant="ghost" onClick={onFermer} disabled={enCours}>
                  {t("annuler")}
                </Button>
                <Button type="submit" disabled={enCours}>
                  {enCours && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
                  <span>{t("enregistrer")}</span>
                </Button>
              </div>
            </SheetFooter>
          </form>
        </Form>
      </SheetContent>
    </Sheet>
  );
}
