"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";

import { Badge, TiroirFormulaire } from "@/components/ui";
import { Checkbox } from "@/components/ui/checkbox";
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
import { paysEntreprise } from "@/features/configuration/api";
import { PAYS_TELEPHONE_DEFAUT } from "@/features/referentiels/telephone";
import {
  centimesEnFcfaSaisie,
  construirePrixSuggeresArticles,
  estPrixSuggereInchange,
  resoudrePrixSuggereArticle,
  type DemandeAppro,
} from "@/features/stocks";
import { emettreCommande } from "@/features/stocks/adaptateur";
import {
  lireQuantite,
  LONGUEUR_MAX_OBSERVATION,
  schemaCommande,
  type FormulaireCommande,
} from "@/features/stocks/validations";
import { ComboboxTiers } from "@/features/tiers/components/ComboboxTiers";
import { formaterDate } from "@/lib/format";

import { LignesArticles, Requis } from "./composants";
import { useEcriture, useStock } from "./contexte";

const FORM_ID = "form-commande";

function aujourdhui(): string {
  return new Date().toISOString().slice(0, 10);
}

export function TiroirCommande({
  ouverte,
  onFermer,
  demande = null,
}: {
  ouverte: boolean;
  onFermer: () => void;
  demande?: DemandeAppro | null;
}) {
  const t = useTranslations("stocks.tiroirCommande");
  const { donnees, projets, gestesDe, libelleProjet, voirMontants } = useStock();
  const ecrire = useEcriture();

  const [pays, setPays] = useState("");

  useEffect(() => {
    let vivant = true;
    paysEntreprise().then((code) => {
      if (vivant) setPays(code);
    });
    return () => {
      vivant = false;
    };
  }, []);

  const projetsPermis = projets.filter((p) => gestesDe(p.id).emettreCommande);
  const projetDefaut =
    demande?.projetId ?? (projetsPermis.length === 1 ? projetsPermis[0].id : "");

  const lignesDA = (demande?.lignes ?? []).map((l) => ({
    articleId: l.articleId,
    reste: Math.max(0, l.quantiteDemandee - l.quantiteCommandee),
  }));
  const plafonds = new Map(lignesDA.map((l) => [l.articleId, l.reste]));

  const form = useForm<FormulaireCommande>({
    resolver: zodResolver(schemaCommande),
    mode: "onTouched",
    defaultValues: {
      projetId: projetDefaut,
      fournisseurId: "",
      dateLivraisonPrevue: demande?.dateSouhaitee ?? "",
      observation: "",
      transmettre: true,
      lignes:
        lignesDA.filter((l) => l.reste > 0).length > 0
          ? lignesDA
              .filter((l) => l.reste > 0)
              .map((l) => {
                const article = voirMontants
                  ? donnees.articles.find((a) => a.id === l.articleId)
                  : undefined;
                const sugg = voirMontants
                  ? resoudrePrixSuggereArticle(article, donnees.articlesFournisseurs)
                  : null;
                return {
                  articleId: l.articleId,
                  quantite: String(l.reste),
                  prixUnitaireFcfa: sugg ? centimesEnFcfaSaisie(sugg.centimes) : "",
                };
              })
          : [{ articleId: "", quantite: "", prixUnitaireFcfa: "" }],
    },
  });

  const fournisseurChoisi = useWatch({ control: form.control, name: "fournisseurId" });

  const prixSuggeres = useMemo(() => {
    if (!voirMontants) return new Map();
    return construirePrixSuggeresArticles(
      donnees.articles,
      donnees.articlesFournisseurs,
      fournisseurChoisi,
    );
  }, [donnees.articles, donnees.articlesFournisseurs, fournisseurChoisi, voirMontants]);

  function appliquerPrixFournisseur(nouveauFournisseurId: string) {
    if (!voirMontants) return;
    const nouveauxSuggeres = construirePrixSuggeresArticles(
      donnees.articles,
      donnees.articlesFournisseurs,
      nouveauFournisseurId,
    );
    const lignesCourantes = form.getValues("lignes");
    lignesCourantes.forEach((ligne, index) => {
      if (!ligne.articleId) return;
      const article = donnees.articles.find((a) => a.id === ligne.articleId);
      if (
        estPrixSuggereInchange(
          ligne.prixUnitaireFcfa ?? "",
          article,
          donnees.articlesFournisseurs,
        )
      ) {
        const sugg = nouveauxSuggeres.get(ligne.articleId);
        form.setValue(
          `lignes.${index}.prixUnitaireFcfa`,
          sugg ? centimesEnFcfaSaisie(sugg.centimes) : "",
        );
      }
    });
  }

  const articles = demande
    ? donnees.articles.filter((m) => lignesDA.some((l) => l.articleId === m.id && l.reste > 0))
    : donnees.articles.filter((m) => m.actif);
  const enCours = form.formState.isSubmitting;

  async function soumettre(valeurs: FormulaireCommande) {
    const saisie = {
      demandeId: demande?.id ?? null,
      projetId: valeurs.projetId,
      fournisseurId: valeurs.fournisseurId,
      dateLivraisonPrevue: valeurs.dateLivraisonPrevue || undefined,
      observation: valeurs.observation.trim(),
      transmettre: valeurs.transmettre,
      lignes: valeurs.lignes.map((l) => {
        const pu = Number(l.prixUnitaireFcfa.replace(/\s+/g, ""));
        return {
          articleId: l.articleId,
          quantite: lireQuantite(l.quantite) ?? 0,
          ...(voirMontants && l.prixUnitaireFcfa.trim() !== "" && !Number.isNaN(pu) && pu >= 0
            ? { prixUnitaireCentimes: Math.round(pu * 100) }
            : {}),
        };
      }),
    };
    const fait = await ecrire(
      () => emettreCommande(saisie),
      valeurs.transmettre ? t("succesTransmise") : t("succesEmise"),
    );
    if (fait !== null) onFermer();
  }

  return (
    <Form {...form} preRempli={Boolean(demande)}>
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
        taille="lg"
        titre={
          <>
            {demande ? t("titreDepuisDemande") : t("titreDirecte")}
            {demande && <Badge variante="primaire">{demande.reference}</Badge>}
          </>
        }
        description={demande ? t("sousTitreDemande") : t("sousTitreDirecte")}
        formId={FORM_ID}
        onSubmit={form.handleSubmit(soumettre)}
        enCours={enCours}
        libelleAnnuler={t("annuler")}
        libelleValider={t("emettre")}
      >
        {demande ? (
          <dl className="grid grid-cols-2 gap-3 rounded-cadre border border-neutral-200 bg-neutral-50 p-3 text-sm">
            <div>
              <dt className="text-xs text-neutral-500">{t("chantier")}</dt>
              <dd className="font-medium text-neutral-900">{libelleProjet(demande.projetId)}</dd>
            </div>
            <div>
              <dt className="text-xs text-neutral-500">{t("souhaitee")}</dt>
              <dd className="font-medium text-neutral-900">
                {demande.dateSouhaitee ? formaterDate(demande.dateSouhaitee) : "-"}
              </dd>
            </div>
          </dl>
        ) : (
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
                    disabled={enCours}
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
            name="fournisseurId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  {t("fournisseur")} <Requis />
                </FormLabel>
                <FormControl>
                  <ComboboxTiers
                    mode="id"
                    role="FOURNISSEUR"
                    valeur={field.value}
                    onChange={(nouveauFournisseur) => {
                      field.onChange(nouveauFournisseur);
                      appliquerPrixFournisseur(nouveauFournisseur);
                    }}
                    paysDefaut={pays || PAYS_TELEPHONE_DEFAUT}
                    disabled={enCours}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="dateLivraisonPrevue"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t("livraisonPrevue")}</FormLabel>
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

        <LignesArticles
          articles={articles}
          plafonds={demande ? plafonds : undefined}
          avecPrix={voirMontants}
          prixSuggeres={prixSuggeres}
          desactive={enCours}
        />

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

        <FormField
          control={form.control}
          name="transmettre"
          render={({ field }) => (
            <FormItem className="flex flex-row items-center gap-2.5 space-y-0 rounded-cadre border border-neutral-200 p-3">
              <FormControl>
                <Checkbox
                  checked={field.value}
                  onCheckedChange={(c) => field.onChange(c === true)}
                  disabled={enCours}
                />
              </FormControl>
              <FormLabel className="cursor-pointer font-normal">
                {t("transmettreDirectement")}
              </FormLabel>
            </FormItem>
          )}
        />
      </TiroirFormulaire>
    </Form>
  );
}
