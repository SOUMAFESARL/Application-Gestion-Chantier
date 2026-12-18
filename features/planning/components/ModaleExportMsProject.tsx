"use client";

import { useMutation } from "@tanstack/react-query";
import { CircleX, Download, FileCode2, Info, LoaderCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ErreurApi } from "@/lib/api";

import { telechargerExportMsProject } from "../adaptateur";

interface PropsModaleExportMsProject {
  projetId: string;
  nomProjet?: string;
  voitMontants: boolean;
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

export function ModaleExportMsProject({
  projetId,
  nomProjet,
  voitMontants,
  ouverte,
  onFermer,
}: PropsModaleExportMsProject) {
  const t = useTranslations("planning.exportMsProject");
  const [inclureAvancement, setInclureAvancement] = useState(false);
  const [inclureCouts, setInclureCouts] = useState(false);

  const exportMutation = useMutation({
    mutationFn: async () => {
      const blob = await telechargerExportMsProject(projetId, {
        inclureAvancement,
        inclureCouts: voitMontants ? inclureCouts : false,
      });
      const baseSlug = nomProjet ? slugifierNom(nomProjet) : "";
      const dateStr = new Date().toISOString().slice(0, 10);
      const nomFichier = baseSlug
        ? `${t("nomFichier")}-${baseSlug}-${dateStr}.xml`
        : `${t("nomFichier")}-${dateStr}.xml`;

      const url = URL.createObjectURL(blob);
      const lien = document.createElement("a");
      lien.href = url;
      lien.download = nomFichier;
      lien.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    onSuccess: () => {
      toast.success(t("succes"));
      onFermer();
    },
  });

  const messageErreur =
    exportMutation.error instanceof ErreurApi ? exportMutation.error.message : t("erreur");

  return (
    <Dialog
      open={ouverte}
      onOpenChange={(nouvelEtat) => {
        if (!nouvelEtat && !exportMutation.isPending) {
          exportMutation.reset();
          onFermer();
        }
      }}
    >
      <DialogContent className="sm:max-w-[460px]" showCloseButton={!exportMutation.isPending}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileCode2 className="size-4 text-primary-600" aria-hidden="true" />
            <span>{t("titre")}</span>
          </DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <label
            htmlFor="msproject-opt-avancement"
            className="flex cursor-pointer items-start gap-3 rounded-lg border border-solid border-neutral-200 p-3 transition-colors hover:bg-neutral-50"
          >
            <Checkbox
              id="msproject-opt-avancement"
              checked={inclureAvancement}
              onCheckedChange={(etat) => setInclureAvancement(Boolean(etat))}
              className="mt-0.5"
            />
            <span className="space-y-0.5 text-sm">
              <span className="block font-medium text-neutral-900">
                {t("optionAvancementTitre")}
              </span>
              <span className="block text-xs text-neutral-600">{t("optionAvancementAide")}</span>
            </span>
          </label>

          {voitMontants ? (
            <label
              htmlFor="msproject-opt-couts"
              className="flex cursor-pointer items-start gap-3 rounded-lg border border-solid border-neutral-200 p-3 transition-colors hover:bg-neutral-50"
            >
              <Checkbox
                id="msproject-opt-couts"
                checked={inclureCouts}
                onCheckedChange={(etat) => setInclureCouts(Boolean(etat))}
                className="mt-0.5"
              />
              <span className="space-y-0.5 text-sm">
                <span className="block font-medium text-neutral-900">{t("optionCoutsTitre")}</span>
                <span className="block text-xs text-neutral-600">{t("optionCoutsAide")}</span>
              </span>
            </label>
          ) : (
            <Alert variant="information">
              <Info />
              <AlertDescription>{t("noteConfidentielle")}</AlertDescription>
            </Alert>
          )}

          {exportMutation.isError && (
            <Alert variant="erreur">
              <CircleX />
              <AlertDescription>{messageErreur}</AlertDescription>
            </Alert>
          )}
        </div>

        <DialogFooter className="gap-3">
          <Button
            type="button"
            variant="outline"
            disabled={exportMutation.isPending}
            onClick={() => {
              exportMutation.reset();
              onFermer();
            }}
          >
            {t("annuler")}
          </Button>
          <Button
            type="button"
            disabled={exportMutation.isPending}
            onClick={() => exportMutation.mutate()}
          >
            {exportMutation.isPending ? (
              <>
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                <span>{t("exportEnCours")}</span>
              </>
            ) : (
              <>
                <Download aria-hidden="true" />
                <span>{t("exporter")}</span>
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
