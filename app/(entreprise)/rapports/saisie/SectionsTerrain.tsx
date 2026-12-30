"use client";

import {
  Check,
  ChevronRight,
  Layers,
  Plus,
  Search,
  TriangleAlert,
  Users,
  X,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { useFormContext, useFormState, useWatch } from "react-hook-form";

import { Badge } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { afficherRechercheListe } from "@/components/ui/champ-variantes";
import { Checkbox } from "@/components/ui/checkbox";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  avancementSaisi,
  cumulSaisi,
  depassePrevu,
  feuilleAvanceeSaisie,
  parentsDisambiguateurs,
} from "@/features/chantier";
import type { ActivitePreparee, EquipeDuJour, MesureFeuilleSaisie } from "@/features/chantier";
import { estRenseigne, versNombre, type ValeursRapport } from "@/features/chantier/validations";
import { formaterQuantite } from "@/lib/format";
import { cn } from "@/lib/utils";

import {
  CHAMP,
  ChampTexte,
  RANGEE,
  Requis,
  Signal,
  SousRubrique,
  useErreurSection,
} from "./elementsSaisie";

const RACCOURCIS_POURCENT = [5, 10, 25] as const;

function normaliserRecherche(valeur: string): string {
  return valeur
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function useUnite() {
  const tUnites = useTranslations("projets.lotsActivites.unites");
  const t = useTranslations("journal.saisie");
  return (activite: Pick<ActivitePreparee, "unite"> | undefined) =>
    activite?.unite ? tUnites(activite.unite) : t("avancement.unitePourcent");
}

function mesureDeLigne(
  ligne: ValeursRapport["activites"][number] | undefined,
): MesureFeuilleSaisie {
  return {
    quantiteJour: versNombre(ligne?.quantiteJour ?? ""),
    pourcentageJour: versNombre(ligne?.pourcentageJour ?? ""),
    jalonAtteint: Boolean(ligne?.jalonAtteint),
  };
}

function ligneRenseignee(ligne: ValeursRapport["activites"][number] | undefined): boolean {
  if (!ligne) return false;
  return (
    estRenseigne(ligne.quantiteJour) ||
    estRenseigne(ligne.pourcentageJour) ||
    Boolean(ligne.jalonAtteint) ||
    estRenseigne(ligne.localisation) ||
    estRenseigne(ligne.observation)
  );
}

/**
 * Saisie directe des tâches feuilles (sans emboîtement par parents).
 * Chaque tâche affiche uniquement son nom court ; un repère parent minimal n'apparaît
 * qu'en cas d'homonymie exacte entre deux tâches du chantier.
 */
export function SectionAvancement({
  activites,
  equipes,
}: {
  activites: ActivitePreparee[];
  equipes: EquipeDuJour[];
}) {
  const t = useTranslations("journal.saisie");
  const { control, getValues, setValue, clearErrors } = useFormContext<ValeursRapport>();
  const { errors } = useFormState<ValeursRapport>({ control, name: "activites" });
  const rawValeurs = useWatch({ control, name: "activites" });
  const valeurs = useMemo(() => rawValeurs ?? [], [rawValeurs]);
  const erreurActivites = useErreurSection("activites");

  const disambiguateurs = useMemo(() => parentsDisambiguateurs(activites), [activites]);

  const indexees = useMemo(
    () => activites.map((activite, rang) => ({ activite, rang })),
    [activites],
  );
  const duPoste = useMemo(
    () => indexees.filter(({ activite }) => activite.correspondAuPoste !== false),
    [indexees],
  );
  const autresPostes = useMemo(
    () => indexees.filter(({ activite }) => activite.correspondAuPoste === false),
    [indexees],
  );
  const ordonnees = useMemo(() => [...duPoste, ...autresPostes], [duPoste, autresPostes]);

  const [affichees, setAffichees] = useState<Set<string>>(() => {
    const lignes = getValues("activites");
    const initiales = new Set<string>();
    for (const { activite, rang } of indexees) {
      if (ligneRenseignee(lignes[rang])) {
        initiales.add(activite.activiteId);
        continue;
      }
      if (activite.correspondAuPoste === false) continue;
      if (activite.attendueCeJour || duPoste.length === 1) {
        initiales.add(activite.activiteId);
      }
    }
    return initiales;
  });

  const [ouvertes, setOuvertes] = useState<Set<string>>(() => {
    const lignes = getValues("activites");
    const candidates = indexees.filter(({ activite, rang }) => {
      if (ligneRenseignee(lignes[rang])) return true;
      if (activite.correspondAuPoste === false) return false;
      return activite.attendueCeJour || duPoste.length === 1;
    });
    if (candidates.length <= 3) {
      return new Set(candidates.map(({ activite }) => activite.activiteId));
    }
    return new Set(
      candidates
        .filter(({ rang }) => ligneRenseignee(lignes[rang]))
        .map(({ activite }) => activite.activiteId),
    );
  });

  const [ajoutOuvert, setAjoutOuvert] = useState(false);
  const [filtreTexte, setFiltreTexte] = useState("");

  const visibles = ordonnees.filter(
    ({ activite, rang }) =>
      affichees.has(activite.activiteId) || Boolean(errors.activites?.[rang]),
  );
  const idsVisibles = new Set(visibles.map(({ activite }) => activite.activiteId));
  const autresPostesCaches = autresPostes.filter(
    ({ activite }) => !idsVisibles.has(activite.activiteId),
  );

  const afficherFiltre = afficherRechercheListe(visibles.length);
  const visiblesFiltrees = useMemo(() => {
    const requete = normaliserRecherche(filtreTexte);
    if (!requete) return visibles;
    return visibles.filter(({ activite }) => {
      const parent = disambiguateurs.get(activite.activiteId) ?? "";
      return (
        normaliserRecherche(activite.libelle).includes(requete) ||
        normaliserRecherche(activite.code).includes(requete) ||
        normaliserRecherche(parent).includes(requete)
      );
    });
  }, [visibles, filtreTexte, disambiguateurs]);

  const nbAvancees = indexees.filter(({ activite, rang }) =>
    feuilleAvanceeSaisie(activite, mesureDeLigne(valeurs[rang])),
  ).length;

  const basculerOuverte = (activiteId: string, etat: boolean) => {
    setOuvertes((actuelles) => {
      const suivantes = new Set(actuelles);
      if (etat) suivantes.add(activiteId);
      else suivantes.delete(activiteId);
      return suivantes;
    });
  };

  const retirerTache = (activiteId: string, rang: number) => {
    const options = { shouldDirty: true } as const;
    setValue(`activites.${rang}.quantiteJour`, "", options);
    setValue(`activites.${rang}.pourcentageJour`, "", options);
    setValue(`activites.${rang}.jalonAtteint`, false, options);
    setValue(`activites.${rang}.localisation`, "", options);
    setValue(`activites.${rang}.observation`, "", options);
    setValue(`activites.${rang}.equipeIds`, [], options);
    setValue(`activites.${rang}.journaliersAffectes`, false, options);
    clearErrors(`activites.${rang}`);
    setAffichees((actuelles) => {
      const suivantes = new Set(actuelles);
      suivantes.delete(activiteId);
      return suivantes;
    });
    setOuvertes((actuelles) => {
      const suivantes = new Set(actuelles);
      suivantes.delete(activiteId);
      return suivantes;
    });
  };

  const basculerDepuisSelecteur = (activiteId: string) => {
    const cible = indexees.find(({ activite }) => activite.activiteId === activiteId);
    if (!cible) return;
    if (idsVisibles.has(activiteId)) {
      retirerTache(activiteId, cible.rang);
      return;
    }
    setAffichees((actuelles) => {
      const suivantes = new Set(actuelles);
      suivantes.add(activiteId);
      return suivantes;
    });
    basculerOuverte(activiteId, true);
  };

  return (
    <SousRubrique erreur={erreurActivites}>
      {activites.length === 0 ? (
        <Signal ton="avertissement">{t("avancement.aucuneActivite")}</Signal>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-neutral-600 tabular-nums">
              {t("avancement.tachesCompteur", {
                avancees: nbAvancees,
                affichees: visibles.length,
                total: activites.length,
              })}
            </span>
            <SelecteurAjoutTache
              ouvert={ajoutOuvert}
              onOuvrir={setAjoutOuvert}
              libelle={t("avancement.ajouterActivite")}
              recherche={t("avancement.rechercherActivite")}
              aucunResultat={t("avancement.aucuneActiviteTrouvee")}
              options={ordonnees.map(({ activite }) => {
                const parent = disambiguateurs.get(activite.activiteId) ?? null;
                const avDetail = t("avancement.activiteAvancement", {
                  avancement: avancementSaisi(activite, null),
                  theorique: activite.avancementTheorique,
                });
                const detail =
                  activite.correspondAuPoste === false && activite.postesAutorisesLibelles?.length
                    ? t("avancement.detailAutrePoste", {
                        postes: activite.postesAutorisesLibelles.join(", "),
                        detail: avDetail,
                      })
                    : avDetail;
                return {
                  id: activite.activiteId,
                  code: activite.code,
                  titre: activite.libelle,
                  parent,
                  detail,
                  choisi: idsVisibles.has(activite.activiteId),
                };
              })}
              onBasculer={basculerDepuisSelecteur}
            />
          </div>

          {afficherFiltre && (
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-neutral-400"
                aria-hidden="true"
              />
              <Input
                value={filtreTexte}
                onChange={(e) => setFiltreTexte(e.target.value)}
                placeholder={t("avancement.filtrerAffichees")}
                aria-label={t("avancement.filtrerAffichees")}
                className={cn(CHAMP, "pl-9")}
              />
            </div>
          )}

          {visibles.length === 0 ? (
            <button
              type="button"
              onClick={() => setAjoutOuvert(true)}
              className="flex w-full cursor-pointer flex-col items-center gap-1 rounded-cadre border border-dashed border-neutral-300 bg-neutral-50 px-4 py-6 text-center transition-colors hover:bg-neutral-100"
            >
              <Layers className="size-5 text-neutral-400" aria-hidden="true" />
              <span className="text-sm font-medium text-neutral-700">
                {t("avancement.aucuneActiviteChoisie")}
              </span>
              <span className="text-xs text-neutral-500">
                {t("avancement.aucuneActiviteChoisieAide")}
              </span>
            </button>
          ) : visiblesFiltrees.length === 0 ? (
            <p className="m-0 py-3 text-center text-xs text-neutral-500">
              {t("avancement.aucuneActiviteTrouvee")}
            </p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
              {visiblesFiltrees.map(({ activite, rang }) => (
                <CarteTache
                  key={activite.activiteId}
                  activite={activite}
                  rang={rang}
                  parentDisambig={disambiguateurs.get(activite.activiteId) ?? null}
                  equipes={equipes}
                  ouverte={ouvertes.has(activite.activiteId)}
                  onBasculerOuverte={(etat) => basculerOuverte(activite.activiteId, etat)}
                  onRetirer={() => retirerTache(activite.activiteId, rang)}
                />
              ))}
            </ul>
          )}

          {autresPostesCaches.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-cadre border border-dashed border-neutral-300 bg-neutral-50/70 px-3 py-2 text-xs text-neutral-600">
              <span>{t("avancement.autresPostesMasques", { n: autresPostesCaches.length })}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                onClick={() =>
                  setAffichees((actuelles) => {
                    const suivantes = new Set(actuelles);
                    for (const { activite } of autresPostesCaches) {
                      suivantes.add(activite.activiteId);
                    }
                    return suivantes;
                  })
                }
              >
                {t("avancement.afficherAutresPostes")}
              </Button>
            </div>
          )}
        </>
      )}
    </SousRubrique>
  );
}

