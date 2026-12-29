"use client";

import {
  Download,
  ExternalLink,
  FileWarning,
  LoaderCircle,
  Maximize2,
  Printer,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";

import { VisionneusePhotos } from "@/components/metier/VisionneusePhotos";
import { Button } from "@/components/ui/button";
import { ErreurApi } from "@/lib/api";
import {
  declencherTelechargementDocument,
  extraireExtensionDocument,
  typeApercuDocumentGenerique,
  type TypeApercuDocument,
} from "@/lib/format/apercuDocument";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ *
 * 1. Overlay plein écran canonique (modèle `TiroirDetailDocument`).
 * ------------------------------------------------------------------ */

export interface PropsVisionneusePdfPleinEcran {
  ouverte: boolean;
  titre: string;
  url: string | null;
  enChargement?: boolean;
  erreur?: string | null;
  nonSupporteExtension?: string | null;
  telechargementEnCours?: boolean;
  onTelecharger?: () => void;
  onImprimer?: (iframe: HTMLIFrameElement | null) => void;
  onFermer: () => void;
}

/**
 * Visionneuse plein écran unifiée (modèle Documents → Détail & Versions) :
 * - barre d'en-tête avec titre, ouverture nouvel onglet, impression optionnelle,
 *   téléchargement et fermeture (touche Échap incluse) ;
 * - aperçu PDF plein écran ou message explicite si l'extension n'est pas prévisualisable.
 */
export function VisionneusePdfPleinEcran({
  ouverte,
  titre,
  url,
  enChargement = false,
  erreur = null,
  nonSupporteExtension = null,
  telechargementEnCours = false,
  onTelecharger,
  onImprimer,
  onFermer,
}: PropsVisionneusePdfPleinEcran) {
  const t = useTranslations("uiGenerique.apercuDocument");
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    if (!ouverte) return;
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onFermer();
      }
    };
    window.addEventListener("keydown", surTouche, true);
    return () => window.removeEventListener("keydown", surTouche, true);
  }, [ouverte, onFermer]);

  if (!ouverte || typeof document === "undefined") return null;

  const estNonSupporte = Boolean(nonSupporteExtension !== null);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={titre}
      className="pointer-events-auto fixed inset-0 z-[70] flex flex-col bg-neutral-900/95 p-3 sm:p-5"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-md bg-card px-4 py-2.5 shadow-sm">
        <p className="m-0 min-w-0 flex-1 truncate text-sm font-semibold text-neutral-900">
          {titre}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {!estNonSupporte && url && (
            <Button type="button" variant="outline" size="sm" asChild>
              <a href={url} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="size-4" aria-hidden="true" />
                <span>{t("ouvrirOnglet")}</span>
              </a>
            </Button>
          )}
          {!estNonSupporte && url && onImprimer && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onImprimer(iframeRef.current)}
            >
              <Printer className="size-4" aria-hidden="true" />
              <span>{t("imprimer")}</span>
            </Button>
          )}
          {onTelecharger && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={telechargementEnCours}
              onClick={onTelecharger}
            >
              {telechargementEnCours ? (
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="size-4" aria-hidden="true" />
              )}
              <span>{t("telecharger")}</span>
            </Button>
          )}
          <Button type="button" size="sm" onClick={onFermer}>
            {t("fermerPleinEcran")}
          </Button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto rounded-md bg-white shadow-lg">
        {estNonSupporte ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-neutral-100 text-neutral-600">
              <FileWarning className="size-6" aria-hidden="true" />
            </span>
            <p className="m-0 text-base font-semibold text-neutral-900">
              {t("indisponibleTitre")}
            </p>
            <p className="m-0 max-w-md text-sm text-neutral-600">
              {t("indisponibleDescription", {
                extension: nonSupporteExtension || t("extensionInconnue"),
              })}
            </p>
            {onTelecharger && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={telechargementEnCours}
                onClick={onTelecharger}
              >
                {telechargementEnCours ? (
                  <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="size-4" aria-hidden="true" />
                )}
                <span>{t("telecharger")}</span>
              </Button>
            )}
          </div>
        ) : enChargement ? (
          <div className="flex h-full items-center justify-center gap-2 text-sm text-neutral-600">
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            <span>{t("chargement")}</span>
          </div>
        ) : erreur || !url ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
            <p className="m-0 text-sm text-erreur">{erreur || t("erreur")}</p>
            {onTelecharger && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={telechargementEnCours}
                onClick={onTelecharger}
              >
                <Download className="size-4" aria-hidden="true" />
                <span>{t("telecharger")}</span>
              </Button>
            )}
          </div>
        ) : (
          <iframe
            ref={iframeRef}
            src={`${url}#toolbar=1&navpanes=1`}
            title={titre}
            className="pointer-events-auto block h-full w-full border-0 bg-white"
          />
        )}
      </div>
    </div>,
    document.body,
  );
}

