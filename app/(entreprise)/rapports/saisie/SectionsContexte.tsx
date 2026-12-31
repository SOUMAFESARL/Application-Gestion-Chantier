"use client";

import {
  Check,
  ChevronRight,
  CloudSun,
  CornerDownRight,
  History,
  OctagonMinus,
  Trash2,
  WandSparkles,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { useFieldArray, useFormContext, useFormState, useWatch } from "react-hook-form";

import { Badge } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Combobox, type OptionCombobox } from "@/components/ui/combobox";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";
import {
  estPosteNuit,
  famillePosteJournal,
  feuilleAvanceeSaisie,
  LONGUEUR_MIN_NOTE,
  parentsDisambiguateurs,
  postesJournalConfigures,
} from "@/features/chantier";
import type {
  ActivitePreparee,
  EquipeDuJour,
  Meteo,
  MeteoSuggeree,
  PosteTravailJournal,
  Prevision,
} from "@/features/chantier";
import {
  CONDITIONS_TRAVAIL,
  estRenseigne,
  HEURE_DEBUT_DEFAUT,
  HEURE_DEBUT_NUIT,
  HEURE_FIN_DEFAUT,
  HEURE_FIN_NUIT,
  METEOS,
  METEOS_NUIT,
  MOTIFS_ARRET,
  previsionVide,
  versNombre,
  type ValeursRapport,
} from "@/features/chantier/validations";
import { cn } from "@/lib/utils";

import {
  BoutonAjout,
  ChampPuces,
  ChampTexte,
  ChoixPuces,
  PAIRE,
  RANGEE,
  Requis,
  SousRubrique,
} from "./elementsSaisie";

const SANS_EQUIPE = "__sans_equipe__";
const CONDITION_ARRET = "ARRET" as const;
const MOTIF_INTEMPERIES = "INTEMPERIES" as const;

