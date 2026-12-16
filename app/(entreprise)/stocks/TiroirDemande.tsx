"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";

import { Badge, TiroirFormulaire } from "@/components/ui";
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
import { Textarea } from "@/components/ui/textarea";
import type { DemandeAppro } from "@/features/stocks";
import { emettreDemande, modifierDemande } from "@/features/stocks/adaptateur";
import {
  lireQuantite,
  LONGUEUR_MAX_OBSERVATION,
  schemaDemande,
  type FormulaireDemande,
} from "@/features/stocks/validations";

import { LignesArticles, Requis } from "./composants";
import { useEcriture, useStock } from "./contexte";

const FORM_ID = "form-demande";

function aujourdhui(): string {
  return new Date().toISOString().slice(0, 10);
}

export function TiroirDemande({
  ouverte,
  onFermer,
  demande = null,
  prerempli,
}: {
  ouverte: boolean;
  onFermer: () => void;
  demande?: DemandeAppro | null;
  prerempli?: { projetId: string; articleId: string; quantite?: number };
}) {
  const t = useTranslations("stocks.tiroirDemande");
  const { donnees, projets, gestesDe } = useStock();
  const ecrire = useEcriture();

  const projetsPermis = projets.filter((p) => gestesDe(p.id).emettreDemande);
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
          dateSouhaitee: "",
          observation: "",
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

  const articles = donnees.articles.filter((m) => m.actif);
  const enCours = form.formState.isSubmitting;

  async function soumettre(valeurs: FormulaireDemande) {
    const saisie = {
      projetId: valeurs.projetId,
      dateSouhaitee: valeurs.dateSouhaitee,
      observation: valeurs.observation.trim(),
      lignes: valeurs.lignes.map((l) => ({
        articleId: l.articleId,
        quantite: lireQuantite(l.quantite) ?? 0,
      })),
    };
    const fait = demande
      ? await ecrire(
          () => modifierDemande(demande.id, saisie),
          t("succesModification", { reference: demande.reference }),
        )
      : await ecrire(() => emettreDemande(saisie), t("succes"));
    if (fait !== null) onFermer();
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
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField
            control={form.control}
            name="projetId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  {t("chantier")} <Requis />
                </FormLabel>
                <Select
                  value={field.value}
                  onValueChange={field.onChange}
                  disabled={enCours || demande !== null}
                >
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

        <LignesArticles articles={articles} desactive={enCours} />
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