/* ------------------------------------------------------------------ *
 * 2. Cadre d'aperçu intégré + bascule plein écran (PDF & Image).
 * ------------------------------------------------------------------ */

export interface PropsApercuDocumentIntegre {
  nom: string;
  nomFichier?: string | null;
  mimeType?: string | null;
  /** Forcer explicitement le format si déjà connu (ex. PDF généré). */
  formatForce?: TypeApercuDocument;
  url: string | null;
  enChargement?: boolean;
  erreur?: boolean;
  messageErreur?: string;
  /** Suspend le rendu `<iframe>` (ex. pendant l'animation d'ouverture d'un tiroir). */
  suspendrePdf?: boolean;
  /** Hauteur du cadre intégré (ex. `"h-[420px]"`, `"h-[580px]"`, `"min-h-0 flex-1"`). */
  classeCorps?: string;
  /** Afficher l'en-tête au-dessus du cadre (défaut : `true`). */
  afficherEnTete?: boolean;
  libelleEnTete?: string;
  className?: string;
  telechargementEnCours?: boolean;
  onTelecharger?: () => void;
  onImprimer?: (iframe: HTMLIFrameElement | null) => void;
  onPleinEcranChange?: (actif: boolean) => void;
  categoriePhoto?: string;
  elementLibelle?: string;
  iframeRef?: RefObject<HTMLIFrameElement | null>;
}

/**
 * Aperçu direct intégré canonique (modèle Documents → Détail d'un document) :
 * - PDF dans un cadre avec barre « Ouvrir en plein écran » ;
 * - Image cliquable ouvrant `VisionneusePhotos` ;
 * - Extension non prévisualisable (`.dwg`, `.docx`, `.xlsx`…) : message explicite + téléchargement.
 */
export function ApercuDocumentIntegre({
  nom,
  nomFichier,
  mimeType,
  formatForce,
  url,
  enChargement = false,
  erreur = false,
  messageErreur,
  suspendrePdf = false,
  classeCorps = "h-[420px]",
  afficherEnTete = true,
  libelleEnTete,
  className,
  telechargementEnCours = false,
  onTelecharger,
  onImprimer,
  onPleinEcranChange,
  categoriePhoto,
  elementLibelle,
  iframeRef,
}: PropsApercuDocumentIntegre) {
  const t = useTranslations("uiGenerique.apercuDocument");
  const [pleinEcranPdf, setPleinEcranPdf] = useState(false);
  const [visionneuseImageOuverte, setVisionneuseImageOuverte] = useState(false);

  const format =
    formatForce !== undefined
      ? formatForce
      : typeApercuDocumentGenerique(mimeType, nomFichier ?? nom);
  const extension = extraireExtensionDocument(nomFichier ?? nom);

  function basculerPleinEcranPdf(actif: boolean) {
    setPleinEcranPdf(actif);
    onPleinEcranChange?.(actif);
  }

  return (
    <>
      <div
        className={cn(
          "flex flex-col gap-2 rounded-lg border border-neutral-200 bg-neutral-50/70 p-3",
          className,
        )}
      >
        {afficherEnTete && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-neutral-600">
              {libelleEnTete || t("titre")}
            </span>
            {format === "image" && url && !enChargement && !erreur && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setVisionneuseImageOuverte(true)}
              >
                <Maximize2 className="size-3.5" aria-hidden="true" />
                <span>{t("ouvrirPleinEcran")}</span>
              </Button>
            )}
            {format === "pdf" && url && !enChargement && !erreur && !suspendrePdf && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => basculerPleinEcranPdf(true)}
                aria-label={t("ouvrirPleinEcran")}
              >
                <Maximize2 className="size-3.5" aria-hidden="true" />
                <span>{t("ouvrirPleinEcran")}</span>
              </Button>
            )}
          </div>
        )}

        {format === null ? (
          <div className="flex flex-col items-start gap-2 rounded-md border border-dashed border-neutral-300 bg-white p-4">
            <p className="m-0 text-sm font-medium text-neutral-900">
              {t("indisponibleTitre")}
            </p>
            <p className="m-0 text-xs text-neutral-600">
              {t("indisponibleDescription", {
                extension: extension || t("extensionInconnue"),
              })}
            </p>
            {onTelecharger && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={telechargementEnCours}
                onClick={onTelecharger}
              >
                {telechargementEnCours ? (
                  <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="size-3.5" aria-hidden="true" />
                )}
                <span>{t("telecharger")}</span>
              </Button>
            )}
          </div>
        ) : enChargement ? (
          <div
            className={cn(
              "flex items-center justify-center gap-2 rounded-md bg-white text-xs text-neutral-500",
              classeCorps,
            )}
          >
            <LoaderCircle className="size-4 animate-spin text-primary-600" aria-hidden="true" />
            <span>{t("chargement")}</span>
          </div>
        ) : erreur || !url ? (
          <div className="flex h-36 flex-col items-center justify-center gap-2 rounded-md bg-white p-4 text-center text-xs text-erreur">
            <span>{messageErreur || t("erreur")}</span>
            {onTelecharger && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={telechargementEnCours}
                onClick={onTelecharger}
              >
                <Download className="size-3.5" aria-hidden="true" />
                <span>{t("telecharger")}</span>
              </Button>
            )}
          </div>
        ) : format === "image" ? (
          <button
            type="button"
            onClick={() => setVisionneuseImageOuverte(true)}
            aria-label={t("ouvrirPleinEcran")}
            className="group relative flex max-h-72 cursor-zoom-in items-center justify-center overflow-hidden rounded-md border-0 bg-white p-1"
          >
            {/* Aperçu direct d'URL blob/objet locale */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={url}
              alt={nom}
              className="max-h-72 w-auto rounded object-contain"
            />
          </button>
        ) : suspendrePdf || visionneuseImageOuverte ? (
          <div
            className={cn(
              "flex items-center justify-center rounded-md border border-neutral-200 bg-white text-xs text-neutral-500",
              classeCorps,
            )}
          >
            {t("chargement")}
          </div>
        ) : (
          <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-md border border-neutral-200 bg-white">
            {!afficherEnTete && (
              <div className="flex items-center justify-end gap-1.5 border-b border-neutral-200 bg-neutral-50 px-2.5 py-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => basculerPleinEcranPdf(true)}
                  aria-label={t("ouvrirPleinEcran")}
                >
                  <Maximize2 className="size-3.5" aria-hidden="true" />
                  <span>{t("ouvrirPleinEcran")}</span>
                </Button>
              </div>
            )}
            <iframe
              ref={iframeRef}
              src={`${url}#toolbar=1&navpanes=0`}
              title={nom}
              className={cn("w-full border-0 bg-white", classeCorps)}
            />
          </div>
        )}
      </div>

      {format === "pdf" && (
        <VisionneusePdfPleinEcran
          ouverte={pleinEcranPdf}
          titre={nom}
          url={url}
          telechargementEnCours={telechargementEnCours}
          onTelecharger={onTelecharger}
          onImprimer={onImprimer}
          onFermer={() => basculerPleinEcranPdf(false)}
        />
      )}

      {format === "image" && url && (
        <VisionneusePhotos
          photos={[
            {
              id: nom,
              url,
              legende: nom,
              categoriePhoto: categoriePhoto || undefined,
              elementLibelle: elementLibelle || undefined,
            },
          ]}
          indexInitial={0}
          ouverte={visionneuseImageOuverte}
          onFermer={() => setVisionneuseImageOuverte(false)}
        />
      )}
    </>
  );
}

