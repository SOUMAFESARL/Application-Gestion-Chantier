"use client";

import { useMutation } from "@tanstack/react-query";
import {
  AlertTriangle,
  CircleX,
  Download,
  ExternalLink,
  LoaderCircle,
  Maximize2,
  Printer,
  RefreshCw,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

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
import { Label } from "@/components/ui/label";
import { SelecteurDate } from "@/components/ui/SelecteurDate";
import { ErreurApi } from "@/lib/api";
import { cn } from "@/lib/utils";

import { telechargerPdfPlanning } from "../adaptateur";
import {
  bornerDateFinPdf,
  calculerPeriodeInitialePdf,
  compterUnitesPeriodePdf,
  ECHELLES_GANTT,
  FORMATS_PDF_PLANNING,
  PLAFONDS_PDF_PLANNING,
} from "../regles";
import type {
  EchelleGantt,
  FormatPdfPlanning,
  OptionsPdfPlanning,
  PerimetrePdfPlanning,
} from "../types";

export interface PropsModaleApercuPdfPlanning {
  projetId: string;
  nomProjet?: string;
  formatInitial: FormatPdfPlanning;
  echelleInitiale: EchelleGantt;
  aujourdhui: string;
  projetDebut: string | null;
  projetFin: string | null;
  /** Identifiants visibles dans la vue courante du Gantt (filtres + branches dépliées). */
  elementsIdsVueActuelle: string[];
  /** Vrai si au moins un filtre ou un repli de branche est actif à l'écran. */
  vueActuelleDifferente: boolean;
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

function empreinteOptions(options: OptionsPdfPlanning): string {
  return JSON.stringify([
    options.formatPapier,
    options.echelle,
    options.dateDebut,
    options.dateFin,
    options.afficherDependances,
    options.vueExacte ?? false,
    options.elementsIds ?? null,
  ]);
}

export function ModaleApercuPdfPlanning({
  projetId,
  nomProjet,
  formatInitial,
  echelleInitiale,
  aujourdhui,
  projetDebut,
  projetFin,
  elementsIdsVueActuelle,
  vueActuelleDifferente,
  ouverte,
  onFermer,
}: PropsModaleApercuPdfPlanning) {
  const t = useTranslations("planning.pdf");
  const tEchelles = useTranslations("planning.echelles");
  const idDep = useId();
  const idDebut = useId();
  const idFin = useId();

  const cadre = useRef<HTMLIFrameElement>(null);
  const cadrePleinEcran = useRef<HTMLIFrameElement>(null);

  const [etatInitial] = useState(() => {
    const periode = calculerPeriodeInitialePdf({
      aujourdhui,
      projetDebut,
      projetFin,
      format: formatInitial,
      echelle: echelleInitiale,
    });
    const perimetreInit: PerimetrePdfPlanning = vueActuelleDifferente ? "VUE_ACTUELLE" : "COMPLET";
    const optionsInit: OptionsPdfPlanning = {
      formatPapier: formatInitial,
      echelle: echelleInitiale,
      dateDebut: periode.dateDebut,
      dateFin: periode.dateFin,
      afficherDependances: true,
      elementsIds: perimetreInit === "VUE_ACTUELLE" ? elementsIdsVueActuelle : undefined,
      vueExacte: perimetreInit === "VUE_ACTUELLE",
    };
    return {
      format: formatInitial,
      echelle: echelleInitiale,
      dateDebut: periode.dateDebut,
      dateFin: periode.dateFin,
      perimetre: perimetreInit,
      optionsInit,
    };
  });

  const [formatPapier, setFormatPapier] = useState<FormatPdfPlanning>(etatInitial.format);
  const [echelle, setEchelle] = useState<EchelleGantt>(etatInitial.echelle);
  const [dateDebut, setDateDebut] = useState<string>(etatInitial.dateDebut);
  const [dateFin, setDateFin] = useState<string>(etatInitial.dateFin);
  const [perimetre, setPerimetre] = useState<PerimetrePdfPlanning>(etatInitial.perimetre);
  const [afficherDependances, setAfficherDependances] = useState<boolean>(true);
  const [pdfPleinEcran, setPdfPleinEcran] = useState<boolean>(false);
  const [derniereEmpreinte, setDerniereEmpreinte] = useState<string | null>(null);

  const plafond = PLAFONDS_PDF_PLANNING[formatPapier][echelle];
  const dateFinMax = useMemo(
    () => (dateDebut ? bornerDateFinPdf(dateDebut, formatPapier, echelle) : ""),
    [dateDebut, echelle, formatPapier],
  );
  const nbUnites = useMemo(
    () => (dateDebut && dateFin ? compterUnitesPeriodePdf(dateDebut, dateFin, echelle) : 0),
    [dateDebut, dateFin, echelle],
  );

  const ordreInvalide = Boolean(dateDebut && dateFin && dateFin < dateDebut);
  const depassementPlafond = !ordreInvalide && nbUnites > plafond;
  const datesManquantes = !dateDebut || !dateFin;
  const reglagesValides = !datesManquantes && !ordreInvalide && !depassementPlafond;

  const optionsCourantes = useMemo<OptionsPdfPlanning>(
    () => ({
      formatPapier,
      echelle,
      dateDebut,
      dateFin,
      afficherDependances,
      elementsIds: perimetre === "VUE_ACTUELLE" ? elementsIdsVueActuelle : undefined,
      vueExacte: perimetre === "VUE_ACTUELLE",
    }),
    [
      afficherDependances,
      dateDebut,
      dateFin,
      echelle,
      elementsIdsVueActuelle,
      formatPapier,
      perimetre,
    ],
  );

  const empreinteCourante = useMemo(() => empreinteOptions(optionsCourantes), [optionsCourantes]);
  const apercuObsolete = derniereEmpreinte !== null && derniereEmpreinte !== empreinteCourante;

  const generation = useMutation({
    mutationFn: async (options: OptionsPdfPlanning) => {
      const blob = await telechargerPdfPlanning(projetId, options);
      const baseSlug = nomProjet ? slugifierNom(nomProjet) : "";
      const prefixe = t("nomFichier", { format: options.formatPapier.toLowerCase() });
      const dateJour = new Date().toISOString().slice(0, 10);
      const nomFichier = baseSlug
        ? `${prefixe}-${baseSlug}-${dateJour}.pdf`
        : `${prefixe}-${dateJour}.pdf`;
      return {
        url: URL.createObjectURL(blob),
        nomFichier,
        empreinte: empreinteOptions(options),
      };
    },
    onSuccess: (resultat) => {
      setDerniereEmpreinte(resultat.empreinte);
    },
  });

  const { mutate } = generation;
  const optionsInitiales = etatInitial.optionsInit;

  useEffect(() => {
    if (!ouverte) return;
    mutate(optionsInitiales);
  }, [mutate, optionsInitiales, ouverte]);

  const url = generation.data?.url;
  useEffect(() => {
    if (!url) return;
    return () => URL.revokeObjectURL(url);
  }, [url]);

  // Touche Échap pour quitter le mode plein écran PDF (en phase de capture pour ne pas fermer le Gantt plein écran)
  useEffect(() => {
    if (!pdfPleinEcran) return;
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setPdfPleinEcran(false);
      }
    };
    window.addEventListener("keydown", surTouche, true);
    return () => window.removeEventListener("keydown", surTouche, true);
  }, [pdfPleinEcran]);

  const changerFormat = useCallback(
    (nouveauFormat: FormatPdfPlanning) => {
      setFormatPapier(nouveauFormat);
      if (dateDebut && dateFin) {
        const nouveauPlafond = PLAFONDS_PDF_PLANNING[nouveauFormat][echelle];
        if (compterUnitesPeriodePdf(dateDebut, dateFin, echelle) > nouveauPlafond) {
          setDateFin(bornerDateFinPdf(dateDebut, nouveauFormat, echelle));
        }
      }
    },
    [dateDebut, dateFin, echelle],
  );

  const changerEchelle = useCallback(
    (nouvelleEchelle: EchelleGantt) => {
      setEchelle(nouvelleEchelle);
      if (dateDebut && dateFin) {
        const nouveauPlafond = PLAFONDS_PDF_PLANNING[formatPapier][nouvelleEchelle];
        if (compterUnitesPeriodePdf(dateDebut, dateFin, nouvelleEchelle) > nouveauPlafond) {
          setDateFin(bornerDateFinPdf(dateDebut, formatPapier, nouvelleEchelle));
        }
      }
    },
    [dateDebut, dateFin, formatPapier],
  );

  const changerDateDebut = useCallback(
    (nouvelleDate: string) => {
      setDateDebut(nouvelleDate);
      if (nouvelleDate && (!dateFin || dateFin < nouvelleDate)) {
        setDateFin(bornerDateFinPdf(nouvelleDate, formatPapier, echelle));
      }
    },
    [dateFin, echelle, formatPapier],
  );

  const ajusterAuMaximum = useCallback(() => {
    if (dateFinMax) {
      setDateFin(dateFinMax);
    }
  }, [dateFinMax]);

  const actualiserApercu = useCallback(() => {
    if (!reglagesValides || generation.isPending) return;
    generation.mutate(optionsCourantes);
  }, [generation, optionsCourantes, reglagesValides]);

  const telecharger = useCallback(() => {
    if (!generation.data) return;
    const lien = document.createElement("a");
    lien.href = generation.data.url;
    lien.download = generation.data.nomFichier;
    lien.click();
  }, [generation.data]);

  const imprimer = useCallback(
    (cible: "modale" | "pleinEcran") => {
      if (!generation.data) return;
      const iframe = cible === "pleinEcran" ? cadrePleinEcran.current : cadre.current;
      try {
        iframe?.contentWindow?.focus();
        iframe?.contentWindow?.print();
      } catch {
        window.open(generation.data.url, "_blank", "noopener");
      }
    },
    [generation.data],
  );

  const messageErreur =
    generation.error instanceof ErreurApi ? generation.error.message : t("erreur");

  const titreDocument = nomProjet
    ? t("titreProjet", { format: formatPapier, projet: nomProjet })
    : t("titre", { format: formatPapier });

  const libelleUnite = t(`unites.${echelle}`);

  return (
    <>
      <Dialog
        open={ouverte && !pdfPleinEcran}
        onOpenChange={(nouvelEtat) => {
          if (!nouvelEtat && !pdfPleinEcran && !generation.isPending) {
            onFermer();
          }
        }}
      >
        <DialogContent
          className="flex h-[92dvh] flex-col gap-3 sm:max-w-[1120px]"
          showCloseButton={!generation.isPending}
        >
          <DialogHeader>
            <DialogTitle>{titreDocument}</DialogTitle>
            <DialogDescription>
              {generation.isPending ? t("descriptionEnCours") : t("description")}
            </DialogDescription>
          </DialogHeader>

          {/* Panneau de réglages avant impression */}
          <div className="flex flex-col gap-2.5 rounded-md border border-solid border-neutral-200 bg-neutral-50 px-3.5 py-2.5">
            <div className="flex flex-wrap items-end gap-x-4 gap-y-2.5">
              {/* Format A3 / A4 */}
              <div className="flex flex-col gap-1">
                <span className="text-xs font-medium text-neutral-600">{t("champFormat")}</span>
                <div
                  role="group"
                  aria-label={t("champFormat")}
                  className="inline-flex h-9 items-center rounded-md border border-solid border-neutral-200 bg-neutral-0 p-0.5"
                >
                  {FORMATS_PDF_PLANNING.map((opt) => {
                    const actif = formatPapier === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        aria-pressed={actif}
                        onClick={() => changerFormat(opt)}
                        className={cn(
                          "h-full cursor-pointer rounded border-0 px-2.5 text-xs font-medium transition-colors",
                          actif
                            ? "bg-primary-500 text-neutral-0 shadow-xs"
                            : "bg-transparent text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900",
                        )}
                      >
                        {t(`formats.${opt}`)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Échelle Jour / Semaine / Mois / Trimestre */}
              <div className="flex flex-col gap-1">
                <span className="text-xs font-medium text-neutral-600">{t("champEchelle")}</span>
                <div
                  role="group"
                  aria-label={t("champEchelle")}
                  className="inline-flex h-9 items-center rounded-md border border-solid border-neutral-200 bg-neutral-0 p-0.5"
                >
                  {ECHELLES_GANTT.map((opt) => {
                    const actif = echelle === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        aria-pressed={actif}
                        onClick={() => changerEchelle(opt)}
                        className={cn(
                          "h-full cursor-pointer rounded border-0 px-2.5 text-xs font-medium transition-colors",
                          actif
                            ? "bg-primary-500 text-neutral-0 shadow-xs"
                            : "bg-transparent text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900",
                        )}
                      >
                        {tEchelles(opt)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Période Du / Au */}
              <div className="flex flex-wrap items-end gap-2">
                <div className="flex flex-col gap-1">
                  <Label htmlFor={idDebut} className="text-xs font-medium text-neutral-600">
                    {t("champDebut")}
                  </Label>
                  <SelecteurDate
                    id={idDebut}
                    valeur={dateDebut}
                    onChange={changerDateDebut}
                    effacable={false}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor={idFin} className="text-xs font-medium text-neutral-600">
                    {t("champFin")}
                  </Label>
                  <SelecteurDate
                    id={idFin}
                    valeur={dateFin}
                    onChange={setDateFin}
                    auPlusTot={dateDebut || undefined}
                    effacable={false}
                  />
                </div>
              </div>

              {/* Compteur en temps réel */}
              <div className="flex h-9 items-center">
                <span
                  className={cn(
                    "inline-flex items-center rounded-md border border-solid px-2.5 py-1 text-xs font-medium tabular-nums",
                    depassementPlafond || ordreInvalide
                      ? "border-erreur/40 bg-erreur-fond text-erreur"
                      : "border-neutral-200 bg-neutral-0 text-neutral-700",
                  )}
                >
                  {t("compteurUnites", {
                    nb: nbUnites,
                    max: plafond,
                    unite: libelleUnite,
                  })}
                </span>
              </div>
            </div>

            {/* Seconde ligne : Périmètre + Dépendances + Actualiser */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-0 border-t border-solid border-neutral-200/80 pt-2">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                {/* Périmètre Vue actuelle / Planning complet */}
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-neutral-600">
                    {t("champPerimetre")}
                  </span>
                  <div
                    role="group"
                    aria-label={t("champPerimetre")}
                    className="inline-flex h-8 items-center rounded-md border border-solid border-neutral-200 bg-neutral-0 p-0.5"
                  >
                    <button
                      type="button"
                      aria-pressed={perimetre === "VUE_ACTUELLE"}
                      onClick={() => setPerimetre("VUE_ACTUELLE")}
                      className={cn(
                        "h-full cursor-pointer rounded border-0 px-2.5 text-xs font-medium transition-colors",
                        perimetre === "VUE_ACTUELLE"
                          ? "bg-primary-500 text-neutral-0 shadow-xs"
                          : "bg-transparent text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900",
                      )}
                    >
                      {t("perimetreVueActuelle")}
                    </button>
                    <button
                      type="button"
                      aria-pressed={perimetre === "COMPLET"}
                      onClick={() => setPerimetre("COMPLET")}
                      className={cn(
                        "h-full cursor-pointer rounded border-0 px-2.5 text-xs font-medium transition-colors",
                        perimetre === "COMPLET"
                          ? "bg-primary-500 text-neutral-0 shadow-xs"
                          : "bg-transparent text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900",
                      )}
                    >
                      {t("perimetreComplet")}
                    </button>
                  </div>
                </div>

                {/* Option liens de dépendance */}
                <div className="flex items-center gap-2">
                  <Checkbox
                    id={idDep}
                    checked={afficherDependances}
                    onCheckedChange={(etat) => setAfficherDependances(etat === true)}
                  />
                  <Label
                    htmlFor={idDep}
                    className="cursor-pointer text-xs font-medium text-neutral-700"
                  >
                    {t("afficherDependances")}
                  </Label>
                </div>
              </div>

              <Button
                type="button"
                variant={apercuObsolete ? "default" : "outline"}
                size="sm"
                disabled={!reglagesValides || generation.isPending}
                onClick={actualiserApercu}
                className="h-8 gap-1.5"
              >
                <RefreshCw
                  className={cn("size-3.5", generation.isPending && "animate-spin")}
                  aria-hidden="true"
                />
                <span>{t("actualiserApercu")}</span>
              </Button>
            </div>
          </div>

          {/* Alerte de dépassement ou d'inversion de période juste sous les réglages */}
          {ordreInvalide && (
            <Alert variant="erreur" fermable={false}>
              <CircleX aria-hidden="true" />
              <AlertDescription>{t("erreurOrdreDates")}</AlertDescription>
            </Alert>
          )}
          {depassementPlafond && (
            <Alert variant="avertissement" fermable={false}>
              <AlertTriangle aria-hidden="true" />
              <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {t("erreurPlafond", {
                    nb: nbUnites,
                    max: plafond,
                    unite: libelleUnite,
                    format: formatPapier,
                  })}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={ajusterAuMaximum}
                  className="h-7 shrink-0 text-xs"
                >
                  {t("ajusterAuMaximum")}
                </Button>
              </AlertDescription>
            </Alert>
          )}

          {/* Zone d'aperçu PDF (conforme au module Documents avec barre Plein écran) */}
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-md border border-solid border-neutral-200 bg-neutral-100">
            {generation.isPending ? (
              <div
                className="flex flex-1 flex-col items-center justify-center gap-2 py-8 text-xs text-neutral-500"
                role="status"
                aria-live="polite"
              >
                <LoaderCircle className="size-8 animate-spin text-primary-600" aria-hidden="true" />
                <span>{t("descriptionEnCours")}</span>
              </div>
            ) : generation.isError ? (
              <div className="flex flex-1 items-center justify-center p-4">
                <Alert variant="erreur" fermable={false} className="max-w-lg">
                  <CircleX aria-hidden="true" />
                  <AlertDescription>{messageErreur}</AlertDescription>
                </Alert>
              </div>
            ) : generation.data ? (
              <>
                <div className="flex items-center justify-between gap-2 border-0 border-b border-solid border-neutral-200 bg-neutral-50 px-3 py-1.5">
                  <span className="truncate text-xs text-neutral-600">
                    {apercuObsolete ? t("bandeauObsolete") : t("descriptionPret")}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setPdfPleinEcran(true)}
                    aria-label={t("ouvrirPleinEcran")}
                    className="h-7 shrink-0 gap-1.5 text-xs"
                  >
                    <Maximize2 className="size-3.5" aria-hidden="true" />
                    <span>{t("ouvrirPleinEcran")}</span>
                  </Button>
                </div>
                <iframe
                  ref={cadre}
                  src={`${generation.data.url}#toolbar=1&navpanes=0`}
                  title={t("titreCadre")}
                  className="min-h-0 w-full flex-1 border-0 bg-white"
                />
              </>
            ) : null}
          </div>

          <DialogFooter className="gap-2 sm:gap-3">
            <Button type="button" variant="outline" onClick={onFermer}>
              {t("fermer")}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={!generation.data || generation.isPending}
              onClick={telecharger}
            >
              <Download aria-hidden="true" />
              {t("telecharger")}
            </Button>
            <Button
              type="button"
              disabled={!generation.data || generation.isPending}
              onClick={() => imprimer("modale")}
            >
              <Printer aria-hidden="true" />
              {t("imprimer")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Mode plein écran PDF — conforme à la visionneuse Documents (`TiroirDetailDocument`) */}
      {generation.data &&
        pdfPleinEcran &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={titreDocument}
            className="pointer-events-auto fixed inset-0 z-[70] flex flex-col bg-neutral-900/95 p-3 sm:p-5"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-md bg-card px-4 py-2.5 shadow-sm">
              <p className="m-0 min-w-0 truncate text-sm font-semibold text-neutral-900">
                {titreDocument}
              </p>
              <div className="flex items-center gap-2">
                <Button type="button" variant="outline" size="sm" asChild>
                  <a href={generation.data.url} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="size-4" aria-hidden="true" />
                    <span>{t("ouvrirOnglet")}</span>
                  </a>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => imprimer("pleinEcran")}
                >
                  <Printer className="size-4" aria-hidden="true" />
                  <span>{t("imprimer")}</span>
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={telecharger}>
                  <Download className="size-4" aria-hidden="true" />
                  <span>{t("telecharger")}</span>
                </Button>
                <Button type="button" size="sm" onClick={() => setPdfPleinEcran(false)}>
                  {t("fermerPleinEcran")}
                </Button>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-auto rounded-md bg-white shadow-lg">
              <iframe
                ref={cadrePleinEcran}
                src={`${generation.data.url}#toolbar=1&navpanes=1`}
                title={titreDocument}
                className="pointer-events-auto block h-full w-full border-0 bg-white"
              />
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
