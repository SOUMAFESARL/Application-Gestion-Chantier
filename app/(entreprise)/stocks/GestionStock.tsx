"use client";

import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  Banknote,
  Clock,
  FolderPlus,
  Package,
  SlidersHorizontal,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState } from "react";

import { EnTetePage } from "@/components/layout/EnTetePage";
import { TuileIndicateur } from "@/components/metier/TuileIndicateur";
import { EtatChargement, EtatErreur, EtatVide } from "@/components/ui";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useDroits, useProjetsVisibles } from "@/features/habilitations";
import { peutCode } from "@/features/habilitations/regles";
import {
  calculerKpisStock,
  filtrerStockParProjet,
  ONGLETS_STOCK,
  restreindreStock,
  tachesStock,
  type OngletStock,
} from "@/features/stocks";
import { lireStock } from "@/features/stocks/adaptateur";
import { CLES_STOCKS } from "@/features/stocks/cles";
import { formaterMontantCourt } from "@/lib/format";

import { Onglets } from "../projets/EnteteChantier";
import { FournisseurStock, type Intention } from "./contexte";
import { OngletAFaire } from "./OngletAFaire";
import { OngletAppros } from "./OngletAppros";
import { OngletReceptionsJournal } from "./OngletReceptionsJournal";
import { OngletReferentiel } from "./OngletReferentiel";
import { OngletStockChantier } from "./OngletStockChantier";
import { TiroirParametresStock } from "./TiroirParametresStock";

const TOUS = "__tous__";