/* ------------------------------------------------------------------ *
 * 3. Visionneuse plein écran à la demande (toute pièce de la plateforme).
 * ------------------------------------------------------------------ */

export interface CibleApercuDocument {
  id: string;
  nom: string;
  nomFichier: string;
  mimeType?: string | null;
  /** Charge le Blob pour l'aperçu (appelé seulement si le format est prévisualisable ou inconnu). */
  chargerApercu?: (signal: AbortSignal) => Promise<Blob>;
  /** URL directe (si déjà résolue) ; utilisée si `chargerApercu` est absent. */
  urlDirecte?: string | null;
  /** Charge le Blob pour le téléchargement (repli sur `chargerApercu`). */
  chargerTelechargement?: () => Promise<Blob>;
  /** Téléchargement géré directement par l'appelant. */
  onTelecharger?: () => Promise<void> | void;
  autoriserImpression?: boolean;
}

/**
 * Ouvre n'importe quel document de la plateforme dans la même visionneuse plein écran :
 * - PDF : `VisionneusePdfPleinEcran` (nouvel onglet, téléchargement, impression optionnelle, Échap) ;
 * - Image : `VisionneusePhotos` (zoom, rotation, plein écran) ;
 * - Extension non prévisualisable (`.dwg`, `.docx`, `.xlsx`…) : message explicite + téléchargement.
 */
