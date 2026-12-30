"use client";

import {
  ChevronLeft,
  ChevronRight,
  Clock,
  FolderTree,
  LoaderCircle,
  MapPin,
  Tag,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";

import { Badge } from "@/components/ui";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export interface PhotoVisionnee {
  id?: string;
  url: string;
  legende: string;
  heure?: string;
  dateLibelle?: string | null;
  elementLibelle?: string | null;
  categoriePhoto?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

export interface VisionneusePhotosProps {
  photos: PhotoVisionnee[];
  indexInitial: number;
  ouverte: boolean;
  onFermer: () => void;
  chargerUrl?: (photo: PhotoVisionnee) => Promise<string>;
}

/**
 * Visionneuse plein écran des photos de chantier (journal terrain & galerie GED) :
 * navigation clavier (Gauche/Droite/Échap), balayage tactile, zoom 2x et métadonnées.
 */
export function VisionneusePhotos({
  photos,
  indexInitial,
  ouverte,
  onFermer,
  chargerUrl,
}: VisionneusePhotosProps) {
  if (!ouverte || photos.length === 0) return null;
  return (
    <VisionneusePhotosContenu
      key={`${indexInitial}-${photos.length}`}
      photos={photos}
      indexInitial={indexInitial}
      onFermer={onFermer}
      chargerUrl={chargerUrl}
    />
  );
}

function VisionneusePhotosContenu({
  photos,
  indexInitial,
  onFermer,
  chargerUrl,
}: {
  photos: PhotoVisionnee[];
  indexInitial: number;
  onFermer: () => void;
  chargerUrl?: (photo: PhotoVisionnee) => Promise<string>;
}) {
  const t = useTranslations("uiGenerique.visionneuse");
  const [index, setIndex] = useState(
    Math.min(Math.max(0, indexInitial), photos.length - 1),
  );
  const [zoome, setZoome] = useState(false);
  const [urlsChargees, setUrlsChargees] = useState<Record<string, string>>({});
  const [erreursParCle, setErreursParCle] = useState<Record<string, boolean>>({});
  const glissementDebutX = useRef<number | null>(null);

  const photo = photos[index];
  const clePhoto = photo?.id || `${index}-${photo?.url ?? ""}`;
  const urlEffective = (photo?.url || urlsChargees[clePhoto]) ?? "";
  const erreurUrl = Boolean(erreursParCle[clePhoto]);
  const chargementUrl = Boolean(
    photo && !photo.url && chargerUrl && !urlsChargees[clePhoto] && !erreursParCle[clePhoto],
  );

  const allerPrecedente = useCallback(() => {
    setZoome(false);
    setIndex((prev) => (prev > 0 ? prev - 1 : photos.length - 1));
  }, [photos.length]);

  const allerSuivante = useCallback(() => {
    setZoome(false);
    setIndex((prev) => (prev < photos.length - 1 ? prev + 1 : 0));
  }, [photos.length]);

  useEffect(() => {
    if (!photo || photo.url || !chargerUrl || urlsChargees[clePhoto] || erreursParCle[clePhoto]) {
      return;
    }
    let actif = true;
    void chargerUrl(photo)
      .then((resolu) => {
        if (!actif) return;
        setUrlsChargees((prev) => ({ ...prev, [clePhoto]: resolu }));
      })
      .catch(() => {
        if (!actif) return;
        setErreursParCle((prev) => ({ ...prev, [clePhoto]: true }));
      });
    return () => {
      actif = false;
    };
  }, [chargerUrl, clePhoto, erreursParCle, photo, urlsChargees]);

  useEffect(() => {
    function surTouche(evenement: KeyboardEvent) {
      if (evenement.key === "ArrowLeft") {
        evenement.preventDefault();
        allerPrecedente();
      } else if (evenement.key === "ArrowRight") {
        evenement.preventDefault();
        allerSuivante();
      } else if (evenement.key === "+" || evenement.key === "=") {
        setZoome(true);
      } else if (evenement.key === "-" || evenement.key === "0") {
        setZoome(false);
      }
    }
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, [allerPrecedente, allerSuivante]);

  if (!photo) return null;

  const alt = photo.legende || t("altDefaut", { n: index + 1 });

  return (
    <Dialog open onOpenChange={(o) => !o && onFermer()}>
      <DialogContent
        showCloseButton={false}
        onEscapeKeyDown={(e) => e.stopPropagation()}
        className="z-[70] flex h-[94dvh] max-h-[94dvh] w-[96vw] max-w-6xl flex-col gap-0 overflow-hidden border-neutral-800 bg-neutral-950/95 p-0 text-white sm:max-w-6xl"
      >
        <DialogHeader className="flex flex-row items-center justify-between gap-3 border-b border-white/10 px-4 py-3 text-left">
          <div className="min-w-0">
            <DialogTitle className="truncate text-sm font-medium text-white">
              {photo.legende || t("titre", { courant: index + 1, total: photos.length })}
            </DialogTitle>
            <DialogDescription className="text-xs text-neutral-300 tabular-nums">
              {t("compteur", { courant: index + 1, total: photos.length })}
            </DialogDescription>
          </div>
          <div className="flex items-center gap-2">
            {urlEffective && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setZoome((z) => !z)}
                aria-label={zoome ? t("dezoomer") : t("zoomer")}
                title={zoome ? t("dezoomer") : t("zoomer")}
                className="size-11 shrink-0 rounded-full text-white hover:bg-white/15 hover:text-white"
              >
                {zoome ? (
                  <ZoomOut className="size-5" aria-hidden="true" />
                ) : (
                  <ZoomIn className="size-5" aria-hidden="true" />
                )}
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onFermer}
              aria-label={t("fermer")}
              title={t("fermer")}
              className="size-11 shrink-0 rounded-full text-white hover:bg-white/15 hover:text-white"
            >
              <X className="size-5" aria-hidden="true" />
            </Button>
          </div>
        </DialogHeader>

        <div
          className={cn(
            "relative flex min-h-0 flex-1 select-none p-2 sm:p-4",
            zoome ? "items-start justify-start overflow-auto" : "items-center justify-center overflow-hidden",
          )}
          onTouchStart={(e) => {
            if (!zoome) glissementDebutX.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (zoome) return;
            const debut = glissementDebutX.current;
            const fin = e.changedTouches[0]?.clientX ?? null;
            glissementDebutX.current = null;
            if (debut === null || fin === null || photos.length <= 1) return;
            const delta = fin - debut;
            if (delta > 40) allerPrecedente();
            else if (delta < -40) allerSuivante();
          }}
        >
          {chargementUrl && !urlEffective ? (
            <div className="flex flex-col items-center gap-2 text-sm text-neutral-300">
              <LoaderCircle className="size-7 animate-spin" aria-hidden="true" />
              <span>{t("chargement")}</span>
            </div>
          ) : erreurUrl || !urlEffective ? (
            <p className="m-0 text-sm text-neutral-300">{t("indisponible")}</p>
          ) : (
            <img
              src={urlEffective}
              alt={alt}
              onClick={() => setZoome((z) => !z)}
              className={cn(
                "transition-transform duration-150",
                zoome
                  ? "min-h-full min-w-[160%] cursor-zoom-out object-contain sm:min-w-[140%]"
                  : "max-h-full max-w-full cursor-zoom-in rounded object-contain",
              )}
            />
          )}

          {photos.length > 1 && (
            <>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={allerPrecedente}
                aria-label={t("precedente")}
                className="absolute top-1/2 left-2 size-11 -translate-y-1/2 rounded-full bg-black/55 text-white hover:bg-black/80 hover:text-white"
              >
                <ChevronLeft className="size-6" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={allerSuivante}
                aria-label={t("suivante")}
                className="absolute top-1/2 right-2 size-11 -translate-y-1/2 rounded-full bg-black/55 text-white hover:bg-black/80 hover:text-white"
              >
                <ChevronRight className="size-6" aria-hidden="true" />
              </Button>
            </>
          )}
        </div>

        {(photo.legende ||
          photo.categoriePhoto ||
          photo.elementLibelle ||
          photo.heure ||
          photo.dateLibelle ||
          (photo.latitude !== null && photo.latitude !== undefined)) && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-black/40 px-4 py-3 text-xs text-neutral-200">
            <p className="m-0 font-medium text-white">{photo.legende}</p>
            <div className="flex flex-wrap items-center gap-2">
              {photo.categoriePhoto && (
                <Badge variante="neutre" icone={<Tag aria-hidden="true" />}>
                  {photo.categoriePhoto}
                </Badge>
              )}
              {photo.elementLibelle && (
                <Badge variante="information" icone={<FolderTree aria-hidden="true" />}>
                  {photo.elementLibelle}
                </Badge>
              )}
              {photo.dateLibelle && (
                <span className="inline-flex items-center gap-1 tabular-nums text-neutral-300">
                  <Clock className="size-3.5" aria-hidden="true" />
                  {photo.dateLibelle}
                </span>
              )}
              {photo.heure && (
                <span className="inline-flex items-center gap-1 tabular-nums text-neutral-300">
                  <Clock className="size-3.5" aria-hidden="true" />
                  {photo.heure}
                </span>
              )}
              {photo.latitude !== null &&
                photo.latitude !== undefined &&
                photo.longitude !== null &&
                photo.longitude !== undefined && (
                  <span className="inline-flex items-center gap-1 tabular-nums text-neutral-300">
                    <MapPin className="size-3.5" aria-hidden="true" />
                    {t("gps", {
                      lat: photo.latitude.toFixed(4),
                      lon: photo.longitude.toFixed(4),
                    })}
                  </span>
                )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
