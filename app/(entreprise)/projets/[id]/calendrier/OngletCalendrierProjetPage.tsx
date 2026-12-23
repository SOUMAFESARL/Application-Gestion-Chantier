"use client";

import { useQuery } from "@tanstack/react-query";

import { EtatChargement, EtatErreur } from "@/components/ui";
import { OngletCalendrierProjet } from "@/features/calendrier/components/OngletCalendrierProjet";
import { lireProjet } from "@/features/projets/adaptateur";
import { cleProjet } from "@/features/projets/cles";

/** L'onglet Calendrier, sur le projet lu par le cadre de la fiche (même cache). */
export function OngletCalendrierProjetPage({ projetId }: { projetId: string }) {
  const requete = useQuery({ queryKey: cleProjet(projetId), queryFn: () => lireProjet(projetId) });
  if (requete.isPending) return <EtatChargement />;
  if (requete.isError) return <EtatErreur onReessayer={() => void requete.refetch()} />;
  return <OngletCalendrierProjet projet={requete.data} />;
}
