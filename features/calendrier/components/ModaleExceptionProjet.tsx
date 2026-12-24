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
import {
  libelleDuJour,
  MOTIF_EXCEPTION_MAX,
  sensNouvelleExceptionProjet,
  statutDeBaseProjet,
} from "@/features/calendrier";
import type {
  Calendrier,
  CalendrierProjetConfig,
  ExceptionLocaleProjet,
  StatutJour,
} from "@/features/calendrier";
import { modifierCalendrierProjet } from "@/features/calendrier/adaptateur";
import { cleCalendrierProjet } from "@/features/calendrier/cles";
import { cleArbre } from "@/features/decoupage/cles";
import { clePlanningGantt } from "@/features/planning/cles";
import { cleProjet } from "@/features/projets/cles";
import { schemaException } from "@/features/calendrier/validations";
import type { SaisieException } from "@/features/calendrier/validations";
import { ErreurApi } from "@/lib/api";

const ID_FORM_EXCEPTION_PROJET = "form-exception-calendrier-projet";

interface Props {
  projetId: string;
  /** Le jour cliqué dans la grille ; `null` : fermé. */
  jour: StatutJour | null;
  calendrierEntreprise: Calendrier;
  configProjet: CalendrierProjetConfig;
  onFermer: () => void;
}

/**
 * Geste sur un jour du calendrier chantier — exact miroir de `ModaleException` :
 * - jour sans exception locale : tiroir latéral (`TiroirFormulaire`) pour créer
 *   une exception propre à ce chantier (sens inversé par rapport au statut habituel) ;
 * - jour portant déjà une exception locale : dialogue de confirmation pour la retirer
 *   et revenir au statut habituel (exception d'entreprise, férié national ou semaine type).
 *
 * Enregistrement immédiat côté serveur (zéro bouton « Enregistrer » secondaire oublié).
 */
export function ModaleExceptionProjet({
  projetId,
  jour,
  calendrierEntreprise,
  configProjet,
  onFermer,
}: Props) {
  const t = useTranslations("calendrier");
  const tProjet = useTranslations("calendrier.projet");
  const cache = useQueryClient();
  const idMotif = useId();

  const exceptionLocale = jour?.exceptionLocale ?? null;
  const base = jour ? statutDeBaseProjet(jour.date, calendrierEntreprise, configProjet) : null;
  const ouvre = jour ? sensNouvelleExceptionProjet(jour.date, calendrierEntreprise, configProjet) : false;

  const formulaire = useForm<SaisieException>({
    resolver: zodResolver(schemaException),
    defaultValues: { motif: "" },
  });

  const date = jour?.date;
  useEffect(() => {
    formulaire.reset({ motif: "" });
  }, [date, formulaire]);

  const sauvegardeExceptions = useMutation({
    mutationFn: (exceptionsLocales: ExceptionLocaleProjet[]) =>
      modifierCalendrierProjet(projetId, { exceptionsLocales }),
    onSuccess: (sauvegarde) => {
      cache.setQueryData(cleCalendrierProjet(projetId), sauvegarde);
      void cache.invalidateQueries({ queryKey: cleCalendrierProjet(projetId) });
      void cache.invalidateQueries({ queryKey: cleProjet(projetId) });
      void cache.invalidateQueries({ queryKey: cleArbre(projetId) });
      void cache.invalidateQueries({ queryKey: clePlanningGantt(projetId) });
    },
  });

  function enregistrerCreation(motif: string) {
    if (!jour) return;
    const entree: ExceptionLocaleProjet = {
      date: jour.date,
      ouvre,
      motif: motif.trim(),
    };
    const restantes = configProjet.exceptionsLocales.filter((e) => e.date !== jour.date);
    const triees = [...restantes, entree].sort((a, b) => a.date.localeCompare(b.date));
    sauvegardeExceptions.mutate(triees, {
      onSuccess: () => {
        toast.success(t("modale.succesCreation"));
        onFermer();
      },
      onError: (cause) => {
        toast.error(cause instanceof ErreurApi ? cause.message : t("erreurs.action"));
      },
    });
  }

  function enregistrerRetrait() {
    if (!jour) return;
    const restantes = configProjet.exceptionsLocales.filter((e) => e.date !== jour.date);
    sauvegardeExceptions.mutate(restantes, {
      onSuccess: () => {
        toast.success(t("modale.succesRetrait"));
        onFermer();
      },
      onError: (cause) => {
        toast.error(cause instanceof ErreurApi ? cause.message : t("erreurs.action"));
      },
    });
  }

  const enCours = sauvegardeExceptions.isPending;
  const erreurMotif = formulaire.formState.errors.motif?.message;
  const idErreurMotif = `${idMotif}-erreur`;
  const motifSaisi = useWatch({ control: formulaire.control, name: "motif" }) ?? "";

  const titre = !jour
    ? ""
    : exceptionLocale
      ? tProjet("modaleTitreRetrait", { date: libelleDuJour(jour.date) })
      : t(ouvre ? "modale.titreOuvre" : "modale.titreNonOuvre", { date: libelleDuJour(jour.date) });

  function descriptionCreation(): string {
    if (!base) return "";
    if (base.raison === "EXCEPTION") {
      return tProjet(
        ouvre ? "modaleDescriptionSurchargeEntrepriseOuvre" : "modaleDescriptionSurchargeEntrepriseNonOuvre",
        { motif: base.libelle ?? "" },
      );
    }
    if (base.raison === "FERIE") {
      return tProjet("modaleDescriptionSurchargeFerie", { libelle: base.libelle ?? "" });
    }
    return tProjet(ouvre ? "modaleDescriptionOuvre" : "modaleDescriptionNonOuvre");
  }

  if (jour && !exceptionLocale) {
    return (
      <TiroirFormulaire
        ouverte
        onFermer={onFermer}
        modifie={motifSaisi.trim().length > 0}
        taille="md"
        titre={titre}
        description={descriptionCreation()}
        formId={ID_FORM_EXCEPTION_PROJET}
        onSubmit={formulaire.handleSubmit((valeurs) => enregistrerCreation(valeurs.motif))}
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
            placeholder={tProjet("exceptionMotifPlaceholder")}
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
            <p className="m-0 text-xs text-neutral-600 tabular-nums">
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
        {jour && exceptionLocale && (
          <div className="flex flex-col gap-2 text-sm">
            <p className="m-0">
              {exceptionLocale.ouvre ? t("modale.exceptionOuvre") : t("modale.exceptionNonOuvre")}
            </p>
            <p className="m-0 font-semibold text-neutral-900">{exceptionLocale.motif}</p>
            <p className="m-0 text-neutral-600">{tProjet("modaleAideRetrait")}</p>
          </div>
        )}
        <DialogFooter className="gap-2">
          <Button type="button" variant="ghost" disabled={enCours} onClick={onFermer}>
            {t("modale.annuler")}
          </Button>
          {exceptionLocale && (
            <Button
              type="button"
              variant="destructive"
              enCours={enCours}
              onClick={enregistrerRetrait}
            >
              {enCours ? t("modale.retraitEnCours") : t("modale.retirer")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
