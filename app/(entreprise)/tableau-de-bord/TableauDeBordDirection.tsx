"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import { Badge, EtatErreur } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { MarqueurChargementPage } from "@/components/ui/spinner-chargement-page";
import { listerAlertes } from "@/features/alertes/adaptateur";
import { CLE_LISTE_ALERTES } from "@/features/alertes/cles";
import { routeAutorisee, useDroits, useProjetsVisibles } from "@/features/habilitations";
import { TiroirCreationProjet } from "@/features/projets/components/TiroirCreationProjet";
import { lireTableauDeBord } from "@/features/tableauDeBord/adaptateur";
import { restreindreTableauDeBord } from "@/features/tableauDeBord/regles";
import { ErreurApi } from "@/lib/api";

import { ChantiersAttention } from "./ChantiersAttention";
import { CLE_TABLEAU_DE_BORD } from "./cles";
import { EnTeteDirection } from "./EnTeteDirection";
import { GraphiqueCategoriesOuvrage } from "./GraphiqueCategoriesOuvrage";
import { IndicateursDirection } from "./IndicateursDirection";

const CLE_LISTE_PROJETS = ["projets", "liste"] as const;

function SqueletteTableauDeBord() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <MarqueurChargementPage />
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-72" />
        </div>
        <Skeleton className="h-9 w-36" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((cle) => (
          <Card key={cle} className="py-4 shadow-none">
            <CardContent className="flex flex-col gap-3 px-4 sm:px-5">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-8 w-20" />
              <Skeleton className="h-3 w-36" />
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-96 rounded-cadre" />
        <Skeleton className="h-96 rounded-cadre" />
      </div>
    </div>
  );
}

/**
 * Tableau de bord des décideurs en 3 zones sur données réelles :
 * 1. 4 indicateurs cliquables (avec bascule montants / avancement selon droit)
 * 2. Répartition des chantiers par catégorie d'ouvrage
 * 3. Liste courte (5 max) des chantiers à surveiller
 */
export function TableauDeBordDirection() {
  const t = useTranslations("tableauDeBord");
  const clientRequetes = useQueryClient();
  const [tiroirOuvert, setTiroirOuvert] = useState(false);

  const { droits, estDirection, peutCode, voitMontants } = useDroits();
  const peutLireAlertes = routeAutorisee(droits, "/projets/alertes");
  const porteeEntreprise = Boolean(droits && (estDirection || droits.portee.type === "TOUS"));

  const requete = useQuery({
    queryKey: CLE_TABLEAU_DE_BORD,
    queryFn: ({ signal }) => lireTableauDeBord(signal),
  });

  const requeteAlertes = useQuery({
    queryKey: CLE_LISTE_ALERTES,
    queryFn: ({ signal }) => listerAlertes(signal),
    enabled: peutLireAlertes,
  });

  const projetsVisibles = useProjetsVisibles();

  // Jamais de fail-open : si `droits` n'est pas encore résolu, l'écran reste en squelette.
  const visibles = useMemo(() => {
    if (!droits) return null;
    if (porteeEntreprise) return null;
    return projetsVisibles.data ? new Set(projetsVisibles.data.map((p) => p.id)) : null;
  }, [droits, porteeEntreprise, projetsVisibles.data]);

  const alertesVisibles = useMemo(() => {
    const toutes = requeteAlertes.data ?? [];
    if (!visibles) return toutes;
    return toutes.filter((a) => visibles.has(a.projet.id));
  }, [requeteAlertes.data, visibles]);

  const peutCreer = peutCode("projets.creer");
  const ouvrirCreation = peutCreer ? () => setTiroirOuvert(true) : undefined;

  const tiroir = (
    <TiroirCreationProjet
      ouverte={tiroirOuvert}
      onFermer={() => setTiroirOuvert(false)}
      onProjetCree={() => {
        void clientRequetes.invalidateQueries({ queryKey: CLE_TABLEAU_DE_BORD });
        void clientRequetes.invalidateQueries({ queryKey: CLE_LISTE_PROJETS });
      }}
    />
  );

  if (
    !droits ||
    requete.isPending ||
    (!porteeEntreprise && projetsVisibles.isPending)
  ) {
    return <SqueletteTableauDeBord />;
  }

  if (requete.isError) {
    return (
      <EtatErreur
        message={
          requete.error instanceof ErreurApi ? requete.error.message : t("erreurChargement")
        }
        reference={requete.error instanceof ErreurApi ? requete.error.traceId : null}
        onReessayer={() => void requete.refetch()}
      />
    );
  }

  const donnees = restreindreTableauDeBord(requete.data, visibles);

  if (donnees.chantiers.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <EnTeteDirection donnees={donnees} onNouveauProjet={ouvrirCreation} />
        <section className="flex flex-col items-center gap-3 rounded-cadre border border-dashed border-primary-300 bg-neutral-50 px-6 py-16 text-center">
          <span className="mb-2 flex size-16 items-center justify-center rounded-full bg-primary-50 text-primary-600">
            <Building2 className="size-8" aria-hidden="true" />
          </span>
          <Badge variante="neutre">{t("emptyState.badgeSansChantier")}</Badge>
          <h2 className="text-h3 font-bold text-neutral-900">{t("emptyState.titre")}</h2>
          <p className="mb-2 max-w-[560px] text-sm text-neutral-600">
            {t("emptyState.description")}
          </p>
          {ouvrirCreation && (
            <Button type="button" size="lg" onClick={ouvrirCreation}>
              <Plus className="size-5" aria-hidden="true" />
              {t("emptyState.actionCreer")}
            </Button>
          )}
        </section>
        {tiroir}
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <EnTeteDirection donnees={donnees} onNouveauProjet={ouvrirCreation} />

      <IndicateursDirection donnees={donnees} voitMontants={voitMontants} />

      <div className="grid min-w-0 grid-cols-1 items-stretch gap-6 lg:grid-cols-2">
        <GraphiqueCategoriesOuvrage donnees={donnees} voitMontants={voitMontants} />
        <ChantiersAttention
          chantiers={donnees.chantiers}
          alertes={alertesVisibles}
          peutLireAlertes={peutLireAlertes}
        />
      </div>

      {tiroir}
    </div>
  );
}
