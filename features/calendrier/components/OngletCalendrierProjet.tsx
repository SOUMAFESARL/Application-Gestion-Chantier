"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { CalendarRange, ChevronLeft, ChevronRight, Clock, Info, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { Badge, EtatChargement, EtatErreur } from "@/components/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  aujourdhuiIso,
  comparerMois,
  compterOuvres,
  compterOuvresDansPeriode,
  dateDansPeriodeProjet,
  joursDuMoisProjet,
  libelleDuMois,
  libellePays,
  memeMois,
  moisDecale,
  moisDeLaDate,
  moisInitialProjet,
  normaliserPeriodeProjet,
  periodeDuMois,
  peutAllerMoisPrecedent,
  peutAllerMoisSuivant,
  statutDuJourProjet,
} from "@/features/calendrier";
import type { CalendrierProjetConfig, MoisAffiche } from "@/features/calendrier";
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
 *    régime de rotation qui génère automatiquement les postes, aperçu temps réel vers la grille) ;
 * 2. Carte mensuelle interactive calée sur les dates prévisionnelles de début et de fin du chantier
 *    (navigation bornée, jours hors chantier grisés, synthèse des postes actifs et tiroir d'exception).
 */
export function OngletCalendrierProjet({ projet }: { projet: Projet }) {
  const t = useTranslations("calendrier");
  const tProjet = useTranslations("calendrier.projet");
  const { droits } = useDroits();
  const permis = peutSurProjet(droits, PERMISSIONS.PLANIFIER, projet);

  const periodeProjet = normaliserPeriodeProjet(projet.dateDebutPrevue, projet.dateFinPrevue);
  const moisDebutProjet = periodeProjet.debut ? moisDeLaDate(periodeProjet.debut) : null;
  const moisFinProjet = periodeProjet.fin ? moisDeLaDate(periodeProjet.fin) : null;

  const aujourdhui = aujourdhuiIso();
  const moisAujourdhui = moisDeLaDate(aujourdhui);
  const [affiche, setAffiche] = useState<MoisAffiche>(() =>
    moisInitialProjet(aujourdhui, periodeProjet),
  );
  const [dateChoisie, setDateChoisie] = useState<string | null>(null);
  const [apercuConfig, setApercuConfig] = useState<CalendrierProjetConfig | null>(null);

  const afficheEffectif =
    moisDebutProjet && comparerMois(affiche, moisDebutProjet) < 0
      ? moisDebutProjet
      : moisFinProjet && comparerMois(affiche, moisFinProjet) > 0
        ? moisFinProjet
        : affiche;

  const periode = periodeDuMois(afficheEffectif);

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

  if (
    requeteProjet.isError ||
    requeteEntreprise.isError ||
    !requeteProjet.data ||
    !requeteEntreprise.data
  ) {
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
  const configAffichee: CalendrierProjetConfig = apercuConfig
    ? { ...apercuConfig, exceptionsLocales: configProjet.exceptionsLocales }
    : configProjet;
  const { decalage, jours } = joursDuMoisProjet(afficheEffectif, calEntreprise, configAffichee);
  const jourChoisi = dateChoisie
    ? statutDuJourProjet(dateChoisie, calEntreprise, configProjet)
    : null;

  const peutReculer = peutAllerMoisPrecedent(afficheEffectif, periodeProjet);
  const peutAvancer = peutAllerMoisSuivant(afficheEffectif, periodeProjet);
  const aujourdhuiDansPeriode = dateDansPeriodeProjet(aujourdhui, periodeProjet);
  const nbOuvres =
    periodeProjet.etat === "AUCUNE"
      ? compterOuvres(jours)
      : compterOuvresDansPeriode(jours, periodeProjet);

  return (
    <div className="flex flex-col">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="m-0 text-sm text-neutral-600">{tProjet("description")}</p>
        <div className="flex flex-wrap items-center gap-3">
          {periodeProjet.etat === "COMPLETE" && periodeProjet.debut && periodeProjet.fin && (
            <Badge
              variante="primaire"
              icone={<CalendarRange className="size-3.5" aria-hidden="true" />}
            >
              {tProjet("periodeComplete", {
                debut: formaterDate(periodeProjet.debut),
                fin: formaterDate(periodeProjet.fin),
              })}
            </Badge>
          )}
          {calEntreprise.pays && (
            <Badge variante="neutre">
              {t("paysBadge", { pays: libellePays(calEntreprise.pays) })}
            </Badge>
          )}
        </div>
      </div>

      {periodeProjet.etat === "DEBUT_SEUL" && periodeProjet.debut && (
        <Alert variant="information" className="mb-4" fermable={false}>
          <Info aria-hidden="true" />
          <AlertDescription>
            {tProjet("periodeDebutSeul", { debut: formaterDate(periodeProjet.debut) })}
          </AlertDescription>
        </Alert>
      )}

      {periodeProjet.etat === "FIN_SEULE" && periodeProjet.fin && (
        <Alert variant="information" className="mb-4" fermable={false}>
          <Info aria-hidden="true" />
          <AlertDescription>
            {tProjet("periodeFinSeule", { fin: formaterDate(periodeProjet.fin) })}
          </AlertDescription>
        </Alert>
      )}

      {periodeProjet.etat === "AUCUNE" && (
        <Alert variant="information" className="mb-4" fermable={false}>
          <Info aria-hidden="true" />
          <AlertDescription>{tProjet("periodeAucune")}</AlertDescription>
        </Alert>
      )}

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
          onApercuChange={setApercuConfig}
        />

        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle>{libelleDuMois(afficheEffectif)}</CardTitle>
              {apercuConfig !== null && (
                <Badge variante="avertissement">{t("apercuNonEnregistre")}</Badge>
              )}
            </div>
            <CardAction className="flex items-center gap-2">
              {aujourdhuiDansPeriode && !memeMois(afficheEffectif, moisAujourdhui) && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setAffiche(moisAujourdhui)}
                >
                  {t("mois.courant")}
                </Button>
              )}
              {!aujourdhuiDansPeriode &&
                moisDebutProjet &&
                !memeMois(afficheEffectif, moisDebutProjet) && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setAffiche(moisDebutProjet)}
                  >
                    {tProjet("allerDebutChantier")}
                  </Button>
                )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!peutReculer}
                aria-label={t("mois.precedent")}
                title={t("mois.precedent")}
                onClick={() => setAffiche(moisDecale(afficheEffectif, -1))}
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!peutAvancer}
                aria-label={t("mois.suivant")}
                title={t("mois.suivant")}
                onClick={() => setAffiche(moisDecale(afficheEffectif, 1))}
              >
                <ChevronRight className="size-4" aria-hidden="true" />
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            <p className="mb-3 text-sm text-neutral-600">
              {periodeProjet.etat === "AUCUNE"
                ? t("mois.resume", { n: nbOuvres })
                : tProjet("resumeOuvresChantier", { n: nbOuvres })}
              {permis && ` ${tProjet("moisAideClic")}`}
            </p>

            {configAffichee.postesTravail.length > 0 && (
              <div className="mb-4 flex flex-wrap items-center gap-2 rounded-md border border-neutral-200 bg-neutral-50/70 px-3 py-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-700">
                  <Clock className="size-3.5 text-neutral-500" aria-hidden="true" />
                  {tProjet("postesActifsResume", {
                    regime: tProjet(`regimes.${configAffichee.regimeRotation}`),
                  })}
                </span>
                <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
                  {configAffichee.postesTravail.map((poste, index) => {
                    const estNuit = poste.fin < poste.debut;
                    const libelleAffiche =
                      poste.libelle.trim() || tProjet("nouveauPoste", { numero: index + 1 });
                    return (
                      <li key={`${poste.code}-${index}`}>
                        <Badge
                          variante={estNuit ? "information" : "neutre"}
                          className="tabular-nums"
                        >
                          {tProjet("posteResumeItem", {
                            libelle: libelleAffiche,
                            debut: poste.debut,
                            fin: poste.fin,
                          })}
                        </Badge>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            <GrilleMoisPartagee
              decalage={decalage}
              jours={jours}
              aujourdhui={aujourdhui}
              peutGerer={permis}
              mode="projet"
              periodeProjet={periodeProjet}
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
                  {configProjet.exceptionsLocales.map((ex) => {
                    const dansPeriode = dateDansPeriodeProjet(ex.date, periodeProjet);
                    return (
                      <li
                        key={ex.date}
                        className="flex flex-wrap items-center justify-between gap-3 py-2"
                      >
                        <div className="flex flex-wrap items-center gap-2.5">
                          {dansPeriode ? (
                            <button
                              type="button"
                              onClick={() => setAffiche(moisDeLaDate(ex.date))}
                              className="cursor-pointer border-0 bg-transparent p-0 text-sm font-medium text-primary-700 tabular-nums hover:underline"
                            >
                              {formaterDate(ex.date)}
                            </button>
                          ) : (
                            <span className="text-sm font-medium text-neutral-500 tabular-nums">
                              {formaterDate(ex.date)}
                            </span>
                          )}
                          <Badge variante={ex.ouvre ? "succes" : "neutre"}>
                            {ex.ouvre ? t("etat.ouvre") : t("etat.nonOuvre")}
                          </Badge>
                          {!dansPeriode && (
                            <Badge variante="neutre">{tProjet("horsPeriodeBadge")}</Badge>
                          )}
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
                    );
                  })}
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
