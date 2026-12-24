"use client";

import { joursDuMois } from "@/features/calendrier";
import type { Calendrier, MoisAffiche } from "@/features/calendrier";
import { GrilleMoisPartagee } from "@/features/calendrier/components/GrilleMois";

interface Props {
  mois: MoisAffiche;
  calendrier: Calendrier;
  /** Le jour d'aujourd'hui, `AAAA-MM-JJ` : il est cerclé dans la grille. */
  aujourdhui: string;
  /** Avec le droit d'écriture, un jour se clique ; sans, la grille se lit seulement. */
  peutGerer: boolean;
  onChoisir: (date: string) => void;
}

/**
 * Vue mensuelle du calendrier d'entreprise — délègue à la brique partagée `GrilleMoisPartagee`.
 */
export function GrilleMois({ mois, calendrier, aujourdhui, peutGerer, onChoisir }: Props) {
  const { decalage, jours } = joursDuMois(mois, calendrier);
  return (
    <GrilleMoisPartagee
      decalage={decalage}
      jours={jours}
      aujourdhui={aujourdhui}
      peutGerer={peutGerer}
      mode="entreprise"
      onChoisir={onChoisir}
    />
  );
}
