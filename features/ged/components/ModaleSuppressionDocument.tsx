"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, AlertTriangle, Link2Off, LoaderCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useDroits } from "@/features/habilitations";
import { ErreurApi } from "@/lib/api";

import { supprimerDocumentGed } from "../adaptateur";
import {
  CLE_TOUS_PARTAGES_GLOBAUX_GED,
  CLE_TOUTES_LISTES_DOCUMENTS_GED,
  CLE_TOUTES_STATISTIQUES_GED,
  cleDetailDocumentGed,
} from "../cles";
import { peutSupprimerDocument } from "../regles";
import type { DocumentGed } from "../types";
import {
  LONGUEUR_MAX_MOTIF_SUPPRESSION,
  schemaSuppressionDocument,
} from "../validations";

interface Props {
  ouverte: boolean;
  document: DocumentGed | null;
  onFermer: () => void;
  onSupprime?: (documentId: string) => void;
}

/**
 * Confirmation accessible (AlertDialog) avant suppression logique d'un document manuel,
 * avec alerte explicite si des liens de partage actifs seront immédiatement coupés.
 */
export function ModaleSuppressionDocument({
  ouverte,
  document,
  onFermer,
  onSupprime,
}: Props) {
  const t = useTranslations("ged");
  const queryClient = useQueryClient();
  const { droits } = useDroits();

  const [motif, setMotif] = useState("");
  const [erreurMotif, setErreurMotif] = useState<string | null>(null);
  const [erreurGlobale, setErreurGlobale] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: async () => {
      if (!document) return;
      await supprimerDocumentGed(document.id, motif);
    },
    onSuccess: () => {
      if (!document) return;
      const docId = document.id;
      void queryClient.invalidateQueries({ queryKey: CLE_TOUTES_LISTES_DOCUMENTS_GED });
      void queryClient.invalidateQueries({ queryKey: CLE_TOUTES_STATISTIQUES_GED });
      void queryClient.invalidateQueries({ queryKey: CLE_TOUS_PARTAGES_GLOBAUX_GED });
      void queryClient.invalidateQueries({ queryKey: cleDetailDocumentGed(docId) });
      toast.success(t("suppression.succes", { nom: document.nom }));
      setMotif("");
      setErreurMotif(null);
      setErreurGlobale(null);
      onSupprime?.(docId);
      onFermer();
    },
    onError: (erreur) => {
      setErreurGlobale(
        erreur instanceof ErreurApi ? erreur.message : t("apiIndisponible.description"),
      );
    },
  });

  if (!document) return null;

  const estAutomatique = document.estAutomatique;
  const projetClos = document.projetModifiable === false;
  const autorise = !estAutomatique && !projetClos && peutSupprimerDocument(droits, document);
  const partagesActifs = document.nbPartagesActifs ?? 0;

  function confirmer() {
    setErreurMotif(null);
    setErreurGlobale(null);
    const schema = schemaSuppressionDocument({
      motifTropLong: t("validation.champTropLong", {
        max: LONGUEUR_MAX_MOTIF_SUPPRESSION,
      }),
    });
    const analyse = schema.safeParse({ motif });
    if (!analyse.success) {
      setErreurMotif(analyse.error.issues[0]?.message ?? null);
      return;
    }
    mutation.mutate();
  }

  function fermerProprement() {
    if (mutation.isPending) return;
    setMotif("");
    setErreurMotif(null);
    setErreurGlobale(null);
    onFermer();
  }

  return (
    <AlertDialog open={ouverte} onOpenChange={(etat) => !etat && fermerProprement()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <AlertTriangle className="size-4.5 shrink-0 text-erreur" aria-hidden="true" />
            <span>{t("suppression.titre")}</span>
          </AlertDialogTitle>
          <AlertDialogDescription>
            {estAutomatique
              ? t("suppression.automatiqueDescription")
              : projetClos
                ? t("erreurs.projetClosLectureSeule")
                : t.rich("suppression.confirmation", {
                    nom: document.nom,
                    versions: Math.max(1, document.nombreVersions),
                    fort: (chunks) => <strong className="text-neutral-900">{chunks}</strong>,
                  })}
          </AlertDialogDescription>
        </AlertDialogHeader>

        {erreurGlobale && (
          <Alert variant="erreur">
            <AlertCircle aria-hidden="true" />
            <AlertDescription>{erreurGlobale}</AlertDescription>
          </Alert>
        )}

        {estAutomatique ? (
          <Alert variant="avertissement" fermable={false}>
            <AlertTitle>{t("suppression.automatiqueTitre")}</AlertTitle>
            <AlertDescription>{t("suppression.automatiqueDescription")}</AlertDescription>
          </Alert>
        ) : projetClos ? (
          <Alert variant="avertissement" fermable={false}>
            <AlertDescription>{t("erreurs.projetClosLectureSeule")}</AlertDescription>
          </Alert>
        ) : (
          <div className="flex flex-col gap-3">
            {partagesActifs > 0 && (
              <Alert variant="avertissement" fermable={false}>
                <Link2Off aria-hidden="true" />
                <AlertDescription>
                  {t("suppression.avertissementPartagesActifs", { count: partagesActifs })}
                </AlertDescription>
              </Alert>
            )}

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="ged-suppression-motif">{t("suppression.champMotif")}</Label>
              <Textarea
                id="ged-suppression-motif"
                value={motif}
                onChange={(e) => {
                  setMotif(e.target.value);
                  if (erreurMotif) setErreurMotif(null);
                }}
                placeholder={t("suppression.placeholderMotif")}
                disabled={mutation.isPending}
                aria-invalid={Boolean(erreurMotif)}
              />
              {erreurMotif && (
                <p className="m-0 text-xs font-medium text-erreur">{erreurMotif}</p>
              )}
            </div>
          </div>
        )}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={mutation.isPending} onClick={fermerProprement}>
            {t("actions.annuler")}
          </AlertDialogCancel>
          {!estAutomatique && !projetClos && (
            <AlertDialogAction
              disabled={mutation.isPending || autorise === false}
              aria-busy={mutation.isPending || undefined}
              className="bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/20"
              onClick={(evenement) => {
                evenement.preventDefault();
                confirmer();
              }}
            >
              {mutation.isPending && (
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              )}
              {t("suppression.confirmer")}
            </AlertDialogAction>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
