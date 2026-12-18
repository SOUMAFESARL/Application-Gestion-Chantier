"use client";

import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ChevronDown, ChevronUp, PackagePlus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { Badge } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { useDroits } from "@/features/habilitations";
import type { Projet } from "@/features/projets/types";
import {
  CLES_STOCKS,
  LONGUEUR_MAX_OBSERVATION,
  construireDaPreremplie,
  gestesStock,
  type DonneesPrerempliesDemande,
  type RupturePrevisionnelle,
} from "@/features/stocks";
import { listerRupturesProjet } from "@/features/stocks/adaptateur";
import { formaterDate, formaterQuantite } from "@/lib/format";

import { TiroirDemandeStock } from "./TiroirDemandeStock";

const SEPARATEUR = " · ";

/**
 * Carte réutilisable d'alerte de rupture prévisionnelle avec création de DA en 1 clic.
 * Partagée entre Stocks, Planning et Découpage.
 */
export function CarteRuptureStock({
  rupture,
  afficherChantier = false,
  peutCreerDa,
  onCreerDa,
}: {
  rupture: RupturePrevisionnelle;
  afficherChantier?: boolean;
  peutCreerDa: boolean;
  onCreerDa: (rupture: RupturePrevisionnelle) => void;
}) {
  const t = useTranslations("stocks.afaire.ruptures");
  return (
    <div className="flex flex-col justify-between gap-2.5 rounded-cadre border border-neutral-200 bg-card p-3.5 shadow-xs">
      <div className="flex flex-col gap-1">
        <div className="flex items-start justify-between gap-2">
          <span className="text-sm font-semibold text-neutral-900">
            {rupture.articleCode} - {rupture.articleLibelle}
          </span>
          <Badge variante={rupture.critique ? "erreur" : "avertissement"}>
            {rupture.critique ? t("critique") : t("attention")}
          </Badge>
        </div>
        <p className="m-0 text-xs text-neutral-600">
          {(afficherChantier
            ? [rupture.projetNom, rupture.elementLibelle]
            : [rupture.elementLibelle]
          )
            .filter(Boolean)
            .join(SEPARATEUR)}
        </p>
        <p className="m-0 text-xs text-neutral-500 tabular-nums">
          {t("manque", {
            manque: formaterQuantite(rupture.quantiteManquante),
            unite: rupture.unite,
            dispo: formaterQuantite(rupture.quantiteDisponible),
            prevu: formaterQuantite(rupture.quantitePrevue),
          })}
        </p>
        {rupture.dateDebutTache && (
          <p className="m-0 text-xs text-neutral-500 tabular-nums">
            {t("echeance", { date: formaterDate(rupture.dateDebutTache) })}
            {rupture.fournisseurSuggereNom
              ? `${SEPARATEUR}${t("fournisseurSuggereCourt", { nom: rupture.fournisseurSuggereNom })}`
              : ""}
          </p>
        )}
      </div>
      {peutCreerDa && (
        <div className="flex justify-end border-0 border-t border-solid border-neutral-100 pt-2">
          <Button type="button" size="sm" onClick={() => onCreerDa(rupture)}>
            <PackagePlus aria-hidden="true" />
            <span>{t("creerDa")}</span>
          </Button>
        </div>
      )}
    </div>
  );
}

/**
 * Bandeau projet des alertes de rupture de stock avec création de DA en 1 clic.
 * Affiché dans Planning et Découpage (jamais sur le tableau de bord), et fermé
 * librement via son bouton de fermeture.
 */
export function BandeauRupturesStock({ projet }: { projet: Projet }) {
  const t = useTranslations("stocks.afaire.ruptures");
  const { droits } = useDroits();
  const gestes = gestesStock(droits, projet);

  const [ferme, setFerme] = useState(false);
  const [deplie, setDeplie] = useState(true);
  const [daPreremplie, setDaPreremplie] = useState<DonneesPrerempliesDemande | null>(null);

  const requete = useQuery({
    queryKey: CLES_STOCKS.ruptures(projet.id),
    queryFn: ({ signal }) => listerRupturesProjet(projet.id, signal),
    enabled: gestes.voirStock,
    staleTime: 60_000,
  });

  const ruptures = requete.data ?? [];
  if (!gestes.voirStock || ferme || ruptures.length === 0) {
    return null;
  }

  const aujourdhuiIso = new Date().toISOString().slice(0, 10);

  function ouvrirDa(r: RupturePrevisionnelle) {
    setDaPreremplie(
      construireDaPreremplie(
        r,
        aujourdhuiIso,
        (item) =>
          item.fournisseurSuggereNom
            ? t("observationPreremplieFournisseur", {
                tache: item.elementLibelle,
                fournisseur: item.fournisseurSuggereNom,
              })
            : t("observationPreremplie", { tache: item.elementLibelle }),
        LONGUEUR_MAX_OBSERVATION,
      ),
    );
  }

  const critiques = ruptures.filter((r) => r.critique).length;

  return (
    <section
      aria-label={t("titre", { n: ruptures.length })}
      className="flex flex-col gap-3 rounded-cadre border border-solid border-avertissement/35 bg-avertissement-fond/60 p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <AlertTriangle className="size-4 shrink-0 text-avertissement" aria-hidden="true" />
          <h3 className="m-0 text-sm font-semibold text-neutral-900">
            {t("titre", { n: ruptures.length })}
          </h3>
          {critiques > 0 && (
            <Badge variante="erreur">{t("nbCritiques", { n: critiques })}</Badge>
          )}
        </div>

        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setDeplie((v) => !v)}
            aria-expanded={deplie}
          >
            {deplie ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
            <span>{deplie ? t("masquer") : t("afficher")}</span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => setFerme(true)}
            aria-label={t("fermer")}
            title={t("fermer")}
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {deplie && (
        <div className="grid gap-3 md:grid-cols-2">
          {ruptures.map((r) => (
            <CarteRuptureStock
              key={r.id}
              rupture={r}
              peutCreerDa={gestes.emettreDemande}
              onCreerDa={ouvrirDa}
            />
          ))}
        </div>
      )}

      {daPreremplie && (
        <TiroirDemandeStock
          ouverte
          projetsPermis={gestes.emettreDemande ? [projet] : []}
          prerempli={daPreremplie}
          onFermer={() => setDaPreremplie(null)}
        />
      )}
    </section>
  );
}