export function GestionStock({
  ongletInitial,
  projetInitial,
}: {
  ongletInitial: OngletStock;
  projetInitial: string;
}) {
  const t = useTranslations("stocks");
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { droits } = useDroits();

  const [intention, setIntention] = useState<Intention | null>(null);
  const [parametresOuverts, setParametresOuverts] = useState(false);
  const peutConfigurerStock = peutCode(droits, "administration.entreprise_modifier");

  const ongletParam = params.get("onglet");
  const ongletActif: OngletStock =
    ongletParam && ONGLETS_STOCK.includes(ongletParam as OngletStock)
      ? (ongletParam as OngletStock)
      : ongletInitial;

  const projetParam = params.get("projet") ?? projetInitial;

  const requeteProjets = useProjetsVisibles();
  const sansProjet = requeteProjets.isSuccess && requeteProjets.data.length === 0;
  const tousProjets = useMemo(() => requeteProjets.data ?? [], [requeteProjets.data]);
  const projetChoisi = tousProjets.some((p) => p.id === projetParam) ? projetParam : "";
  const lectureDetaillee = peutCode(droits, "stock.lire");
  const requete = useQuery({
    queryKey: CLES_STOCKS.etat(projetChoisi, lectureDetaillee),
    queryFn: ({ signal }) => lireStock(signal, projetChoisi, lectureDetaillee),
    enabled: !requeteProjets.isPending && !sansProjet,
  });

  const projets = useMemo(
    () => (projetChoisi ? tousProjets.filter((p) => p.id === projetChoisi) : tousProjets),
    [tousProjets, projetChoisi],
  );

  const donnees = useMemo(() => {
    if (!requete.data) return null;
    const visibles = restreindreStock(
      requete.data,
      new Set(tousProjets.map((p) => p.id)),
    );
    return filtrerStockParProjet(visibles, projetChoisi);
  }, [requete.data, tousProjets, projetChoisi]);

  const taches = useMemo(
    () => (donnees ? tachesStock(donnees, droits, projets) : []),
    [donnees, droits, projets],
  );
  const kpis = useMemo(
    () => (donnees ? calculerKpisStock(donnees, taches) : null),
    [donnees, taches],
  );

  const majUrl = useCallback(
    (patch: { onglet?: OngletStock; projet?: string }) => {
      const next = new URLSearchParams(params.toString());
      if (patch.onglet !== undefined) {
        if (patch.onglet === "afaire") next.delete("onglet");
        else next.set("onglet", patch.onglet);
      }
      if (patch.projet !== undefined) {
        if (patch.projet) next.set("projet", patch.projet);
        else next.delete("projet");
      }
      const q = next.toString();
      router.replace(q ? `${pathname}?${q}` : pathname, { scroll: false });
    },
    [params, pathname, router],
  );

  const ouvrir = useCallback(
    (cible: Intention) => {
      setIntention(cible);
      majUrl({ onglet: cible.onglet });
    },
    [majUrl],
  );

  function changerOnglet(cle: OngletStock) {
    setIntention(null);
    majUrl({ onglet: cle });
  }

  if (sansProjet) {
    return (
      <div className="flex flex-col gap-6">
        <EnTetePage titre={t("titre")} description={t("sansProjet.resume")} />
        <EtatVide
          titre={t("sansProjet.titre")}
          description={t("sansProjet.description")}
          action={
            <Button type="button" onClick={() => router.push("/projets")}>
              <FolderPlus aria-hidden="true" />
              <span>{t("sansProjet.action")}</span>
            </Button>
          }
        />
      </div>
    );
  }

  if (requeteProjets.isPending || requete.isPending) return <EtatChargement />;
  if (requete.isError || !donnees || !kpis) {
    return (
      <EtatErreur
        message={t("erreurChargement")}
        onReessayer={() => void requete.refetch()}
      />
    );
  }

  const sousVueAppros =
    intention?.type === "COMMANDER" ? "demandes" : "commandes";
  const sousVueStock =
    intention?.type === "VALIDER_INVENTAIRE" || intention?.type === "TERMINER_INVENTAIRE"
      ? "inventaires"
      : "soldes";
  const sousVueReceptions =
    intention?.type === "CONTROLER_ACHAT_DIRECT" || intention?.type === "CONFIRMER_TRANSFERT"
      ? "flux"
      : "brv";

  return (
    <FournisseurStock
      donnees={donnees}
      projets={projets}
      tousProjets={tousProjets}
      droits={droits}
      ouvrir={ouvrir}
    >
      <div className="flex flex-col gap-6">
        <EnTetePage
          titre={t("titre")}
          description={t("resume", {
            taches: taches.length,
            alertes: kpis.alertesEtRuptures,
            chantiers: projets.length,
          })}
          actions={
            peutConfigurerStock ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setParametresOuverts(true)}
              >
                <SlidersHorizontal className="size-4" aria-hidden="true" />
                <span>{t("parametres.bouton")}</span>
              </Button>
            ) : undefined
          }
        />

        <section
          aria-label={t("indicateurs.aria")}
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
        >
          <TuileIndicateur
            libelle={t("indicateurs.articlesSuivis")}
            valeur={kpis.articlesSuivis}
            sousLigne={t("indicateurs.detailArticlesSuivis")}
            icone={Package}
            ton="primaire"
            onClick={() => changerOnglet("stock")}
          />
          <TuileIndicateur
            libelle={t("indicateurs.alertesRuptures")}
            valeur={kpis.alertesEtRuptures}
            sousLigne={t("indicateurs.detailAlertesRuptures")}
            icone={AlertTriangle}
            ton={kpis.alertesEtRuptures > 0 ? "erreur" : "succes"}
            onClick={() => changerOnglet("afaire")}
          />
          <TuileIndicateur
            libelle={t("indicateurs.actionsAttente")}
            valeur={kpis.actionsEnAttente}
            sousLigne={t("indicateurs.detailActionsAttente")}
            icone={Clock}
            ton={kpis.actionsEnAttente > 0 ? "avertissement" : "neutre"}
            onClick={() => changerOnglet("afaire")}
          />
          {donnees.peutVoirMontants && kpis.valeurTotaleCentimes !== undefined && (
            <TuileIndicateur
              libelle={t("indicateurs.valeurStock")}
              valeur={formaterMontantCourt(kpis.valeurTotaleCentimes)}
              sousLigne={t("indicateurs.detailValeurStock")}
              icone={Banknote}
              ton="neutre"
              onClick={() => changerOnglet("stock")}
            />
          )}
        </section>

        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center gap-3">
            <label
              htmlFor="stock-chantier"
              className="shrink-0 text-sm font-medium text-neutral-700"
            >
              {t("choixChantier")}
            </label>
            <Select
              value={projetChoisi || TOUS}
              onValueChange={(v) => majUrl({ projet: v === TOUS ? "" : v })}
            >
              <SelectTrigger
                id="stock-chantier"
                className="h-[var(--input-height-md)] w-80 max-w-full bg-card max-sm:w-auto max-sm:min-w-0 max-sm:flex-1"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="start">
                <SelectItem value={TOUS}>
                  {t("tousChantiers", { n: tousProjets.length })}
                </SelectItem>
                {tousProjets.map((projet) => (
                  <SelectItem key={projet.id} value={projet.id}>
                    {projet.nom}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="-mx-2 overflow-x-auto px-2 [scrollbar-width:none]">
            <Onglets
              onglets={ONGLETS_STOCK}
              actif={ongletActif}
              onChanger={changerOnglet}
              libelle={t("onglets.aria")}
              libelleOnglet={(cle) =>
                cle === "afaire" && taches.length > 0
                  ? t("onglets.afaireNombre", { n: taches.length })
                  : t(`onglets.${cle}`)
              }
            />
          </div>

          <div
            role="tabpanel"
            id={`panneau-${ongletActif}`}
            aria-labelledby={`onglet-${ongletActif}`}
          >
            {ongletActif === "afaire" && <OngletAFaire taches={taches} />}
            {ongletActif === "stock" && (
              <OngletStockChantier
                key={sousVueStock}
                sousVueInitiale={sousVueStock}
              />
            )}
            {ongletActif === "appros" && (
              <OngletAppros key={sousVueAppros} sousVueInitiale={sousVueAppros} />
            )}
            {ongletActif === "receptions" && (
              <OngletReceptionsJournal
                key={sousVueReceptions}
                sousVueInitiale={sousVueReceptions}
              />
            )}
            {ongletActif === "catalogue" && <OngletReferentiel />}
          </div>
        </div>
      </div>

      {parametresOuverts && (
        <TiroirParametresStock
          ouverte={parametresOuverts}
          seuilInitialCentimes={donnees.reglages.seuilAchatDirectCentimes ?? 25_000_000}
          modeEquipeReduiteInitial={donnees.reglages.modeEquipeReduite}
          onFermer={() => setParametresOuverts(false)}
        />
      )}
    </FournisseurStock>
  );
}
