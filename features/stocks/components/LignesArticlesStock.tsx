"use client";

import { Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useFieldArray, useFormContext, useWatch } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import {
  FormControl,
  FormField,
  FormItem,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  centimesEnFcfaSaisie,
  type ArticleCatalogue,
  type PrixSuggereArticle,
} from "@/features/stocks";
import { formaterMontant, formaterQuantite } from "@/lib/format";

export function Requis() {
  return (
    <span className="text-erreur" aria-hidden="true">
      *
    </span>
  );
}

interface LigneFormulaire {
  articleId: string;
  quantite: string;
  prixUnitaireFcfa?: string;
}

/**
 * Tableau dynamique des articles d'une demande d'approvisionnement ou d'un bon
 * de commande, partagé entre le module Stocks et la création en 1 clic depuis
 * Planning / Découpage.
 */
export function LignesArticlesStock({
  articles,
  plafonds,
  avecPrix = false,
  prixSuggeres,
  desactive = false,
}: {
  articles: ArticleCatalogue[];
  plafonds?: Map<string, number>;
  avecPrix?: boolean;
  prixSuggeres?: Map<string, PrixSuggereArticle>;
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
            groupe: m.categorie || undefined,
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
                          if (avecPrix) {
                            const sugg = prixSuggeres?.get(val);
                            setValue(
                              `lignes.${index}.prixUnitaireFcfa`,
                              sugg ? centimesEnFcfaSaisie(sugg.centimes) : "",
                            );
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
                    {t(
                      prixSuggere.source === "fournisseur"
                        ? "prixSuggereFournisseur"
                        : "prixSuggereCatalogue",
                      { montant: formaterMontant(prixSuggere.centimes) },
                    )}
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
        onClick={() =>
          append({
            articleId: "",
            quantite: "",
            ...(avecPrix ? { prixUnitaireFcfa: "" } : {}),
          })
        }
      >
        <Plus aria-hidden="true" />
        <span>{t("ajouterLigne")}</span>
      </Button>
    </fieldset>
  );
}
