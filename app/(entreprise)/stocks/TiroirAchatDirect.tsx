"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";

import { ChampMontant, TiroirFormulaire } from "@/components/ui";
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
import { Input } from "@/components/ui/input";
import { SelecteurDate } from "@/components/ui/SelecteurDate";
import { Textarea } from "@/components/ui/textarea";
import { ZoneDepotFichiers } from "@/components/ui/zone-depot-fichiers";
import { paysEntreprise } from "@/features/configuration/api";
import { PAYS_TELEPHONE_DEFAUT } from "@/features/referentiels/telephone";
import {
  centimesEnFcfaSaisie,
  estPrixSuggereInchange,
  resoudrePrixSuggereArticle,
} from "@/features/stocks";
import { creerAchatDirect } from "@/features/stocks/adaptateur";
import {
  lireQuantite,
  LONGUEUR_MAX_OBSERVATION,
  refusJustificatif,
  schemaAchatDirect,
  type FormulaireAchatDirect,
} from "@/features/stocks/validations";
import { ComboboxTiers } from "@/features/tiers/components/ComboboxTiers";
import { formaterMontant } from "@/lib/format";

import { Requis } from "./composants";
import { useEcriture, useStock } from "./contexte";

const FORM_ID = "form-achat-direct";

export function TiroirAchatDirect({
  ouverte,
  onFermer,
}: {
  ouverte: boolean;
  onFermer: () => void;
}) {
  const t = useTranslations("stocks.achatDirect");
  const { donnees, projets, gestesDe, voirMontants } = useStock();
  const ecrire = useEcriture();
  const [ticket, setTicket] = useState<File[]>([]);
  const [erreurTicket, setErreurTicket] = useState<string | null>(null);
  const [pays, setPays] = useState("");

  useEffect(() => {
    let vivant = true;
    paysEntreprise().then((c) => {
      if (vivant) setPays(c);
    });
    return () => {
      vivant = false;
    };
  }, []);

  const projetsPermis = projets.filter((p) => gestesDe(p.id).saisirAchatDirect);
  const articles = donnees.articles.filter((a) => a.actif);

  const form = useForm<FormulaireAchatDirect>({
    resolver: zodResolver(schemaAchatDirect),
    defaultValues: {
      projetId: projetsPermis.length === 1 ? projetsPermis[0].id : "",
      articleId: "",
      fournisseurId: "",
      fournisseurNomLibre: "",
      quantite: "",
      prixUnitaireFcfa: "",
      dateAchat: new Date().toISOString().slice(0, 10),
      observation: "",
    },
  });

  const qteTexte = useWatch({ control: form.control, name: "quantite" });
  const puTexte = useWatch({ control: form.control, name: "prixUnitaireFcfa" });
  const qte = lireQuantite(qteTexte) ?? 0;
  const puFcfa = Number((puTexte || "").replace(/\s+/g, ""));
  const montantTotalCentimes =
    voirMontants && qte > 0 && puTexte.trim() !== "" && !Number.isNaN(puFcfa)
      ? Math.round(qte * puFcfa * 100)
      : null;

  const seuilCentimes = donnees.reglages.seuilAchatDirectCentimes ?? 25_000_000;
  const depasseSeuil =
    montantTotalCentimes !== null && (seuilCentimes === 0 || montantTotalCentimes > seuilCentimes);

  const enCours = form.formState.isSubmitting;

  function actualiserPrixSuggere(articleId: string, fournisseurId: string) {
    if (!voirMontants) return;
    const articleCourant = articles.find((a) => a.id === form.getValues("articleId"));
    const nouvelleCible = articles.find((a) => a.id === articleId);
    const prixActuel = form.getValues("prixUnitaireFcfa");
    const changeArticle = articleId !== form.getValues("articleId");
    if (
      changeArticle ||
      estPrixSuggereInchange(prixActuel, articleCourant, donnees.articlesFournisseurs)
    ) {
      const sugg = resoudrePrixSuggereArticle(
        nouvelleCible,
        donnees.articlesFournisseurs,
        fournisseurId || undefined,
      );
      form.setValue("prixUnitaireFcfa", sugg ? centimesEnFcfaSaisie(sugg.centimes) : "");
    }
  }

  async function soumettre(v: FormulaireAchatDirect) {
    if (ticket.length === 0) {
      setErreurTicket(t("ticketRequis"));
      return;
    }
    setErreurTicket(null);
    const fait = await ecrire(
      () =>
        creerAchatDirect({
          projetId: v.projetId,
          articleId: v.articleId,
          fournisseurId: v.fournisseurId || null,
          fournisseurNomLibre: v.fournisseurNomLibre,
          quantite: lireQuantite(v.quantite) ?? 0,
          prixUnitaireCentimes:
            voirMontants && v.prixUnitaireFcfa.trim() !== "" && !Number.isNaN(puFcfa)
              ? Math.round(puFcfa * 100)
              : undefined,
          montantTotalCentimes: montantTotalCentimes ?? undefined,
          dateAchat: v.dateAchat || undefined,
          observation: v.observation,
          fichierJustificatif: ticket[0],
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
        modifie={form.formState.isDirty || ticket.length > 0}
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
              <FormControl>
                <Combobox
                  options={projetsPermis.map((p) => ({ valeur: p.id, libelle: p.nom }))}
                  valeur={field.value}
                  onChange={field.onChange}
                  placeholder={t("choisir")}
                  disabled={enCours}
                />
              </FormControl>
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
                  onChange={(articleId) => {
                    actualiserPrixSuggere(articleId, form.getValues("fournisseurId"));
                    field.onChange(articleId);
                  }}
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
          <FormField
            control={form.control}
            name="dateAchat"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t("dateAchat")}</FormLabel>
                <FormControl>
                  <SelecteurDate
                    valeur={field.value ?? ""}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    placeholder={t("choisirDate")}
                    disabled={enCours}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        {voirMontants && (
          <>
            <FormField
              control={form.control}
              name="prixUnitaireFcfa"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("prixUnitaire")}</FormLabel>
                  <FormControl>
                    <ChampMontant
                      valeur={field.value}
                      onChange={(_n, brut) => field.onChange(brut)}
                      onBlur={field.onBlur}
                      name={field.name}
                      largeur="demi"
                      disabled={enCours}
                      unite="FCFA"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {montantTotalCentimes !== null && (
              <p className="m-0 text-sm font-medium text-neutral-800 tabular-nums">
                {t("montantEstime", { montant: formaterMontant(montantTotalCentimes) })}
              </p>
            )}
            {depasseSeuil && (
              <Alert variant="avertissement">
                <AlertTriangle aria-hidden="true" />
                <AlertDescription>
                  {t("alerteSeuil", { seuil: formaterMontant(seuilCentimes) })}
                </AlertDescription>
              </Alert>
            )}
          </>
        )}

        <FormField
          control={form.control}
          name="fournisseurId"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t("fournisseur")}</FormLabel>
              <FormControl>
                <ComboboxTiers
                  mode="id"
                  role="FOURNISSEUR"
                  valeur={field.value}
                  onChange={(fournisseurId) => {
                    field.onChange(fournisseurId);
                    actualiserPrixSuggere(form.getValues("articleId"), fournisseurId);
                  }}
                  paysDefaut={pays || PAYS_TELEPHONE_DEFAUT}
                  disabled={enCours}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-neutral-900">
            {t("ticket")} <Requis />
          </span>
          <ZoneDepotFichiers
            fichiers={ticket}
            onChange={(f) => {
              setTicket(f);
              if (f.length > 0) setErreurTicket(null);
            }}
            refuser={refusJustificatif}
            consigne={t("consigneTicket")}
            accept="image/*,application/pdf"
            capture="environment"
            disabled={enCours}
          />
          {erreurTicket && <p className="m-0 text-sm text-erreur">{erreurTicket}</p>}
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
