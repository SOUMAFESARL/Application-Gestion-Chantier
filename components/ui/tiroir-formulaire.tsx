"use client";

import { LoaderCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { FormEventHandler, ReactNode } from "react";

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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

export type TailleTiroir = "md" | "lg" | "xl" | "2xl";

const CLASSE_TAILLE_TIROIR: Record<TailleTiroir, string> = {
  md: "sm:max-w-lg",
  lg: "sm:max-w-xl",
  xl: "sm:max-w-2xl",
  "2xl": "sm:max-w-4xl",
};

const ASCENSEUR_FIN =
  "[scrollbar-width:thin] [scrollbar-color:var(--color-neutral-200)_transparent]";

export interface TextesAbandonTiroir {
  titre: string;
  message: string;
  continuer: string;
  quitter: string;
}

export interface PropsTiroirFormulaire {
  ouverte: boolean;
  onFermer: () => void;
  titre: ReactNode;
  description?: ReactNode;
  taille?: TailleTiroir;
  /** Signale des modifications non enregistrées pour demander confirmation à la fermeture. */
  modifie?: boolean;
  /** Action exécutée quand l'utilisateur confirme l'abandon (par défaut `onFermer`). */
  onConfirmerAbandon?: () => void;
  confirmationAbandon?: Partial<TextesAbandonTiroir>;
  formId?: string;
  onSubmit?: FormEventHandler<HTMLFormElement>;
  onValider?: () => void;
  libelleAnnuler?: string;
  libelleValider?: string;
  libelleEnCours?: string;
  enCours?: boolean;
  desactiverValidation?: boolean;
  afficherValidation?: boolean;
  /** Affiche la mention des champs obligatoires en tête du formulaire (activé par défaut). */
  afficherMentionObligatoire?: boolean;
  varianteValider?: "default" | "destructive";
  piedSupplementaire?: ReactNode;
  sousEnTete?: ReactNode;
  className?: string;
  classeCorps?: string;
  children: ReactNode;
}

/**
 * Coquille unifiée de tiroir latéral pour les formulaires de la plateforme :
 * en-tête fixe, corps défilant à ascenseur discret, pied bordé avec les deux
 * boutons pleine largeur empilés (modèle « Bon de commande ») et protection
 * contre la perte accidentelle de saisie.
 */
export function TiroirFormulaire({
  ouverte,
  onFermer,
  titre,
  description,
  taille = "lg",
  modifie = false,
  onConfirmerAbandon,
  confirmationAbandon,
  formId,
  onSubmit,
  onValider,
  libelleAnnuler,
  libelleValider,
  libelleEnCours,
  enCours = false,
  desactiverValidation = false,
  afficherValidation = true,
  afficherMentionObligatoire,
  varianteValider = "default",
  piedSupplementaire,
  sousEnTete,
  className,
  classeCorps,
  children,
}: PropsTiroirFormulaire) {
  const t = useTranslations("uiGenerique");
  const [confirmAbandonOuverte, setConfirmAbandonOuverte] = useState(false);

  function demanderFermeture() {
    if (enCours) return;
    if (modifie) {
      setConfirmAbandonOuverte(true);
      return;
    }
    onFermer();
  }

  function confirmerAbandon() {
    setConfirmAbandonOuverte(false);
    if (onConfirmerAbandon) {
      onConfirmerAbandon();
    } else {
      onFermer();
    }
  }

  const montrerMentionObligatoire = afficherMentionObligatoire ?? afficherValidation;

  const corps = (
    <div
      className={cn(
        "flex flex-1 flex-col gap-4 overflow-y-auto px-6 py-5",
        ASCENSEUR_FIN,
        classeCorps,
      )}
    >
      {montrerMentionObligatoire && (
        <p className="m-0 text-xs text-neutral-500">
          {t("mentionChampsObligatoires")}
        </p>
      )}
      {children}
    </div>
  );

  const pied = (
    <SheetFooter className="border-t border-neutral-200 px-6 py-4">
      {piedSupplementaire}
      <Button
        type="button"
        variant="outline"
        onClick={demanderFermeture}
        disabled={enCours}
      >
        {libelleAnnuler ?? (afficherValidation ? t("annuler") : t("fermer"))}
      </Button>
      {afficherValidation && libelleValider && (
        <Button
          type={onSubmit || formId ? "submit" : "button"}
          form={!onSubmit ? formId : undefined}
          variant={varianteValider}
          onClick={!onSubmit && !formId ? onValider : undefined}
          disabled={enCours || desactiverValidation}
          aria-busy={enCours || undefined}
        >
          {enCours && <LoaderCircle className="animate-spin" aria-hidden="true" />}
          <span>{enCours && libelleEnCours ? libelleEnCours : libelleValider}</span>
        </Button>
      )}
    </SheetFooter>
  );

  return (
    <>
      <Sheet open={ouverte} onOpenChange={(ouvert) => !ouvert && demanderFermeture()}>
        <SheetContent
          side="right"
          className={cn(
            "flex w-full flex-col gap-0 p-0",
            CLASSE_TAILLE_TIROIR[taille],
            className,
          )}
        >
          <SheetHeader className="border-b border-neutral-200 px-6 py-5 pr-14">
            <SheetTitle className="flex flex-wrap items-center gap-2 text-lg text-neutral-900">
              {titre}
            </SheetTitle>
            {description && <SheetDescription>{description}</SheetDescription>}
          </SheetHeader>

          {sousEnTete}

          {onSubmit ? (
            <form
              id={formId}
              onSubmit={onSubmit}
              noValidate
              className="flex min-h-0 flex-1 flex-col"
            >
              {corps}
              {pied}
            </form>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col">
              {corps}
              {pied}
            </div>
          )}
        </SheetContent>
      </Sheet>

      <AlertDialog open={confirmAbandonOuverte} onOpenChange={setConfirmAbandonOuverte}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmationAbandon?.titre ?? t("tiroirAbandon.titre")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmationAbandon?.message ?? t("tiroirAbandon.message")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>
              {confirmationAbandon?.continuer ?? t("tiroirAbandon.continuer")}
            </AlertDialogCancel>
            <AlertDialogAction onClick={confirmerAbandon}>
              {confirmationAbandon?.quitter ?? t("tiroirAbandon.quitter")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
