"use client";

import { AlertTriangle, ChevronDown, Crown, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";

import { Badge } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import {
  conflitsIntraJournal,
  libellePosteJournal,
  LONGUEUR_MIN_MOTIF_CONFLIT,
} from "@/features/chantier";
import type { ConflitEquipeDetecte, EquipeDuJour } from "@/features/chantier";
import { QUALITES_EXECUTION, type ValeursRapport } from "@/features/chantier/validations";
import { ComboboxReferentiel } from "@/features/projets/components/ComboboxReferentiel";
import { REFERENTIEL_CORPS_ETAT } from "@/features/projets/referentiels";
import { formaterDate } from "@/lib/format";
import { cn } from "@/lib/utils";

import {
  ChampCompteur,
  ChampPuces,
  ChampTexte,
  PAIRE,
  Signal,
  SousRubrique,
  useErreurSection,
} from "./elementsSaisie";

/**
 * Le pointage nominatif par équipe (`EquipeChantier`), les Manawas en renfort,
 * le bloc « Journaliers » hors équipes nominatives, le verrou strict intra-journal
 * (`1 personne = 1 équipe`) et la justification en cas de conflit inter-journaux.
 */
export function SectionEquipes({
  equipes,
  conflits = [],
  enLigne = true,
}: {
  equipes: EquipeDuJour[];
  conflits?: ConflitEquipeDetecte[];
  enLigne?: boolean;
}) {
  const t = useTranslations("journal.saisie.equipes");
  const { control } = useFormContext<ValeursRapport>();
  const rawLignes = useWatch({ control, name: "equipes" });
  const lignes = useMemo(() => rawLignes ?? [], [rawLignes]);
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
    <SousRubrique titre={t("titre")} description={t("description")} erreur={erreur}>
      {doublonsIntra.size > 0 && (
        <Signal ton="erreur" icone={<AlertTriangle />}>
          {t("alerteDoublonIntra")}
        </Signal>
      )}

      {lignesIndexees.length === 0 && <Signal ton="information">{t("aucune")}</Signal>}

      {lignesAutresPostes.length > 0 && lignesDuPoste.length > 0 && (
        <p className="m-0 text-xs font-semibold tracking-normal text-neutral-600">
          {t("equipesDuPoste", { n: lignesDuPoste.length })}
        </p>
      )}

      {lignesDuPoste.map(({ equipe, rang }) => (
        <CarteEquipe
          key={equipe.equipeId}
          equipe={equipe}
          rang={rang}
          pointeesAilleurs={pointeesAilleursPour(rang)}
        />
      ))}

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
              {lignesAutresPostes.map(({ equipe, rang }) => (
                <CarteEquipe
                  key={equipe.equipeId}
                  equipe={equipe}
                  rang={rang}
                  pointeesAilleurs={pointeesAilleursPour(rang)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      <BlocJournaliersCard enLigne={enLigne} />

      {(conflits.length > 0 || !enLigne) && (
        <BanniereConflitsEquipes conflits={conflits} enLigne={enLigne} />
      )}
    </SousRubrique>
  );
}

function CarteEquipe({
  equipe,
  rang,
  pointeesAilleurs,
}: {
  equipe: EquipeDuJour;
  rang: number;
  pointeesAilleurs: Map<string, string>;
}) {
  const t = useTranslations("journal.saisie.equipes");
  const { control, setValue } = useFormContext<ValeursRapport>();
  const presents = useWatch({ control, name: `equipes.${rang}.presents` }) ?? [];
  const retards = useWatch({ control, name: `equipes.${rang}.retards` }) ?? [];
  const manawasPresents = Boolean(useWatch({ control, name: `equipes.${rang}.manawasPresents` }));
  const absents = equipe.membres.length - presents.length;
  const equipeActive = presents.length > 0 || manawasPresents;

  function basculer(liste: "presents" | "retards", personneId: string, coche: boolean) {
    const actuelle = liste === "presents" ? presents : retards;
    const suivante = coche ? [...actuelle, personneId] : actuelle.filter((id) => id !== personneId);
    setValue(`equipes.${rang}.${liste}`, suivante, { shouldDirty: true });
    if (liste === "presents" && !coche) {
      setValue(
        `equipes.${rang}.retards`,
        retards.filter((id) => id !== personneId),
        { shouldDirty: true },
      );
    }
  }

  function pointerTous() {
    const disponibles = equipe.membres
      .filter((membre) => presents.includes(membre.personneId) || !pointeesAilleurs.has(membre.personneId))
      .map((membre) => membre.personneId);
    setValue(`equipes.${rang}.presents`, disponibles, { shouldDirty: true });
  }

  function viderPresents() {
    setValue(`equipes.${rang}.presents`, [], { shouldDirty: true });
    setValue(`equipes.${rang}.retards`, [], { shouldDirty: true });
  }

  return (
    <div className="flex flex-col gap-3 rounded-cadre border border-solid border-neutral-200 bg-card p-3">
      <header className="flex flex-wrap items-center gap-2">
        <Users size={16} className="text-neutral-500" aria-hidden="true" />
        <span className="flex-1 font-semibold text-neutral-900">{equipe.nom}</span>
        {equipe.entreprise && <Badge variante="neutre">{equipe.entreprise}</Badge>}
        {equipe.correspondAuPoste === false && equipe.posteTravailLibelle && (
          <Badge variante="neutre">{equipe.posteTravailLibelle}</Badge>
        )}
        {equipe.enJourOff ? (
          <Badge variante="avertissement">{t("enReposRotation")}</Badge>
        ) : (
          equipe.attendue &&
          equipe.correspondAuPoste !== false && (
            <Badge variante="information">{t("attendue")}</Badge>
          )
        )}
        {equipe.heureDebut && equipe.heureFin && (
          <Badge variante="neutre" className="tabular-nums">
            {t("horaireEquipe", { debut: equipe.heureDebut, fin: equipe.heureFin })}
          </Badge>
        )}
        <span className="text-xs text-neutral-600 tabular-nums">
          {t("compte", { presents: presents.length, total: equipe.membres.length })}
        </span>
      </header>
      {equipe.membres.length === 0 ? (
        <p className="m-0 text-sm text-neutral-500">{t("sansMembre")}</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={pointerTous}
              disabled={presents.length === equipe.membres.length}
            >
              {t("tousPresents")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={viderPresents}
              disabled={presents.length === 0}
            >
              {t("aucunPresent")}
            </Button>
          </div>
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {equipe.membres.map((membre) => {
              const present = presents.includes(membre.personneId);
              const autreEquipe = !present ? pointeesAilleurs.get(membre.personneId) : undefined;
              const verrouille = Boolean(autreEquipe);
              return (
                <li
                  key={membre.personneId}
                  className={cn(
                    "flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md px-2 py-1.5",
                    present ? "bg-succes-fond" : verrouille ? "bg-neutral-100 opacity-75" : "bg-neutral-50",
                  )}
                >
                  <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 text-sm text-neutral-900">
                    {membre.estChef && <Crown size={14} className="text-primary-600" aria-label={t("chef")} />}
                    <span>{membre.nom}</span>
                    {autreEquipe && (
                      <span className="text-xs text-avertissement">
                        {t("dejaPointeeDans", { equipe: autreEquipe })}
                      </span>
                    )}
                  </span>
                  <label
                    className={cn(
                      "flex min-h-10 items-center gap-2 text-sm text-neutral-700",
                      verrouille ? "cursor-not-allowed opacity-60" : "cursor-pointer",
                    )}
                  >
                    <Checkbox
                      checked={present}
                      disabled={verrouille}
                      onCheckedChange={(coche) => basculer("presents", membre.personneId, coche === true)}
                      className="size-5"
                    />
                    {t("present")}
                  </label>
                  <label
                    className={cn(
                      "flex min-h-10 cursor-pointer items-center gap-2 text-sm text-neutral-700",
                      !present && "opacity-50",
                    )}
                  >
                    <Checkbox
                      checked={retards.includes(membre.personneId)}
                      onCheckedChange={(coche) => basculer("retards", membre.personneId, coche === true)}
                      disabled={!present}
                      className="size-5"
                    />
                    {t("retard")}
                  </label>
                </li>
              );
            })}
          </ul>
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
                    onCheckedChange={(coche) => field.onChange(coche === true)}
                    className="size-5"
                  />
                  <span>{t("manawasPresents")}</span>
                </label>
              </FormControl>
            </FormItem>
          )}
        />
        {manawasPresents && (
          <div className={PAIRE}>
            <ChampCompteur
              name={`equipes.${rang}.nombreManawas`}
              libelle={t("nombreManawas")}
              min={0}
            />
          </div>
        )}
      </div>

      <div className={PAIRE}>
        <ChampTexte
          name={`equipes.${rang}.heures`}
          libelle={t("heures")}
          inputMode="decimal"
          suffixe={t("uniteHeures")}
          requis={equipeActive}
        />
      </div>
      {equipe.qualite && equipeActive && <ChampsQualiteEquipe rang={rang} />}
      <ChampTexte
        name={`equipes.${rang}.observation`}
        libelle={t("observation")}
        requis={equipe.membres.length > 0 && presents.length > 0 && (absents > 0 || retards.length > 0)}
        multiligne
        lignes={2}
      />
    </div>
  );
}

function ChampsQualiteEquipe({ rang }: { rang: number }) {
  const t = useTranslations("journal.saisie.equipes");
  const tQualite = useTranslations("journal.saisie.presence.qualites");
  return (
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
  );
}

function BlocJournaliersCard({ enLigne }: { enLigne: boolean }) {
  const t = useTranslations("journal.saisie.equipes.journaliers");
  const { control } = useFormContext<ValeursRapport>();
  const actifs = Boolean(useWatch({ control, name: "journaliers.actifs" }));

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
                  onCheckedChange={(coche) => field.onChange(coche === true)}
                  className="size-5"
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
          <div className={PAIRE}>
            <ChampCompteur name="journaliers.nombre" libelle={t("nombre")} min={0} />
            <ChampTexte
              name="journaliers.heures"
              libelle={t("heures")}
              inputMode="decimal"
              suffixe={t("uniteHeures")}
            />
          </div>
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
}: {
  conflits: ConflitEquipeDetecte[];
  enLigne: boolean;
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

