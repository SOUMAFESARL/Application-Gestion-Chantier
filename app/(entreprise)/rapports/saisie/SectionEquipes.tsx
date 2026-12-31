"use client";

import { AlertTriangle, ArrowUpRight, ChevronDown, Clock, Crown, Search, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { useFormContext, useFormState, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { Badge } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { afficherRechercheListe } from "@/components/ui/champ-variantes";
import { Checkbox } from "@/components/ui/checkbox";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  conflitsIntraJournal,
  dureePosteHeures,
  estPosteNuit,
  formaterHeuresSaisie,
  libellePosteJournal,
  LONGUEUR_MIN_MOTIF_CONFLIT,
} from "@/features/chantier";
import type {
  ActivitePreparee,
  ConflitEquipeDetecte,
  EquipeDuJour,
  PosteTravailJournal,
} from "@/features/chantier";
import {
  HEURES_PAR_DEFAUT,
  QUALITES_EXECUTION,
  versNombre,
  type ValeursRapport,
} from "@/features/chantier/validations";
import { ComboboxReferentiel } from "@/features/projets/components/ComboboxReferentiel";
import { REFERENTIEL_CORPS_ETAT } from "@/features/projets/referentiels";
import { formaterDate } from "@/lib/format";
import { cn } from "@/lib/utils";

import {
  CHAMP,
  ChampCompteur,
  ChampPuces,
  ChampTexte,
  type CheminRapport,
  Signal,
  SousRubrique,
  useErreurSection,
} from "./elementsSaisie";

const RACCOURCIS_HEURES = ["4", "6", "8", "10"] as const;

function normaliserRecherche(valeur: string): string {
  return valeur
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Le pointage nominatif par équipe (`EquipeChantier`), les Manawas en renfort,
 * le bloc « Journaliers » hors équipes nominatives, le verrou strict intra-journal
 * (`1 personne = 1 équipe`) et la justification en cas de conflit inter-journaux.
 */
export function SectionEquipes({
  equipes,
  activites = [],
  conflits = [],
  enLigne = true,
  postesTravail,
  onDeclarerNonConformite,
}: {
  equipes: EquipeDuJour[];
  activites?: ActivitePreparee[];
  conflits?: ConflitEquipeDetecte[];
  enLigne?: boolean;
  postesTravail?: PosteTravailJournal[];
  onDeclarerNonConformite?: (equipeNom: string, observation: string) => void;
}) {
  const t = useTranslations("journal.saisie.equipes");
  const { control } = useFormContext<ValeursRapport>();
  const rawLignes = useWatch({ control, name: "equipes" });
  const lignes = useMemo(() => rawLignes ?? [], [rawLignes]);
  const heureDebut = useWatch({ control, name: "heureDebut" }) ?? "";
  const heureFin = useWatch({ control, name: "heureFin" }) ?? "";
  const poste = useWatch({ control, name: "poste" });
  const dureePoste = dureePosteHeures(
    heureDebut,
    heureFin,
    estPosteNuit(poste, postesTravail),
  );
  const erreur = useErreurSection("equipes");

  // Indexe, pour chaque équipe, les personnes déjà cochées dans UNE AUTRE équipe de ce rapport.
  const doublonsIntra = useMemo(() => {
    return conflitsIntraJournal(
      lignes.map((l) => ({ equipeId: l.equipeId, presents: l.presents ?? [] })),
    );
  }, [lignes]);

  const lignesIndexees = useMemo(
    () =>
      lignes
        .map((ligne, rang) => ({
          ligne,
          rang,
          equipe: equipes.find((e) => e.equipeId === ligne.equipeId),
        }))
        .filter((item): item is { ligne: (typeof lignes)[number]; rang: number; equipe: EquipeDuJour } =>
          Boolean(item.equipe),
        ),
    [lignes, equipes],
  );

  const lignesDuPoste = useMemo(
    () => lignesIndexees.filter(({ equipe }) => equipe.correspondAuPoste !== false),
    [lignesIndexees],
  );
  const lignesAutresPostes = useMemo(
    () => lignesIndexees.filter(({ equipe }) => equipe.correspondAuPoste === false),
    [lignesIndexees],
  );

  const autresDejaPointees = lignesAutresPostes.some(
    ({ ligne }) => (ligne.presents?.length ?? 0) > 0 || Boolean(ligne.manawasPresents),
  );
  const [autresOuvert, setAutresOuvert] = useState(autresDejaPointees);
  const afficherAutres = autresOuvert || autresDejaPointees;

  const pointeesAilleursPour = (rangCible: number) => {
    const pointeesAilleurs = new Map<string, string>();
    for (const [autreRang, autreLigne] of lignes.entries()) {
      if (autreRang === rangCible) continue;
      const autreEquipe = equipes.find((e) => e.equipeId === autreLigne.equipeId);
      if (!autreEquipe) continue;
      for (const pid of autreLigne.presents ?? []) {
        if (!pointeesAilleurs.has(pid)) pointeesAilleurs.set(pid, autreEquipe.nom);
      }
    }
    return pointeesAilleurs;
  };

  return (
    <SousRubrique erreur={erreur}>
      {doublonsIntra.size > 0 && (
        <Signal ton="erreur" icone={<AlertTriangle />}>
          {t("alerteDoublonIntra")}
        </Signal>
      )}

      {(conflits.length > 0 || !enLigne) && (
        <BanniereConflitsEquipes
          conflits={conflits}
          enLigne={enLigne}
          postesTravail={postesTravail}
        />
      )}

      {lignesIndexees.length === 0 && <Signal ton="information">{t("aucune")}</Signal>}

      {lignesAutresPostes.length > 0 && lignesDuPoste.length > 0 && (
        <p className="m-0 text-xs font-semibold text-neutral-600">
          {t("equipesDuPoste", { n: lignesDuPoste.length })}
        </p>
      )}

      {lignesDuPoste.map(({ equipe, ligne, rang }) => {
        const dejaActive = (ligne.presents?.length ?? 0) > 0 || Boolean(ligne.manawasPresents);
        return (
          <CarteEquipe
            key={equipe.equipeId}
            equipe={equipe}
            activites={activites}
            rang={rang}
            dureePoste={dureePoste}
            pointeesAilleurs={pointeesAilleursPour(rang)}
            ouvertParDefaut={lignesDuPoste.length <= 2 || dejaActive}
            onDeclarerNonConformite={onDeclarerNonConformite}
          />
        );
      })}

      {lignesAutresPostes.length > 0 && (
        <div className="flex flex-col gap-2.5 rounded-cadre border border-dashed border-neutral-300 bg-neutral-50/60 p-3">
          <button
            type="button"
            aria-expanded={afficherAutres}
            onClick={() => setAutresOuvert((v) => !v)}
            className="flex min-h-10 w-full cursor-pointer items-center justify-between gap-2 border-0 bg-transparent p-0 text-left text-sm font-semibold text-neutral-800"
          >
            <span>{t("autresPostesToggle", { n: lignesAutresPostes.length })}</span>
            <ChevronDown
              className={cn(
                "size-4 shrink-0 text-neutral-500 transition-transform duration-150",
                afficherAutres && "rotate-180",
              )}
              aria-hidden="true"
            />
          </button>
          <p className="m-0 text-xs text-neutral-600">{t("autresPostesAide")}</p>
          {afficherAutres && (
            <div className="flex flex-col gap-3 pt-1">
              {lignesAutresPostes.map(({ equipe, ligne, rang }) => {
                const dejaActive =
                  (ligne.presents?.length ?? 0) > 0 || Boolean(ligne.manawasPresents);
                return (
                  <CarteEquipe
                    key={equipe.equipeId}
                    equipe={equipe}
                    activites={activites}
                    rang={rang}
                    dureePoste={dureePoste}
                    pointeesAilleurs={pointeesAilleursPour(rang)}
                    ouvertParDefaut={dejaActive}
                    onDeclarerNonConformite={onDeclarerNonConformite}
                  />
                );
              })}
            </div>
          )}
        </div>
      )}

      <BlocJournaliersCard enLigne={enLigne} dureePoste={dureePoste} />
    </SousRubrique>
  );
}

function CarteEquipe({
  equipe,
  activites,
  rang,
  dureePoste,
  pointeesAilleurs,
  ouvertParDefaut,
  onDeclarerNonConformite,
}: {
  equipe: EquipeDuJour;
  activites: ActivitePreparee[];
  rang: number;
  dureePoste: number | null;
  pointeesAilleurs: Map<string, string>;
  ouvertParDefaut: boolean;
  onDeclarerNonConformite?: (equipeNom: string, observation: string) => void;
}) {
  const t = useTranslations("journal.saisie.equipes");
  const { control, setValue, getValues, clearErrors } = useFormContext<ValeursRapport>();
  const { errors } = useFormState<ValeursRapport>({ control, name: `equipes.${rang}` });
  const aErreur = Boolean(errors.equipes?.[rang]);

  const presents = useWatch({ control, name: `equipes.${rang}.presents` }) ?? [];
  const retards = useWatch({ control, name: `equipes.${rang}.retards` }) ?? [];
  const manawasPresents = Boolean(useWatch({ control, name: `equipes.${rang}.manawasPresents` }));
  const nombreManawasBrut = useWatch({ control, name: `equipes.${rang}.nombreManawas` }) ?? "";
  const heuresActuelles = (useWatch({ control, name: `equipes.${rang}.heures` }) ?? "").trim();
  const observation = useWatch({ control, name: `equipes.${rang}.observation` }) ?? "";

  const [ouverte, setOuverte] = useState(ouvertParDefaut);
  const [filtreMembre, setFiltreMembre] = useState("");

  const estOuverte = ouverte || aErreur;
  const absents = equipe.membres.length - presents.length;
  const equipeActive = presents.length > 0 || manawasPresents;
  const aObservation = observation.trim().length > 0;
  const nbManawas = manawasPresents ? versNombre(nombreManawasBrut) : null;

  const afficherRecherche = afficherRechercheListe(equipe.membres.length);
  const membresFiltres = useMemo(() => {
    const requete = normaliserRecherche(filtreMembre);
    if (!requete) return equipe.membres;
    return equipe.membres.filter((m) => normaliserRecherche(m.nom).includes(requete));
  }, [equipe.membres, filtreMembre]);

  const heuresDefaut = dureePoste ? formaterHeuresSaisie(dureePoste) : HEURES_PAR_DEFAUT;

  const assurerHeuresParDefaut = () => {
    if (!(getValues(`equipes.${rang}.heures`) ?? "").trim()) {
      setValue(`equipes.${rang}.heures`, heuresDefaut, { shouldDirty: true });
    }
  };

  /** Propage immédiatement l'activation ou la désactivation d'une équipe sur les tâches de l'étape 3. */
  const synchroniserTachesEquipe = (devientActive: boolean) => {
    const lignesAct = getValues("activites") ?? [];
    if (devientActive) {
      for (const [idx, act] of activites.entries()) {
        if (act.equipesAffectees.length !== 1 || act.equipesAffectees[0] !== equipe.equipeId) {
          continue;
        }
        const ligne = lignesAct[idx];
        if (!ligne || ligne.equipeIds.length > 0 || ligne.journaliersAffectes) continue;
        setValue(`activites.${idx}.equipeIds`, [equipe.equipeId], { shouldDirty: true });
      }
      return;
    }
    let retirees = 0;
    for (const [idx, ligne] of lignesAct.entries()) {
      if (!ligne?.equipeIds?.includes(equipe.equipeId)) continue;
      setValue(
        `activites.${idx}.equipeIds`,
        ligne.equipeIds.filter((id) => id !== equipe.equipeId),
        { shouldDirty: true },
      );
      retirees += 1;
    }
    if (retirees > 0) {
      toast.info(t("equipeRetireeDesTaches", { equipe: equipe.nom, n: retirees }));
    }
  };

  function basculer(liste: "presents" | "retards", personneId: string, coche: boolean) {
    const etaitActive = presents.length > 0 || manawasPresents;
    const actuelle = liste === "presents" ? presents : retards;
    const suivante = coche ? [...actuelle, personneId] : actuelle.filter((id) => id !== personneId);
    setValue(`equipes.${rang}.${liste}`, suivante, { shouldDirty: true });
    if (liste === "presents" && coche) {
      assurerHeuresParDefaut();
      if (!etaitActive) synchroniserTachesEquipe(true);
    }
    if (liste === "presents" && !coche) {
      setValue(
        `equipes.${rang}.retards`,
        retards.filter((id) => id !== personneId),
        { shouldDirty: true },
      );
      const resteActive = suivante.length > 0 || manawasPresents;
      if (etaitActive && !resteActive) synchroniserTachesEquipe(false);
    }
  }

  function pointerTous() {
    const etaitActive = presents.length > 0 || manawasPresents;
    const disponibles = equipe.membres
      .filter((membre) => presents.includes(membre.personneId) || !pointeesAilleurs.has(membre.personneId))
      .map((membre) => membre.personneId);
    setValue(`equipes.${rang}.presents`, disponibles, { shouldDirty: true });
    if (disponibles.length > 0) {
      assurerHeuresParDefaut();
      if (!etaitActive) synchroniserTachesEquipe(true);
    }
  }

  function viderPresents() {
    const etaitActive = presents.length > 0 || manawasPresents;
    setValue(`equipes.${rang}.presents`, [], { shouldDirty: true });
    setValue(`equipes.${rang}.retards`, [], { shouldDirty: true });
    clearErrors([`equipes.${rang}.qualite`, `equipes.${rang}.observation`]);
    if (etaitActive && !manawasPresents) synchroniserTachesEquipe(false);
  }

  function basculerManawas(actif: boolean) {
    const etaitActive = presents.length > 0 || manawasPresents;
    setValue(`equipes.${rang}.manawasPresents`, actif, { shouldDirty: true });
    if (actif) {
      assurerHeuresParDefaut();
      if (!etaitActive) synchroniserTachesEquipe(true);
      return;
    }
    setValue(`equipes.${rang}.nombreManawas`, "", { shouldDirty: true });
    clearErrors(`equipes.${rang}.nombreManawas`);
    if (etaitActive && presents.length === 0) synchroniserTachesEquipe(false);
  }

  const badgeCompteur = (() => {
    const suffixeManawas = manawasPresents
      ? nbManawas && nbManawas >= 1
        ? t("compteManawasCourt", { n: Math.round(nbManawas) })
        : t("compteManawasSansChiffre")
      : "";
    if (equipe.membres.length === 0) {
      if (!manawasPresents) return t("compteCompact", { presents: 0, total: 0 });
      return nbManawas && nbManawas >= 1
        ? t("compteManawasCourt", { n: Math.round(nbManawas) })
        : t("manawasSeuls");
    }
    const base = t("compteCompact", { presents: presents.length, total: equipe.membres.length });
    return suffixeManawas ? `${base} ${suffixeManawas}` : base;
  })();

  const motifRequis =
    equipe.membres.length > 0 && presents.length > 0 && (absents > 0 || retards.length > 0);
  const aideMotif = motifRequis
    ? absents > 0 && retards.length > 0
      ? t("motifRequisAbsentsRetards", { absents, retards: retards.length })
      : absents > 0
        ? t("motifRequisAbsents", { absents })
        : t("motifRequisRetards", { retards: retards.length })
    : undefined;

  const aMetadonnees = Boolean(
    equipe.entreprise ||
      (equipe.heureDebut && equipe.heureFin) ||
      equipe.enJourOff ||
      (equipe.correspondAuPoste === false && equipe.posteTravailLibelle) ||
      (!estOuverte && equipeActive && heuresActuelles),
  );

  return (
    <Collapsible
      open={estOuverte}
      onOpenChange={setOuverte}
      className={cn(
        "rounded-cadre border border-solid bg-card transition-colors",
        aErreur
          ? "border-erreur"
          : equipeActive
            ? "border-primary-300"
            : "border-neutral-200",
      )}
    >
      <CollapsibleTrigger asChild>
        <button
          type="button"
          className="flex min-h-12 w-full cursor-pointer flex-col gap-1 rounded-t-cadre border-0 bg-transparent px-3 py-2.5 text-left transition-colors hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <span className="flex w-full items-center gap-2">
            <Users className="size-4 shrink-0 text-neutral-500" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-neutral-900">
              {equipe.nom}
            </span>
            <Badge
              variante={aErreur ? "erreur" : equipeActive ? "succes" : "neutre"}
              className="shrink-0 tabular-nums"
            >
              {badgeCompteur}
            </Badge>
            <ChevronDown
              className={cn(
                "size-4 shrink-0 text-neutral-400 transition-transform",
                estOuverte && "rotate-180",
              )}
              aria-hidden="true"
            />
          </span>

          {aMetadonnees && (
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1 pl-6 text-xs text-neutral-500">
              {equipe.entreprise && <span className="truncate">{equipe.entreprise}</span>}
              {equipe.heureDebut && equipe.heureFin && (
                <span className="tabular-nums">
                  {t("horaireEquipe", { debut: equipe.heureDebut, fin: equipe.heureFin })}
                </span>
              )}
              {!estOuverte && equipeActive && heuresActuelles && (
                <span className="font-medium text-primary-700 tabular-nums">
                  {t("heuresCourtes", { valeur: heuresActuelles })}
                </span>
              )}
              {equipe.enJourOff && <Badge variante="avertissement">{t("enReposRotation")}</Badge>}
              {equipe.correspondAuPoste === false && equipe.posteTravailLibelle && (
                <Badge variante="neutre">{equipe.posteTravailLibelle}</Badge>
              )}
            </span>
          )}
        </button>
      </CollapsibleTrigger>

      <CollapsibleContent className="border-t border-neutral-100 p-3">
        <div className="flex flex-col gap-3">
          {equipe.membres.length === 0 ? (
            <p className="m-0 text-sm text-neutral-500">{t("sansMembre")}</p>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={pointerTous}
                  disabled={presents.length === equipe.membres.length}
                >
                  {t("tousPresents")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={viderPresents}
                  disabled={presents.length === 0}
                >
                  {t("aucunPresent")}
                </Button>
              </div>

              {afficherRecherche && (
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-neutral-400"
                    aria-hidden="true"
                  />
                  <Input
                    value={filtreMembre}
                    onChange={(e) => setFiltreMembre(e.target.value)}
                    placeholder={t("rechercherMembre")}
                    aria-label={t("rechercherMembre")}
                    className={cn(CHAMP, "pl-9")}
                  />
                </div>
              )}

              {membresFiltres.length === 0 ? (
                <p className="m-0 py-2 text-center text-xs text-neutral-500">
                  {t("aucunMembreTrouve")}
                </p>
              ) : (
                <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                  {membresFiltres.map((membre) => {
                    const present = presents.includes(membre.personneId);
                    const enRetard = retards.includes(membre.personneId);
                    const autreEquipe = !present
                      ? pointeesAilleurs.get(membre.personneId)
                      : undefined;
                    const verrouille = Boolean(autreEquipe);
                    return (
                      <li
                        key={membre.personneId}
                        className={cn(
                          "flex items-center gap-2 rounded-md border px-2.5 py-0.5 transition-colors",
                          present
                            ? "border-succes/30 bg-succes-fond"
                            : verrouille
                              ? "border-neutral-200 bg-neutral-100 opacity-75"
                              : "border-transparent bg-neutral-50 hover:border-neutral-200",
                        )}
                      >
                        <label
                          className={cn(
                            "flex min-h-11 min-w-0 flex-1 items-center gap-2.5 py-1",
                            verrouille ? "cursor-not-allowed opacity-60" : "cursor-pointer",
                          )}
                        >
                          <Checkbox
                            checked={present}
                            disabled={verrouille}
                            onCheckedChange={(coche) =>
                              basculer("presents", membre.personneId, coche === true)
                            }
                            className="size-5 shrink-0"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1.5 text-sm font-medium text-neutral-900">
                              {membre.estChef && (
                                <Crown
                                  size={14}
                                  className="shrink-0 text-primary-600"
                                  aria-label={t("chef")}
                                />
                              )}
                              <span className="truncate">{membre.nom}</span>
                            </span>
                            {autreEquipe && (
                              <span className="block truncate text-xs text-avertissement">
                                {t("dejaPointeeDans", { equipe: autreEquipe })}
                              </span>
                            )}
                          </span>
                        </label>

                        {present && (
                          <button
                            type="button"
                            role="switch"
                            aria-checked={enRetard}
                            onClick={() => basculer("retards", membre.personneId, !enRetard)}
                            className={cn(
                              "inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 text-xs font-medium transition-colors",
                              "focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                              enRetard
                                ? "border-avertissement bg-avertissement-fond text-avertissement"
                                : "border-neutral-200 bg-card text-neutral-600 hover:bg-neutral-50",
                            )}
                          >
                            <Clock className="size-3.5 shrink-0" aria-hidden="true" />
                            {t("retardCourt")}
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}

          <div className="flex flex-col gap-3 rounded-md border border-dashed border-neutral-200 bg-neutral-50 p-2.5">
            <FormField
              control={control}
              name={`equipes.${rang}.manawasPresents`}
              render={({ field }) => (
                <FormItem className="space-y-0">
                  <FormControl>
                    <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm font-medium text-neutral-800">
                      <Checkbox
                        checked={Boolean(field.value)}
                        onCheckedChange={(coche) => basculerManawas(coche === true)}
                        className="size-5 shrink-0"
                      />
                      <span>{t("manawasPresents")}</span>
                    </label>
                  </FormControl>
                </FormItem>
              )}
            />
            {manawasPresents && (
              <div className="w-full sm:max-w-xs">
                <ChampCompteur
                  name={`equipes.${rang}.nombreManawas`}
                  libelle={t("nombreManawas")}
                  min={0}
                  videSiZero
                />
              </div>
            )}
          </div>

          {equipeActive && (
            <ChampHeuresRapide
              name={`equipes.${rang}.heures`}
              libelle={t("heures")}
              suffixe={t("uniteHeures")}
              dureePoste={dureePoste}
              requis
            />
          )}

          {equipe.qualite && presents.length > 0 && (
            <ChampsQualiteEquipe
              rang={rang}
              equipeNom={equipe.nom}
              observation={observation}
              onDeclarerNonConformite={onDeclarerNonConformite}
            />
          )}

          {(equipeActive || aObservation) && (
            <ChampTexte
              name={`equipes.${rang}.observation`}
              libelle={t("observation")}
              requis={motifRequis}
              aide={aideMotif}
              multiligne
              lignes={2}
            />
          )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

/** Saisie d'heures accompagnée de raccourcis tactiles courants (+ durée du poste). */
function ChampHeuresRapide({
  name,
  libelle,
  suffixe,
  dureePoste,
  requis,
}: {
  name: CheminRapport;
  libelle: string;
  suffixe: string;
  dureePoste: number | null;
  requis?: boolean;
}) {
  const t = useTranslations("journal.saisie.equipes");
  const { control, setValue } = useFormContext<ValeursRapport>();
  const valeurActuelle = String(useWatch({ control, name }) ?? "").trim();
  const posteChaine = dureePoste ? formaterHeuresSaisie(dureePoste) : null;
  const afficherPoste = Boolean(
    posteChaine && !RACCOURCIS_HEURES.includes(posteChaine as (typeof RACCOURCIS_HEURES)[number]),
  );

  return (
    <div className="flex flex-col gap-2">
      <div className="w-full sm:max-w-xs">
        <ChampTexte
          name={name}
          libelle={libelle}
          inputMode="decimal"
          suffixe={suffixe}
          requis={requis}
        />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {afficherPoste && posteChaine && (
          <button
            type="button"
            onClick={() =>
              setValue(name, posteChaine, { shouldDirty: true, shouldValidate: true })
            }
            className={cn(
              "min-h-9 cursor-pointer rounded-md border px-3 text-xs font-medium tabular-nums transition-colors",
              "focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
              valeurActuelle === posteChaine
                ? "border-primary-500 bg-primary-50 text-primary-800"
                : "border-primary-200 bg-primary-50/40 text-primary-800 hover:bg-primary-50",
            )}
          >
            {t("raccourciPosteHeures", { n: posteChaine.replace(".", ",") })}
          </button>
        )}
        {RACCOURCIS_HEURES.map((heures) => {
          const actif = valeurActuelle === heures;
          return (
            <button
              key={heures}
              type="button"
              onClick={() => setValue(name, heures, { shouldDirty: true, shouldValidate: true })}
              className={cn(
                "min-h-9 cursor-pointer rounded-md border px-3 text-xs font-medium tabular-nums transition-colors",
                "focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                actif
                  ? "border-primary-500 bg-primary-50 text-primary-800"
                  : "border-neutral-200 bg-card text-neutral-700 hover:bg-neutral-50",
              )}
            >
              {t("raccourciHeures", { n: heures })}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ChampsQualiteEquipe({
  rang,
  equipeNom,
  observation,
  onDeclarerNonConformite,
}: {
  rang: number;
  equipeNom: string;
  observation: string;
  onDeclarerNonConformite?: (equipeNom: string, observation: string) => void;
}) {
  const t = useTranslations("journal.saisie.equipes");
  const tQualite = useTranslations("journal.saisie.presence.qualites");
  const { control } = useFormContext<ValeursRapport>();
  const qualite = useWatch({ control, name: `equipes.${rang}.qualite` });
  return (
    <div className="flex flex-col gap-2">
      <ChampPuces
        name={`equipes.${rang}.qualite`}
        libelle={t("qualite")}
        requis
        colonnes={2}
        options={QUALITES_EXECUTION.map((valeur) => ({
          valeur,
          libelle: tQualite(valeur),
          ton: valeur === "CONFORME" ? "succes" : "erreur",
        }))}
      />
      {qualite === "NON_CONFORME" && onDeclarerNonConformite && (
        <button
          type="button"
          onClick={() => onDeclarerNonConformite(equipeNom, observation)}
          className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 self-start border-0 bg-transparent p-0 text-xs font-medium text-erreur hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <ArrowUpRight className="size-3.5 shrink-0" aria-hidden="true" />
          {t("declarerNonConformiteLien")}
        </button>
      )}
    </div>
  );
}

function BlocJournaliersCard({
  enLigne,
  dureePoste,
}: {
  enLigne: boolean;
  dureePoste: number | null;
}) {
  const t = useTranslations("journal.saisie.equipes.journaliers");
  const { control, setValue, getValues, clearErrors } = useFormContext<ValeursRapport>();
  const actifs = Boolean(useWatch({ control, name: "journaliers.actifs" }));

  function basculerJournaliers(actif: boolean) {
    setValue("journaliers.actifs", actif, { shouldDirty: true });
    if (actif) {
      if (!(getValues("journaliers.heures") ?? "").trim()) {
        setValue(
          "journaliers.heures",
          dureePoste ? formaterHeuresSaisie(dureePoste) : HEURES_PAR_DEFAUT,
          { shouldDirty: true },
        );
      }
      return;
    }
    setValue("journaliers.nombre", "", { shouldDirty: true });
    setValue("journaliers.corpsEtat", "", { shouldDirty: true });
    setValue("journaliers.observation", "", { shouldDirty: true });
    clearErrors(["journaliers.nombre", "journaliers.heures"]);
  }

  return (
    <div className="flex flex-col gap-3 rounded-cadre border border-neutral-200 bg-card p-3">
      <FormField
        control={control}
        name="journaliers.actifs"
        render={({ field }) => (
          <FormItem className="space-y-0">
            <FormControl>
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold text-neutral-900">
                <Checkbox
                  checked={Boolean(field.value)}
                  onCheckedChange={(coche) => basculerJournaliers(coche === true)}
                  className="size-5 shrink-0"
                />
                <span>{t("activer")}</span>
              </label>
            </FormControl>
            <p className="m-0 pl-7 text-xs text-neutral-500">{t("description")}</p>
          </FormItem>
        )}
      />

      {actifs && (
        <div className="flex flex-col gap-3 border-t border-neutral-100 pt-3">
          <div className="w-full sm:max-w-xs">
            <ChampCompteur name="journaliers.nombre" libelle={t("nombre")} min={0} videSiZero />
          </div>
          <ChampHeuresRapide
            name="journaliers.heures"
            libelle={t("heures")}
            suffixe={t("uniteHeures")}
            dureePoste={dureePoste}
            requis
          />
          <FormField
            control={control}
            name="journaliers.corpsEtat"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t("corpsEtat")}</FormLabel>
                <FormControl>
                  <ComboboxReferentiel
                    categorie={REFERENTIEL_CORPS_ETAT}
                    valeurPar="libelle"
                    valeur={field.value ?? ""}
                    onChange={field.onChange}
                    placeholder={t("corpsEtatExemple")}
                    optionVideLibelle={t("aucunCorpsEtat")}
                    longueurMax={200}
                    horsLigne={!enLigne}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <ChampTexte
            name="journaliers.observation"
            libelle={t("observation")}
            multiligne
            lignes={2}
          />
        </div>
      )}
    </div>
  );
}

function BanniereConflitsEquipes({
  conflits,
  enLigne,
  postesTravail,
}: {
  conflits: ConflitEquipeDetecte[];
  enLigne: boolean;
  postesTravail?: PosteTravailJournal[];
}) {
  const t = useTranslations("journal.saisie.equipes.conflits");
  const { control } = useFormContext<ValeursRapport>();
  const motif = useWatch({ control, name: "motifConflitEquipes" }) ?? "";

  if (conflits.length === 0 && !enLigne) {
    return <Signal ton="information">{t("verificationHorsLigne")}</Signal>;
  }

  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-cadre border border-avertissement bg-avertissement-fond p-3.5"
    >
      <div className="flex items-start gap-2.5 text-sm font-semibold text-avertissement">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>{t("titre", { n: conflits.length })}</span>
      </div>
      <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-xs text-neutral-800">
        {conflits.map((c, idx) => {
          const posteAffiche = libellePosteJournal(
            c.poste,
            c.posteLibelle,
            (famille) => t(`postes.${famille}`),
            postesTravail,
          );
          let texteConflit: string;
          if (c.type === "JOUR_OFF_ROTATION") {
            texteConflit = t("ligneJourOff", {
              equipe: c.equipeNom || c.equipeAutreNom,
            });
          } else if (c.type === "ENCHAINEMENT_NUIT_MATIN") {
            texteConflit = c.confidentiel
              ? t("ligneNuitMatinConfidentielle", {
                  personne: c.personneNom,
                  poste: posteAffiche,
                })
              : t("ligneNuitMatinDetail", {
                  personne: c.personneNom,
                  poste: posteAffiche,
                  date: c.dateAutre ? formaterDate(c.dateAutre) : "",
                  projet: c.projetNom || t("memeChantier"),
                  equipe: c.equipeAutreNom,
                });
          } else {
            texteConflit = c.confidentiel
              ? t("ligneConfidentielle", {
                  personne: c.personneNom,
                  poste: posteAffiche,
                })
              : t("ligneDetail", {
                  personne: c.personneNom,
                  projet: c.projetNom || t("memeChantier"),
                  equipe: c.equipeAutreNom,
                  poste: posteAffiche,
                });
          }
          return (
            <li key={`${c.type}-${c.personneId || c.equipeId}-${c.poste}-${idx}`}>
              {texteConflit}
            </li>
          );
        })}
      </ul>
      <ChampTexte
        name="motifConflitEquipes"
        libelle={t("motifLabel")}
        placeholder={t("motifExemple")}
        requis
        multiligne
        lignes={2}
        aide={t("motifCompteur", {
          n: motif.trim().length,
          min: LONGUEUR_MIN_MOTIF_CONFLIT,
        })}
      />
    </div>
  );
}
