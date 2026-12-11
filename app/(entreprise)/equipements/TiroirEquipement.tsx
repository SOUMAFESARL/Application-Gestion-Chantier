"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, LoaderCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { Alert, AlertDescription } from "@/components/ui/alert";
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
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { SelecteurDate } from "@/components/ui/SelecteurDate";
import { Textarea } from "@/components/ui/textarea";
import {
  CLES_EQUIPEMENTS,
  schemaEquipement,
  STATUTS_EQUIPEMENT_PARC,
  TYPES_DETENTION_EQUIPEMENT,
  valeursEquipementInitiales,
  type EquipementParc,
  type ValeursEquipement,
} from "@/features/equipements";
import { creerEquipement, modifierEquipement } from "@/features/equipements/adaptateur";
import { ComboboxTiers } from "@/features/tiers/components/ComboboxTiers";
import { ErreurApi } from "@/lib/api";

const FORM_EQUIPEMENT = "form-equipement-parc";

export function TiroirEquipement({
  equipement,
  paysDefaut,
  voirMontants,
  onFermer,
}: {
  equipement: EquipementParc | null;
  paysDefaut: string;
  voirMontants: boolean;
  onFermer: () => void;
}) {
  const t = useTranslations("equipements.formulaire");
  const tStatuts = useTranslations("equipements.statuts");
  const tDetention = useTranslations("equipements.detention");
  const cache = useQueryClient();

  const [erreur, setErreur] = useState<string | null>(null);
  const [confirmAbandon, setConfirmAbandon] = useState(false);

  const form = useForm<ValeursEquipement>({
    resolver: zodResolver(schemaEquipement),
    defaultValues: valeursEquipementInitiales(equipement),
  });

  const detention = useWatch({ control: form.control, name: "typeDetention" });

  const mutation = useMutation({
    mutationFn: async (valeurs: ValeursEquipement) => {
      const tarifNombre = Number(valeurs.tarifJournalierFcfa.replace(/\s+/g, ""));
      const payload = {
        code: valeurs.code,
        designation: valeurs.designation,
        categorie: valeurs.categorie,
        immatriculationSerie: valeurs.immatriculationSerie,
        typeDetention: valeurs.typeDetention,
        loueurId: valeurs.typeDetention === "LOCATION" ? valeurs.loueurId || null : null,
        tarifJournalierCentimes:
          voirMontants && valeurs.tarifJournalierFcfa.trim() !== "" && !Number.isNaN(tarifNombre)
            ? Math.round(tarifNombre * 100)
            : undefined,
        statut: valeurs.statut,
        dateProchaineRevision: valeurs.dateProchaineRevision || null,
        observation: valeurs.observation,
        estActif: valeurs.estActif,
      };
      return equipement
        ? modifierEquipement(equipement.id, payload)
        : creerEquipement(payload);
    },
    onSuccess: () => {
      toast.success(equipement ? t("succesModification") : t("succesCreation"));
      void cache.invalidateQueries({ queryKey: CLES_EQUIPEMENTS.tous });
      onFermer();
    },
    onError: (cause) =>
      setErreur(cause instanceof ErreurApi && cause.message ? cause.message : t("erreur")),
  });

  function demanderFermeture() {
    if (mutation.isPending) return;
    if (form.formState.isDirty) {
      setConfirmAbandon(true);
      return;
    }
    onFermer();
  }

  return (
    <>
      <Sheet open onOpenChange={(ouvert) => !ouvert && demanderFermeture()}>
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 overflow-y-auto p-0 sm:max-w-lg"
        >
          <SheetHeader className="border-b border-neutral-200 px-6 py-5 pr-14">
            <SheetTitle>
              {equipement ? t("titreModification") : t("titreCreation")}
            </SheetTitle>
          </SheetHeader>

          <Form {...form}>
            <form
              id={FORM_EQUIPEMENT}
              onSubmit={form.handleSubmit((v) => {
                setErreur(null);
                mutation.mutate(v);
              })}
              className="flex flex-1 flex-col gap-4 px-6 py-5"
            >
              {erreur && (
                <Alert variant="erreur">
                  <AlertCircle aria-hidden="true" />
                  <AlertDescription>{erreur}</AlertDescription>
                </Alert>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="code"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("code")}</FormLabel>
                      <FormControl>
                        <Input {...field} maxLength={50} disabled={mutation.isPending} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="categorie"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("categorie")}</FormLabel>
                      <FormControl>
                        <Input {...field} maxLength={100} disabled={mutation.isPending} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="designation"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("designation")}</FormLabel>
                    <FormControl>
                      <Input {...field} maxLength={200} disabled={mutation.isPending} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid gap-3 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="typeDetention"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("detention")}</FormLabel>
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                        disabled={mutation.isPending}
                      >
                        <FormControl>
                          <SelectTrigger size="champ" className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {TYPES_DETENTION_EQUIPEMENT.map((d) => (
                            <SelectItem key={d} value={d}>
                              {tDetention(d)}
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
                  name="statut"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("statut")}</FormLabel>
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                        disabled={mutation.isPending}
                      >
                        <FormControl>
                          <SelectTrigger size="champ" className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {STATUTS_EQUIPEMENT_PARC.map((s) => (
                            <SelectItem key={s} value={s}>
                              {tStatuts(s)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              {detention === "LOCATION" && (
                <FormField
                  control={form.control}
                  name="loueurId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("loueur")}</FormLabel>
                      <FormControl>
                        <ComboboxTiers
                          mode="id"
                          role="PRESTATAIRE"
                          valeur={field.value}
                          onChange={field.onChange}
                          paysDefaut={paysDefaut}
                          disabled={mutation.isPending}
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
                  name="immatriculationSerie"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("immatriculation")}</FormLabel>
                      <FormControl>
                        <Input {...field} maxLength={100} disabled={mutation.isPending} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="dateProchaineRevision"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("prochaineRevision")}</FormLabel>
                      <FormControl>
                        <SelecteurDate
                          valeur={field.value ?? ""}
                          onChange={field.onChange}
                          onBlur={field.onBlur}
                          placeholder={t("choisirDate")}
                          disabled={mutation.isPending}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              {voirMontants && (
                <FormField
                  control={form.control}
                  name="tarifJournalierFcfa"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("tarifJour")}</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          type="number"
                          min={0}
                          disabled={mutation.isPending}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}

              <FormField
                control={form.control}
                name="observation"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("observation")}</FormLabel>
                    <FormControl>
                      <Textarea {...field} rows={3} disabled={mutation.isPending} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </form>
          </Form>

          <SheetFooter className="border-t border-neutral-200 px-6 py-4">
            <Button
              type="button"
              variant="outline"
              onClick={demanderFermeture}
              disabled={mutation.isPending}
            >
              {t("annuler")}
            </Button>
            <Button
              type="submit"
              form={FORM_EQUIPEMENT}
              disabled={mutation.isPending}
            >
              {mutation.isPending && <LoaderCircle className="animate-spin" />}
              <span>{t("enregistrer")}</span>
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
