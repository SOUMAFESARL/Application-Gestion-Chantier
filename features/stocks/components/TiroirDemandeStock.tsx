"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Info } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { Badge, TiroirFormulaire } from "@/components/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Combobox } from "@/components/ui/combobox";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { SelecteurDate } from "@/components/ui/SelecteurDate";
import { Textarea } from "@/components/ui/textarea";
import type { Projet } from "@/features/projets/types";
import {
  CLE_STOCK,
  CLES_STOCKS,
  LONGUEUR_MAX_OBSERVATION,
  lireQuantite,
  schemaDemande,
  type ArticleCatalogue,
  type DemandeAppro,
  type DonneesPrerempliesDemande,
  type FormulaireDemande,
  type SaisieDemande,
} from "@/features/stocks";
import {
  emettreDemande,
  listerArticlesCatalogueStock,
  modifierDemande,
} from "@/features/stocks/adaptateur";
import { ErreurApi } from "@/lib/api";

import { LignesArticlesStock, Requis } from "./LignesArticlesStock";

const FORM_ID = "form-demande-stock";

function aujourdhui(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Tiroir de création ou d'édition d'une demande d'approvisionnement.
 *
 * Utilisable aussi bien dans le module Stocks (avec son contexte pré-chargé)
 * que directement depuis Planning ou Découpage en 1 clic sur une alerte de rupture.
 */
export function TiroirDemandeStock({
  ouverte,
  onFermer,
  projetsPermis,
  articlesFournis,
  demande = null,
  prerempli,
  onSuccesEnregistrement,
}: {
  ouverte: boolean;
  onFermer: () => void;
  projetsPermis: Projet[];
  articlesFournis?: ArticleCatalogue[];
  demande?: DemandeAppro | null;
  prerempli?: DonneesPrerempliesDemande;
  onSuccesEnregistrement?: (
    action: () => Promise<void>,
    messageSucces: string,
  ) => Promise<unknown | null>;
}) {
  const t = useTranslations("stocks.tiroirDemande");
  const tRupture = useTranslations("stocks.afaire.ruptures");
  const tErreur = useTranslations("stocks");
  const clientRequetes = useQueryClient();

  const requeteCatalogue = useQuery({
    queryKey: CLES_STOCKS.articlesCatalogue(),
    queryFn: ({ signal }) => listerArticlesCatalogueStock(signal),
    enabled: ouverte && articlesFournis === undefined,
  });

  const articleFallback = prerempli?.articleFallback;
  const articles = useMemo(() => {
    const base = (articlesFournis ?? requeteCatalogue.data ?? []).filter((m) => m.actif);
    if (articleFallback && !base.some((m) => m.id === articleFallback.id)) {
      return [articleFallback, ...base];
    }
    return base;
  }, [articlesFournis, requeteCatalogue.data, articleFallback]);

  const projetDefaut =
    demande?.projetId ??
    prerempli?.projetId ??
    (projetsPermis.length === 1 ? projetsPermis[0].id : "");

  const form = useForm<FormulaireDemande>({
    resolver: zodResolver(schemaDemande),
    mode: "onTouched",
    defaultValues: demande
      ? {
          projetId: demande.projetId,
          dateSouhaitee: demande.dateSouhaitee,
          observation: demande.observation,
          lignes: demande.lignes.map((l) => ({
            articleId: l.articleId,
            quantite: String(l.quantiteDemandee),
          })),
        }
      : {
          projetId: projetDefaut,
          dateSouhaitee: prerempli?.dateSouhaitee ?? "",
          observation: prerempli?.observation ?? "",
          lignes: [
            {
              articleId: prerempli?.articleId ?? "",
              quantite:
                prerempli?.quantite && prerempli.quantite > 0
                  ? String(prerempli.quantite)
                  : "",
            },
          ],
        },
  });

  const enCours = form.formState.isSubmitting;

  async function enregistrerParDefaut(
    operation: () => Promise<void>,
    messageSucces: string,
  ): Promise<boolean> {
    try {
      await operation();
      await clientRequetes.invalidateQueries({ queryKey: CLE_STOCK });
      toast.success(messageSucces);
      return true;
    } catch (erreur) {
      toast.error(
        erreur instanceof ErreurApi && erreur.message
          ? erreur.message
          : tErreur("erreurGenerique"),
      );
      return false;
    }
  }

  async function soumettre(valeurs: FormulaireDemande) {
    const saisie: SaisieDemande = {
      projetId: valeurs.projetId,
      dateSouhaitee: valeurs.dateSouhaitee,
      observation: valeurs.observation.trim(),
      lignes: valeurs.lignes.map((l) => ({
        articleId: l.articleId,
        quantite: lireQuantite(l.quantite) ?? 0,
      })),
    };
    const operation = demande
      ? () => modifierDemande(demande.id, saisie)
      : () => emettreDemande(saisie);
    const messageSucces = demande
      ? t("succesModification", { reference: demande.reference })
      : t("succes");

    if (onSuccesEnregistrement) {
      const fait = await onSuccesEnregistrement(operation, messageSucces);
      if (fait !== null) onFermer();
      return;
    }
    const ok = await enregistrerParDefaut(operation, messageSucces);
    if (ok) onFermer();
  }

  return (
    <Form {...form} preRempli={Boolean(demande || prerempli)}>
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
        titre={
          <>
            {demande ? t("titreModification") : t("titre")}
            {demande && <Badge variante="primaire">{demande.reference}</Badge>}
          </>
        }
        description={demande ? t("sousTitreModification") : t("sousTitre")}
        formId={FORM_ID}
        onSubmit={form.handleSubmit(soumettre)}
        enCours={enCours}
        libelleAnnuler={t("annuler")}
        libelleValider={demande ? t("enregistrer") : t("soumettre")}
      >
        {prerempli?.fournisseurSuggereNom && (
          <Alert variant="information">
            <Info className="size-4" aria-hidden="true" />
            <AlertDescription>
              {tRupture("fournisseurSuggere", { nom: prerempli.fournisseurSuggereNom })}
            </AlertDescription>
          </Alert>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <FormField
            control={form.control}
            name="projetId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  {t("chantier")} <Requis />
                </FormLabel>
                <FormControl>
                  <Combobox
                    options={projetsPermis.map((p) => ({ valeur: p.id, libelle: p.nom }))}
                    valeur={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    placeholder={t("choisir")}
                    disabled={enCours || demande !== null}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="dateSouhaitee"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  {t("dateSouhaitee")} <Requis />
                </FormLabel>
                <FormControl>
                  <SelecteurDate
                    valeur={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    auPlusTot={aujourdhui()}
                    placeholder={t("choisirDate")}
                    disabled={enCours}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <LignesArticlesStock articles={articles} desactive={enCours} />
        {form.formState.errors.lignes?.root?.message && (
          <p className="m-0 text-sm text-erreur">
            {form.formState.errors.lignes.root.message}
          </p>
        )}

        <FormField
          control={form.control}
          name="observation"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t("observation")}</FormLabel>
              <FormControl>
                <Textarea
                  {...field}
                  rows={3}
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
