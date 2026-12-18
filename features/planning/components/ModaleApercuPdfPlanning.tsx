"use client";

import { useMutation } from "@tanstack/react-query";
import { CircleX, Download, LoaderCircle, Printer } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ErreurApi } from "@/lib/api";

import { telechargerPdfPlanningA3 } from "../adaptateur";

interface PropsModaleApercuPdfPlanning {
  projetId: string;
  nomProjet?: string;
  /** Identifiants feuilles/cibles si un filtre est actif dans le Gantt, sinon `undefined`. */
  elementsIds?: string[];
  ouverte: boolean;
  onFermer: () => void;
}

function slugifierNom(valeur: string): string {
  return valeur
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function ModaleApercuPdfPlanning({
  projetId,
  nomProjet,
  elementsIds,
  ouverte,
  onFermer,
}: PropsModaleApercuPdfPlanning) {
  const t = useTranslations("planning.pdfA3");
  const cadre = useRef<HTMLIFrameElement>(null);

  const generation = useMutation({
    mutationFn: async (ids: string[] | undefined) => {
      const blob = await telechargerPdfPlanningA3(projetId, ids);
      const baseSlug = nomProjet ? slugifierNom(nomProjet) : "";
      const nomFichier = baseSlug
        ? `${t("nomFichier")}-${baseSlug}-${new Date().toISOString().slice(0, 10)}.pdf`
        : `${t("nomFichier")}-${new Date().toISOString().slice(0, 10)}.pdf`;
      return {
        url: URL.createObjectURL(blob),
        nomFichier,
      };
    },
  });

  const { mutate, reset } = generation;
  useEffect(() => {
    if (!ouverte) {
      reset();
      return;
    }
    mutate(elementsIds);
  }, [elementsIds, mutate, ouverte, reset]);

  const url = generation.data?.url;
  useEffect(() => {
    if (!url) return;
    return () => URL.revokeObjectURL(url);
  }, [url]);

  const telecharger = useCallback(() => {
    if (!generation.data) return;
    const lien = document.createElement("a");
    lien.href = generation.data.url;
    lien.download = generation.data.nomFichier;
    lien.click();
  }, [generation.data]);

  const imprimer = useCallback(() => {
    if (!generation.data) return;
    try {
      cadre.current?.contentWindow?.focus();
      cadre.current?.contentWindow?.print();
    } catch {
      window.open(generation.data.url, "_blank", "noopener");
    }
  }, [generation.data]);

  const messageErreur =
    generation.error instanceof ErreurApi ? generation.error.message : t("erreur");

  return (
    <Dialog
      open={ouverte}
      onOpenChange={(nouvelEtat) => {
        if (!nouvelEtat && !generation.isPending) {
          onFermer();
        }
      }}
    >
      <DialogContent
        className={
          generation.isSuccess
            ? "flex h-[90dvh] flex-col sm:max-w-[960px]"
            : "sm:max-w-[460px]"
        }
        showCloseButton={!generation.isPending}
      >
        <DialogHeader>
          <DialogTitle>
            {nomProjet ? t("titreProjet", { projet: nomProjet }) : t("titre")}
          </DialogTitle>
          <DialogDescription>
            {generation.isPending ? t("descriptionEnCours") : t("descriptionPret")}
          </DialogDescription>
        </DialogHeader>

        {generation.isSuccess ? (
          <>
            <iframe
              ref={cadre}
              src={generation.data.url}
              title={t("titreCadre")}
              className="min-h-0 w-full flex-1 rounded-md border border-solid border-neutral-200 bg-neutral-100"
            />
            <DialogFooter className="gap-3">
              <Button type="button" variant="outline" onClick={onFermer}>
                {t("fermer")}
              </Button>
              <Button type="button" variant="outline" onClick={telecharger}>
                <Download aria-hidden="true" />
                {t("telecharger")}
              </Button>
              <Button type="button" onClick={imprimer}>
                <Printer aria-hidden="true" />
                {t("imprimer")}
              </Button>
            </DialogFooter>
          </>
        ) : generation.isPending ? (
          <div className="flex justify-center py-6" role="status" aria-live="polite">
            <LoaderCircle className="size-8 animate-spin text-primary-600" aria-hidden="true" />
          </div>
        ) : (
          <>
            <Alert variant="erreur">
              <CircleX />
              <AlertDescription>{messageErreur}</AlertDescription>
            </Alert>
            <DialogFooter className="gap-3">
              <Button type="button" variant="outline" onClick={onFermer}>
                {t("fermer")}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
