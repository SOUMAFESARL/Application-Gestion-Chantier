"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Info, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  configSemainePostesIdentique,
  JOURS_SEMAINE,
  postesPourRegime,
  premierPosteInvalide,
  REGIMES_ROTATION_PROJET,
  semaineDeConfigProjet,
  semaineEffectiveProjet,
  semaineValide,
} from "@/features/calendrier";
import type {
  Calendrier,
  CalendrierProjetConfig,
  JourSemaine,
  PosteTravailProjet,
} from "@/features/calendrier";
import { modifierCalendrierProjet } from "@/features/calendrier/adaptateur";
import { cleCalendrierProjet } from "@/features/calendrier/cles";
import { cleArbre } from "@/features/decoupage/cles";
import { clePlanningGantt } from "@/features/planning/cles";
import { cleProjet } from "@/features/projets/cles";
import { ErreurApi } from "@/lib/api";
import { cn } from "@/lib/utils";

interface Props {
  projetId: string;
  config: CalendrierProjetConfig;
  calendrierEntreprise: Calendrier;
  peutGerer: boolean;
  /** Informe la vue mensuelle en temps réel lors d'une modification non encore enregistrée. */
  onApercuChange?: (brouillon: CalendrierProjetConfig | null) => void;
}

/**
 * Semaine type, régime de rotation et postes de travail d'un chantier.
 *
 * Conçue à l'image exacte de `SemaineTypeCarte` (calendrier d'entreprise) :
 * - lecture seule : synthèse en badges des jours travaillés et cartes horaires ;
 * - écriture : option d'héritage entreprise, 7 cases alignées horizontalement
 *   (toujours visibles même en mode hérité), grille de cartes de postes de travail
 *   et barre d'enregistrement dédiée au pied de la carte.
 */
