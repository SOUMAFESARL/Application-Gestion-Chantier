"use client";

import { Download, Eye, LoaderCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import {
  VisionneuseDocumentModal,
  type CibleApercuDocument,
} from "@/components/metier/ApercuDocument";
import { Button } from "@/components/ui/button";
import { declencherTelechargementBlob } from "@/features/ged/adaptateur";
import { ErreurApi } from "@/lib/api";

import { telechargerFichierEtude } from "../adaptateur";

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
 * Visionneuse plein écran des pièces d'études — délègue intégralement au composant
 * canonique `VisionneuseDocumentModal` (modèle Documents → Détail & Versions) afin de
 * garantir un comportement uniforme partout (PDF plein écran, images, ou message
 * explicite pour les formats non prévisualisables comme `.dwg`).
 */
export function VisionneuseFichierEtude({
  projetId,
  dossierId,
  cible,
  onFermer,
}: PropsVisionneuse) {
  const cibleCanonique = useMemo<CibleApercuDocument | null>(() => {
    if (!cible) return null;
    return {
      id: `${dossierId}:${cible.documentId}:${cible.versionId ?? "active"}`,
      nom: cible.nom,
      nomFichier: cible.nomFichier,
      mimeType: cible.mimeType,
      chargerApercu: (signal) =>
        telechargerFichierEtude(projetId, dossierId, cible.documentId, {
          versionId: cible.versionId,
          inline: true,
          signal,
        }),
      chargerTelechargement: () =>
        telechargerFichierEtude(projetId, dossierId, cible.documentId, {
          versionId: cible.versionId,
          inline: false,
        }),
    };
  }, [cible, dossierId, projetId]);

  return <VisionneuseDocumentModal cible={cibleCanonique} onFermer={onFermer} />;
}

/**
 * Boutons compacts Aperçu (visionneuse canonique, y compris message format non supporté)
 * + Télécharger pour toute pièce d'étude.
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
  const tApercu = useTranslations("uiGenerique.apercuDocument");
  const [enCours, setEnCours] = useState(false);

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
        <Eye className="size-3.5" aria-hidden="true" />
        <span>{tApercu("apercu")}</span>
      </Button>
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
