"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { CircleX } from "lucide-react";
import { useTranslations } from "next-intl";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { TiroirFormulaire } from "@/components/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import { cloturerAlerte } from "@/features/alertes/adaptateur";
import type { AlerteRetard } from "@/features/alertes/types";
import {
  COMMENTAIRE_CLOTURE_MIN,
  schemaClotureAlerte,
  type SaisieClotureAlerte,
} from "@/features/alertes/validations";
import { ErreurApi } from "@/lib/api";
import { cn } from "@/lib/utils";

const FORM_ID = "form-cloture-alerte";

interface Props {
  /** `null` : la modale est fermée. */
  alerte: AlerteRetard | null;
  onFermer: () => void;
  /** Reçoit l'alerte clôturée, telle que le serveur la renvoie. */
  onCloturee: (alerte: AlerteRetard) => void;
}

/**
 * La clôture d'une alerte de retard : un commentaire de dix caractères au
 * moins, que le serveur conserve avec le nom de qui clôture et la date.
 *
 * Un refus du serveur — 403 (ni chef de projet du chantier, ni DO), 422
 * (déjà résolue) — s'affiche dans la modale avec **son** message : c'est lui
 * qui dit pourquoi, et la modale reste ouverte pour qu'on le lise.
 */
export function ModaleClotureAlerte({ alerte, onFermer, onCloturee }: Props) {
  if (!alerte) return null;
  return <FormulaireCloture alerte={alerte} onFermer={onFermer} onCloturee={onCloturee} />;
}

/**
 * Le formulaire vit dans ce composant : démonté à la fermeture, chaque
 * ouverture repart d'un commentaire vide et sans erreur.
 */
function FormulaireCloture({
  alerte,
  onFermer,
  onCloturee,
}: {
  alerte: AlerteRetard;
  onFermer: () => void;
  onCloturee: (alerte: AlerteRetard) => void;
}) {
  const t = useTranslations("alertes.cloture");

  const form = useForm<SaisieClotureAlerte>({
    resolver: zodResolver(schemaClotureAlerte),
    defaultValues: { commentaire: "" },
    mode: "onTouched",
  });

  const mutation = useMutation({
    mutationFn: (saisie: SaisieClotureAlerte) => cloturerAlerte(alerte.id, saisie.commentaire),
    onSuccess: (cloturee) => {
      toast.success(t("succes"));
      onCloturee(cloturee);
      onFermer();
    },
    onError: (erreur) => {
      const champ = erreur instanceof ErreurApi ? erreur.erreursParChamp.commentaire_resolution : null;
      if (champ) form.setError("commentaire", { message: champ });
    },
  });

  const commentaire = useWatch({ control: form.control, name: "commentaire" }) ?? "";
  const longueur = commentaire.trim().length;
  const erreur = mutation.error;

  return (
    <Form {...form}>
      <TiroirFormulaire
        ouverte
        onFermer={onFermer}
        modifie={longueur > 0}
        taille="md"
        titre={t("titre")}
        description={t("description", {
          projet: alerte.projet.nom,
          lot: alerte.lot ? t("cible", { code: alerte.lot.code, libelle: alerte.lot.libelle }) : t("cibleProjet"),
        })}
        formId={FORM_ID}
        onSubmit={form.handleSubmit((saisie) => mutation.mutate(saisie))}
        enCours={mutation.isPending}
        desactiverValidation={mutation.isPending || longueur < COMMENTAIRE_CLOTURE_MIN}
        libelleAnnuler={t("annuler")}
        libelleValider={t("confirmer")}
      >
        {erreur && (
          <Alert variant="erreur">
            <CircleX />
            <AlertDescription>
              {erreur instanceof ErreurApi && erreur.message ? erreur.message : t("erreurGenerique")}
            </AlertDescription>
          </Alert>
        )}

        <FormField
          control={form.control}
          name="commentaire"
          render={({ field }) => (
            <FormItem>
              <div className="flex items-center justify-between">
                <FormLabel>{t("commentaire")}</FormLabel>
                <span
                  className={cn(
                    "text-xs",
                    longueur >= COMMENTAIRE_CLOTURE_MIN
                      ? "text-neutral-500"
                      : "font-medium text-avertissement",
                  )}
                >
                  {t("compteur", { actuel: longueur, min: COMMENTAIRE_CLOTURE_MIN })}
                </span>
              </div>
              <FormControl>
                <Textarea
                  {...field}
                  rows={4}
                  placeholder={t("commentairePlaceholder")}
                  disabled={mutation.isPending}
                />
              </FormControl>
              <FormDescription>{t("commentaireAide")}</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
      </TiroirFormulaire>
    </Form>
  );
}
