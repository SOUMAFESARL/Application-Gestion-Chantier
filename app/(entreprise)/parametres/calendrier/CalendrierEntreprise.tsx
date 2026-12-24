"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, ExternalLink, Info } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useId, useMemo, useState } from "react";

import { EnTetePage } from "@/components/layout/EnTetePage";
import { Badge, EtatChargement, EtatErreur } from "@/components/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Combobox } from "@/components/ui/combobox";
import type { OptionCombobox } from "@/components/ui/combobox";
import { Label } from "@/components/ui/label";
import {
  aujourdhuiIso,
  compterOuvres,
  joursDuMois,
  libelleDuMois,
  memeMois,
  moisDecale,
  moisDeLaDate,
  PERMISSION_GERER_CALENDRIER,
  periodeDuMois,
  statutDuJour,
} from "@/features/calendrier";
import type { Calendrier, MoisAffiche, SemaineType } from "@/features/calendrier";
import { lireCalendrier } from "@/features/calendrier/adaptateur";
import { cleCalendrier } from "@/features/calendrier/cles";
import { OngletCalendrierProjet } from "@/features/calendrier/components/OngletCalendrierProjet";
import { useDroits } from "@/features/habilitations";
import { listerProjets } from "@/features/projets/adaptateur";
import { CLE_LISTE_PROJETS } from "@/features/projets/cles";
import { ErreurApi } from "@/lib/api";

import { GrilleMois } from "./GrilleMois";
import { ModaleException } from "./ModaleException";
import { SemaineTypeCarte } from "./SemaineTypeCarte";

const CIBLE_ENTREPRISE = "__entreprise__";

/**
 * Calendrier dans les paramètres :
 * - Par défaut, affiche et gère le calendrier de référence de l'entreprise ;
 * - Permet aussi de sélectionner un chantier pour consulter ou ajuster directement
 *   son calendrier dédié (calé sur ses dates prévisionnelles de début et de fin).
 */
export function CalendrierEntreprise() {
  const t = useTranslations("calendrier");
  const { peutCode } = useDroits();
  const peutGerer = peutCode(PERMISSION_GERER_CALENDRIER);
  const idSelecteur = useId();

  const aujourdhui = aujourdhuiIso();
  const [cibleSelectionnee, setCibleSelectionnee] = useState<string>(CIBLE_ENTREPRISE);
  const [affiche, setAffiche] = useState<MoisAffiche>(() => moisDeLaDate(aujourdhui));
  const [dateChoisie, setDateChoisie] = useState<string | null>(null);
  const [apercuSemaine, setApercuSemaine] = useState<SemaineType | null>(null);

  const requeteProjets = useQuery({
    queryKey: CLE_LISTE_PROJETS,
    queryFn: ({ signal }) => listerProjets(signal),
  });

  const projets = requeteProjets.data;
  const projetActif =
    cibleSelectionnee === CIBLE_ENTREPRISE
      ? null
      : ((projets ?? []).find((p) => p.id === cibleSelectionnee) ?? null);

  const optionsCible = useMemo<OptionCombobox[]>(() => {
    const base: OptionCombobox[] = [
      { valeur: CIBLE_ENTREPRISE, libelle: t("selecteur.entreprise") },
    ];
    const tries = [...(projets ?? [])].sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
    const groupe = t("selecteur.groupeChantiers");
    for (const projet of tries) {
      base.push({
        valeur: projet.id,
        libelle: t("selecteur.optionProjet", {
          reference: projet.reference,
          nom: projet.nom,
        }),
        groupe,
      });
    }
    return base;
  }, [projets, t]);

  const periode = periodeDuMois(affiche);
  const calendrier = useQuery({
    queryKey: cleCalendrier(periode.debut, periode.fin),
    queryFn: ({ signal }) => lireCalendrier(periode.debut, periode.fin, signal),
    enabled: projetActif === null,
    placeholderData: keepPreviousData,
  });

  function choisirCible(valeur: string) {
    setCibleSelectionnee(valeur);
    setApercuSemaine(null);
    setDateChoisie(null);
  }

  const donnees = calendrier.data;
  const donneesAffichees: Calendrier | undefined = donnees
    ? apercuSemaine
      ? { ...donnees, semaineType: apercuSemaine }
      : donnees
    : undefined;
  const jours = donneesAffichees ? joursDuMois(affiche, donneesAffichees).jours : [];
  const jourChoisi = donnees && dateChoisie ? statutDuJour(dateChoisie, donnees) : null;

  return (
    <div className="flex flex-col">
      <EnTetePage
        className="mb-5"
        titre={t("titre")}
        description={t("description")}
        actions={
          !projetActif && donnees?.pays ? (
            <Badge variante="neutre">{t("paysBadge", { pays: donnees.pays })}</Badge>
          ) : undefined
        }
      />

      <div className="mb-5 flex flex-wrap items-end justify-between gap-3 rounded-cadre border border-neutral-200 bg-neutral-50/70 px-4 py-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:max-w-md">
          <Label htmlFor={idSelecteur} className="text-xs font-medium text-neutral-700">
            {t("selecteur.libelle")}
          </Label>
          <Combobox
            id={idSelecteur}
            options={optionsCible}
            valeur={projetActif ? projetActif.id : CIBLE_ENTREPRISE}
            onChange={choisirCible}
            placeholder={t("selecteur.placeholder")}
            taille="sm"
            largeur="pleine"
          />
        </div>
        {projetActif && (
          <Button variant="outline" size="sm" asChild>
            <Link href={`/projets/${projetActif.id}/calendrier`}>
              <ExternalLink className="size-3.5" aria-hidden="true" />
              {t("selecteur.ouvrirChantier")}
            </Link>
          </Button>
        )}
      </div>

      {projetActif ? (
        <OngletCalendrierProjet key={projetActif.id} projet={projetActif} />
      ) : (
        <>
          <Alert variant="information" className="mb-4">
            <Info aria-hidden="true" />
            <AlertDescription>{t("aideFetes")}</AlertDescription>
          </Alert>
          {!peutGerer && (
            <Alert variant="information" className="mb-4">
              <Info aria-hidden="true" />
              <AlertDescription>{t("lectureSeule")}</AlertDescription>
            </Alert>
          )}

          {calendrier.isPending && !donnees && <EtatChargement message={t("chargement")} />}

          {calendrier.isError && (
            <EtatErreur
              message={calendrier.error instanceof ErreurApi ? calendrier.error.message : undefined}
              onReessayer={() => void calendrier.refetch()}
            />
          )}

          {donnees && donneesAffichees && (
            <div className="flex flex-col gap-5">
              <SemaineTypeCarte
                semaine={donnees.semaineType}
                horaires={donnees.horairesTravail}
                peutGerer={peutGerer}
                onApercuChange={setApercuSemaine}
              />

              <Card>
                <CardHeader>
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle>{libelleDuMois(affiche)}</CardTitle>
                    {apercuSemaine !== null && (
                      <Badge variante="avertissement">{t("apercuNonEnregistre")}</Badge>
                    )}
                  </div>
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
                    {peutGerer && ` ${t("mois.aideClic")}`}
                  </p>
                  <GrilleMois
                    mois={affiche}
                    calendrier={donneesAffichees}
                    aujourdhui={aujourdhui}
                    peutGerer={peutGerer}
                    onChoisir={setDateChoisie}
                  />
                </CardContent>
              </Card>
            </div>
          )}

          {peutGerer && donnees && (
            <ModaleException
              jour={jourChoisi}
              calendrier={donnees}
              onFermer={() => setDateChoisie(null)}
            />
          )}
        </>
      )}
    </div>
  );
}