function ajouterHeures(hhmm: string, deltaHeures: number): string {
  const [h, m] = hhmm.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return "06:00";
  const total = ((h * 60 + m + deltaHeures * 60) % 1440 + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function horaireReferenceEntreprise(calendrier: Calendrier): { debut: string; fin: string } | null {
  const jourOuvert = JOURS_SEMAINE.find((j) => calendrier.semaineType[j]);
  if (!jourOuvert) return null;
  const plage = calendrier.horairesTravail[jourOuvert];
  if (!plage?.debut || !plage?.fin) return null;
  return { debut: plage.debut, fin: plage.fin };
}

export function SemaineChantierCarte({
  projetId,
  config,
  calendrierEntreprise,
  peutGerer,
  onApercuChange,
}: Props) {
  const t = useTranslations("calendrier");
  const tProjet = useTranslations("calendrier.projet");
  const cache = useQueryClient();
  const idBase = useId();

  const [brouillon, setBrouillon] = useState<CalendrierProjetConfig | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const affichee = brouillon ?? config;
  const semaineEffective = semaineEffectiveProjet(affichee, calendrierEntreprise);
  const modifiee = brouillon !== null && !configSemainePostesIdentique(brouillon, config);

  const enregistrement = useMutation({
    mutationFn: (payload: CalendrierProjetConfig) =>
      modifierCalendrierProjet(projetId, {
        heriteEntreprise: payload.heriteEntreprise,
        lundi: payload.lundi,
        mardi: payload.mardi,
        mercredi: payload.mercredi,
        jeudi: payload.jeudi,
        vendredi: payload.vendredi,
        samedi: payload.samedi,
        dimanche: payload.dimanche,
        regimeRotation: payload.regimeRotation,
        postesTravail: payload.postesTravail,
      }),
    onSuccess: (sauvegarde) => {
      cache.setQueryData(cleCalendrierProjet(projetId), sauvegarde);
      void cache.invalidateQueries({ queryKey: cleCalendrierProjet(projetId) });
      void cache.invalidateQueries({ queryKey: cleProjet(projetId) });
      void cache.invalidateQueries({ queryKey: cleArbre(projetId) });
      void cache.invalidateQueries({ queryKey: clePlanningGantt(projetId) });
      setBrouillon(null);
      onApercuChange?.(null);
      setErreur(null);
      toast.success(tProjet("succes"));
    },
    onError: (cause) => {
      toast.error(cause instanceof ErreurApi ? cause.message : tProjet("erreur"));
    },
  });

  function maj(partiel: Partial<CalendrierProjetConfig>) {
    const suivant: CalendrierProjetConfig = { ...affichee, ...partiel };
    setBrouillon(suivant);
    onApercuChange?.(configSemainePostesIdentique(suivant, config) ? null : suivant);
    setErreur(null);
  }

  function changerRegime(nouveauRegime: string) {
    const postesGeneres = postesPourRegime(nouveauRegime, {
      jour: tProjet("postesModeles.jour"),
      matin: tProjet("postesModeles.matin"),
      apresMidi: tProjet("postesModeles.apresMidi"),
      nuit: tProjet("postesModeles.nuit"),
      continuJour: tProjet("postesModeles.continuJour"),
      continuNuit: tProjet("postesModeles.continuNuit"),
    });
    if (postesGeneres) {
      if (nouveauRegime === "STANDARD" && affichee.heriteEntreprise && postesGeneres[0]) {
        const refEnt = horaireReferenceEntreprise(calendrierEntreprise);
        if (refEnt) {
          postesGeneres[0] = {
            ...postesGeneres[0],
            debut: refEnt.debut,
            fin: refEnt.fin,
            chevaucheMinuit: refEnt.fin < refEnt.debut,
          };
        }
      }
      maj({ regimeRotation: nouveauRegime, postesTravail: postesGeneres });
      return;
    }
    maj({ regimeRotation: nouveauRegime });
  }

  function ouvrirSeptJoursSurSept() {
    maj({
      heriteEntreprise: false,
      lundi: true,
      mardi: true,
      mercredi: true,
      jeudi: true,
      vendredi: true,
      samedi: true,
      dimanche: true,
    });
  }

  function basculerHeritage(herite: boolean) {
    if (!herite && affichee.heriteEntreprise) {
      // Pré-remplit avec les jours actifs de l'entreprise pour éviter toute bascule surprise.
      const base = calendrierEntreprise.semaineType;
      maj({
        heriteEntreprise: false,
        lundi: base.lundi,
        mardi: base.mardi,
        mercredi: base.mercredi,
        jeudi: base.jeudi,
        vendredi: base.vendredi,
        samedi: base.samedi,
        dimanche: base.dimanche,
      });
      return;
    }
    maj({ heriteEntreprise: herite });
  }

  function basculerJour(jour: JourSemaine, coche: boolean) {
    maj({ [jour]: coche });
  }

  function majPoste(index: number, partiel: Partial<PosteTravailProjet>) {
    const postes = affichee.postesTravail.map((poste, i) => {
      if (i !== index) return poste;
      const suivant = { ...poste, ...partiel };
      suivant.chevaucheMinuit = suivant.fin < suivant.debut;
      return suivant;
    });
    maj({ postesTravail: postes });
  }

  function ajouterPoste() {
    const codesExistants = new Set(affichee.postesTravail.map((p) => p.code.toUpperCase()));
    let numero = affichee.postesTravail.length + 1;
    while (codesExistants.has(`POSTE_${numero}`)) {
      numero += 1;
    }
    const dernier = affichee.postesTravail[affichee.postesTravail.length - 1];
    const debut = dernier?.fin ?? "14:00";
    const fin = ajouterHeures(debut, 8);
    const nouveau: PosteTravailProjet = {
      code: `POSTE_${numero}`,
      libelle: tProjet("nouveauPoste", { numero }),
      debut,
      fin,
      chevaucheMinuit: fin < debut,
    };
    maj({
      regimeRotation: "PERSONNALISE",
      postesTravail: [...affichee.postesTravail, nouveau],
    });
  }

  function supprimerPoste(index: number) {
    if (affichee.postesTravail.length <= 1) return;
    maj({
      regimeRotation: "PERSONNALISE",
      postesTravail: affichee.postesTravail.filter((_, i) => i !== index),
    });
  }

  function enregistrer() {
    if (!affichee.heriteEntreprise && !semaineValide(semaineDeConfigProjet(affichee))) {
      setErreur(t("semaineType.erreurVide"));
      return;
    }
    const problemePoste = premierPosteInvalide(affichee.postesTravail);
    if (problemePoste) {
      setErreur(
        problemePoste.raison === "libelle"
          ? tProjet("erreurPosteLibelle", { numero: problemePoste.index + 1 })
          : tProjet("erreurPosteHoraire", {
              poste: affichee.postesTravail[problemePoste.index].libelle.trim(),
            }),
      );
      return;
    }
    setErreur(null);
    enregistrement.mutate(affichee);
  }

  const postesPersonnalises =
    affichee.regimeRotation !== "STANDARD" || affichee.postesTravail.length !== 1;
  const continuAvecWeekendFerme =
    affichee.regimeRotation === "CONTINU" &&
    (!semaineEffective.samedi || !semaineEffective.dimanche);

  const badgeMode = (
    <Badge
      variante={
        !affichee.heriteEntreprise
          ? "primaire"
          : postesPersonnalises
            ? "information"
            : "neutre"
      }
    >
      {!affichee.heriteEntreprise
        ? tProjet("badgePersonnalise")
        : postesPersonnalises
          ? tProjet("badgeSemaineHeriteePostesPropres")
          : tProjet("badgeHerite")}
    </Badge>
  );

  if (!peutGerer) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{tProjet("semainePostesTitre")}</CardTitle>
          <CardAction>{badgeMode}</CardAction>
        </CardHeader>
        <CardContent>
          <p className="mb-3 text-sm text-neutral-600">{tProjet("joursAideLecture")}</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
            {JOURS_SEMAINE.map((jour) => {
              const estOuvre = semaineEffective[jour];
              return (
                <div
                  key={jour}
                  className="flex flex-col gap-1 rounded-md border border-neutral-200 bg-neutral-50/60 px-3 py-2"
                >
                  <span className="text-xs font-semibold text-neutral-800">
                    {t(`jours.${jour}`)}
                  </span>
                  <Badge variante={estOuvre ? "succes" : "neutre"}>
                    {estOuvre ? t("etat.ouvre") : t("etat.nonOuvre")}
                  </Badge>
                </div>
              );
            })}
          </div>

          <div className="mt-5 border-t border-neutral-200 pt-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h4 className="m-0 text-sm font-semibold text-neutral-900">
                {tProjet("postesTitre")}
              </h4>
              <Badge variante="neutre">
                {tProjet(`regimes.${affichee.regimeRotation}`)}
              </Badge>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {affichee.postesTravail.map((poste, index) => {
                const estNuit = poste.fin < poste.debut;
                return (
                  <div
                    key={`${poste.code}-${index}`}
                    className="flex flex-col gap-1.5 rounded-md border border-neutral-200 bg-neutral-50/60 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-neutral-800">
                        {poste.libelle}
                      </span>
                      <Badge variante={estNuit ? "information" : "succes"}>
                        {estNuit ? tProjet("badgePosteNuitCourt") : tProjet("badgePosteJourCourt")}
                      </Badge>
                    </div>
                    <p className="m-0 text-xs text-neutral-600 tabular-nums">
                      {tProjet("plageHoraire", { debut: poste.debut, fin: poste.fin })}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{tProjet("semainePostesTitre")}</CardTitle>
        <CardAction>{badgeMode}</CardAction>
      </CardHeader>
      <CardContent>
        <p className="mb-4 text-sm text-neutral-600">{tProjet("joursAide")}</p>

        <div className="mb-4 flex items-center gap-2">
          <Checkbox
            id={`${idBase}-heritage`}
            className="bg-card"
            checked={affichee.heriteEntreprise}
            disabled={enregistrement.isPending}
            onCheckedChange={(coche) => basculerHeritage(coche === true)}
          />
          <Label htmlFor={`${idBase}-heritage`} className="cursor-pointer font-medium">
            {tProjet("heriteEntreprise")}
          </Label>
        </div>

        <ul className="m-0 flex list-none flex-wrap gap-x-6 gap-y-3 p-0">
          {JOURS_SEMAINE.map((jour) => {
            const coche = semaineEffective[jour];
            const desactive = affichee.heriteEntreprise || enregistrement.isPending;
            return (
              <li key={jour} className="flex items-center gap-2">
                <Checkbox
                  id={`${idBase}-${jour}`}
                  className="bg-card"
                  checked={coche}
                  disabled={desactive}
                  onCheckedChange={(etat) => basculerJour(jour, etat === true)}
                />
                <Label
                  htmlFor={`${idBase}-${jour}`}
                  className={cn(desactive && "text-neutral-500")}
                >
                  {t(`jours.${jour}`)}
                </Label>
              </li>
            );
          })}
        </ul>

        <div className="mt-5 border-t border-neutral-200 pt-4">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h4 className="m-0 text-sm font-semibold text-neutral-900">
                {tProjet("postesTitre")}
              </h4>
              <p className="m-0 mt-0.5 text-xs text-neutral-600">{tProjet("postesAide")}</p>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <div className="flex flex-col gap-1">
                <Label htmlFor={`${idBase}-regime`} className="text-xs text-neutral-600">
                  {tProjet("regimeRotation")}
                </Label>
                <Select
                  value={affichee.regimeRotation}
                  onValueChange={changerRegime}
                  disabled={enregistrement.isPending}
                >
                  <SelectTrigger id={`${idBase}-regime`} className="h-8 w-56 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {REGIMES_ROTATION_PROJET.map((regime) => (
                      <SelectItem key={regime} value={regime}>
                        {tProjet(`regimes.${regime}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={enregistrement.isPending}
                onClick={ajouterPoste}
                className="h-8"
              >
                <Plus className="size-3.5" aria-hidden="true" />
                {tProjet("ajouterPoste")}
              </Button>
            </div>
          </div>

          {continuAvecWeekendFerme && (
            <Alert variant="information" className="mb-3" fermable={false}>
              <Info aria-hidden="true" />
              <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                <span>{tProjet("continuWeekendAide")}</span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={enregistrement.isPending}
                  onClick={ouvrirSeptJoursSurSept}
                >
                  {tProjet("ouvrirWeekend")}
                </Button>
              </AlertDescription>
            </Alert>
          )}

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {affichee.postesTravail.map((poste, index) => {
              const estNuit = poste.fin < poste.debut;
              return (
                <div
                  key={`${poste.code}-${index}`}
                  className="flex flex-col gap-2 rounded-md border border-neutral-200 bg-neutral-50/60 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Input
                      aria-label={tProjet("libellePoste")}
                      value={poste.libelle}
                      disabled={enregistrement.isPending}
                      onChange={(e) => majPoste(index, { libelle: e.target.value })}
                      className="h-8 flex-1 bg-card text-xs font-medium"
                    />
                    <Badge variante={estNuit ? "information" : "succes"}>
                      {estNuit ? tProjet("badgePosteNuitCourt") : tProjet("badgePosteJourCourt")}
                    </Badge>
                    {affichee.postesTravail.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={tProjet("supprimerPoste")}
                        disabled={enregistrement.isPending}
                        onClick={() => supprimerPoste(index)}
                        className="shrink-0 text-erreur hover:bg-erreur/10 hover:text-erreur"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </Button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex flex-col gap-1">
                      <Label
                        htmlFor={`${idBase}-poste-${index}-debut`}
                        className="text-xs text-neutral-600"
                      >
                        {t("semaineType.heureDebut")}
                      </Label>
                      <Input
                        id={`${idBase}-poste-${index}-debut`}
                        type="time"
                        value={poste.debut}
                        disabled={enregistrement.isPending}
                        onChange={(e) => majPoste(index, { debut: e.target.value })}
                        className="h-8 bg-card text-xs tabular-nums"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <Label
                        htmlFor={`${idBase}-poste-${index}-fin`}
                        className="text-xs text-neutral-600"
                      >
                        {t("semaineType.heureFin")}
                      </Label>
                      <Input
                        id={`${idBase}-poste-${index}-fin`}
                        type="time"
                        value={poste.fin}
                        disabled={enregistrement.isPending}
                        onChange={(e) => majPoste(index, { fin: e.target.value })}
                        className="h-8 bg-card text-xs tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {erreur && (
          <p role="alert" className="mt-3 text-xs font-medium text-erreur">
            {erreur}
          </p>
        )}

        <div className="mt-4 flex justify-end gap-3">
          {modifiee && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={enregistrement.isPending}
              onClick={() => {
                setBrouillon(null);
                onApercuChange?.(null);
                setErreur(null);
              }}
            >
              {t("semaineType.annuler")}
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            disabled={!modifiee}
            enCours={enregistrement.isPending}
            onClick={enregistrer}
          >
            {enregistrement.isPending ? t("semaineType.enCours") : tProjet("enregistrerSemaine")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
