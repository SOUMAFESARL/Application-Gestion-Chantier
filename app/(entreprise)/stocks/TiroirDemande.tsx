"use client";

import type { DemandeAppro, DonneesPrerempliesDemande } from "@/features/stocks";
import { TiroirDemandeStock } from "@/features/stocks/components/TiroirDemandeStock";

import { useEcriture, useStock } from "./contexte";

export function TiroirDemande({
  ouverte,
  onFermer,
  demande = null,
  prerempli,
}: {
  ouverte: boolean;
  onFermer: () => void;
  demande?: DemandeAppro | null;
  prerempli?: DonneesPrerempliesDemande;
}) {
  const { donnees, projets, gestesDe } = useStock();
  const ecrire = useEcriture();
  const projetsPermis = projets.filter((p) => gestesDe(p.id).emettreDemande);

  return (
    <TiroirDemandeStock
      ouverte={ouverte}
      onFermer={onFermer}
      projetsPermis={projetsPermis}
      articlesFournis={donnees.articles}
      demande={demande}
      prerempli={prerempli}
      onSuccesEnregistrement={ecrire}
    />
  );
}
