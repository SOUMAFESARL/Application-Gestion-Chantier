"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";

import { Badge } from "@/components/ui";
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
import { Checkbox } from "@/components/ui/checkbox";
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { paysEntreprise } from "@/features/configuration/api";
import { PAYS_TELEPHONE_DEFAUT } from "@/features/referentiels/telephone";
import type { DemandeAppro } from "@/features/stocks";
import { emettreCommande } from "@/features/stocks/adaptateur";
import {
  lireQuantite,
  LONGUEUR_MAX_OBSERVATION,
  schemaCommande,
  type FormulaireCommande,
} from "@/features/stocks/validations";
import { ComboboxTiers } from "@/features/tiers/components/ComboboxTiers";
import { formaterDate } from "@/lib/format";

import { LignesArticles, Requis, TIROIR_CORPS, TIROIR_ENTETE, TIROIR_PIED } from "./composants";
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
  const [confirmAbandon, setConfirmAbandon] = useState(false);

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
              .map((l) => ({
                articleId: l.articleId,
                quantite: String(l.reste),
                prixUnitaireFcfa: "",
              }))
          : [{ articleId: "", quantite: "", prixUnitaireFcfa: "" }],
    },
  });

  const fournisseurChoisi = useWatch({ control: form.control, name: "fournisseurId" });

  const prixSuggeres = useMemo(() => {
    const map = new Map<string, number>();
    if (!voirMontants) return map;
    for (const af of donnees.articlesFournisseurs) {
      if (af.tiersId === fournisseurChoisi && af.prixIndicatifCentimes != null) {
        map.set(af.articleId, af.prixIndicatifCentimes);
      }
    }
    return map;
  }, [donnees.articlesFournisseurs, fournisseurChoisi, voirMontants]);

  const articles = demande
    ? donnees.articles.filter((m) => lignesDA.some((l) => l.articleId === m.id && l.reste > 0))
    : donnees.articles.filter((m) => m.actif);
  const enCours = form.formState.isSubmitting;

  function demanderFermeture() {
    if (enCours) return;
    if (form.formState.isDirty) {
      setConfirmAbandon(true);
      return;
    }
    onFermer();
  }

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
    <>
      <Sheet open={ouverte} onOpenChange={(o) => !o && demanderFermeture()}>
        <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
          <SheetHeader className={TIROIR_ENTETE}>
            <SheetTitle className="flex flex-wrap items-center gap-2 text-lg text-neutral-900">
              {demande ? t("titreDepuisDemande") : t("titreDirecte")}
              {demande && <Badge variante="primaire">{demande.reference}</Badge>}
            </SheetTitle>
            <SheetDescription>
              {demande ? t("sousTitreDemande") : t("sousTitreDirecte")}
            </SheetDescription>
          </SheetHeader>

          <Form {...form} preRempli={Boolean(demande)}>
            <form
              id={FORM_ID}
              onSubmit={form.handleSubmit(soumettre)}
              noValidate
              className={TIROIR_CORPS}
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
                      <Select value={field.value} onValueChange={field.onChange} disabled={enCours}>
                        <FormControl>
                          <SelectTrigger size="champ" className="w-full" onBlur={field.onBlur}>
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
                          onChange={field.onChange}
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
            </form>
          </Form>

          <SheetFooter className={TIROIR_PIED}>
            <Button type="button" variant="outline" onClick={demanderFermeture} disabled={enCours}>
              {t("annuler")}
            </Button>
            <Button type="submit" form={FORM_ID} disabled={enCours}>
              {enCours && <LoaderCircle className="animate-spin" />}
              <span>{t("emettre")}</span>
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <AlertDialog open={confirmAbandon} onOpenChange={setConfirmAbandon}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("abandonTitre")}</AlertDialogTitle>
            <AlertDialogDescription>{t("abandonMessage")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("continuerEdition")}</AlertDialogCancel>
            <AlertDialogAction onClick={onFermer}>{t("quitterSansEnregistrer")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
