"use client";

import type { ReactNode } from "react";
import { LoaderCircle } from "lucide-react";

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
import { cn } from "@/lib/utils";

interface DialogueConfirmationProps {
  ouvert: boolean;
  onFermer: () => void;
  titre: string;
  description?: ReactNode;
  libelleConfirmer: string;
  libelleAnnuler: string;
  variante?: "destructive" | "default";
  enCours?: boolean;
  onConfirmer: () => void;
  children?: ReactNode;
}

/**
 * Fenêtre de confirmation accessible (Radix AlertDialog) pour toute action
 * irréversible : suppression, révocation, résiliation ou clôture.
 */
export function DialogueConfirmation({
  ouvert,
  onFermer,
  titre,
  description,
  libelleConfirmer,
  libelleAnnuler,
  variante = "destructive",
  enCours = false,
  onConfirmer,
  children,
}: DialogueConfirmationProps) {
  return (
    <AlertDialog
      open={ouvert}
      onOpenChange={(etat) => {
        if (!etat && !enCours) onFermer();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{titre}</AlertDialogTitle>
          {description && <AlertDialogDescription>{description}</AlertDialogDescription>}
        </AlertDialogHeader>

        {children}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={enCours} onClick={onFermer}>
            {libelleAnnuler}
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={enCours}
            aria-busy={enCours || undefined}
            className={cn(
              variante === "destructive" &&
                "bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/20",
            )}
            onClick={(evenement) => {
              evenement.preventDefault();
              onConfirmer();
            }}
          >
            {enCours && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
            {libelleConfirmer}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