export function VisionneuseDocumentModal({
  cible,
  onFermer,
}: {
  cible: CibleApercuDocument | null;
  onFermer: () => void;
}) {
  const t = useTranslations("uiGenerique.apercuDocument");
  const [etat, setEtat] = useState<{
    cle: string;
    url: string | null;
    formatDetecte: TypeApercuDocument;
    erreur: string | null;
  }>({ cle: "", url: null, formatDetecte: null, erreur: null });
  const [telechargementEnCours, setTelechargementEnCours] = useState(false);

  const cleCible = cible ? `${cible.id}:${cible.nomFichier}` : "";
  const extension = cible ? extraireExtensionDocument(cible.nomFichier) : "";
  const formatInitial = cible
    ? typeApercuDocumentGenerique(cible.mimeType, cible.nomFichier)
    : null;
  // Si une extension connue non-prévisualisable est présente (ex. DWG, DOCX, XLSX), on évite un téléchargement inutile.
  const extensionConnueNonPrevisualisable = Boolean(
    cible && formatInitial === null && extension !== "",
  );

  useEffect(() => {
    if (!cible || extensionConnueNonPrevisualisable) return;

    if (!cible.chargerApercu && cible.urlDirecte) {
      const idFrame = window.requestAnimationFrame(() => {
        setEtat({
          cle: cleCible,
          url: cible.urlDirecte ?? null,
          formatDetecte: formatInitial,
          erreur: null,
        });
      });
      return () => window.cancelAnimationFrame(idFrame);
    }

    if (!cible.chargerApercu) return;

    const controleur = new AbortController();
    let urlObjet: string | null = null;

    cible
      .chargerApercu(controleur.signal)
      .then((blob) => {
        if (controleur.signal.aborted) return;
        const detecte =
          formatInitial ?? typeApercuDocumentGenerique(blob.type, cible.nomFichier);
        if (detecte !== null) {
          urlObjet = URL.createObjectURL(blob);
        }
        setEtat({
          cle: cleCible,
          url: urlObjet,
          formatDetecte: detecte,
          erreur: null,
        });
      })
      .catch((err) => {
        if (controleur.signal.aborted) return;
        const msg = err instanceof ErreurApi ? err.message : t("erreur");
        setEtat({ cle: cleCible, url: null, formatDetecte: formatInitial, erreur: msg });
      });

    return () => {
      controleur.abort();
      if (urlObjet) URL.revokeObjectURL(urlObjet);
    };
  }, [cible, cleCible, extensionConnueNonPrevisualisable, formatInitial, t]);

  if (!cible) return null;

  const pret = extensionConnueNonPrevisualisable || etat.cle === cleCible;
  const formatEffectif = extensionConnueNonPrevisualisable
    ? null
    : pret
      ? etat.formatDetecte
      : formatInitial;
  const urlActive = pret ? etat.url : null;
  const erreurActive = pret ? etat.erreur : null;
  const peutTelecharger = Boolean(
    cible.onTelecharger || cible.chargerTelechargement || cible.chargerApercu || cible.urlDirecte,
  );

  async function telecharger() {
    if (!cible) return;
    setTelechargementEnCours(true);
    try {
      if (cible.onTelecharger) {
        await cible.onTelecharger();
        return;
      }
      const source = cible.chargerTelechargement ?? cible.chargerApercu;
      if (source) {
        const blob = await source(new AbortController().signal);
        declencherTelechargementDocument(blob, cible.nomFichier || cible.nom);
        toast.success(t("telechargementLance", { nom: cible.nomFichier || cible.nom }));
        return;
      }
      if (cible.urlDirecte) {
        const lien = document.createElement("a");
        lien.href = cible.urlDirecte;
        lien.download = cible.nomFichier || cible.nom;
        lien.target = "_blank";
        lien.rel = "noopener noreferrer";
        document.body.appendChild(lien);
        lien.click();
        document.body.removeChild(lien);
      }
    } catch (err) {
      toast.error(err instanceof ErreurApi ? err.message : t("erreurTelechargement"));
    } finally {
      setTelechargementEnCours(false);
    }
  }

  function imprimer(iframe: HTMLIFrameElement | null) {
    try {
      iframe?.contentWindow?.focus();
      iframe?.contentWindow?.print();
    } catch {
      if (urlActive) window.open(urlActive, "_blank", "noopener,noreferrer");
    }
  }

  if (formatEffectif === "image" && urlActive) {
    return (
      <VisionneusePhotos
        photos={[{ id: cible.id, url: urlActive, legende: cible.nom }]}
        indexInitial={0}
        ouverte
        onFermer={onFermer}
      />
    );
  }

  const nonSupporteExtension =
    extensionConnueNonPrevisualisable || (pret && !erreurActive && formatEffectif === null)
      ? extension || t("extensionInconnue")
      : null;

  return (
    <VisionneusePdfPleinEcran
      ouverte
      titre={cible.nom}
      url={urlActive}
      enChargement={!pret}
      erreur={erreurActive}
      nonSupporteExtension={nonSupporteExtension}
      telechargementEnCours={telechargementEnCours}
      onTelecharger={peutTelecharger ? () => void telecharger() : undefined}
      onImprimer={cible.autoriserImpression ? imprimer : undefined}
      onFermer={onFermer}
    />
  );
}