/** La journée d'arrêt éventuelle, les horaires effectifs et la météo du poste. */
export function SectionContexte({
  meteoSuggeree,
  postesTravail,
  horairesDefaut,
  clesReprisesEquipements = [],
}: {
  meteoSuggeree: MeteoSuggeree | null;
  postesTravail?: PosteTravailJournal[];
  horairesDefaut?: { heureDebut: string; heureFin: string } | null;
  clesReprisesEquipements?: readonly string[];
}) {
  const t = useTranslations("journal.saisie");
  const tEnum = useTranslations("journal.enumerations");
  const { control, setValue, getValues, clearErrors } = useFormContext<ValeursRapport>();
  const arret = useWatch({ control, name: "arret" });
  const motifArret = useWatch({ control, name: "motifArret" });
  const poste = useWatch({ control, name: "poste" });
  const heureDebut = useWatch({ control, name: "heureDebut" });
  const heureFin = useWatch({ control, name: "heureFin" });

  const multiPostes = postesJournalConfigures(postesTravail, poste).length > 1;
  const famille = famillePosteJournal(poste, postesTravail);
  const nuit = estPosteNuit(poste, postesTravail);
  const finLendemain = Boolean(nuit || (heureDebut && heureFin && heureFin < heureDebut));

  const nettoyerEquipementsReprisNonSaisis = () => {
    if (clesReprisesEquipements.length === 0) return;
    const reprises = new Set(clesReprisesEquipements);
    const actuels = getValues("equipements") ?? [];
    const filtres = actuels.filter((eq) => {
      if (!reprises.has(eq.cle)) return true;
      const aSaisie =
        eq.etat !== "BON" ||
        estRenseigne(eq.heuresUtilisation) ||
        estRenseigne(eq.dureeArret) ||
        estRenseigne(eq.observation);
      return aSaisie;
    });
    if (filtres.length !== actuels.length) {
      setValue("equipements", filtres, { shouldDirty: true });
      clearErrors("equipements");
    }
  };

  const basculerArret = (actif: boolean, motifInitial?: string) => {
    const options = { shouldDirty: true } as const;
    setValue("arret", actif, options);
    if (actif) {
      setValue("heureDebut", "", options);
      setValue("heureFin", "", options);
      clearErrors(["heureDebut", "heureFin"]);
      nettoyerEquipementsReprisNonSaisis();
      const motifActuel = getValues("motifArret");
      if (!motifActuel && motifInitial) {
        setValue("motifArret", motifInitial, options);
      }
      if ((motifActuel || motifInitial) === MOTIF_INTEMPERIES) {
        setValue("meteo.conditions", CONDITION_ARRET, options);
      }
      return;
    }
    const defautDebut =
      horairesDefaut?.heureDebut || (nuit ? HEURE_DEBUT_NUIT : HEURE_DEBUT_DEFAUT);
    const defautFin = horairesDefaut?.heureFin || (nuit ? HEURE_FIN_NUIT : HEURE_FIN_DEFAUT);
    if (!getValues("heureDebut")) setValue("heureDebut", defautDebut, options);
    if (!getValues("heureFin")) setValue("heureFin", defautFin, options);
    if (getValues("meteo.conditions") === CONDITION_ARRET) {
      setValue(
        "meteo.conditions",
        meteoSuggeree?.conditions && meteoSuggeree.conditions !== CONDITION_ARRET
          ? meteoSuggeree.conditions
          : "",
        options,
      );
    }
    clearErrors(["motifArret", "precisionArret"]);
  };

  const changerMotifArret = (choisi: string, surChangement: (v: string) => void) => {
    surChangement(choisi);
    if (choisi === MOTIF_INTEMPERIES) {
      setValue("meteo.conditions", CONDITION_ARRET, {
        shouldDirty: true,
        shouldValidate: true,
      });
    }
  };

  const changerConditionsMeteo = (choisi: string, surChangement: (v: string) => void) => {
    surChangement(choisi);
    if (choisi === CONDITION_ARRET && !getValues("arret")) {
      basculerArret(true, MOTIF_INTEMPERIES);
    }
  };

  const reappliquerMeteo = () => {
    if (!meteoSuggeree) return;
    const options = { shouldDirty: true } as const;
    if (nuit) {
      setValue(
        "meteo.nuit",
        meteoSuggeree.apresMidi === "ENSOLEILLE" ? "DEGAGE" : meteoSuggeree.apresMidi,
        options,
      );
    } else if (famille === "MATIN") {
      setValue("meteo.matin", meteoSuggeree.matin, options);
    } else if (famille === "SOIR") {
      setValue("meteo.apresMidi", meteoSuggeree.apresMidi, options);
    } else {
      setValue("meteo.matin", meteoSuggeree.matin, options);
      setValue("meteo.apresMidi", meteoSuggeree.apresMidi, options);
    }
    setValue("meteo.conditions", meteoSuggeree.conditions, options);
  };

  const optionsCiel = METEOS.map((valeur) => ({ valeur, libelle: tEnum(`meteo.${valeur}`) }));

  return (
    <div className="flex flex-col gap-5">
      <Item
        asChild
        variant="outline"
        size="sm"
        className={cn(
          "cursor-pointer",
          arret
            ? "border-avertissement/40 bg-avertissement-fond"
            : "border-neutral-200 bg-neutral-50 hover:bg-neutral-100",
        )}
      >
        <label htmlFor="journee-arret">
          <ItemMedia
            variant="icon"
            className={cn("bg-card", arret && "border-avertissement/30 text-avertissement")}
          >
            <OctagonMinus aria-hidden="true" />
          </ItemMedia>
          <ItemContent>
            <ItemTitle>{t("contexte.arret")}</ItemTitle>
            <ItemDescription className="text-xs">{t("contexte.arretAide")}</ItemDescription>
          </ItemContent>
          <ItemActions>
            <Checkbox
              id="journee-arret"
              className="size-5 rounded-full border-neutral-300 bg-card data-[state=checked]:border-avertissement data-[state=checked]:bg-avertissement data-[state=checked]:text-white"
              checked={arret}
              onCheckedChange={(valeur) => basculerArret(valeur === true)}
            />
          </ItemActions>
        </label>
      </Item>

      {arret ? (
        <div className="flex flex-col gap-3">
          <FormField
            control={control}
            name="motifArret"
            render={({ field, fieldState }) => (
              <FormItem className="gap-1.5">
                <FormLabel>
                  {t("contexte.motifArret")}
                  <Requis />
                </FormLabel>
                <ChoixPuces
                  options={MOTIFS_ARRET.map((valeur) => ({
                    valeur,
                    libelle: t(`motifsArret.${valeur}`),
                  }))}
                  valeur={(field.value as (typeof MOTIFS_ARRET)[number] | "") ?? ""}
                  onChange={(choisi) => changerMotifArret(choisi, field.onChange)}
                  libelle={t("contexte.motifArret")}
                  colonnes={3}
                  invalide={Boolean(fieldState.error)}
                />
                <FormMessage />
              </FormItem>
            )}
          />
          <ChampTexte
            name="precisionArret"
            libelle={t("contexte.precisionArret")}
            placeholder={t("contexte.precisionArretExemple")}
            requis={motifArret === "AUTRE"}
          />
        </div>
      ) : (
        <div className={PAIRE}>
          <ChampTexte
            name="heureDebut"
            libelle={multiPostes || nuit ? t("contexte.heureDebutPoste") : t("contexte.heureDebut")}
            type="time"
            requis
          />
          <ChampTexte
            name="heureFin"
            libelle={multiPostes || nuit ? t("contexte.heureFinPoste") : t("contexte.heureFin")}
            type="time"
            requis
            aide={finLendemain ? t("contexte.finLendemain") : undefined}
          />
        </div>
      )}

      <div className="flex flex-col gap-3 border-t border-neutral-100 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="m-0 flex items-center gap-2 text-sm font-semibold text-neutral-900">
            <CloudSun className="size-4 text-neutral-500" aria-hidden="true" />
            {t("contexte.meteo")}
            {meteoSuggeree?.sourceAuto && (
              <Badge variante="information">{t("contexte.meteoAuto")}</Badge>
            )}
          </h3>
          {meteoSuggeree && (
            <Button type="button" variant="ghost" size="sm" onClick={reappliquerMeteo}>
              {t("contexte.reappliquerMeteo")}
            </Button>
          )}
        </div>
        {!meteoSuggeree && (
          <p className="m-0 text-xs text-neutral-500">{t("contexte.meteoManuelle")}</p>
        )}
        <ChampsMeteoPoste optionsCiel={optionsCiel} postesTravail={postesTravail} />
        <FormField
          control={control}
          name="meteo.conditions"
          render={({ field, fieldState }) => (
            <FormItem className="gap-1.5">
              <FormLabel>
                {t("contexte.conditions")}
                <Requis />
              </FormLabel>
              <ChoixPuces
                options={CONDITIONS_TRAVAIL.map((valeur) => ({
                  valeur,
                  libelle: tEnum(`conditions.${valeur}`),
                  ton:
                    valeur === "FAVORABLES"
                      ? "succes"
                      : valeur === "DIFFICILES"
                        ? "avertissement"
                        : "erreur",
                }))}
                valeur={(field.value as (typeof CONDITIONS_TRAVAIL)[number] | "") ?? ""}
                onChange={(choisi) => changerConditionsMeteo(choisi, field.onChange)}
                libelle={t("contexte.conditions")}
                colonnes={3}
                invalide={Boolean(fieldState.error)}
              />
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
    </div>
  );
}

function ChampsMeteoPoste({
  optionsCiel,
  postesTravail,
}: {
  optionsCiel: readonly { valeur: Meteo; libelle: string }[];
  postesTravail?: PosteTravailJournal[];
}) {
  const t = useTranslations("journal.saisie");
  const tEnum = useTranslations("journal.enumerations");
  const { control } = useFormContext<ValeursRapport>();
  const poste = useWatch({ control, name: "poste" });
  const famille = famillePosteJournal(poste, postesTravail);

  if (estPosteNuit(poste, postesTravail)) {
    const optionsNuit = METEOS_NUIT.map((valeur) => ({
      valeur,
      libelle: tEnum(`meteo.${valeur}`),
    }));
    return (
      <ChampPuces name="meteo.nuit" libelle={t("contexte.nuit")} requis options={optionsNuit} />
    );
  }
  if (famille === "MATIN") {
    return (
      <ChampPuces name="meteo.matin" libelle={t("contexte.matin")} requis options={optionsCiel} />
    );
  }
  if (famille === "SOIR") {
    return (
      <ChampPuces
        name="meteo.apresMidi"
        libelle={t("contexte.apresMidi")}
        requis
        options={optionsCiel}
      />
    );
  }
  return (
    <>
      <ChampPuces name="meteo.matin" libelle={t("contexte.matin")} requis options={optionsCiel} />
      <ChampPuces name="meteo.apresMidi" libelle={t("contexte.apresMidi")} requis options={optionsCiel} />
    </>
  );
}

function normaliserClePrevision(valeur: string): string {
  return valeur.trim().toLowerCase();
}

/** Les actions et prévisions pour le prochain jour ouvré, bouclées avec la veille. */
export function SectionPrevisions({
  previsionsVeille,
  activites,
  equipes,
}: {
  previsionsVeille: Prevision[];
  activites: ActivitePreparee[];
  equipes: EquipeDuJour[];
}) {
  const t = useTranslations("journal.saisie");
  const { control, setValue, clearErrors } = useFormContext<ValeursRapport>();
  const lignes = useFieldArray({ control, name: "previsions" });
  const valeurs = useWatch({ control, name: "previsions" }) ?? [];
  const rawActivites = useWatch({ control, name: "activites" });
  const rawEquipes = useWatch({ control, name: "equipes" });

  const idsTachesJour = useMemo(() => {
    const ids = new Set<string>();
    for (const [rang, act] of activites.entries()) {
      const l = rawActivites?.[rang];
      if (!l) continue;
      if (
        estRenseigne(l.quantiteJour) ||
        estRenseigne(l.pourcentageJour) ||
        l.jalonAtteint ||
        estRenseigne(l.localisation) ||
        estRenseigne(l.observation)
      ) {
        ids.add(act.activiteId);
      }
    }
    return ids;
  }, [activites, rawActivites]);

  const idsEquipesActives = useMemo(() => {
    const ids = new Set<string>();
    for (const eq of rawEquipes ?? []) {
      if ((eq?.presents?.length ?? 0) > 0 || eq?.manawasPresents) {
        ids.add(eq.equipeId);
      }
    }
    return ids;
  }, [rawEquipes]);

  const parentsDisamb = useMemo(() => parentsDisambiguateurs(activites), [activites]);
  const optionsTaches = useMemo<OptionCombobox[]>(() => {
    const aTachesJour = idsTachesJour.size > 0;
    const groupeJour = t("previsions.groupeTachesJour");
    const groupeAutres = t("previsions.groupeAutresTaches");
    const duJour: OptionCombobox[] = [];
    const autres: OptionCombobox[] = [];
    for (const act of activites) {
      const parent = parentsDisamb.get(act.activiteId);
      const detail = [act.code, parent].filter(Boolean).join(" · ");
      const estDuJour = idsTachesJour.has(act.activiteId);
      const opt: OptionCombobox = {
        valeur: act.activiteId,
        libelle: act.libelle,
        detail: detail || undefined,
        groupe: aTachesJour ? (estDuJour ? groupeJour : groupeAutres) : undefined,
      };
      if (estDuJour) duJour.push(opt);
      else autres.push(opt);
    }
    return [...duJour, ...autres];
  }, [activites, idsTachesJour, parentsDisamb, t]);

  const optionsEquipes = useMemo<OptionCombobox[]>(() => {
    const aActives = idsEquipesActives.size > 0;
    const groupeActives = t("previsions.groupeEquipesJour");
    const groupeAutres = t("previsions.groupeAutresEquipes");
    const actives: OptionCombobox[] = [];
    const autres: OptionCombobox[] = [];
    for (const eq of equipes) {
      const estActive = idsEquipesActives.has(eq.equipeId);
      const opt: OptionCombobox = {
        valeur: eq.equipeId,
        libelle: eq.nom,
        detail: eq.entreprise || undefined,
        groupe: aActives ? (estActive ? groupeActives : groupeAutres) : undefined,
      };
      if (estActive) actives.push(opt);
      else autres.push(opt);
    }
    return [
      { valeur: SANS_EQUIPE, libelle: t("previsions.aucuneEquipe") },
      ...actives,
      ...autres,
    ];
  }, [equipes, idsEquipesActives, t]);

  const idsActivites = useMemo(
    () => new Set(activites.map((act) => act.activiteId)),
    [activites],
  );
  const idsEquipes = useMemo(
    () => new Set(equipes.map((eq) => eq.equipeId)),
    [equipes],
  );

  const estDejaReportee = (prev: Prevision): boolean =>
    valeurs.some((item) => {
      if (!item) return false;
      if (prev.activiteId && item.activiteId === prev.activiteId) {
        return normaliserClePrevision(item.objectif) === normaliserClePrevision(prev.objectif);
      }
      return (
        normaliserClePrevision(item.activite) === normaliserClePrevision(prev.activite) &&
        normaliserClePrevision(item.objectif) === normaliserClePrevision(prev.objectif)
      );
    });

  const reporterAction = (prev: Prevision) => {
    const activiteIdValide =
      prev.activiteId && idsActivites.has(prev.activiteId) ? prev.activiteId : "";
    const equipeIdValide =
      prev.equipeId && idsEquipes.has(prev.equipeId) ? prev.equipeId : "";
    lignes.append({
      activiteId: activiteIdValide,
      equipeId: equipeIdValide,
      activite: prev.activite,
      equipe: prev.equipe,
      objectif: prev.objectif,
      prerequis: prev.prerequis,
    });
  };

  const retirer = (rang: number) => {
    lignes.remove(rang);
    clearErrors("previsions");
  };

  return (
    <SousRubrique
      titre={t("sections.previsions")}
      complement={
        valeurs.length > 0 ? (
          <Badge variante="neutre">{valeurs.length}</Badge>
        ) : undefined
      }
      description={t("previsions.description")}
    >
      {previsionsVeille.length > 0 && (
        <div className="flex flex-col gap-2.5 rounded-cadre border border-information/25 bg-information-fond p-3">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-information">
            <History className="size-3.5 shrink-0" aria-hidden="true" />
            {t("previsions.rappelVeille")}
          </span>
          <ul className="m-0 flex list-none flex-col gap-2 p-0 text-xs text-neutral-700">
            {previsionsVeille.map((prev, idx) => {
              const reportee = estDejaReportee(prev);
              return (
                <li
                  key={`${prev.activite}-${idx}`}
                  className="flex flex-wrap items-start justify-between gap-2 rounded-saisie bg-card/85 px-2.5 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-neutral-900">{prev.activite}</span>
                      {prev.equipe && <Badge variante="neutre">{prev.equipe}</Badge>}
                    </div>
                    {prev.objectif && (
                      <p className="mt-0.5 mb-0 text-neutral-700">{prev.objectif}</p>
                    )}
                    {prev.prerequis && (
                      <p className="mt-0.5 mb-0 text-neutral-500">
                        {t("previsions.prerequisRappel", { valeur: prev.prerequis })}
                      </p>
                    )}
                  </div>
                  <Button
                    type="button"
                    variant={reportee ? "ghost" : "outline"}
                    size="sm"
                    disabled={reportee}
                    onClick={() => reporterAction(prev)}
                    className={cn(
                      "h-8 shrink-0 gap-1 px-2.5 text-xs",
                      reportee && "text-succes opacity-100",
                    )}
                  >
                    {reportee ? (
                      <>
                        <Check className="size-3.5" aria-hidden="true" />
                        {t("previsions.reportee")}
                      </>
                    ) : (
                      <>
                        <CornerDownRight className="size-3.5" aria-hidden="true" />
                        {t("previsions.reporter")}
                      </>
                    )}
                  </Button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {lignes.fields.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {lignes.fields.map((ligne, rang) => (
            <CartePrevision
              key={ligne.id}
              rang={rang}
              activites={activites}
              equipes={equipes}
              optionsTaches={optionsTaches}
              optionsEquipes={optionsEquipes}
              idsActivites={idsActivites}
              idsEquipes={idsEquipes}
              onDefinirChamp={(champ, valeur) =>
                setValue(`previsions.${rang}.${champ}`, valeur, {
                  shouldDirty: true,
                  shouldValidate: champ === "activite",
                })
              }
              onSupprimer={() => retirer(rang)}
            />
          ))}
        </ul>
      )}

      <BoutonAjout onClick={() => lignes.append(previsionVide())}>
        {t("previsions.ajouter")}
      </BoutonAjout>
    </SousRubrique>
  );
}

function CartePrevision({
  rang,
  activites,
  equipes,
  optionsTaches,
  optionsEquipes,
  idsActivites,
  idsEquipes,
  onDefinirChamp,
  onSupprimer,
}: {
  rang: number;
  activites: ActivitePreparee[];
  equipes: EquipeDuJour[];
  optionsTaches: OptionCombobox[];
  optionsEquipes: OptionCombobox[];
  idsActivites: Set<string>;
  idsEquipes: Set<string>;
  onDefinirChamp: (
    champ: "activiteId" | "activite" | "equipeId" | "equipe",
    valeur: string,
  ) => void;
  onSupprimer: () => void;
}) {
  const t = useTranslations("journal.saisie");
  const { control } = useFormContext<ValeursRapport>();
  const courante = useWatch({ control, name: `previsions.${rang}` });
  const { errors } = useFormState<ValeursRapport>({
    control,
    name: `previsions.${rang}`,
  });
  const aErreur = Boolean(errors.previsions?.[rang]);
  const [ouverte, setOuverte] = useState(
    () => !courante?.activite?.trim() || !courante?.objectif?.trim(),
  );
  const estOuverte = ouverte || aErreur;

  const valeurTache =
    courante?.activiteId && idsActivites.has(courante.activiteId)
      ? courante.activiteId
      : (courante?.activite ?? "");
  const valeurEquipe =
    courante?.equipeId && idsEquipes.has(courante.equipeId)
      ? courante.equipeId
      : (courante?.equipe ?? "");

  const titreCarte = courante?.activite?.trim() || t("previsions.titre", { rang: rang + 1 });

  return (
    <li>
      <Collapsible
        open={estOuverte}
        onOpenChange={setOuverte}
        className={cn(
          "group/prev rounded-cadre border bg-card transition-colors",
          aErreur ? "border-erreur" : "border-neutral-200",
        )}
      >
        <div className="flex items-center gap-1.5 px-3 py-2.5">
          <CollapsibleTrigger asChild>
            <button
              type="button"
              className="flex min-h-10 min-w-0 flex-1 cursor-pointer flex-col gap-0.5 border-0 bg-transparent p-0 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <span className="flex w-full items-center gap-2">
                <ChevronRight
                  className="size-4 shrink-0 text-neutral-400 transition-transform group-data-[state=open]/prev:rotate-90"
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-neutral-900">
                  {titreCarte}
                </span>
                {courante?.equipe?.trim() && (
                  <Badge variante="neutre" className="shrink-0">
                    {courante.equipe.trim()}
                  </Badge>
                )}
              </span>
              {!estOuverte && courante?.objectif?.trim() && (
                <span className="truncate pl-6 text-xs text-neutral-500">
                  {courante.objectif.trim()}
                </span>
              )}
            </button>
          </CollapsibleTrigger>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-9 shrink-0 text-erreur hover:bg-erreur-fond hover:text-erreur"
            aria-label={t("previsions.supprimer", { rang: rang + 1 })}
            onClick={onSupprimer}
          >
            <Trash2 className="size-4" aria-hidden="true" />
          </Button>
        </div>

        <CollapsibleContent className="flex flex-col gap-3 border-t border-neutral-100 px-3 pt-3 pb-3.5">
          <div className={RANGEE}>
            {activites.length > 0 ? (
              <FormField
                control={control}
                name={`previsions.${rang}.activite`}
                render={({ fieldState }) => (
                  <FormItem className="gap-1.5">
                    <FormLabel>
                      {t("previsions.tacheOuAction")}
                      <Requis />
                    </FormLabel>
                    <FormControl>
                      <Combobox
                        options={optionsTaches}
                        valeur={valeurTache}
                        onChange={(choisi) => {
                          const feuille = activites.find((act) => act.activiteId === choisi);
                          if (feuille) {
                            onDefinirChamp("activiteId", feuille.activiteId);
                            onDefinirChamp("activite", feuille.libelle);
                            return;
                          }
                          onDefinirChamp("activiteId", "");
                          onDefinirChamp("activite", choisi);
                        }}
                        placeholder={t("previsions.choisirOuSaisirTache")}
                        libelleSaisieLibre={(saisie) =>
                          t("previsions.utiliserLibre", { saisie })
                        }
                        aria-invalid={Boolean(fieldState.error)}
                        largeur="pleine"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            ) : (
              <ChampTexte
                name={`previsions.${rang}.activite`}
                libelle={t("previsions.tacheOuAction")}
                requis
              />
            )}

            {equipes.length > 0 ? (
              <FormField
                control={control}
                name={`previsions.${rang}.equipe`}
                render={() => (
                  <FormItem className="gap-1.5">
                    <FormLabel>{t("previsions.equipe")}</FormLabel>
                    <FormControl>
                      <Combobox
                        options={optionsEquipes}
                        valeur={valeurEquipe || SANS_EQUIPE}
                        onChange={(choisi) => {
                          if (choisi === SANS_EQUIPE) {
                            onDefinirChamp("equipeId", "");
                            onDefinirChamp("equipe", "");
                            return;
                          }
                          const eq = equipes.find((item) => item.equipeId === choisi);
                          if (eq) {
                            onDefinirChamp("equipeId", eq.equipeId);
                            onDefinirChamp("equipe", eq.nom);
                            return;
                          }
                          onDefinirChamp("equipeId", "");
                          onDefinirChamp("equipe", choisi);
                        }}
                        placeholder={t("previsions.choisirOuSaisirEquipe")}
                        libelleSaisieLibre={(saisie) =>
                          t("previsions.utiliserLibre", { saisie })
                        }
                        largeur="pleine"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            ) : (
              <ChampTexte name={`previsions.${rang}.equipe`} libelle={t("previsions.equipe")} />
            )}
          </div>

          <div className={RANGEE}>
            <ChampTexte
              name={`previsions.${rang}.objectif`}
              libelle={t("previsions.objectif")}
              placeholder={t("previsions.objectifExemple")}
              requis
            />
            <ChampTexte
              name={`previsions.${rang}.prerequis`}
              libelle={t("previsions.prerequis")}
              placeholder={t("previsions.prerequisExemple")}
            />
          </div>
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

/** La synthèse de fin de poste du rédacteur et la note de passation (si multi-postes). */
export function SectionNote({
  arret,
  postesTravail,
  activites = [],
}: {
  arret: boolean;
  postesTravail?: PosteTravailJournal[];
  activites?: ActivitePreparee[];
}) {
  const t = useTranslations("journal.saisie");
  const { control, getValues, setValue } = useFormContext<ValeursRapport>();
  const note = useWatch({ control, name: "noteRedacteur" }) ?? "";
  const poste = useWatch({ control, name: "poste" });
  const passationSortante = useWatch({ control, name: "passationSortante" }) ?? "";
  const longueur = note.trim().length;
  const manque = Math.max(0, LONGUEUR_MIN_NOTE - longueur);
  const notePrete = longueur >= LONGUEUR_MIN_NOTE;
  const multiPostes = postesJournalConfigures(postesTravail, poste).length > 1;
  const afficherPassation = multiPostes || passationSortante.trim().length > 0;

  const preRemplirDepuisSaisie = () => {
    const v = getValues();
    const phrases: string[] = [];

    if (v.arret) {
      const motifValide = MOTIFS_ARRET.find((m) => m === v.motifArret);
      const motifLib = motifValide ? t(`motifsArret.${motifValide}`) : t("soumission.arretDeclare");
      const prec = v.precisionArret.trim();
      phrases.push(
        prec
          ? t("note.ebaucheArretPrecision", { motif: motifLib, precision: prec })
          : t("note.ebaucheArret", { motif: motifLib }),
      );
    } else {
      const nomsAvancees: string[] = [];
      for (const [rang, act] of activites.entries()) {
        const ligne = v.activites[rang];
        if (!ligne) continue;
        const aAvance = feuilleAvanceeSaisie(act, {
          quantiteJour: versNombre(ligne.quantiteJour ?? ""),
          pourcentageJour: versNombre(ligne.pourcentageJour ?? ""),
          jalonAtteint: Boolean(ligne.jalonAtteint),
        });
        if (aAvance) nomsAvancees.push(act.libelle);
      }
      if (nomsAvancees.length > 0) {
        const extrait = nomsAvancees.slice(0, 3).join(", ");
        phrases.push(
          t("note.ebaucheTravaux", {
            n: nomsAvancees.length,
            liste: nomsAvancees.length > 3 ? `${extrait}…` : extrait,
          }),
        );
      }
    }

    const pannes = (v.equipements ?? [])
      .filter((eq) => eq.etat === "PANNE" && eq.designation.trim())
      .map((eq) => eq.designation.trim());
    if (pannes.length > 0) {
      phrases.push(t("note.ebauchePannes", { n: pannes.length, liste: pannes.slice(0, 2).join(", ") }));
    }

    const ruptures = (v.besoins ?? [])
      .filter((b) => b.nature === "RUPTURE" && b.designation.trim())
      .map((b) => b.designation.trim());
    if (ruptures.length > 0) {
      phrases.push(
        t("note.ebaucheRuptures", { n: ruptures.length, liste: ruptures.slice(0, 2).join(", ") }),
      );
    }

    const incidentsGraves = (v.incidents ?? []).filter(
      (inc) => inc.nature !== "VISITE_INSTRUCTION" && inc.gravite === "GRAVE",
    );
    if (incidentsGraves.length > 0) {
      phrases.push(t("note.ebaucheIncidentsGraves", { n: incidentsGraves.length }));
    }

    const blocages = (v.blocages ?? []).filter((b) => b.titre.trim() || b.description.trim());
    if (blocages.length > 0) {
      const titres = blocages
        .map((b) => b.titre.trim() || b.description.trim().slice(0, 50))
        .slice(0, 2)
        .join(", ");
      phrases.push(t("note.ebaucheBlocages", { n: blocages.length, liste: titres }));
    }

    if (phrases.length === 0) return;
    const ebauche = phrases.join(" ");
    const actuelle = (getValues("noteRedacteur") ?? "").trim();
    setValue("noteRedacteur", actuelle ? `${actuelle}\n${ebauche}` : ebauche, {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  return (
    <SousRubrique
      titre={t("sections.note")}
      complement={
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={preRemplirDepuisSaisie}
          className="h-8 gap-1.5 px-2.5 text-xs"
        >
          <WandSparkles className="size-3.5" aria-hidden="true" />
          {t("note.preRemplir")}
        </Button>
      }
    >
      <div className="flex flex-col gap-1.5">
        <ChampTexte
          name="noteRedacteur"
          libelle={arret ? t("note.libelleArret") : t("note.libelleSynthese")}
          requis={!arret}
          multiligne
          lignes={4}
          placeholder={t("note.exemple")}
        />
        {!arret && (
          <p
            className={cn(
              "m-0 flex items-center gap-1.5 text-xs tabular-nums",
              notePrete
                ? "font-medium text-succes"
                : longueur > 0
                  ? "text-avertissement"
                  : "text-neutral-500",
            )}
          >
            {notePrete && <Check className="size-3.5 shrink-0" aria-hidden="true" />}
            <span>
              {notePrete
                ? t("note.compteurPret", { n: longueur })
                : longueur > 0
                  ? t("note.compteurManquant", {
                      manque,
                      n: longueur,
                      min: LONGUEUR_MIN_NOTE,
                    })
                  : t("note.compteurVide", { min: LONGUEUR_MIN_NOTE })}
            </span>
          </p>
        )}
      </div>

      {afficherPassation && (
        <ChampTexte
          name="passationSortante"
          libelle={t("note.passationSortante")}
          multiligne
          lignes={3}
          placeholder={t("note.passationSortanteExemple")}
          aide={t("note.passationSortanteAide")}
        />
      )}
    </SousRubrique>
  );
}
