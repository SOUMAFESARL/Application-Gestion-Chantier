"use client";

import { ChevronLeft, ChevronRight, MapPin, Tag, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Dialog as DialogPrimitive } from "radix-ui";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import type { Photo } from "@/features/chantier";
import { formaterQuantite } from "@/lib/format";

export type PhotoVisionneuse = Pick<
  Photo,
  "legende" | "elementLibelle" | "heure" | "latitude" | "longitude"
> & {
  url: string;
  nom?: string;
};

/**
 * Visionneuse plein écran des photos d'un rapport (lecture et brouillon) :
 * navigation clavier (`←`/`→`), glisser horizontal tactile mobile et boutons `>= 44 px`.
 */
export function VisionneusePhotos({
  photos,
  indexInitial,
  ouverte,
  onFermer,
}: {
  photos: readonly PhotoVisionneuse[];
  indexInitial: number;
  ouverte: boolean;
  onFermer: () => void;
}) {
  if (!ouverte || photos.length === 0) return null;
  const depart = Math.max(0, Math.min(indexInitial, photos.length - 1));
  return (
    <VisionneusePhotosContenu
      key={`${depart}-${photos.length}`}
      photos={photos}
      indexDepart={depart}
      onFermer={onFermer}
    />
  );
}

function VisionneusePhotosContenu({
  photos,
  indexDepart,
  onFermer,
}: {
  photos: readonly PhotoVisionneuse[];
  indexDepart: number;
  onFermer: () => void;
}) {
  const t = useTranslations("journal.visionneuse");
  const tUi = useTranslations("uiGenerique");
  const [index, setIndex] = useState(indexDepart);
  const toucherDebutX = useRef<number | null>(null);

  const precedente = useCallback(() => {
    setIndex((i) => (photos.length > 0 ? (i - 1 + photos.length) % photos.length : 0));
  }, [photos.length]);

  const suivante = useCallback(() => {
    setIndex((i) => (photos.length > 0 ? (i + 1) % photos.length : 0));
  }, [photos.length]);

  useEffect(() => {
    if (photos.length <= 1) return;
    const surTouche = (ev: KeyboardEvent) => {
      if (ev.key === "ArrowLeft") {
        ev.preventDefault();
        precedente();
      } else if (ev.key === "ArrowRight") {
        ev.preventDefault();
        suivante();
      }
    };
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, [photos.length, precedente, suivante]);

  const photo = photos[index] ?? null;

  return (
    <DialogPrimitive.Root open={photo !== null} onOpenChange={(v) => !v && onFermer()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-neutral-950/95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed inset-0 z-50 flex flex-col justify-between bg-transparent p-0 text-white focus:outline-none"
          onTouchStart={(ev) => {
            toucherDebutX.current = ev.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(ev) => {
            if (toucherDebutX.current === null || photos.length <= 1) return;
            const finX = ev.changedTouches[0]?.clientX ?? toucherDebutX.current;
            const ecart = finX - toucherDebutX.current;
            toucherDebutX.current = null;
            if (ecart > 40) precedente();
            else if (ecart < -40) suivante();
          }}
        >
          <DialogPrimitive.Title className="sr-only">
            {t("titre", { courant: index + 1, total: photos.length })}
          </DialogPrimitive.Title>

          <header className="flex items-center justify-between gap-3 bg-neutral-950/80 px-4 py-3">
            <span className="text-sm font-semibold tabular-nums text-white">
              {t("compteur", { courant: index + 1, total: photos.length })}
            </span>
            <DialogPrimitive.Close asChild>
              <Button
                type="button"
                variant="ghost"
                className="size-11 rounded-full text-white hover:bg-white/15 hover:text-white"
                aria-label={tUi("fermer")}
              >
                <X className="size-6" aria-hidden="true" />
              </Button>
            </DialogPrimitive.Close>
          </header>

          {photo && (
            <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 py-3 sm:px-14">
              {photos.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={precedente}
                  aria-label={t("precedente")}
                  className="absolute left-2 top-1/2 z-10 size-11 -translate-y-1/2 rounded-full bg-neutral-950/70 text-white hover:bg-neutral-900 hover:text-white sm:left-4"
                >
                  <ChevronLeft className="size-6" aria-hidden="true" />
                </Button>
              )}

              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photo.url}
                alt={photo.legende || photo.nom || t("altDefaut", { n: index + 1 })}
                className="max-h-full max-w-full rounded-cadre object-contain select-none"
              />

              {photos.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={suivante}
                  aria-label={t("suivante")}
                  className="absolute right-2 top-1/2 z-10 size-11 -translate-y-1/2 rounded-full bg-neutral-950/70 text-white hover:bg-neutral-900 hover:text-white sm:right-4"
                >
                  <ChevronRight className="size-6" aria-hidden="true" />
                </Button>
              )}
            </div>
          )}

          {photo && (
            <footer className="flex flex-col gap-1.5 border-t border-white/10 bg-neutral-950/85 px-4 py-3 text-sm sm:px-6">
              {(photo.legende || photo.nom) && (
                <p className="m-0 font-medium text-white">{photo.legende || photo.nom}</p>
              )}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-300 tabular-nums">
                {photo.heure && <span>{photo.heure}</span>}
                {photo.elementLibelle && (
                  <span className="inline-flex items-center gap-1">
                    <Tag className="size-3.5 shrink-0" aria-hidden="true" />
                    {photo.elementLibelle}
                  </span>
                )}
                {photo.latitude !== null && photo.longitude !== null && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                    {t("gps", {
                      lat: formaterQuantite(photo.latitude),
                      lon: formaterQuantite(photo.longitude),
                    })}
                  </span>
                )}
              </div>
            </footer>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
