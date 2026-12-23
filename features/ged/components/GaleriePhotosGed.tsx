"use client";

import { Eye, FolderTree, Lock, Maximize2, Tag } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { VisionneusePhotos, type PhotoVisionnee } from "@/components/metier/VisionneusePhotos";
import { Badge, EtatVide, TexteTronque } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formaterDate } from "@/lib/format";

import { telechargerDocumentGed, telechargerMiniatureGed } from "../adaptateur";
import { joindreInfosGed } from "../regles";
import type { DocumentGed } from "../types";

interface Props {
  photos: DocumentGed[];
  autoriseTelecharger: boolean;
  onOuvrirDetail: (document: DocumentGed) => void;
}

function MiniaturePhoto({
  document,
  autoriseTelecharger,
  obtenirUrl,
  onAgrandir,
  onOuvrirDetail,
}: {
  document: DocumentGed;
  autoriseTelecharger: boolean;
  obtenirUrl: (id: string, signal?: AbortSignal) => Promise<string>;
  onAgrandir: () => void;
  onOuvrirDetail: () => void;
}) {
  const t = useTranslations("ged");
  const [url, setUrl] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const conteneurRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = conteneurRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      return;
    }
    const obs = new IntersectionObserver(
      (entrees) => {
        if (entrees.some((e) => e.isIntersecting)) {
          setVisible(true);
          obs.disconnect();
        }
      },
      { rootMargin: "150px" },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || !autoriseTelecharger) {
      return;
    }
    const controleur = new AbortController();
    void obtenirUrl(document.id, controleur.signal)
      .then((resolu) => {
        if (!controleur.signal.aborted) setUrl(resolu);
      })
      .catch(() => {
        // Repli visuel géré en dessous
      });
    return () => controleur.abort();
  }, [autoriseTelecharger, document.id, obtenirUrl, visible]);

  const chargement = autoriseTelecharger && visible && !url;

  return (
    <article
      ref={conteneurRef}
      className="group flex flex-col overflow-hidden rounded-cadre border border-neutral-200 bg-white shadow-xs transition-shadow hover:shadow-sm"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-neutral-100">
        {url ? (
          <button
            type="button"
            onClick={onAgrandir}
            aria-label={t("galerie.agrandir")}
            className="size-full cursor-zoom-in border-0 bg-transparent p-0"
          >
            <img
              src={url}
              alt={document.nom}
              className="size-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
            />
          </button>
        ) : (
          <div className="flex size-full items-center justify-center px-3 text-center text-xs text-neutral-400">
            {chargement ? t("galerie.apercuChargement") : t("galerie.categorieParDefaut")}
          </div>
        )}

        <div className="absolute top-2 left-2 flex flex-wrap gap-1">
          {document.estAutomatique && (
            <Badge variante="information" icone={<Lock aria-hidden="true" />}>
              {t(`origines.${document.origine}`)}
            </Badge>
          )}
        </div>

        <div className="absolute right-2 bottom-2 flex items-center gap-1.5">
          {autoriseTelecharger && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  size="icon"
                  variant="secondary"
                  onClick={onAgrandir}
                  aria-label={t("galerie.agrandir")}
                  className="size-10 rounded-full bg-white/90 text-neutral-800 shadow-sm hover:bg-white sm:size-9"
                >
                  <Maximize2 className="size-4" aria-hidden="true" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{t("galerie.agrandir")}</TooltipContent>
            </Tooltip>
          )}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                size="icon"
                variant="secondary"
                onClick={onOuvrirDetail}
                aria-label={t("galerie.ouvrirDetail")}
                className="size-10 rounded-full bg-white/90 text-neutral-800 shadow-sm hover:bg-white sm:size-9"
              >
                <Eye className="size-4" aria-hidden="true" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{t("galerie.ouvrirDetail")}</TooltipContent>
          </Tooltip>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-1.5 p-3">
        <TexteTronque
          texte={document.nom}
          variante="colonne"
          className="text-sm font-semibold text-neutral-900"
        />

        <div className="flex flex-wrap items-center gap-1.5">
          {document.categoriePhoto && (
            <Badge variante="neutre" icone={<Tag aria-hidden="true" />}>
              {document.categoriePhoto}
            </Badge>
          )}
          {document.elementLibelle && (
            <Badge variante="information" icone={<FolderTree aria-hidden="true" />}>
              {document.elementCode || document.elementLibelle}
            </Badge>
          )}
        </div>

        <p className="mt-auto mb-0 text-xs text-neutral-500 tabular-nums">
          {joindreInfosGed(
            document.projetReference || document.projetNom,
            formaterDate(document.versionActive?.creeLe || document.creeLe),
          )}
        </p>
      </div>
    </article>
  );
}

/**
 * Vue galerie des photos de chantier (onglet Photos GED) avec chargement paresseux
 * des aperçus `?inline=1` et zoom plein écran via `VisionneusePhotos`.
 */
export function GaleriePhotosGed({
  photos,
  autoriseTelecharger,
  onOuvrirDetail,
}: Props) {
  const t = useTranslations("ged");
  const cacheUrlsRef = useRef<Map<string, string>>(new Map());
  const promessesRef = useRef<Map<string, Promise<string>>>(new Map());
  const [indexZoom, setIndexZoom] = useState<number | null>(null);

  useEffect(() => {
    const cache = cacheUrlsRef.current;
    const promesses = promessesRef.current;
    return () => {
      for (const url of cache.values()) {
        URL.revokeObjectURL(url);
      }
      cache.clear();
      promesses.clear();
    };
  }, []);

  const obtenirUrl = useCallback(async (documentId: string, signal?: AbortSignal) => {
    const existante = cacheUrlsRef.current.get(documentId);
    if (existante) return existante;

    const enVol = promessesRef.current.get(documentId);
    if (enVol) return enVol;

    const requete = telechargerMiniatureGed(documentId, signal)
      .catch(() => telechargerDocumentGed(documentId, signal, true))
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        cacheUrlsRef.current.set(documentId, url);
        promessesRef.current.delete(documentId);
        return url;
      })
      .catch((err) => {
        promessesRef.current.delete(documentId);
        throw err;
      });

    promessesRef.current.set(documentId, requete);
    return requete;
  }, []);

  const photosVisionneuse = useMemo<PhotoVisionnee[]>(
    () =>
      photos.map((doc) => ({
        id: doc.id,
        url: "",
        legende: doc.nom,
        categoriePhoto: doc.categoriePhoto || null,
        elementLibelle: doc.elementLibelle
          ? [doc.elementCode, doc.elementLibelle].filter(Boolean).join(" · ")
          : null,
        dateLibelle: formaterDate(doc.versionActive?.creeLe || doc.creeLe),
      })),
    [photos],
  );

  if (photos.length === 0) {
    return (
      <EtatVide
        titre={t("galerie.videTitre")}
        description={t("galerie.videDescription")}
      />
    );
  }

  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {photos.map((doc, idx) => (
          <MiniaturePhoto
            key={doc.id}
            document={doc}
            autoriseTelecharger={autoriseTelecharger}
            obtenirUrl={obtenirUrl}
            onAgrandir={() => setIndexZoom(idx)}
            onOuvrirDetail={() => onOuvrirDetail(doc)}
          />
        ))}
      </div>

      <VisionneusePhotos
        photos={photosVisionneuse}
        indexInitial={indexZoom ?? 0}
        ouverte={indexZoom !== null}
        onFermer={() => setIndexZoom(null)}
        chargerUrl={(p) => (p.id ? obtenirUrl(p.id) : Promise.reject(new Error("id")))}
      />
    </>
  );
}
