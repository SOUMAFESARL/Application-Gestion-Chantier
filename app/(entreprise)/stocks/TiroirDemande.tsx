"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm } from "react-hook-form";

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
import type { DemandeAppro } from "@/features/stocks";
import { emettreDemande, modifierDemande } from "@/features/stocks/adaptateur";
import {
  lireQuantite,
  LONGUEUR_MAX_OBSERVATION,
  schemaDemande,
  type FormulaireDemande,
} from "@/features/stocks/validations";

import { LignesArticles, Requis, TIROIR_CORPS, TIROIR_ENTETE, TIROIR_PIED } from "./composants";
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
  const [confirmAbandon, setConfirmAbandon] = useState(false);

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

  function demanderFermeture() {
    if (enCours) return;
    if (form.formState.isDirty) {
      setConfirmAbandon(true);
      return;
    }
    onFermer();
  }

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
    <>
      <Sheet open={ouverte} onOpenChange={(o) => !o && demanderFermeture()}>
        <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-lg">
          <SheetHeader className={TIROIR_ENTETE}>
            <SheetTitle className="flex items-center gap-2 text-lg text-neutral-900">
              {demande ? t("titreModification") : t("titre")}
              {demande && <Badge variante="primaire">{demande.reference}</Badge>}
            </SheetTitle>
            <SheetDescription>
              {demande ? t("sousTitreModification") : t("sousTitre")}
            </SheetDescription>
          </SheetHeader>

          <Form {...form} preRempli={Boolean(demande || prerempli)}>
            <form
              id={FORM_ID}
              onSubmit={form.handleSubmit(soumettre)}
              noValidate
              className={TIROIR_CORPS}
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
            </form>
          </Form>

          <SheetFooter className={TIROIR_PIED}>
            <Button type="button" variant="outline" onClick={demanderFermeture} disabled={enCours}>
              {t("annuler")}
            </Button>
            <Button type="submit" form={FORM_ID} disabled={enCours}>
              {enCours && <LoaderCircle className="animate-spin" />}
              <span>{demande ? t("enregistrer") : t("soumettre")}</span>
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