function CarteTache({
  activite,
  rang,
  parentDisambig,
  equipes,
  ouverte,
  onBasculerOuverte,
  onRetirer,
}: {
  activite: ActivitePreparee;
  rang: number;
  parentDisambig: string | null;
  equipes: EquipeDuJour[];
  ouverte: boolean;
  onBasculerOuverte: (etat: boolean) => void;
  onRetirer: () => void;
}) {
  const t = useTranslations("journal.saisie");
  const unite = useUnite();
  const { control, setValue } = useFormContext<ValeursRapport>();
  const { errors } = useFormState<ValeursRapport>({ control, name: `activites.${rang}` });
  const erreurLigne = errors.activites?.[rang];
  const aErreur = Boolean(erreurLigne);
  const aErreurDetails = Boolean(erreurLigne?.localisation || erreurLigne?.observation);

  const ligne = useWatch({ control, name: `activites.${rang}` });
  const mesure = mesureDeLigne(ligne);
  const avancement = avancementSaisi(activite, mesure);
  const depasse = depassePrevu(activite, mesure.quantiteJour);
  const enRetard = avancement < activite.avancementTheorique;
  const aAvance = feuilleAvanceeSaisie(activite, mesure);

  const aDetails = Boolean(
    estRenseigne(ligne?.localisation ?? "") || estRenseigne(ligne?.observation ?? ""),
  );
  const [detailsOuverts, setDetailsOuverts] = useState(aDetails);
  const afficherDetails = detailsOuverts || aDetails || aErreurDetails;
  const estOuverte = ouverte || aErreur;

  const gainPourcent =
    activite.modeMesure === "POURCENTAGE" &&
    mesure.pourcentageJour !== null &&
    mesure.pourcentageJour > activite.pourcentageVeille
      ? Math.round((mesure.pourcentageJour - activite.pourcentageVeille) * 10) / 10
      : null;

  const resumeLigne = (() => {
    if (activite.modeMesure === "QUANTITE" && (mesure.quantiteJour ?? 0) > 0) {
      return t("avancement.resumeCarteQuantite", {
        quantite: formaterQuantite(mesure.quantiteJour ?? 0),
        unite: unite(activite),
      });
    }
    if (activite.modeMesure === "POURCENTAGE" && gainPourcent !== null) {
      return t("avancement.resumeCartePourcent", { gain: formaterQuantite(gainPourcent) });
    }
    if (activite.modeMesure === "JALON" && mesure.jalonAtteint) {
      return t("avancement.resumeCarteJalon");
    }
    if (estRenseigne(ligne?.observation ?? "")) {
      return t("avancement.resumeCarteObservee");
    }
    return null;
  })();

  const raccourcisPct = RACCOURCIS_POURCENT.filter(
    (delta) => activite.pourcentageVeille + delta < 100,
  );

  return (
    <li>
      <Collapsible
        open={estOuverte}
        onOpenChange={onBasculerOuverte}
        className={cn(
          "group/tache rounded-cadre border bg-card transition-colors",
          aErreur
            ? "border-erreur"
            : aAvance
              ? "border-primary-300"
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
                  className="size-4 shrink-0 text-neutral-400 transition-transform group-data-[state=open]/tache:rotate-90"
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-neutral-900">
                  {activite.libelle}
                </span>
                <span
                  className={cn(
                    "shrink-0 text-xs font-semibold tabular-nums",
                    enRetard ? "text-avertissement" : "text-succes",
                  )}
                >
                  {t("pourcent", { valeur: avancement })}
                </span>
              </span>

              <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pl-6 text-xs text-neutral-500">
                {activite.code && <span className="tabular-nums">{activite.code}</span>}
                {parentDisambig && <span className="truncate">{parentDisambig}</span>}
                {resumeLigne && (
                  <span className="font-medium text-primary-700 tabular-nums">{resumeLigne}</span>
                )}
                {activite.correspondAuPoste === false && (
                  <Badge variante="neutre">
                    {activite.postesAutorisesLibelles?.length
                      ? t("avancement.autrePosteLibelle", {
                          postes: activite.postesAutorisesLibelles.join(", "),
                        })
                      : t("avancement.autrePoste")}
                  </Badge>
                )}
              </span>
            </button>
          </CollapsibleTrigger>

          {aErreur && (
            <TriangleAlert className="size-4 shrink-0 text-erreur" aria-label={t("sectionEnErreur")} />
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="shrink-0 text-neutral-400 hover:bg-erreur-fond hover:text-erreur"
            aria-label={t("avancement.retirerActivite", { code: activite.code || activite.libelle })}
            onClick={onRetirer}
          >
            <X aria-hidden="true" />
          </Button>
        </div>

        <CollapsibleContent className="border-t border-neutral-100 p-3">
          <div className="flex flex-col gap-3">
            {activite.modeMesure === "QUANTITE" && (
              <div className="flex flex-col gap-2">
                <p className="m-0 text-xs text-neutral-500 tabular-nums">
                  {t("avancement.repere", {
                    veille: formaterQuantite(activite.cumulVeille),
                    cumul: formaterQuantite(cumulSaisi(activite, mesure.quantiteJour)),
                    prevu: formaterQuantite(activite.quantitePrevue),
                    unite: unite(activite),
                    theorique: activite.avancementTheorique,
                  })}
                </p>
                <div className="w-full sm:max-w-xs">
                  <ChampTexte
                    name={`activites.${rang}.quantiteJour`}
                    libelle={t("avancement.quantiteJour")}
                    inputMode="decimal"
                    suffixe={unite(activite)}
                    placeholder="0"
                  />
                </div>
              </div>
            )}

            {activite.modeMesure === "POURCENTAGE" && (
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-500 tabular-nums">
                  <span>
                    {t("avancement.reperePourcentage", {
                      veille: formaterQuantite(activite.pourcentageVeille),
                      cumul: formaterQuantite(avancement),
                      theorique: activite.avancementTheorique,
                    })}
                  </span>
                  {gainPourcent !== null && (
                    <Badge variante="succes" className="tabular-nums">
                      {t("avancement.gainJourPourcent", { gain: formaterQuantite(gainPourcent) })}
                    </Badge>
                  )}
                </div>
                <div className="w-full sm:max-w-xs">
                  <ChampTexte
                    name={`activites.${rang}.pourcentageJour`}
                    libelle={t("avancement.pourcentageJour")}
                    inputMode="decimal"
                    suffixe={t("unites.pourcent")}
                    placeholder={formaterQuantite(activite.pourcentageVeille)}
                  />
                </div>
                {activite.pourcentageVeille < 100 && (
                  <div className="flex flex-wrap gap-1.5">
                    {raccourcisPct.map((delta) => {
                      const cible =
                        Math.round((activite.pourcentageVeille + delta) * 10) / 10;
                      const actif = mesure.pourcentageJour === cible;
                      return (
                        <button
                          key={delta}
                          type="button"
                          onClick={() =>
                            setValue(
                              `activites.${rang}.pourcentageJour`,
                              String(cible).replace(".", ","),
                              { shouldDirty: true, shouldValidate: true },
                            )
                          }
                          className={cn(
                            "min-h-9 cursor-pointer rounded-md border px-2.5 text-xs font-medium tabular-nums transition-colors",
                            "focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                            actif
                              ? "border-primary-500 bg-primary-50 text-primary-800"
                              : "border-neutral-200 bg-card text-neutral-700 hover:bg-neutral-50",
                          )}
                        >
                          {t("avancement.raccourciPlusPourcent", { delta })}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() =>
                        setValue(`activites.${rang}.pourcentageJour`, "100", {
                          shouldDirty: true,
                          shouldValidate: true,
                        })
                      }
                      className={cn(
                        "min-h-9 cursor-pointer rounded-md border px-2.5 text-xs font-medium tabular-nums transition-colors",
                        "focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                        mesure.pourcentageJour === 100
                          ? "border-primary-500 bg-primary-50 text-primary-800"
                          : "border-neutral-200 bg-card text-neutral-700 hover:bg-neutral-50",
                      )}
                    >
                      {t("avancement.raccourciCentPourcent")}
                    </button>
                  </div>
                )}
              </div>
            )}

            {activite.modeMesure === "JALON" && (
              <div className="flex flex-col gap-2">
                <p className="m-0 text-xs text-neutral-500 tabular-nums">
                  {t("avancement.repereJalon", { theorique: activite.avancementTheorique })}
                </p>
                <FormField
                  control={control}
                  name={`activites.${rang}.jalonAtteint`}
                  render={({ field }) => (
                    <FormItem className="gap-1.5">
                      <FormLabel>{t("avancement.statutJalon")}</FormLabel>
                      <FormControl>
                        <label
                          className={cn(
                            "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2 text-sm font-medium transition-colors sm:max-w-sm",
                            field.value
                              ? "border-succes bg-succes-fond text-succes"
                              : "border-neutral-200 bg-card text-neutral-700 hover:bg-neutral-50",
                          )}
                        >
                          <Checkbox
                            checked={Boolean(field.value)}
                            onCheckedChange={(coche) => field.onChange(coche === true)}
                            className="size-5 shrink-0"
                          />
                          <span>{t("avancement.jalonAtteint")}</span>
                        </label>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            )}

            <ChampEquipesActivite
              rang={rang}
              activite={activite}
              equipes={equipes}
              requis={aAvance}
            />

            {depasse && (
              <Signal ton="avertissement" icone={<TriangleAlert />}>
                {t("avancement.depassement")}
              </Signal>
            )}

            {afficherDetails ? (
              <div className={cn(RANGEE, "border-t border-neutral-100 pt-3")}>
                <ChampTexte
                  name={`activites.${rang}.localisation`}
                  libelle={t("avancement.localisation")}
                  placeholder={t("avancement.localisationExemple")}
                />
                <ChampTexte
                  name={`activites.${rang}.observation`}
                  libelle={t("avancement.observation")}
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setDetailsOuverts(true)}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1 self-start border-0 bg-transparent p-0 text-xs font-medium text-primary-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <Plus className="size-3.5" aria-hidden="true" />
                {t("avancement.ajouterDetails")}
              </button>
            )}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

/**
 * Équipes affectées à la tâche (synchronisées en direct avec l'étape Équipes)
 * + bloc global Journaliers (hors équipes) uniquement lorsqu'il est activé à l'étape 2.
 */
function ChampEquipesActivite({
  rang,
  activite,
  equipes,
  requis,
}: {
  rang: number;
  activite: ActivitePreparee;
  equipes: EquipeDuJour[];
  requis: boolean;
}) {
  const t = useTranslations("journal.saisie");
  const { control } = useFormContext<ValeursRapport>();
  const affectees = equipes.filter((equipe) => activite.equipesAffectees.includes(equipe.equipeId));
  const equipesPointees = useWatch({ control, name: "equipes" });
  const journaliers = useWatch({ control, name: "journaliers" });

  const activesIds = useMemo(() => {
    const ids = new Set<string>();
    for (const eq of equipesPointees ?? []) {
      const h = versNombre(eq.heures ?? "");
      if ((eq.presents.length > 0 || eq.manawasPresents) && h !== null && h > 0) {
        ids.add(eq.equipeId);
      }
    }
    return ids;
  }, [equipesPointees]);

  const journaliersActifs = Boolean(journaliers?.actifs);
  const journaliersValides =
    journaliersActifs && (versNombre(journaliers?.heures ?? "") ?? 0) > 0;

  // Afficher d'abord les équipes actives aujourd'hui, puis celles à 0 présent.
  const affecteesTriees = useMemo(
    () =>
      [...affectees].sort((a, b) => {
        const aAct = activesIds.has(a.equipeId);
        const bAct = activesIds.has(b.equipeId);
        if (aAct === bAct) return 0;
        return aAct ? -1 : 1;
      }),
    [affectees, activesIds],
  );

  return (
    <FormField
      control={control}
      name={`activites.${rang}.journaliersAffectes`}
      render={({ field: champJournaliers }) => {
        const journaliersChoisis = Boolean(champJournaliers.value);
        const afficherJournaliers = journaliersActifs || journaliersChoisis;

        return (
          <FormField
            control={control}
            name={`activites.${rang}.equipeIds`}
            render={({ field, fieldState }) => {
              const choisies: string[] = Array.isArray(field.value) ? field.value : [];
              const basculerEquipe = (equipeId: string) => {
                const suivante = choisies.includes(equipeId)
                  ? choisies.filter((id) => id !== equipeId)
                  : [...choisies, equipeId];
                field.onChange(suivante);
              };
              const aUnIntervenantValide =
                choisies.some((id) => activesIds.has(id)) ||
                (journaliersChoisis && journaliersValides);
              const selectionInactive =
                requis &&
                (choisies.length > 0 || journaliersChoisis) &&
                !aUnIntervenantValide;
              const invalide = Boolean(fieldState.error) && !journaliersChoisis;

              return (
                <FormItem className="gap-1.5">
                  <FormLabel className="flex items-center gap-1.5">
                    <Users className="size-3.5 text-neutral-500" aria-hidden="true" />
                    <span>{t("avancement.equipesIntervenantes")}</span>
                    {requis && <Requis />}
                  </FormLabel>
                  {affecteesTriees.length === 0 && !afficherJournaliers ? (
                    <Signal ton="avertissement">{t("avancement.aucuneEquipeAffectee")}</Signal>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {affecteesTriees.map((equipe) => {
                        const choisie = choisies.includes(equipe.equipeId);
                        const active = activesIds.has(equipe.equipeId);
                        return (
                          <button
                            key={equipe.equipeId}
                            type="button"
                            aria-pressed={choisie}
                            onClick={() => basculerEquipe(equipe.equipeId)}
                            className={cn(
                              "inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                              "focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                              choisie
                                ? active
                                  ? "border-primary-500 bg-primary-50 text-primary-800"
                                  : "border-avertissement bg-avertissement-fond text-avertissement"
                                : active
                                  ? cn(
                                      "bg-card text-neutral-800 hover:bg-neutral-50",
                                      invalide ? "border-erreur" : "border-neutral-300",
                                    )
                                  : "border-dashed border-neutral-200 bg-neutral-50 text-neutral-500 hover:bg-neutral-100",
                            )}
                          >
                            {choisie && <Check className="size-3.5 shrink-0" aria-hidden="true" />}
                            <span>
                              {active
                                ? equipe.nom
                                : t("avancement.equipeZeroPresent", { nom: equipe.nom })}
                            </span>
                          </button>
                        );
                      })}

                      {afficherJournaliers && (
                        <button
                          type="button"
                          aria-pressed={journaliersChoisis}
                          onClick={() => champJournaliers.onChange(!journaliersChoisis)}
                          className={cn(
                            "inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                            "focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                            journaliersChoisis
                              ? journaliersValides
                                ? "border-primary-500 bg-primary-50 text-primary-800"
                                : "border-avertissement bg-avertissement-fond text-avertissement"
                              : cn(
                                  "bg-card text-neutral-800 hover:bg-neutral-50",
                                  invalide ? "border-erreur" : "border-neutral-300",
                                ),
                          )}
                        >
                          {journaliersChoisis && (
                            <Check className="size-3.5 shrink-0" aria-hidden="true" />
                          )}
                          <span>{t("avancement.journaliersDuChantier")}</span>
                        </button>
                      )}
                    </div>
                  )}
                  {selectionInactive && !fieldState.error && (
                    <p className="m-0 text-xs text-avertissement">
                      {t("avancement.avertissementEquipeInactive")}
                    </p>
                  )}
                  <FormMessage />
                </FormItem>
              );
            }}
          />
        );
      }}
    />
  );
}

function SelecteurAjoutTache({
  ouvert,
  onOuvrir,
  libelle,
  recherche,
  aucunResultat,
  options,
  onBasculer,
}: {
  ouvert: boolean;
  onOuvrir: (ouvert: boolean) => void;
  libelle: string;
  recherche: string;
  aucunResultat: string;
  options: {
    id: string;
    code: string;
    titre: string;
    parent: string | null;
    detail: string;
    choisi: boolean;
  }[];
  onBasculer: (id: string) => void;
}) {
  return (
    <Popover open={ouvert} onOpenChange={onOuvrir}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-expanded={ouvert}
          className="border-primary-200 bg-primary-50 text-primary-700 hover:border-primary-300 hover:bg-primary-100 hover:text-primary-800"
        >
          <Plus aria-hidden="true" />
          {libelle}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-96 max-w-[calc(100vw-2rem)] p-0" align="end" collisionPadding={8}>
        <Command shouldFilter={afficherRechercheListe(options.length)}>
          {afficherRechercheListe(options.length) && <CommandInput placeholder={recherche} />}
          <CommandList>
            <CommandEmpty>{aucunResultat}</CommandEmpty>
            <CommandGroup>
              {options.map((option) => (
                <CommandItem
                  key={option.id}
                  value={`${option.titre} ${option.code} ${option.parent ?? ""} ${option.id}`}
                  onSelect={() => onBasculer(option.id)}
                  className="items-start py-2"
                >
                  <span
                    className={cn(
                      "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-sm border",
                      option.choisi
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-neutral-300",
                    )}
                  >
                    {option.choisi && <Check className="size-3" aria-hidden="true" />}
                  </span>
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate font-medium text-neutral-900">{option.titre}</span>
                    {option.parent && (
                      <span className="truncate text-xs text-neutral-600">{option.parent}</span>
                    )}
                    <span className="text-xs text-neutral-500 tabular-nums">{option.detail}</span>
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
