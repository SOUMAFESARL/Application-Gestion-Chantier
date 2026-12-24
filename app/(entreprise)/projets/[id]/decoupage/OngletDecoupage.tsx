"use client";

import { useQuery } from "@tanstack/react-query";
import { Compass, HardHat } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Suspense, useMemo, useState } from "react";

import { EtatChargement, EtatErreur } from "@/components/ui";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { lireArbre } from "@/features/decoupage/adaptateur";
import { cleArbre } from "@/features/decoupage/cles";
import { TableauDemarrage } from "@/features/decoupage/components/TableauDemarrage";
import { TiroirElement } from "@/features/decoupage/components/TiroirElement";
import { VueArbre } from "@/features/decoupage/components/VueArbre";
import { compterTachesParNature } from "@/features/decoupage/regles";
import { EspaceEtudesProjet } from "@/features/etudes/components/EspaceEtudesProjet";
import { lireProjet } from "@/features/projets/adaptateur";
import { cleProjet } from "@/features/projets/cles";

type VueEtudesDevis = "travaux" | "etudes";

/**
 * Onglet « Études & Devis » : sépare le Devis des travaux (WBS / Tableau de démarrage) de
 * l'Espace Études & Visas (tâches d'études, foncier/autorisations et circuit BET → Normalisation → MOE).
 */
export function OngletDecoupage({ projetId }: { projetId: string }) {
  return (
    <Suspense fallback={<EtatChargement />}>
      <ContenuEtudesDevis projetId={projetId} />
    </Suspense>
  );
}

function ContenuEtudesDevis({ projetId }: { projetId: string }) {
  const t = useTranslations("decoupage.etudesDevis");
  const chemin = usePathname();
  const routeur = useRouter();
  const params = useSearchParams();

  const vueActive: VueEtudesDevis = params.get("vue") === "etudes" ? "etudes" : "travaux";
  const [elementEtudeOuvert, setElementEtudeOuvert] = useState<{
    id: string;
    focusMesure?: boolean;
  } | null>(null);
  const [creationEtudeOuverte, setCreationEtudeOuverte] = useState(false);

  const requeteProjet = useQuery({
    queryKey: cleProjet(projetId),
    queryFn: () => lireProjet(projetId),
  });

  const decoupageCree = requeteProjet.data?.decoupageCree ?? false;
  const requeteArbre = useQuery({
    queryKey: cleArbre(projetId),
    queryFn: ({ signal }) => lireArbre(projetId, signal),
    enabled: decoupageCree,
  });

  const compteurs = useMemo(
    () => (requeteArbre.data ? compterTachesParNature(requeteArbre.data.cases) : null),
    [requeteArbre.data],
  );

  if (requeteProjet.isPending) return <EtatChargement />;
  if (requeteProjet.isError) return <EtatErreur onReessayer={() => void requeteProjet.refetch()} />;

  const projet = requeteProjet.data;

  function changerVue(nouvelleVue: VueEtudesDevis) {
    const suivants = new URLSearchParams(params.toString());
    if (nouvelleVue === "etudes") suivants.set("vue", "etudes");
    else suivants.delete("vue");
    const suffixe = suivants.toString();
    routeur.replace(suffixe ? `${chemin}?${suffixe}` : chemin, { scroll: false });
  }

  return (
    <div className="flex flex-col gap-4">
      <Tabs value={vueActive} onValueChange={(v) => changerVue(v as VueEtudesDevis)}>
        <TabsList aria-label={t("ongletsAria")} className="w-full justify-start sm:w-fit">
          <TabsTrigger value="travaux">
            <HardHat className="size-4" aria-hidden="true" />
            <span>
              {compteurs
                ? t("devisCompteur", { nombre: compteurs.travaux })
                : t("devisTravaux")}
            </span>
          </TabsTrigger>
          <TabsTrigger value="etudes">
            <Compass className="size-4" aria-hidden="true" />
            <span>
              {compteurs
                ? t("etudesCompteur", { nombre: compteurs.etudes })
                : t("espaceEtudes")}
            </span>
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {vueActive === "travaux" ? (
        projet.decoupageCree ? (
          <VueArbre projet={projet} />
        ) : (
          <TableauDemarrage projet={projet} />
        )
      ) : (
        <>
          <EspaceEtudesProjet
            projet={projet}
            onOuvrirElement={(id, options) => {
              setCreationEtudeOuverte(false);
              setElementEtudeOuvert({ id, focusMesure: options?.focusMesure });
            }}
            onCreerEtudeDecoupage={() => {
              setElementEtudeOuvert(null);
              setCreationEtudeOuverte(true);
            }}
          />
          <TiroirElement
            projet={projet}
            elementId={creationEtudeOuverte ? null : (elementEtudeOuvert?.id ?? null)}
            creationSousParent={creationEtudeOuverte ? { id: null, natureDefaut: "ETUDE" } : null}
            ongletInitial="general"
            focusMesure={Boolean(elementEtudeOuvert?.focusMesure)}
            onFermer={() => {
              setElementEtudeOuvert(null);
              setCreationEtudeOuverte(false);
            }}
          />
        </>
      )}
    </div>
  );
}
