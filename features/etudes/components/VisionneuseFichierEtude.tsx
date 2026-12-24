"use client";

import { Download, ExternalLink, Eye, LoaderCircle, Maximize2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { VisionneusePhotos } from "@/components/metier/VisionneusePhotos";
import { Button } from "@/components/ui/button";
import { declencherTelechargementBlob } from "@/features/ged/adaptateur";
import { ErreurApi } from "@/lib/api";

import { telechargerFichierEtude } from "../adaptateur";
import { typeApercuFichierEtude } from "../regles";

export interface CibleApercuEtude {
  documentId: string;
  versionId?: string | null;
  nom: string;
  nomFichier: string;
  mimeType: string | null;
}

interface PropsVisionneuse {
  projetId: string;
  dossierId: string;
  cible: CibleApercuEtude | null;
  onFermer: () => void;
}

/**
 * Visionneuse plein écran des pièces d'études (PDF conforme au module Documents
 * `TiroirDetailDocument.tsx` : barre d'en-tête avec ouverture nouvel onglet,
 * téléchargement, fermeture + touche Échap ; et `VisionneusePhotos` pour les images).
 */
export function VisionneuseFichierEtude({
  projetId,
  dossierId,
  cible,
  onFermer,
}: PropsVisionneuse) {
  const t = useTranslations("ged");
  const tVisas = useTranslations("etudes.visas");

  const [etat, setEtat] = useState<{
    cle: string;
    url: string | null;
    erreur: string | null;
  }>({ cle: "", url: null, erreur: null });
  const [telechargementEnCours, setTelechargementEnCours] = useState(false);

  const cleCible = cible
    ? `${dossierId}:${cible.documentId}:${cible.versionId ?? "active"}`
    : "";
  const format = cible ? typeApercuFichierEtude(cible.mimeType, cible.nomFichier) : null;

  useEffect(() => {
    if (!cible) return;
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === "Escape") onFermer();
    };
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, [cible, onFermer]);

  useEffect(() => {
    if (!cible || !format) return;
    const controleur = new AbortController();
    let urlCreee: string | null = null;

    telechargerFichierEtude(projetId, dossierId, cible.documentId, {
      versionId: cible.versionId,
      inline: true,
      signal: controleur.signal,
    })
      .then((blob) => {
        if (controleur.signal.aborted) return;
        urlCreee = URL.createObjectURL(blob);
        setEtat({ cle: cleCible, url: urlCreee, erreur: null });
      })
      .catch((err) => {
        if (controleur.signal.aborted) return;
        const msg = err instanceof ErreurApi ? err.message : t("detail.erreurApercu");
        setEtat({ cle: cleCible, url: null, erreur: msg });
      });

    return () => {
      controleur.abort();
      if (urlCreee) URL.revokeObjectURL(urlCreee);
    };
  }, [cible, cleCible, dossierId, format, projetId, t]);

  if (!cible) return null;

  const pret = etat.cle === cleCible;
  const apercuUrl = pret ? etat.url : null;

  async function telecharger() {
    if (!cible) return;
    setTelechargementEnCours(true);
    try {
      const blob = await telechargerFichierEtude(projetId, dossierId, cible.documentId, {
        versionId: cible.versionId,
        inline: false,
      });
      declencherTelechargementBlob(blob, cible.nomFichier || cible.nom);
      toast.success(t("actions.telechargementLance", { nom: cible.nomFichier || cible.nom }));
    } catch (err) {
      toast.error(err instanceof ErreurApi ? err.message : tVisas("erreurs.generique"));
    } finally {
      setTelechargementEnCours(false);
    }
  }

  if (format === "image" && apercuUrl) {
    return (
      <VisionneusePhotos
        photos={[{ id: cible.documentId, url: apercuUrl, legende: cible.nom }]}
        indexInitial={0}
        ouverte
        onFermer={onFermer}
      />
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={cible.nom}
      className="pointer-events-auto fixed inset-0 z-[70] flex flex-col bg-neutral-900/95 p-3 sm:p-5"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-md bg-card px-4 py-2.5 shadow-sm">
        <p className="m-0 min-w-0 truncate text-sm font-semibold text-neutral-900">
          {cible.nom}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {apercuUrl && (
            <Button type="button" variant="outline" size="sm" asChild>
              <a href={apercuUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="size-4" aria-hidden="true" />
                <span>{t("detail.ouvrirOnglet")}</span>
              </a>
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={telechargementEnCours}
            onClick={() => void telecharger()}
          >
            {telechargementEnCours ? (
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="size-4" aria-hidden="true" />
            )}
            <span>{t("actions.telecharger")}</span>
          </Button>
          <Button type="button" size="sm" onClick={onFermer}>
            {t("detail.fermerPleinEcran")}
          </Button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto rounded-md bg-white shadow-lg">
        {!format ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
            <p className="m-0 text-sm text-neutral-600">{t("detail.erreurApercu")}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={telechargementEnCours}
              onClick={() => void telecharger()}
            >
              <Download className="size-4" aria-hidden="true" />
              <span>{t("actions.telecharger")}</span>
            </Button>
          </div>
        ) : !pret ? (
          <div className="flex h-full items-center justify-center gap-2 text-sm text-neutral-600">
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            <span>{t("detail.chargementApercu")}</span>
          </div>
        ) : etat.erreur || !apercuUrl ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
            <p className="m-0 text-sm text-erreur">
              {etat.erreur || t("detail.erreurApercu")}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={telechargementEnCours}
              onClick={() => void telecharger()}
            >
              <Download className="size-4" aria-hidden="true" />
              <span>{t("actions.telecharger")}</span>
            </Button>
          </div>
        ) : (
          <iframe
            src={`${apercuUrl}#toolbar=1&navpanes=1`}
            title={cible.nom}
            className="pointer-events-auto block h-full w-full border-0 bg-white"
          />
        )}
      </div>
    </div>
  );
}

/**
 * Boutons compacts Consulter (plein écran PDF / image) + Télécharger pour toute pièce d'étude.
 */
export function ActionsFichierEtude({
  projetId,
  dossierId,
  documentId,
  versionId = null,
  nom,
  nomFichier,
  mimeType,
  onConsulter,
}: {
  projetId: string;
  dossierId: string;
  documentId: string;
  versionId?: string | null;
  nom: string;
  nomFichier: string;
  mimeType: string | null;
  onConsulter: (cible: CibleApercuEtude) => void;
}) {
  const t = useTranslations("etudes.visas");
  const tGed = useTranslations("ged");
  const [enCours, setEnCours] = useState(false);

  const format = typeApercuFichierEtude(mimeType, nomFichier);

  async function telecharger() {
    setEnCours(true);
    try {
      const blob = await telechargerFichierEtude(projetId, dossierId, documentId, {
        versionId,
        inline: false,
      });
      declencherTelechargementBlob(blob, nomFichier || nom);
      toast.success(tGed("actions.telechargementLance", { nom: nomFichier || nom }));
    } catch (err) {
      toast.error(err instanceof ErreurApi ? err.message : t("erreurs.generique"));
    } finally {
      setEnCours(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {format !== null && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            onConsulter({
              documentId,
              versionId,
              nom,
              nomFichier,
              mimeType,
            })
          }
        >
          {format === "pdf" ? (
            <Maximize2 className="size-3.5" aria-hidden="true" />
          ) : (
            <Eye className="size-3.5" aria-hidden="true" />
          )}
          <span>{format === "pdf" ? t("fichiers.pleinEcranPdf") : t("fichiers.consulter")}</span>
        </Button>
      )}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={enCours}
        onClick={() => void telecharger()}
      >
        {enCours ? (
          <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
        ) : (
          <Download className="size-3.5" aria-hidden="true" />
        )}
        <span>{t("fichiers.telecharger")}</span>
      </Button>
    </div>
  );
}
