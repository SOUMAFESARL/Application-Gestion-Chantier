"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Info, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { Badge, EtatChargement, EtatErreur } from "@/components/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  aujourdhuiIso,
  compterOuvres,
  joursDuMoisProjet,
  libelleDuMois,
  memeMois,
  moisDecale,
  moisDeLaDate,
  periodeDuMois,
  statutDuJourProjet,
} from "@/features/calendrier";
import type { MoisAffiche } from "@/features/calendrier";
import { lireCalendrier, lireCalendrierProjet } from "@/features/calendrier/adaptateur";
import { cleCalendrier, cleCalendrierProjet } from "@/features/calendrier/cles";
import { PERMISSIONS, peutSurProjet, useDroits } from "@/features/habilitations";
import type { Projet } from "@/features/projets/types";
import { ErreurApi } from "@/lib/api";
import { formaterDate } from "@/lib/format";

import { GrilleMoisPartagee } from "./GrilleMois";
import { ModaleExceptionProjet } from "./ModaleExceptionProjet";
import { SemaineChantierCarte } from "./SemaineChantierCarte";

/**
 * Onglet « Calendrier » d'un chantier — aligné sur le design et l'UX du calendrier d'entreprise :
 * 1. Carte « Semaine type & postes de travail » (héritage entreprise ou semaine propre,
 *    régime de rotation et postes jour/nuit, barre d'enregistrement dédiée) ;
 * 2. Carte mensuelle interactive (navigation par mois, compteur de jours ouvrés,
 *    grille 7 colonnes affichant fériés nationaux, exceptions d'entreprise et exceptions
 *    du chantier, tiroir latéral au clic sur un jour + récapitulatif des exceptions locales).
 */
export function OngletCalendrierProjet({ projet }: { projet: Projet }) {
  const t = useTranslations("calendrier");
  const tProjet = useTranslations("calendrier.projet");
  const { droits } = useDroits();
  const permis = peutSurProjet(droits, PERMISSIONS.PLANIFIER, projet);

  const aujourdhui = aujourdhuiIso();
  const [affiche, setAffiche] = useState<MoisAffiche>(() => moisDeLaDate(aujourdhui));
  const [dateChoisie, setDateChoisie] = useState<string | null>(null);

  const periode = periodeDuMois(affiche);

  const requeteProjet = useQuery({
    queryKey: cleCalendrierProjet(projet.id),
    queryFn: ({ signal }) => lireCalendrierProjet(projet.id, signal),
  });

  const requeteEntreprise = useQuery({
    queryKey: cleCalendrier(periode.debut, periode.fin),
    queryFn: ({ signal }) => lireCalendrier(periode.debut, periode.fin, signal),
    placeholderData: keepPreviousData,
  });

  const chargementInitial =
    requeteProjet.isPending || (requeteEntreprise.isPending && !requeteEntreprise.data);
  const erreur = requeteProjet.error ?? requeteEntreprise.error;

  if (chargementInitial) {
    return <EtatChargement message={t("chargement")} />;
  }

  if (requeteProjet.isError || requeteEntreprise.isError || !requeteProjet.data || !requeteEntreprise.data) {
    return (
      <EtatErreur
        message={erreur instanceof ErreurApi ? erreur.message : undefined}
        onReessayer={() => {
          void requeteProjet.refetch();
          void requeteEntreprise.refetch();
        }}
      />
    );
  }

  const configProjet = requeteProjet.data;
  const calEntreprise = requeteEntreprise.data;
  const { decalage, jours } = joursDuMoisProjet(affiche, calEntreprise, configProjet);
  const jourChoisi = dateChoisie
    ? statutDuJourProjet(dateChoisie, calEntreprise, configProjet)
    : null;

  return (
    <div className="flex flex-col">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="m-0 text-sm text-neutral-600">{tProjet("description")}</p>
        {calEntreprise.pays && (
          <Badge variante="neutre">{t("paysBadge", { pays: calEntreprise.pays })}</Badge>
        )}
      </div>

      {!permis && (
        <Alert variant="information" className="mb-4" fermable={false}>
          <Info aria-hidden="true" />
          <AlertDescription>{tProjet("lectureSeule")}</AlertDescription>
        </Alert>
      )}

      <div className="flex flex-col gap-5">
        <SemaineChantierCarte
          projetId={projet.id}
          config={configProjet}
          calendrierEntreprise={calEntreprise}
          peutGerer={permis}
        />

        <Card>
          <CardHeader>
            <CardTitle>{libelleDuMois(affiche)}</CardTitle>
            <CardAction className="flex items-center gap-2">
              {!memeMois(affiche, moisDeLaDate(aujourdhui)) && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setAffiche(moisDeLaDate(aujourdhui))}
                >
                  {t("mois.courant")}
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={t("mois.precedent")}
                title={t("mois.precedent")}
                onClick={() => setAffiche((precedent) => moisDecale(precedent, -1))}
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={t("mois.suivant")}
                title={t("mois.suivant")}
                onClick={() => setAffiche((precedent) => moisDecale(precedent, 1))}
              >
                <ChevronRight className="size-4" aria-hidden="true" />
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            <p className="mb-4 text-sm text-neutral-600">
              {t("mois.resume", { n: compterOuvres(jours) })}
              {permis && ` ${tProjet("moisAideClic")}`}
            </p>

            <GrilleMoisPartagee
              decalage={decalage}
              jours={jours}
              aujourdhui={aujourdhui}
              peutGerer={permis}
              mode="projet"
              onChoisir={setDateChoisie}
            />

            {configProjet.exceptionsLocales.length > 0 && (
              <div className="mt-5 border-t border-neutral-200 pt-4">
                <h4 className="m-0 mb-2.5 text-sm font-semibold text-neutral-900">
                  {tProjet("exceptionsRecapTitre", {
                    n: configProjet.exceptionsLocales.length,
                  })}
                </h4>
                <ul className="m-0 flex list-none flex-col divide-y divide-neutral-100 p-0">
                  {configProjet.exceptionsLocales.map((ex) => (
                    <li
                      key={ex.date}
                      className="flex flex-wrap items-center justify-between gap-3 py-2"
                    >
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setAffiche(moisDeLaDate(ex.date))}
                          className="cursor-pointer border-0 bg-transparent p-0 text-sm font-medium text-primary-700 tabular-nums hover:underline"
                        >
                          {formaterDate(ex.date)}
                        </button>
                        <Badge variante={ex.ouvre ? "succes" : "neutre"}>
                          {ex.ouvre ? t("etat.ouvre") : t("etat.nonOuvre")}
                        </Badge>
                        <span className="text-sm text-neutral-600">{ex.motif}</span>
                      </div>
                      {permis && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={tProjet("supprimerException")}
                          onClick={() => setDateChoisie(ex.date)}
                          className="text-erreur hover:bg-erreur/10 hover:text-erreur"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {permis && (
        <ModaleExceptionProjet
          projetId={projet.id}
          jour={jourChoisi}
          calendrierEntreprise={calEntreprise}
          configProjet={configProjet}
          onFermer={() => setDateChoisie(null)}
        />
      )}
    </div>
  );
}
