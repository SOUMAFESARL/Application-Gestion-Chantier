"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useId } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { TiroirFormulaire } from "@/components/ui";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { creerException, supprimerException } from "@/features/calendrier/adaptateur";
import { CLE_CALENDRIER } from "@/features/calendrier/cles";
import { libelleDuJour, MOTIF_EXCEPTION_MAX, sensNouvelleException } from "@/features/calendrier";
import type { Calendrier, StatutJour } from "@/features/calendrier";
import { schemaException } from "@/features/calendrier/validations";
import type { SaisieException } from "@/features/calendrier/validations";
import { ErreurApi } from "@/lib/api";

/** Relie le bouton du pied de modale au formulaire, rendu dans le corps. */
const ID_FORM_EXCEPTION = "form-exception-calendrier";

interface Props {
  /** Le jour cliqué ; `null` : modale fermée. */
  jour: StatutJour | null;
  calendrier: Calendrier;
  onFermer: () => void;
}

/**
 * Le geste sur un jour : le marquer comme non ouvré (ou ouvré) avec un motif
 * obligatoire, ou retirer l'exception qu'il porte déjà.
 *
 * Le sens d'une nouvelle exception est l'inverse de ce qu'est le jour sans elle
 * (`sensNouvelleException`) : une exception qui répéterait le statut de base ne
 * changerait rien. Succès comme échec passent par un toast ; la modale se ferme
 * sur un succès et reste ouverte sur un échec, pour corriger sans tout ressaisir.
 */
export function ModaleException({ jour, calendrier, onFermer }: Props) {
  const t = useTranslations("calendrier");
  const cache = useQueryClient();
  const idMotif = useId();

  const exception = jour?.exception ?? null;
  const ouvre = jour ? sensNouvelleException(jour.date, calendrier) : false;

  const formulaire = useForm<SaisieException>({
    resolver: zodResolver(schemaException),
    defaultValues: { motif: "" },
  });

  // Chaque ouverture repart d'un motif vide.
  const date = jour?.date;
  useEffect(() => {
    formulaire.reset({ motif: "" });
  }, [date, formulaire]);

  function apresEcriture(message: string) {
    void cache.invalidateQueries({ queryKey: CLE_CALENDRIER });
    toast.success(message);
    onFermer();
  }

  function surErreur(cause: unknown) {
    toast.error(cause instanceof ErreurApi ? cause.message : t("erreurs.action"));
  }

  const creation = useMutation({
    mutationFn: (saisie: { date: string; ouvre: boolean; motif: string }) => creerException(saisie),
    onSuccess: () => apresEcriture(t("modale.succesCreation")),
    onError: (cause) => {
      if (cause instanceof ErreurApi && cause.erreursParChamp.motif) {
        formulaire.setError("motif", { message: cause.erreursParChamp.motif });
        return;
      }
      surErreur(cause);
    },
  });

  const retrait = useMutation({
    mutationFn: (id: string) => supprimerException(id),
    onSuccess: () => apresEcriture(t("modale.succesRetrait")),
    onError: surErreur,
  });

  const enCours = creation.isPending || retrait.isPending;
  const erreurMotif = formulaire.formState.errors.motif?.message;
  const idErreurMotif = `${idMotif}-erreur`;
  const motifSaisi = useWatch({ control: formulaire.control, name: "motif" }) ?? "";

  const titre = !jour
    ? ""
    : exception
      ? t("modale.titreRetrait", { date: libelleDuJour(jour.date) })
      : t(ouvre ? "modale.titreOuvre" : "modale.titreNonOuvre", { date: libelleDuJour(jour.date) });

  if (jour && !exception) {
    return (
      <TiroirFormulaire
        ouverte
        onFermer={onFermer}
        modifie={motifSaisi.trim().length > 0}
        taille="md"
        titre={titre}
        description={ouvre ? t("modale.descriptionOuvre") : t("modale.descriptionNonOuvre")}
        formId={ID_FORM_EXCEPTION}
        onSubmit={formulaire.handleSubmit((valeurs) =>
          creation.mutate({ date: jour.date, ouvre, motif: valeurs.motif }),
        )}
        enCours={enCours}
        libelleAnnuler={t("modale.annuler")}
        libelleValider={t("modale.confirmer")}
        libelleEnCours={t("modale.enCours")}
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={idMotif}>
            {t("modale.motif")}
            <span className="ml-0.5 text-erreur" aria-hidden="true">
              *
            </span>
          </Label>
          <Input
            id={idMotif}
            {...formulaire.register("motif")}
            placeholder={t("modale.motifPlaceholder")}
            maxLength={MOTIF_EXCEPTION_MAX}
            disabled={enCours}
            aria-invalid={erreurMotif ? true : undefined}
            aria-describedby={erreurMotif ? idErreurMotif : undefined}
          />
          {erreurMotif ? (
            <p id={idErreurMotif} className="m-0 text-xs font-medium text-erreur">
              {erreurMotif}
            </p>
          ) : (
            <p className="m-0 text-xs text-neutral-600">
              {t("modale.aideMotif", { n: motifSaisi.length, max: MOTIF_EXCEPTION_MAX })}
            </p>
          )}
        </div>
      </TiroirFormulaire>
    );
  }

  return (
    <Dialog open={jour !== null} onOpenChange={(o) => !o && !enCours && onFermer()}>
      <DialogContent className="sm:max-w-[480px]" showCloseButton={!enCours}>
        <DialogHeader>
          <DialogTitle>{titre}</DialogTitle>
        </DialogHeader>
        {jour && exception && (
          <div className="flex flex-col gap-2">
            <p>
              {exception.ouvre ? t("modale.exceptionOuvre") : t("modale.exceptionNonOuvre")}
            </p>
            <p className="font-semibold text-neutral-900">{exception.motif}</p>
            <p className="text-neutral-600">{t("modale.aideRetrait")}</p>
          </div>
        )}
        <DialogFooter className="gap-2">
          <Button type="button" variant="ghost" disabled={enCours} onClick={onFermer}>
            {t("modale.annuler")}
          </Button>
          {exception && (
            <Button
              type="button"
              variant="destructive"
              enCours={retrait.isPending}
              onClick={() => retrait.mutate(exception.id)}
            >
              {retrait.isPending ? t("modale.retraitEnCours") : t("modale.retirer")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
