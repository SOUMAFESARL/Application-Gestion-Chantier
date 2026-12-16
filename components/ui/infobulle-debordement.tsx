"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";

/**
 * Mesure le débordement horizontal d'un libellé tronqué (colonne fixe ou champ
 * de sélection) afin de n'ouvrir l'info-bulle unifiée au survol/focus que
 * lorsqu'une coupure avec `...` se produit réellement.
 */
export function useMesureDebordement(cleMesure: string, desactive = false) {
  const [estTronque, setEstTronque] = useState(false);
  const [ouvert, setOuvert] = useState(false);
  const refTexte = useRef<HTMLSpanElement>(null);

  const mesurer = useCallback(() => {
    const element = refTexte.current;
    if (!element) return false;
    const coupe = element.scrollWidth > element.clientWidth;
    setEstTronque(coupe);
    return coupe;
  }, []);

  useLayoutEffect(() => {
    const element = refTexte.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observateur = new ResizeObserver(() => {
      const coupe = mesurer();
      if (!coupe) setOuvert(false);
    });
    observateur.observe(element);
    return () => observateur.disconnect();
  }, [mesurer, cleMesure]);

  const surChangementOuverture = useCallback(
    (prochain: boolean) => {
      if (!prochain || desactive) {
        setOuvert(false);
        return;
      }
      if (mesurer()) {
        setOuvert(true);
      }
    },
    [desactive, mesurer],
  );

  return {
    refTexte,
    estTronque,
    infobulleOuverte: !desactive && ouvert,
    surChangementOuverture,
  };
}
