"use client";

import {
  BellRing,
  Camera,
  ChevronRight,
  Clock,
  Eye,
  FileText,
  History,
  ImagePlus,
  LoaderCircle,
  MapPin,
  Maximize2,
  Paperclip,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useRef, useState } from "react";
import { useFieldArray, useFormContext, useFormState, useWatch } from "react-hook-form";
import { toast } from "sonner";

import {
  VisionneuseDocumentModal,
  type CibleApercuDocument,
} from "@/components/metier/ApercuDocument";
import { Badge } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Combobox } from "@/components/ui/combobox";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  categorieEvenement,
  escaladeBlocage,
  estDocumentAccepte,
  EXTENSIONS_DOCUMENT,
  LONGUEUR_MIN_DESCRIPTION_INCIDENT,
  parentsDisambiguateurs,
  PHOTOS_MAX,
  PIECES_JOINTES_MAX,
  TAILLE_MAX_PIECE_JOINTE,
} from "@/features/chantier";
import type {
  ActivitePreparee,
  AlerteImmediate,
  BlocageOuvert,
  LotJournal,
  NatureEvenement,
  NiveauBlocage,
} from "@/features/chantier";
import { lirePieceJointe, preparerLotPhotos } from "@/features/chantier/photos";
import {
  blocageVide,
  DECIDEURS,
  estRenseigne,
  GRAVITES,
  incidentVide,
  NATURES_BLOCAGE,
  NATURES_EVENEMENT,
  NIVEAUX_BLOCAGE,
  type ValeursRapport,
} from "@/features/chantier/validations";
import { formaterHeure, formaterQuantite } from "@/lib/format";
import { cn } from "@/lib/utils";

import { BoutonAlerteImmediate } from "./BoutonAlerteImmediate";
import { VisionneusePhotos } from "../VisionneusePhotos";

import {
  BoutonAjout,
  ChampPuces,
  ChampTexte,
  PAIRE,
  RANGEE,
  Requis,
  Signal,
  SousRubrique,
  useErreurSection,
} from "./elementsSaisie";

const OCTETS_PAR_MO = 1024 * 1024;
const AUCUN_ELEMENT = "__aucun__";
export type OngletEvenements = "evenements" | "blocages";

/** L'état d'une alerte immédiate, tel que l'écran le montre. */
export type EtatAlerte = "ENVOYEE" | "EN_COURS" | "ECHEC";

export function BadgeAlerte({ etat }: { etat: EtatAlerte | undefined }) {
  const t = useTranslations("journal.saisie.alertes");
  if (!etat) return null;
  if (etat === "EN_COURS") {
    return (
      <Badge variante="neutre">
        <LoaderCircle className="size-3 animate-spin" aria-hidden="true" />
        {t("enCours")}
      </Badge>
    );
  }
  return etat === "ENVOYEE" ? (
    <Badge variante="erreur">
      <BellRing className="size-3" aria-hidden="true" />
      {t("envoyee")}
    </Badge>
  ) : (
    <Badge variante="avertissement">{t("echec")}</Badge>
  );
}

/* ------------------------------------------------------------------ *
 * Étape Événements et blocages — 2 onglets compacts avec compteurs.
 * ------------------------------------------------------------------ */

export function SectionEvenementsEtBlocages({
  blocagesOuverts,
  activites,
  lots,
  alertes,
  enLigne = true,
  ongletForce = null,
  onEnvoyerAlerte,
}: {
  blocagesOuverts: BlocageOuvert[];
  activites: ActivitePreparee[];
  lots: LotJournal[];
  alertes: Record<string, EtatAlerte>;
  enLigne?: boolean;
  ongletForce?: { onglet: OngletEvenements; cle: number } | null;
  onEnvoyerAlerte?: (alerte: AlerteImmediate) => void;
}) {
  const t = useTranslations("journal.saisie");
  const { control } = useFormContext<ValeursRapport>();
  const { errors } = useFormState<ValeursRapport>({
    control,
    name: ["incidents", "blocages"],
  });
  const nbEvenements = (useWatch({ control, name: "incidents" }) ?? []).length;
  const nbBlocages = (useWatch({ control, name: "blocages" }) ?? []).length;

  const [selectionLocale, setSelectionLocale] = useState<{
    onglet: OngletEvenements;
    cleForce: number;
  }>(() => ({
    onglet:
      nbEvenements === 0 && (nbBlocages > 0 || blocagesOuverts.length > 0)
        ? "blocages"
        : "evenements",
    cleForce: 0,
  }));
  const ongletActif: OngletEvenements =
    ongletForce && ongletForce.cle > selectionLocale.cleForce
      ? ongletForce.onglet
      : selectionLocale.onglet;

  const onglets = [
    {
      cle: "evenements" as const,
      libelle: t("incidents.ongletEvenements"),
      compte: nbEvenements,
      enErreur: Boolean(errors.incidents),
    },
    {
      cle: "blocages" as const,
      libelle: t("incidents.ongletBlocages"),
      compte: nbBlocages,
      enErreur: Boolean(errors.blocages),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div
        role="tablist"
        aria-label={t("rubriques.evenements")}
        className="grid grid-cols-2 gap-1 rounded-cadre border border-neutral-200 bg-neutral-50 p-1"
      >
        {onglets.map((onglet) => {
          const actif = onglet.cle === ongletActif;
          return (
            <button
              key={onglet.cle}
              type="button"
              role="tab"
              aria-selected={actif}
              onClick={() =>
                setSelectionLocale({
                  onglet: onglet.cle,
                  cleForce: ongletForce?.cle ?? 0,
                })
              }
              className={cn(
                "flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-sm border-0 px-2.5 py-1.5 text-xs font-medium transition-colors sm:text-sm",
                "focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                actif
                  ? "bg-card text-primary-800 shadow-xs"
                  : "bg-transparent text-neutral-600 hover:text-neutral-900",
                onglet.enErreur && !actif && "text-erreur",
              )}
            >
              <span className="truncate">{onglet.libelle}</span>
              {(onglet.compte > 0 || onglet.enErreur) && (
                <span
                  className={cn(
                    "inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-semibold tabular-nums",
                    onglet.enErreur
                      ? "bg-erreur-fond text-erreur"
                      : actif
                        ? "bg-primary-50 text-primary-700"
                        : "bg-neutral-200/80 text-neutral-700",
                  )}
                >
                  {onglet.compte}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {ongletActif === "evenements" ? (
        <SectionEvenements
          alertes={alertes}
          enLigne={enLigne}
          onEnvoyerAlerte={onEnvoyerAlerte}
        />
      ) : (
        <SectionBlocages
          blocagesOuverts={blocagesOuverts}
          activites={activites}
          lots={lots}
          alertes={alertes}
          enLigne={enLigne}
          onEnvoyerAlerte={onEnvoyerAlerte}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Onglet 1 — Événements du chantier (6 natures, cartes repliables).
 * ------------------------------------------------------------------ */

export function SectionEvenements({
  alertes,
  enLigne = true,
  onEnvoyerAlerte,
}: {
  alertes: Record<string, EtatAlerte>;
  enLigne?: boolean;
  onEnvoyerAlerte?: (alerte: AlerteImmediate) => void;
}) {
  const t = useTranslations("journal.saisie");
  const { control } = useFormContext<ValeursRapport>();
  const lignes = useFieldArray({ control, name: "incidents", keyName: "idChamp" });
  const equipements = useWatch({ control, name: "equipements" }) ?? [];
  const nbPannesMateriels = equipements.filter((eq) => eq?.etat === "PANNE").length;
  const erreur = useErreurSection("incidents");

  return (
    <SousRubrique erreur={erreur}>
      {nbPannesMateriels > 0 && (
        <Signal ton="information">
          {t("incidents.rappelPannesMateriels", { n: nbPannesMateriels })}
        </Signal>
      )}
      <div className="flex flex-col gap-2">
        <span className="text-xs font-medium text-neutral-500">{t("incidents.declarer")}</span>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {NATURES_EVENEMENT.map((nature) => (
            <button
              key={nature}
              type="button"
              onClick={() => lignes.append(incidentVide(nature))}
              className="flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md border border-dashed border-neutral-300 bg-card px-3 py-2 text-left text-xs leading-snug font-medium text-neutral-700 transition-colors hover:border-primary-400 hover:text-primary-700 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none sm:text-sm"
            >
              <Plus className="size-4 shrink-0" aria-hidden="true" />
              <span>{t(`incidents.natures.${nature}`)}</span>
            </button>
          ))}
        </div>
      </div>

      {lignes.fields.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {lignes.fields.map((ligne, rang) => (
            <CarteEvenement
              key={ligne.idChamp}
              rang={rang}
              alertes={alertes}
              enLigne={enLigne}
              onSupprimer={() => lignes.remove(rang)}
              onEnvoyerAlerte={onEnvoyerAlerte}
            />
          ))}
        </ul>
      ) : (
        <p className="m-0 text-sm text-neutral-500">{t("incidents.aucun")}</p>
      )}
    </SousRubrique>
  );
}

function CarteEvenement({
  rang,
  alertes,
  enLigne,
  onSupprimer,
  onEnvoyerAlerte,
}: {
  rang: number;
  alertes: Record<string, EtatAlerte>;
  enLigne: boolean;
  onSupprimer: () => void;
  onEnvoyerAlerte?: (alerte: AlerteImmediate) => void;
}) {
  const t = useTranslations("journal.saisie");
  const tEnum = useTranslations("journal.enumerations");
  const { control, setValue, getValues, clearErrors } = useFormContext<ValeursRapport>();
  const { errors } = useFormState<ValeursRapport>({ control, name: `incidents.${rang}` });
  const erreurLigne = errors.incidents?.[rang];
  const aErreur = Boolean(erreurLigne);
  const aErreurHoraires = Boolean(erreurLigne?.heureDebut || erreurLigne?.heureFin);

  const incident = useWatch({ control, name: `incidents.${rang}` });
  const nature = (incident?.nature || "EVENEMENT_PARTICULIER") as NatureEvenement;
  const estVisite = nature === "VISITE_INSTRUCTION";
  const longueur = incident?.description?.trim().length ?? 0;
  const cleAlerte = incident?.cle ? `incident:${incident.cle}` : "";

  const aHoraires = Boolean(
    estRenseigne(incident?.heureDebut ?? "") || estRenseigne(incident?.heureFin ?? ""),
  );
  const [ouverte, setOuverte] = useState(true);
  const [horairesOuverts, setHorairesOuverts] = useState(aHoraires);
  const afficherHoraires = horairesOuverts || aHoraires || aErreurHoraires;
  const estOuverte = ouverte || aErreur;

  const optionsNatures = useMemo(
    () =>
      NATURES_EVENEMENT.map((val) => ({
        valeur: val,
        libelle: t(`incidents.natures.${val}`),
      })),
    [t],
  );
  const optionsDecideurs = useMemo(
    () =>
      DECIDEURS.map((val) => ({
        valeur: val,
        libelle: tEnum(`decideur.${val}`),
      })),
    [tEnum],
  );

  const changerNature = (prochaine: string) => {
    const nouvelleNature = prochaine as NatureEvenement;
    const opts = { shouldDirty: true, shouldValidate: true } as const;
    setValue(`incidents.${rang}.nature`, nouvelleNature, opts);
    setValue(
      `incidents.${rang}.type`,
      categorieEvenement(nouvelleNature, "QUALITE"),
      { shouldDirty: true },
    );
    if (nouvelleNature === "VISITE_INSTRUCTION") {
      setValue(`incidents.${rang}.gravite`, "", { shouldDirty: true });
      clearErrors([`incidents.${rang}.gravite`, `incidents.${rang}.action`]);
    } else if (!getValues(`incidents.${rang}.gravite`)) {
      setValue(`incidents.${rang}.gravite`, "MINEUR", { shouldDirty: true });
    }
  };

  const effacerHoraires = () => {
    setValue(`incidents.${rang}.heureDebut`, "", { shouldDirty: true });
    setValue(`incidents.${rang}.heureFin`, "", { shouldDirty: true });
    clearErrors([`incidents.${rang}.heureDebut`, `incidents.${rang}.heureFin`]);
    setHorairesOuverts(false);
  };

  const graviteValide = GRAVITES.find((g) => g === incident?.gravite);

  return (
    <li>
      <Collapsible
        open={estOuverte}
        onOpenChange={setOuverte}
        className={cn(
          "group/ev rounded-cadre border bg-card transition-colors",
          aErreur
            ? "border-erreur"
            : !estVisite && graviteValide === "GRAVE"
              ? "border-erreur/50"
              : "border-neutral-200",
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
                  className="size-4 shrink-0 text-neutral-400 transition-transform group-data-[state=open]/ev:rotate-90"
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-neutral-900">
                  {t(`incidents.natures.${nature}`)}
                </span>
                <span className="flex shrink-0 items-center gap-1.5">
                  {cleAlerte && <BadgeAlerte etat={alertes[cleAlerte]} />}
                  {!estVisite && graviteValide && (
                    <Badge
                      variante={
                        graviteValide === "GRAVE"
                          ? "erreur"
                          : graviteValide === "SIGNIFICATIF"
                            ? "avertissement"
                            : "information"
                      }
                    >
                      {tEnum(`gravite.${graviteValide}`)}
                    </Badge>
                  )}
                </span>
              </span>
              {!estOuverte && (incident?.description?.trim() || aHoraires) && (
                <span className="flex items-center gap-2 pl-6 text-xs text-neutral-500">
                  {incident?.heureDebut && incident?.heureFin && (
                    <span className="shrink-0 tabular-nums">
                      {t("contexte.plagePoste", {
                        debut: incident.heureDebut,
                        fin: incident.heureFin,
                      })}
                    </span>
                  )}
                  {incident?.description?.trim() && (
                    <span className="truncate">{incident.description.trim()}</span>
                  )}
                </span>
              )}
            </button>
          </CollapsibleTrigger>

          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="shrink-0 text-erreur hover:bg-erreur-fond hover:text-erreur"
            aria-label={t("incidents.supprimer", { rang: rang + 1 })}
            onClick={onSupprimer}
          >
            <Trash2 aria-hidden="true" />
          </Button>
        </div>

        <CollapsibleContent className="border-t border-neutral-100 p-3">
          <div className="flex flex-col gap-3">
            <FormField
              control={control}
              name={`incidents.${rang}.nature`}
              render={({ field }) => (
                <FormItem className="gap-1.5">
                  <FormLabel>{t("incidents.natureChamp")}</FormLabel>
                  <FormControl>
                    <Combobox
                      options={optionsNatures}
                      valeur={String(field.value ?? nature)}
                      onChange={changerNature}
                      placeholder={t("incidents.natureChamp")}
                      largeur="pleine"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {!estVisite && (
              <ChampPuces
                name={`incidents.${rang}.gravite`}
                libelle={t("incidents.gravite")}
                requis
                colonnes={3}
                options={GRAVITES.map((valeur) => ({
                  valeur,
                  libelle: tEnum(`gravite.${valeur}`),
                  ton:
                    valeur === "MINEUR"
                      ? "information"
                      : valeur === "SIGNIFICATIF"
                        ? "avertissement"
                        : "erreur",
                }))}
              />
            )}

            {!estVisite && incident?.gravite === "GRAVE" && (
              <Signal ton="erreur" icone={<BellRing />}>
                {t("incidents.alerteGrave")}
              </Signal>
            )}

            <ChampTexte
              name={`incidents.${rang}.description`}
              libelle={t("incidents.descriptionChamp")}
              requis
              multiligne
              lignes={3}
              placeholder={t("incidents.descriptionExemple")}
              aide={t("incidents.compteur", {
                n: longueur,
                min: LONGUEUR_MIN_DESCRIPTION_INCIDENT,
              })}
            />

            <div className={RANGEE}>
              <ChampTexte
                name={`incidents.${rang}.action`}
                libelle={t("incidents.action")}
                requis={!estVisite && Boolean(incident?.gravite && incident.gravite !== "MINEUR")}
                placeholder={t("incidents.actionExemple")}
              />
              <FormField
                control={control}
                name={`incidents.${rang}.decidePar`}
                render={({ field }) => (
                  <FormItem className="gap-1.5">
                    <FormLabel>
                      {t("incidents.decidePar")} <Requis />
                    </FormLabel>
                    <FormControl>
                      <Combobox
                        options={optionsDecideurs}
                        valeur={String(field.value ?? "")}
                        onChange={field.onChange}
                        placeholder={t("incidents.choisirDecideur")}
                        largeur="pleine"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {afficherHoraires ? (
              <div className="flex flex-col gap-2 border-t border-neutral-100 pt-3">
                <div className={PAIRE}>
                  <ChampTexte
                    name={`incidents.${rang}.heureDebut`}
                    libelle={t("incidents.heureDebut")}
                    type="time"
                  />
                  <ChampTexte
                    name={`incidents.${rang}.heureFin`}
                    libelle={t("incidents.heureFin")}
                    type="time"
                  />
                </div>
                <button
                  type="button"
                  onClick={effacerHoraires}
                  className="inline-flex min-h-8 cursor-pointer items-center gap-1 self-start border-0 bg-transparent p-0 text-xs font-medium text-neutral-500 hover:text-erreur hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  {t("incidents.effacerHoraires")}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setHorairesOuverts(true)}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 self-start border-0 bg-transparent p-0 text-xs font-medium text-primary-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <Clock className="size-3.5" aria-hidden="true" />
                {t("incidents.ajouterHoraires")}
              </button>
            )}

            {!estVisite && incident?.cle && incident.gravite === "GRAVE" && (
              <BoutonAlerteImmediate
                alerte={{
                  type: "INCIDENT_GRAVE",
                  cle: `incident:${incident.cle}`,
                  description: incident.description ?? "",
                }}
                longueurMesuree={longueur}
                alertes={alertes}
                enLigne={enLigne}
                onEnvoyerAlerte={onEnvoyerAlerte}
              />
            )}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

/* ------------------------------------------------------------------ *
 * Onglet 2 — Blocages (rattachés aux tâches feuilles, sévérité fidèle).
 * ------------------------------------------------------------------ */

export function SectionBlocages({
  blocagesOuverts,
  activites,
  lots,
  alertes,
  enLigne = true,
  onEnvoyerAlerte,
}: {
  blocagesOuverts: BlocageOuvert[];
  activites: ActivitePreparee[];
  lots: LotJournal[];
  alertes: Record<string, EtatAlerte>;
  enLigne?: boolean;
  onEnvoyerAlerte?: (alerte: AlerteImmediate) => void;
}) {
  const t = useTranslations("journal.saisie");
  const { control } = useFormContext<ValeursRapport>();
  const lignes = useFieldArray({ control, name: "blocages", keyName: "idChamp" });
  const rawValeurs = useWatch({ control, name: "blocages" });
  const valeurs = useMemo(() => rawValeurs ?? [], [rawValeurs]);
  const erreur = useErreurSection("blocages");

  const disambiguateurs = useMemo(() => parentsDisambiguateurs(activites), [activites]);
  const dejaRepris = new Set(valeurs.map((ligne) => ligne.blocageId).filter(Boolean));
  const ouvertsDisponibles = blocagesOuverts.filter((ouvert) => !dejaRepris.has(ouvert.id));

  const reprendreOuvert = (ouvert: BlocageOuvert) => {
    const niveau: NiveauBlocage =
      ouvert.severite === "CRITIQUE" || ouvert.severite === "BLOQUANT"
        ? "BLOQUANT"
        : ouvert.severite === "MINEUR"
          ? "MINEUR"
          : "SIGNIFICATIF";
    lignes.append({
      ...blocageVide(),
      blocageId: ouvert.id,
      elementId: ouvert.elementId ?? "",
      titre: ouvert.titre,
      niveau,
    });
  };

  return (
    <SousRubrique erreur={erreur}>
      {ouvertsDisponibles.length > 0 && (
        <div className="flex flex-col gap-2 rounded-cadre border border-avertissement/30 bg-avertissement-fond p-3">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-avertissement">
            <History className="size-3.5 shrink-0" aria-hidden="true" />
            {t("blocages.ouvertsTitre")}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {ouvertsDisponibles.map((ouvert) => (
              <button
                key={ouvert.id}
                type="button"
                onClick={() => reprendreOuvert(ouvert)}
                className={cn(
                  "inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-xs font-medium transition-colors",
                  "focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                  ouvert.severite === "CRITIQUE" || ouvert.severite === "BLOQUANT"
                    ? "border-erreur/40 text-erreur hover:border-erreur"
                    : "border-avertissement/40 text-neutral-800 hover:border-avertissement",
                )}
              >
                <Plus className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{ouvert.titre}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {lignes.fields.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {lignes.fields.map((ligne, rang) => (
            <CarteBlocage
              key={ligne.idChamp}
              rang={rang}
              activites={activites}
              lots={lots}
              blocagesOuverts={blocagesOuverts}
              disambiguateurs={disambiguateurs}
              alertes={alertes}
              enLigne={enLigne}
              onSupprimer={() => lignes.remove(rang)}
              onEnvoyerAlerte={onEnvoyerAlerte}
            />
          ))}
        </ul>
      )}

      <BoutonAjout onClick={() => lignes.append(blocageVide())}>
        {t("blocages.ajouter")}
      </BoutonAjout>
    </SousRubrique>
  );
}

function CarteBlocage({
  rang,
  activites,
  lots,
  blocagesOuverts,
  disambiguateurs,
  alertes,
  enLigne,
  onSupprimer,
  onEnvoyerAlerte,
}: {
  rang: number;
  activites: ActivitePreparee[];
  lots: LotJournal[];
  blocagesOuverts: BlocageOuvert[];
  disambiguateurs: Map<string, string | null>;
  alertes: Record<string, EtatAlerte>;
  enLigne: boolean;
  onSupprimer: () => void;
  onEnvoyerAlerte?: (alerte: AlerteImmediate) => void;
}) {
  const t = useTranslations("journal.saisie");
  const tEnum = useTranslations("journal.enumerations");
  const tRole = useTranslations("journal.circuit.role");
  const { control, setValue } = useFormContext<ValeursRapport>();
  const { errors } = useFormState<ValeursRapport>({ control, name: `blocages.${rang}` });
  const aErreur = Boolean(errors.blocages?.[rang]);

  const courant = useWatch({ control, name: `blocages.${rang}` });
  const rawActivites = useWatch({ control, name: "activites" });
  const niveau = (courant?.niveau || "SIGNIFICATIF") as NiveauBlocage;
  const escalade = escaladeBlocage(niveau);
  const longueur = courant?.description?.trim().length ?? 0;
  const cleAlerte = courant?.cle ? `blocage:${courant.cle}` : "";
  const estSuivi = Boolean(courant?.blocageId);
  const [ouverte, setOuverte] = useState(true);
  const estOuverte = ouverte || aErreur;

  const elementIdActuel = courant?.elementId ?? "";
  const idsTachesJour = useMemo(() => {
    const ids = new Set<string>();
    for (const [idx, act] of activites.entries()) {
      const l = rawActivites?.[idx];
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

  const optionsTaches = useMemo(() => {
    const separateur = t("incidents.resumeSeparateur");
    const aTachesJour = idsTachesJour.size > 0;
    const groupeJour = t("previsions.groupeTachesJour");
    const groupeAutres = t("previsions.groupeAutresTaches");
    const duJour: { valeur: string; libelle: string; detail?: string; groupe?: string }[] = [];
    const autres: { valeur: string; libelle: string; detail?: string; groupe?: string }[] = [];
    for (const act of activites) {
      const parent = disambiguateurs.get(act.activiteId);
      const morceaux = [act.code, parent].filter((x): x is string => Boolean(x));
      const estDuJour = idsTachesJour.has(act.activiteId);
      const opt = {
        valeur: act.activiteId,
        libelle: act.libelle,
        detail: morceaux.length > 0 ? morceaux.join(separateur) : undefined,
        groupe: aTachesJour ? (estDuJour ? groupeJour : groupeAutres) : undefined,
      };
      if (estDuJour) duJour.push(opt);
      else autres.push(opt);
    }
    const base: { valeur: string; libelle: string; detail?: string; groupe?: string }[] = [
      { valeur: AUCUN_ELEMENT, libelle: t("blocages.chantierEntier") },
      ...duJour,
      ...autres,
    ];
    // Conserve proprement un ancien rattachement sur un parent si un blocage ouvert y était déjà lié.
    if (elementIdActuel && !base.some((o) => o.valeur === elementIdActuel)) {
      const lotLegacy = lots.find((l) => l.id === elementIdActuel);
      const ouvertLegacy = blocagesOuverts.find((b) => b.elementId === elementIdActuel);
      const nomLegacy =
        lotLegacy?.nom || ouvertLegacy?.elementLibelle || t("blocages.elementLegacy");
      base.push({
        valeur: elementIdActuel,
        libelle: nomLegacy,
        detail: lotLegacy?.code || undefined,
      });
    }
    return base;
  }, [activites, lots, blocagesOuverts, disambiguateurs, elementIdActuel, idsTachesJour, t]);

  const elementAffiche = optionsTaches.find(
    (o) => o.valeur === (courant?.elementId || AUCUN_ELEMENT),
  )?.libelle;
  const natureValide = NATURES_BLOCAGE.find((n) => n === courant?.nature);
  const descTrim = (courant?.description ?? "").trim();
  const descriptionAlerte = courant?.titre?.trim()
    ? `${courant.titre.trim()} — ${descTrim}`
    : descTrim;

  return (
    <li>
      <Collapsible
        open={estOuverte}
        onOpenChange={setOuverte}
        className={cn(
          "group/blc rounded-cadre border bg-card transition-colors",
          aErreur
            ? "border-erreur"
            : niveau === "BLOQUANT"
              ? "border-erreur/50"
              : "border-neutral-200",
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
                  className="size-4 shrink-0 text-neutral-400 transition-transform group-data-[state=open]/blc:rotate-90"
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-neutral-900">
                  {courant?.titre?.trim() || t("blocages.titre", { rang: rang + 1 })}
                </span>
                <span className="flex shrink-0 items-center gap-1.5">
                  {cleAlerte && <BadgeAlerte etat={alertes[cleAlerte]} />}
                  <Badge
                    variante={
                      niveau === "BLOQUANT"
                        ? "erreur"
                        : niveau === "SIGNIFICATIF"
                          ? "avertissement"
                          : "information"
                    }
                  >
                    {tEnum(`niveauBlocage.${niveau}`)}
                  </Badge>
                </span>
              </span>
              {(estSuivi || natureValide || (courant?.elementId && elementAffiche)) && (
                <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pl-6 text-xs text-neutral-500">
                  {estSuivi && (
                    <Badge variante="neutre">{t("blocages.suiviOuvertBadge")}</Badge>
                  )}
                  {natureValide && <span>{tEnum(`natureBlocage.${natureValide}`)}</span>}
                  {courant?.elementId && elementAffiche && (
                    <span className="truncate">{elementAffiche}</span>
                  )}
                </span>
              )}
            </button>
          </CollapsibleTrigger>

          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="shrink-0 text-erreur hover:bg-erreur-fond hover:text-erreur"
            aria-label={t("blocages.supprimer", { rang: rang + 1 })}
            onClick={onSupprimer}
          >
            <Trash2 aria-hidden="true" />
          </Button>
        </div>

        <CollapsibleContent className="border-t border-neutral-100 p-3">
          <div className="flex flex-col gap-3">
            <div className={RANGEE}>
              <ChampTexte
                name={`blocages.${rang}.titre`}
                libelle={t("blocages.titreChamp")}
                placeholder={t("blocages.titreExemple")}
              />
              {activites.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <span className="text-sm font-medium text-neutral-700">
                    {t("blocages.elementImpacte")}
                  </span>
                  <Combobox
                    options={optionsTaches}
                    valeur={courant?.elementId || AUCUN_ELEMENT}
                    onChange={(choisi) =>
                      setValue(
                        `blocages.${rang}.elementId`,
                        choisi === AUCUN_ELEMENT ? "" : choisi,
                        { shouldDirty: true },
                      )
                    }
                    placeholder={t("blocages.chantierEntier")}
                    largeur="pleine"
                  />
                </div>
              )}
            </div>

            <ChampPuces
              name={`blocages.${rang}.niveau`}
              libelle={t("blocages.niveau")}
              requis
              colonnes={3}
              options={NIVEAUX_BLOCAGE.map((valeur) => ({
                valeur,
                libelle: tEnum(`niveauBlocage.${valeur}`),
                detail: t(`blocages.details.${valeur}`),
                ton:
                  valeur === "MINEUR"
                    ? "information"
                    : valeur === "SIGNIFICATIF"
                      ? "avertissement"
                      : "erreur",
              }))}
            />

            <ChampPuces
              name={`blocages.${rang}.nature`}
              libelle={t("blocages.nature")}
              requis
              colonnes={3}
              options={NATURES_BLOCAGE.map((valeur) => ({
                valeur,
                libelle: tEnum(`natureBlocage.${valeur}`),
              }))}
            />

            <ChampTexte
              name={`blocages.${rang}.description`}
              libelle={t("blocages.description")}
              requis
              multiligne
              lignes={2}
              aide={t("incidents.compteur", {
                n: longueur,
                min: LONGUEUR_MIN_DESCRIPTION_INCIDENT,
              })}
            />

            <ChampTexte
              name={`blocages.${rang}.impact`}
              libelle={t("blocages.impact")}
              requis
              placeholder={t("blocages.impactExemple")}
            />

            {escalade && (
              <Signal ton={niveau === "BLOQUANT" ? "erreur" : "avertissement"} icone={<BellRing />}>
                {niveau === "BLOQUANT"
                  ? t("blocages.alerteBloquant")
                  : t("blocages.escalade", { role: tRole(escalade) })}
              </Signal>
            )}
            {courant?.cle && niveau === "BLOQUANT" && (
              <BoutonAlerteImmediate
                alerte={{
                  type: "BLOCAGE_BLOQUANT",
                  cle: `blocage:${courant.cle}`,
                  description: descriptionAlerte,
                }}
                longueurMesuree={longueur}
                alertes={alertes}
                enLigne={enLigne}
                onEnvoyerAlerte={onEnvoyerAlerte}
              />
            )}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

/* ------------------------------------------------------------------ *
 * Étape Photos et pièces jointes — 2 onglets compacts avec compteurs.
 * ------------------------------------------------------------------ */

type OngletPreuves = "photos" | "documents";

export function SectionPreuves({
  activites,
  lots,
}: {
  activites: ActivitePreparee[];
  lots: LotJournal[];
}) {
  const t = useTranslations("journal.saisie");
  const { control } = useFormContext<ValeursRapport>();
  const { errors } = useFormState<ValeursRapport>({
    control,
    name: ["photos", "piecesJointes"],
  });
  const nbPhotos = (useWatch({ control, name: "photos" }) ?? []).length;
  const nbPieces = (useWatch({ control, name: "piecesJointes" }) ?? []).length;

  const [ongletActif, setOngletActif] = useState<OngletPreuves>(() =>
    nbPhotos === 0 && nbPieces > 0 ? "documents" : "photos",
  );

  const onglets = [
    {
      cle: "photos" as const,
      libelle: t("photos.ongletPhotos"),
      compteur: t("fraction", { a: nbPhotos, b: PHOTOS_MAX }),
      actifCount: nbPhotos > 0,
      enErreur: Boolean(errors.photos),
    },
    {
      cle: "documents" as const,
      libelle: t("photos.ongletDocuments"),
      compteur: t("fraction", { a: nbPieces, b: PIECES_JOINTES_MAX }),
      actifCount: nbPieces > 0,
      enErreur: Boolean(errors.piecesJointes),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div
        role="tablist"
        aria-label={t("rubriques.photos")}
        className="grid grid-cols-2 gap-1 rounded-cadre border border-neutral-200 bg-neutral-50 p-1"
      >
        {onglets.map((onglet) => {
          const actif = ongletActif === onglet.cle;
          return (
            <button
              key={onglet.cle}
              type="button"
              role="tab"
              aria-selected={actif}
              onClick={() => setOngletActif(onglet.cle)}
              className={cn(
                "flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-saisie border-0 px-2.5 text-sm font-medium transition-colors",
                actif
                  ? "bg-card text-neutral-900 shadow-xs"
                  : "bg-transparent text-neutral-600 hover:text-neutral-900",
              )}
            >
              <span className="truncate">{onglet.libelle}</span>
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-xs tabular-nums",
                  onglet.enErreur
                    ? "bg-erreur-fond font-semibold text-erreur"
                    : actif && onglet.actifCount
                      ? "bg-primary-100 font-semibold text-primary-800"
                      : "bg-neutral-200/70 text-neutral-700",
                )}
              >
                {onglet.compteur}
              </span>
            </button>
          );
        })}
      </div>

      {ongletActif === "photos" ? (
        <SectionPhotos activites={activites} lots={lots} />
      ) : (
        <SectionPiecesJointes />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Les photos — jusqu'à 10 par rapport, légende requise et tâche feuille optionnelle.
 * ------------------------------------------------------------------ */

export function SectionPhotos({
  activites,
  lots,
}: {
  activites: ActivitePreparee[];
  lots: LotJournal[];
}) {
  const t = useTranslations("journal.saisie");
  const { control, setValue } = useFormContext<ValeursRapport>();
  const lignes = useFieldArray({ control, name: "photos", keyName: "idChamp" });
  const photos = useWatch({ control, name: "photos" });
  const rawActivites = useWatch({ control, name: "activites" });
  const [zoomCle, setZoomCle] = useState<string | null>(null);
  const erreur = useErreurSection("photos");
  const appareil = useRef<HTMLInputElement>(null);
  const galerie = useRef<HTMLInputElement>(null);
  const [traitement, setTraitement] = useState(0);
  const restantes = PHOTOS_MAX - photos.length - traitement;

  const idsTachesJour = useMemo(() => {
    const ids = new Set<string>();
    for (const [idx, act] of activites.entries()) {
      const l = rawActivites?.[idx];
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

  const parentsDisamb = useMemo(() => parentsDisambiguateurs(activites), [activites]);
  const optionsTaches = useMemo(() => {
    const aTachesJour = idsTachesJour.size > 0;
    const groupeJour = t("previsions.groupeTachesJour");
    const groupeAutres = t("previsions.groupeAutresTaches");
    const duJour: { valeur: string; libelle: string; detail?: string; groupe?: string }[] = [];
    const autres: { valeur: string; libelle: string; detail?: string; groupe?: string }[] = [];
    for (const act of activites) {
      const parent = parentsDisamb.get(act.activiteId);
      const detail = [act.code, parent].filter(Boolean).join(" · ");
      const estDuJour = idsTachesJour.has(act.activiteId);
      const opt = {
        valeur: act.activiteId,
        libelle: act.libelle,
        detail: detail || undefined,
        groupe: aTachesJour ? (estDuJour ? groupeJour : groupeAutres) : undefined,
      };
      if (estDuJour) duJour.push(opt);
      else autres.push(opt);
    }
    return [{ valeur: AUCUN_ELEMENT, libelle: t("photos.sansElement") }, ...duJour, ...autres];
  }, [activites, idsTachesJour, parentsDisamb, t]);
  const idsActivites = useMemo(
    () => new Set(activites.map((act) => act.activiteId)),
    [activites],
  );

  const photosAvecUrl = useMemo(
    () => photos.filter((p): p is typeof p & { url: string } => Boolean(p?.url)),
    [photos],
  );
  const indexZoom = zoomCle ? photosAvecUrl.findIndex((p) => p.cle === zoomCle) : -1;

  const ajouter = async (fichiers: FileList | null) => {
    if (!fichiers?.length) return;
    const retenus = Array.from(fichiers).slice(0, Math.max(0, restantes));
    if (retenus.length < fichiers.length) toast.error(t("photos.limite", { max: PHOTOS_MAX }));
    if (retenus.length === 0) return;
    setTraitement((n) => n + retenus.length);
    try {
      const resultats = await preparerLotPhotos(retenus);
      for (const res of resultats) {
        if (res.ok) {
          lignes.append(res.photo);
        } else if (res.raison === "photo_trop_lourde") {
          toast.error(t("photos.tropLourde", { nom: res.fichier.name }));
        } else {
          toast.error(t("photos.illisible", { nom: res.fichier.name }));
        }
      }
    } finally {
      setTraitement((n) => Math.max(0, n - retenus.length));
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {erreur && <Signal ton="erreur">{erreur}</Signal>}
      <div className="grid grid-cols-2 gap-2">
        <Button
          type="button"
          className="h-auto min-h-14 flex-col gap-1 py-2"
          onClick={() => appareil.current?.click()}
          disabled={restantes <= 0}
        >
          <Camera className="size-5" aria-hidden="true" />
          {t("photos.prendre")}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-auto min-h-14 flex-col gap-1 py-2"
          onClick={() => galerie.current?.click()}
          disabled={restantes <= 0}
        >
          <ImagePlus className="size-5" aria-hidden="true" />
          {t("photos.choisir")}
        </Button>
      </div>
      <input
        ref={appareil}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(evenement) => {
          void ajouter(evenement.target.files);
          evenement.target.value = "";
        }}
      />
      <input
        ref={galerie}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(evenement) => {
          void ajouter(evenement.target.files);
          evenement.target.value = "";
        }}
      />

      {(photos.length > 0 || traitement > 0) && (
        <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 lg:grid-cols-3">
          {lignes.fields.map((ligne, rang) => {
            const photo = photos[rang];
            if (!photo) return null;
            const lotAncien =
              photo.elementId && !idsActivites.has(photo.elementId)
                ? lots.find((l) => l.id === photo.elementId)
                : undefined;
            const optionsPhoto = lotAncien
              ? [
                  ...optionsTaches,
                  {
                    valeur: lotAncien.id,
                    libelle: lotAncien.nom,
                    detail: lotAncien.code || undefined,
                  },
                ]
              : optionsTaches;
            return (
              <li
                key={ligne.idChamp}
                className="overflow-hidden rounded-cadre border border-neutral-200 bg-card"
              >
                <div className="relative aspect-[4/3] bg-neutral-100">
                  {photo.url ? (
                    <button
                      type="button"
                      onClick={() => setZoomCle(photo.cle)}
                      aria-label={t("photos.agrandir", { rang: rang + 1 })}
                      className="group relative size-full cursor-pointer border-0 bg-transparent p-0"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photo.url}
                        alt={photo.legende || t("photos.alt", { rang: rang + 1 })}
                        className="size-full object-cover"
                      />
                      <span className="absolute bottom-2 left-2 inline-flex size-8 items-center justify-center rounded-full bg-neutral-950/70 text-white opacity-90 transition-opacity group-hover:opacity-100">
                        <Maximize2 className="size-4" aria-hidden="true" />
                      </span>
                    </button>
                  ) : (
                    <div className="flex size-full items-center justify-center text-neutral-400">
                      <Camera className="size-6" aria-hidden="true" />
                    </div>
                  )}
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon"
                    className="absolute top-2 right-2 size-9 rounded-full border border-neutral-200/80 bg-card/95 shadow-sm hover:bg-card"
                    aria-label={t("photos.supprimer", { rang: rang + 1 })}
                    onClick={() => lignes.remove(rang)}
                  >
                    <Trash2 className="size-4 text-erreur" aria-hidden="true" />
                  </Button>
                </div>
                <div className="flex flex-col gap-2.5 p-2.5">
                  <span className="flex items-center gap-1.5 text-xs text-neutral-500 tabular-nums">
                    {formaterHeure(photo.priseLe)}
                    {photo.latitude !== null ? (
                      <span className="inline-flex items-center gap-0.5 font-medium text-succes">
                        <MapPin className="size-3" aria-hidden="true" />
                        {t("photos.gps")}
                      </span>
                    ) : (
                      <span className="text-avertissement">{t("photos.sansGps")}</span>
                    )}
                  </span>
                  <FormField
                    control={control}
                    name={`photos.${rang}.legende`}
                    render={({ field }) => (
                      <FormItem className="gap-1">
                        <FormLabel className="text-xs text-neutral-700">
                          {t("photos.legendeLibelle")}
                          <Requis />
                        </FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            aria-label={t("photos.legende", { rang: rang + 1 })}
                            placeholder={t("photos.legendeExemple")}
                            className="h-9 text-sm"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  {(activites.length > 0 || lotAncien) && (
                    <Combobox
                      taille="sm"
                      options={optionsPhoto}
                      valeur={photo.elementId || AUCUN_ELEMENT}
                      onChange={(choisi) =>
                        setValue(
                          `photos.${rang}.elementId`,
                          choisi === AUCUN_ELEMENT ? null : choisi,
                          { shouldDirty: true },
                        )
                      }
                      placeholder={t("photos.sansElement")}
                      aria-label={t("photos.elementRattache")}
                      className="text-xs"
                    />
                  )}
                </div>
              </li>
            );
          })}
          {Array.from({ length: traitement }, (_, rang) => (
            <li
              key={`traitement-${rang}`}
              className="flex aspect-[4/3] items-center justify-center rounded-cadre border border-dashed border-neutral-300 text-neutral-500"
            >
              <LoaderCircle className="size-5 animate-spin" aria-label={t("photos.traitement")} />
            </li>
          ))}
        </ul>
      )}
      <VisionneusePhotos
        photos={photosAvecUrl.map((p) => {
          const elem =
            activites.find((a) => a.activiteId === p.elementId)?.libelle ??
            lots.find((l) => l.id === p.elementId)?.nom ??
            null;
          return {
            id: p.cle,
            url: p.url,
            legende: p.legende ?? "",
            elementLibelle: elem,
            heure: p.priseLe ? formaterHeure(p.priseLe) : "",
            latitude: p.latitude ?? null,
            longitude: p.longitude ?? null,
          };
        })}
        indexInitial={indexZoom >= 0 ? indexZoom : 0}
        ouverte={indexZoom >= 0}
        onFermer={() => setZoomCle(null)}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Les documents joints — jusqu'à 5 Mo par fichier, aperçu direct et glisser-déposer.
 * ------------------------------------------------------------------ */

export function SectionPiecesJointes() {
  const t = useTranslations("journal.saisie");
  const { control } = useFormContext<ValeursRapport>();
  const lignes = useFieldArray({ control, name: "piecesJointes", keyName: "idChamp" });
  const pieces = useWatch({ control, name: "piecesJointes" });
  const erreur = useErreurSection("piecesJointes");
  const selecteur = useRef<HTMLInputElement>(null);
  const [traitement, setTraitement] = useState(0);
  const [survolDepot, setSurvolDepot] = useState(false);
  const [apercuPiece, setApercuPiece] = useState<CibleApercuDocument | null>(null);
  const restantes = PIECES_JOINTES_MAX - pieces.length - traitement;
  const tailleMo = TAILLE_MAX_PIECE_JOINTE / OCTETS_PAR_MO;

  const ajouter = async (fichiers: FileList | File[] | null) => {
    const liste = fichiers ? Array.from(fichiers) : [];
    if (liste.length === 0) return;
    const retenus = liste.slice(0, Math.max(0, restantes));
    if (retenus.length < liste.length) toast.error(t("piecesJointes.limite", { max: PIECES_JOINTES_MAX }));
    for (const fichier of retenus) {
      if (!estDocumentAccepte(fichier.name)) {
        toast.error(t("piecesJointes.nonDocument", { nom: fichier.name }));
        continue;
      }
      if (fichier.size <= 0) {
        toast.error(t("piecesJointes.vide", { nom: fichier.name }));
        continue;
      }
      if (fichier.size > TAILLE_MAX_PIECE_JOINTE) {
        toast.error(t("piecesJointes.tropLourd", { nom: fichier.name, taille: tailleMo }));
        continue;
      }
      setTraitement((n) => n + 1);
      try {
        lignes.append(await lirePieceJointe(fichier));
      } catch (err) {
        if (err instanceof Error && err.message === "fichier_vide") {
          toast.error(t("piecesJointes.vide", { nom: fichier.name }));
        } else {
          toast.error(t("piecesJointes.illisible", { nom: fichier.name }));
        }
      } finally {
        setTraitement((n) => Math.max(0, n - 1));
      }
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {erreur && <Signal ton="erreur">{erreur}</Signal>}
      {(pieces.length > 0 || traitement > 0) && (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {lignes.fields.map((ligne, rang) => {
            const piece = pieces[rang];
            if (!piece) return null;
            return (
              <li
                key={ligne.idChamp}
                className="flex items-center gap-2.5 rounded-cadre border border-neutral-200 bg-card p-2.5"
              >
                <FileText className="size-5 shrink-0 text-neutral-500" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-neutral-900">
                    {piece.nom}
                  </span>
                  <span className="block text-xs text-neutral-500 tabular-nums">
                    {t("piecesJointes.taille", {
                      valeur: formaterQuantite(Math.max(1, Math.ceil(piece.taille / 1024))),
                    })}
                  </span>
                </span>
                {piece.url && (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="size-9 shrink-0"
                    aria-label={t("piecesJointes.apercu", { nom: piece.nom })}
                    title={t("piecesJointes.apercu", { nom: piece.nom })}
                    onClick={() =>
                      setApercuPiece({
                        id: piece.cle,
                        nom: piece.nom,
                        nomFichier: piece.nom,
                        mimeType: piece.type || undefined,
                        urlDirecte: piece.url,
                      })
                    }
                  >
                    <Eye className="size-4" aria-hidden="true" />
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-9 shrink-0 text-erreur hover:bg-erreur-fond hover:text-erreur"
                  aria-label={t("piecesJointes.supprimer", { nom: piece.nom })}
                  onClick={() => lignes.remove(rang)}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </Button>
              </li>
            );
          })}
          {traitement > 0 && (
            <li className="flex items-center justify-center rounded-cadre border border-dashed border-neutral-300 p-3 text-neutral-500">
              <LoaderCircle className="size-5 animate-spin" aria-label={t("piecesJointes.traitement")} />
            </li>
          )}
        </ul>
      )}

      <div
        onDragOver={(e) => {
          if (restantes <= 0) return;
          e.preventDefault();
          if (!survolDepot) setSurvolDepot(true);
        }}
        onDragLeave={(e) => {
          if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
          setSurvolDepot(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setSurvolDepot(false);
          if (restantes <= 0) return;
          void ajouter(e.dataTransfer.files);
        }}
        className={cn(
          "rounded-cadre border border-dashed transition-colors",
          survolDepot
            ? "border-primary-500 bg-primary-50/70"
            : "border-neutral-300 bg-neutral-50/60 hover:border-primary-400 hover:bg-primary-50/30",
          restantes <= 0 && "opacity-60",
        )}
      >
        <button
          type="button"
          onClick={() => selecteur.current?.click()}
          disabled={restantes <= 0}
          className="flex w-full cursor-pointer flex-col items-center justify-center gap-1.5 border-0 bg-transparent px-4 py-5 text-center disabled:cursor-not-allowed"
        >
          <span className="inline-flex size-9 items-center justify-center rounded-full bg-primary-50 text-primary-700">
            {survolDepot ? (
              <Upload className="size-4" aria-hidden="true" />
            ) : (
              <Paperclip className="size-4" aria-hidden="true" />
            )}
          </span>
          <span className="text-sm font-medium text-neutral-900">
            {t("piecesJointes.zoneDeposer")}
          </span>
          <span className="text-xs text-neutral-500">
            {t("piecesJointes.consigneZone", { taille: tailleMo, max: PIECES_JOINTES_MAX })}
          </span>
        </button>
      </div>

      <input
        ref={selecteur}
        type="file"
        accept={EXTENSIONS_DOCUMENT.join(",")}
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(evenement) => {
          void ajouter(evenement.target.files);
          evenement.target.value = "";
        }}
      />

      <VisionneuseDocumentModal
        cible={apercuPiece}
        onFermer={() => setApercuPiece(null)}
      />
    </div>
  );
}
