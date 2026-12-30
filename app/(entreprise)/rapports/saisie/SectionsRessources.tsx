"use client";

import { ChevronRight, Info, Plus, Trash2, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useId, useMemo, useState } from "react";
import { useFieldArray, useFormContext, useFormState, useWatch } from "react-hook-form";

import { Badge } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Combobox } from "@/components/ui/combobox";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { unitesProposees } from "@/features/chantier";
import type {
  AlerteImmediate,
  EquipementParcJournal,
  MateriauDisponible,
} from "@/features/chantier";
import {
  besoinVide,
  CONFORMITES,
  ETATS_EQUIPEMENT,
  ligneEquipementVide,
  ligneLivraisonVide,
  ligneMateriauVide,
  NATURES_BESOIN,
  nouvelleCle,
  PROPRIETES_EQUIPEMENT,
  estRenseigne,
  versNombre,
  type ValeursRapport,
} from "@/features/chantier/validations";
import { formaterQuantite } from "@/lib/format";
import { cn } from "@/lib/utils";

import { BoutonAlerteImmediate } from "./BoutonAlerteImmediate";
import {
  BoutonAjout,
  CarteLigne,
  ChampPuces,
  ChampTexte,
  ChoixPuces,
  PAIRE,
  RANGEE,
  Requis,
  Signal,
  SousRubrique,
  useErreurSection,
} from "./elementsSaisie";
import { BadgeAlerte, type EtatAlerte } from "./SectionsEvenements";

function heureCourante(): string {
  const maintenant = new Date();
  return `${String(maintenant.getHours()).padStart(2, "0")}:${String(maintenant.getMinutes()).padStart(2, "0")}`;
}

/* ------------------------------------------------------------------ *
 * Les matériaux consommés — saisis librement avec quantité numérique et unité.
 * ------------------------------------------------------------------ */

export function SectionMateriaux({ materiaux }: { materiaux: MateriauDisponible[] }) {
  const t = useTranslations("journal.saisie");
  const { control, setValue } = useFormContext<ValeursRapport>();
  const lignes = useFieldArray({ control, name: "materiaux" });
  const valeurs = useWatch({ control, name: "materiaux" });
  const erreur = useErreurSection("materiaux");

  const stocksParId = useMemo(
    () => new Map(materiaux.map((m) => [m.materiauId, m])),
    [materiaux],
  );
  const optionsStock = useMemo(
    () =>
      materiaux.map((m) => ({
        valeur: m.materiauId,
        libelle: t("materiaux.optionArticle", {
          designation: m.designation,
          stock: m.stockDebut,
          unite: m.unite,
        }),
      })),
    [materiaux, t],
  );

  const cumulParArticle = new Map<string, number>();
  for (const v of valeurs ?? []) {
    const q = versNombre(v?.quantite ?? "");
    if (v?.articleId && q !== null && q > 0) {
      cumulParArticle.set(v.articleId, (cumulParArticle.get(v.articleId) ?? 0) + q);
    }
  }

  return (
    <SousRubrique
      titre={t("sections.materiaux")}
      description={t("materiaux.description")}
      erreur={erreur}
    >
      {materiaux.length === 0 && (
        <Signal ton="avertissement" icone={<TriangleAlert />}>
          <span>{t("materiaux.aucunEnStock")}</span>
          <Button variant="link" size="sm" asChild className="ml-1 h-auto p-0">
            <Link href="/stocks">{t("materiaux.allerAuxStocks")}</Link>
          </Button>
        </Signal>
      )}
      {lignes.fields.map((ligne, rang) => {
        const courant = valeurs[rang];
        const infoStock = courant?.articleId ? stocksParId.get(courant.articleId) : undefined;
        const cumul = courant?.articleId ? (cumulParArticle.get(courant.articleId) ?? 0) : 0;
        const enAttente = infoStock?.stockEnAttenteReception ?? 0;
        const resteValide = infoStock
          ? Math.round((infoStock.stockDebut - cumul) * 1000) / 1000
          : null;
        const resteAvecAttente = infoStock
          ? Math.round((infoStock.stockDebut + enAttente - cumul) * 1000) / 1000
          : null;
        return (
          <CarteLigne
            key={ligne.id}
            titre={courant?.designation || t("materiaux.titre", { rang: rang + 1 })}
            libelleSupprimer={t("materiaux.supprimer", { rang: rang + 1 })}
            onSupprimer={() => lignes.remove(rang)}
          >
            <FormField
              control={control}
              name={`materiaux.${rang}.articleId`}
              render={({ field }) => (
                <FormItem className="gap-1.5">
                  <FormLabel>
                    {t("materiaux.designation")} <Requis />
                  </FormLabel>
                  <FormControl>
                    <Combobox
                      options={optionsStock}
                      valeur={String(field.value ?? "")}
                      onChange={(choisi) => {
                        const selection = stocksParId.get(choisi);
                        const opts = { shouldDirty: true, shouldValidate: true } as const;
                        setValue(`materiaux.${rang}.articleId`, choisi, opts);
                        if (selection) {
                          setValue(`materiaux.${rang}.designation`, selection.designation, opts);
                          setValue(`materiaux.${rang}.unite`, selection.unite, opts);
                        }
                      }}
                      placeholder={t("materiaux.choisirArticle")}
                      largeur="pleine"
                      disabled={materiaux.length === 0}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {infoStock && enAttente > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <Badge variante="avertissement">
                  {t("materiaux.enAttenteReceptionBadge", {
                    quantite: enAttente,
                    unite: infoStock.unite,
                  })}
                </Badge>
              </div>
            )}
            {infoStock && resteValide !== null && resteAvecAttente !== null && (
              <p
                className={
                  resteAvecAttente < 0
                    ? "m-0 text-xs font-medium text-erreur tabular-nums"
                    : resteValide < 0
                      ? "m-0 text-xs font-medium text-amber-700 tabular-nums"
                      : "m-0 text-xs text-neutral-600 tabular-nums"
                }
              >
                {resteAvecAttente < 0
                  ? t("materiaux.stockDepasseInline", {
                      stock: infoStock.stockDebut + enAttente,
                      unite: infoStock.unite,
                    })
                  : resteValide < 0
                    ? t("materiaux.receptionAValiderAvantApprobation", {
                        quantite: enAttente,
                        unite: infoStock.unite,
                      })
                    : t("materiaux.resteDisponible", {
                        reste: resteValide,
                        unite: infoStock.unite,
                      })}
              </p>
            )}
            <div className={PAIRE}>
              <ChampTexte
                name={`materiaux.${rang}.quantite`}
                libelle={t("materiaux.consomme")}
                inputMode="decimal"
                placeholder="0"
                requis
              />
              <ChampTexte
                name={`materiaux.${rang}.unite`}
                libelle={t("materiaux.unite")}
                placeholder={t("materiaux.uniteExemple")}
                readOnly
                requis
              />
            </div>
          </CarteLigne>
        );
      })}
      <BoutonAjout
        disabled={materiaux.length === 0}
        onClick={() => lignes.append(ligneMateriauVide())}
      >
        {t("materiaux.ajouter")}
      </BoutonAjout>
    </SousRubrique>
  );
}

/* ------------------------------------------------------------------ *
 * Les livraisons reçues — audit terrain uniquement (n'ajoute jamais au stock).
 * ------------------------------------------------------------------ */

export function SectionLivraisons({ materiaux }: { materiaux: MateriauDisponible[] }) {
  const t = useTranslations("journal.saisie");
  const tEnum = useTranslations("journal.enumerations");
  const { control } = useFormContext<ValeursRapport>();
  const lignes = useFieldArray({ control, name: "livraisons" });
  const valeurs = useWatch({ control, name: "livraisons" });
  const erreur = useErreurSection("livraisons");
  const idDesignations = useId();
  const idUnites = useId();

  return (
    <SousRubrique
      titre={t("sections.livraisons")}
      description={t("livraisons.description")}
      erreur={erreur}
    >
      <Signal ton="information" icone={<Info />}>
        {t("livraisons.infoAuditSeul")}
      </Signal>
      <datalist id={idDesignations}>
        {materiaux.map((materiau) => (
          <option key={materiau.materiauId} value={materiau.designation} />
        ))}
      </datalist>
      <datalist id={idUnites}>
        {unitesProposees(materiaux).map((unite) => (
          <option key={unite} value={unite} />
        ))}
      </datalist>
      {lignes.fields.map((ligne, rang) => {
        const conformite = valeurs[rang]?.conformite;
        return (
          <CarteLigne
            key={ligne.id}
            titre={valeurs[rang]?.designation || t("livraisons.titre", { rang: rang + 1 })}
            libelleSupprimer={t("livraisons.supprimer", { rang: rang + 1 })}
            onSupprimer={() => lignes.remove(rang)}
          >
            <div className={RANGEE}>
              <ChampTexte
                name={`livraisons.${rang}.designation`}
                libelle={t("livraisons.designation")}
                list={idDesignations}
                autoComplete="off"
                requis
              />
              <ChampTexte name={`livraisons.${rang}.fournisseur`} libelle={t("livraisons.fournisseur")} requis />
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <ChampTexte
                name={`livraisons.${rang}.quantite`}
                libelle={t("livraisons.quantite")}
                inputMode="decimal"
                placeholder="0"
                requis
              />
              <ChampTexte
                name={`livraisons.${rang}.unite`}
                libelle={t("materiaux.unite")}
                placeholder={t("materiaux.uniteExemple")}
                list={idUnites}
                autoComplete="off"
                requis
              />
              <ChampTexte name={`livraisons.${rang}.heure`} libelle={t("livraisons.heure")} type="time" />
              <ChampTexte name={`livraisons.${rang}.bonLivraison`} libelle={t("livraisons.bon")} />
            </div>
            <ChampPuces
              name={`livraisons.${rang}.conformite`}
              libelle={t("livraisons.conformite")}
              requis
              colonnes={3}
              options={CONFORMITES.map((valeur) => ({
                valeur,
                libelle: tEnum(`conformite.${valeur}`),
                ton: valeur === "CONFORME" ? "succes" : valeur === "PARTIELLE" ? "avertissement" : "erreur",
              }))}
            />
            {conformite && conformite !== "CONFORME" && (
              <ChampTexte
                name={`livraisons.${rang}.observation`}
                libelle={t("livraisons.anomalie")}
                placeholder={t("livraisons.anomalieExemple")}
                requis
              />
            )}
          </CarteLigne>
        );
      })}
      <BoutonAjout onClick={() => lignes.append(ligneLivraisonVide(heureCourante()))}>
        {t("livraisons.ajouter")}
      </BoutonAjout>
    </SousRubrique>
  );
}

/* ------------------------------------------------------------------ *
 * Les engins et équipements — ajout rapide du parc, cartes repliables,
 * heures facultatives avant panne et alerte immédiate sécurisée.
 * ------------------------------------------------------------------ */

const RACCOURCIS_HEURES_ENGIN = ["2", "4", "6", "8"] as const;

export function SectionEquipements({
  equipementsParc = [],
  alertes,
  enLigne = true,
  clesReprises = [],
  onEnvoyerAlerte,
}: {
  equipementsParc?: EquipementParcJournal[];
  alertes: Record<string, EtatAlerte>;
  enLigne?: boolean;
  /** Clés des lignes pré-remplies par reprise de la veille (pour badge discret). */
  clesReprises?: readonly string[];
  onEnvoyerAlerte?: (alerte: AlerteImmediate) => void;
}) {
  const t = useTranslations("journal.saisie");
  const { control, getValues } = useFormContext<ValeursRapport>();
  const lignes = useFieldArray({ control, name: "equipements", keyName: "idChamp" });
  const rawValeurs = useWatch({ control, name: "equipements" });
  const valeurs = useMemo(() => rawValeurs ?? [], [rawValeurs]);
  const erreur = useErreurSection("equipements");

  const ensembleReprises = useMemo(() => new Set(clesReprises), [clesReprises]);
  const parcParId = useMemo(
    () => new Map(equipementsParc.map((e) => [e.equipementId, e])),
    [equipementsParc],
  );

  const [ouvertes, setOuvertes] = useState<Set<string>>(() => {
    const initiales = getValues("equipements") ?? [];
    if (initiales.length <= 2) {
      return new Set(initiales.map((item) => item.cle));
    }
    return new Set();
  });

  const basculerOuverte = (cle: string, etat: boolean) => {
    setOuvertes((actuelles) => {
      const suivantes = new Set(actuelles);
      if (etat) suivantes.add(cle);
      else suivantes.delete(cle);
      return suivantes;
    });
  };

  const idsParcUtilises = new Set(
    valeurs
      .filter((item) => !item?.horsParc && item?.equipementId)
      .map((item) => item.equipementId),
  );
  const affectesRestants = equipementsParc.filter(
    (eq) => eq.estAffecteIci && !idsParcUtilises.has(eq.equipementId),
  );

  const ajouterDepuisParc = (eq: EquipementParcJournal) => {
    const cle = nouvelleCle();
    const etatInitial =
      eq.statut === "EN_PANNE" ? "PANNE" : eq.statut === "MAINTENANCE" ? "ENTRETIEN" : "BON";
    lignes.append({
      cle,
      equipementId: eq.equipementId,
      horsParc: false,
      designation: eq.designation,
      reference: eq.code,
      propriete: eq.propriete,
      heuresUtilisation: "",
      usage: "",
      operateur: "",
      etat: etatInitial,
      dureeArret: "",
      observation: "",
    });
    basculerOuverte(cle, true);
  };

  const ajouterEnginVide = () => {
    const nouveau = {
      ...ligneEquipementVide(),
      horsParc: equipementsParc.length === 0,
    };
    lignes.append(nouveau);
    basculerOuverte(nouveau.cle, true);
  };

  return (
    <SousRubrique erreur={erreur}>
      {affectesRestants.length > 0 && (
        <div className="flex flex-col gap-2 rounded-cadre border border-dashed border-primary-200 bg-primary-50/40 p-3">
          <span className="text-xs font-semibold text-neutral-700">
            {t("equipements.ajoutRapideTitre")}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {affectesRestants.map((eq) => {
              const enPanne = eq.statut === "EN_PANNE";
              const enMaint = eq.statut === "MAINTENANCE";
              return (
                <button
                  key={eq.equipementId}
                  type="button"
                  onClick={() => ajouterDepuisParc(eq)}
                  className={cn(
                    "inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                    "focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                    enPanne
                      ? "border-erreur/40 bg-erreur-fond text-erreur hover:bg-erreur-fond/80"
                      : enMaint
                        ? "border-avertissement/40 bg-avertissement-fond text-avertissement hover:bg-avertissement-fond/80"
                        : "border-primary-200 bg-card text-primary-800 hover:bg-primary-50",
                  )}
                >
                  <Plus className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{eq.designation}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {lignes.fields.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {lignes.fields.map((ligne, rang) => {
            const courant = valeurs[rang];
            const cle = courant?.cle || ligne.cle;
            const idsPrisAilleurs = new Set(
              valeurs
                .filter(
                  (item, idx) => idx !== rang && !item?.horsParc && Boolean(item?.equipementId),
                )
                .map((item) => item.equipementId),
            );
            return (
              <CarteEquipement
                key={ligne.idChamp}
                rang={rang}
                cle={cle}
                equipementsParc={equipementsParc}
                parcParId={parcParId}
                idsPrisAilleurs={idsPrisAilleurs}
                estReprise={ensembleReprises.has(cle)}
                ouverte={ouvertes.has(cle)}
                alertes={alertes}
                enLigne={enLigne}
                onBasculerOuverte={(etat) => basculerOuverte(cle, etat)}
                onSupprimer={() => {
                  lignes.remove(rang);
                  basculerOuverte(cle, false);
                }}
                onEnvoyerAlerte={onEnvoyerAlerte}
              />
            );
          })}
        </ul>
      )}

      <BoutonAjout onClick={ajouterEnginVide}>{t("equipements.ajouter")}</BoutonAjout>
    </SousRubrique>
  );
}

function CarteEquipement({
  rang,
  cle,
  equipementsParc,
  parcParId,
  idsPrisAilleurs,
  estReprise,
  ouverte,
  alertes,
  enLigne,
  onBasculerOuverte,
  onSupprimer,
  onEnvoyerAlerte,
}: {
  rang: number;
  cle: string;
  equipementsParc: EquipementParcJournal[];
  parcParId: Map<string, EquipementParcJournal>;
  idsPrisAilleurs: Set<string>;
  estReprise: boolean;
  ouverte: boolean;
  alertes: Record<string, EtatAlerte>;
  enLigne: boolean;
  onBasculerOuverte: (etat: boolean) => void;
  onSupprimer: () => void;
  onEnvoyerAlerte?: (alerte: AlerteImmediate) => void;
}) {
  const t = useTranslations("journal.saisie");
  const tEnum = useTranslations("journal.enumerations");
  const { control, setValue, clearErrors } = useFormContext<ValeursRapport>();
  const { errors } = useFormState<ValeursRapport>({ control, name: `equipements.${rang}` });
  const aErreur = Boolean(errors.equipements?.[rang]);

  const courant = useWatch({ control, name: `equipements.${rang}` });
  const horsParc = Boolean(courant?.horsParc);
  const etat = courant?.etat || "BON";
  const eqParc = !horsParc && courant?.equipementId ? parcParId.get(courant.equipementId) : undefined;
  const cleAlerte = cle ? `equipement:${cle}` : "";

  const aDetails =
    etat === "BON"
      ? Boolean(
          estRenseigne(courant?.operateur ?? "") ||
            estRenseigne(courant?.usage ?? "") ||
            estRenseigne(courant?.observation ?? ""),
        )
      : Boolean(estRenseigne(courant?.operateur ?? "") || estRenseigne(courant?.usage ?? ""));
  const [detailsOuverts, setDetailsOuverts] = useState(aDetails);
  const afficherDetails = detailsOuverts || aDetails;
  const estOuverte = ouverte || aErreur;

  const optionsParc = useMemo(
    () =>
      equipementsParc
        .filter((eq) => !idsPrisAilleurs.has(eq.equipementId) || eq.equipementId === courant?.equipementId)
        .map((eq) => {
          const statutParc =
            eq.statut === "EN_PANNE"
              ? t("equipements.statutParcPanne")
              : eq.statut === "MAINTENANCE"
                ? t("equipements.statutParcMaintenance")
                : null;
          return {
            valeur: eq.equipementId,
            libelle: statutParc
              ? t("equipements.optionParcStatut", {
                  type: t(`equipements.typesParc.${eq.typeEquipement}`),
                  code: eq.code,
                  designation: eq.designation,
                  statut: statutParc,
                })
              : t("equipements.optionParc", {
                  type: t(`equipements.typesParc.${eq.typeEquipement}`),
                  code: eq.code,
                  designation: eq.designation,
                }),
            groupe: eq.estAffecteIci
              ? t("equipements.groupeAffectes")
              : t("equipements.groupeAutres"),
          };
        }),
    [equipementsParc, idsPrisAilleurs, courant?.equipementId, t],
  );

  const basculerSource = (versHorsParc: boolean) => {
    if (versHorsParc === horsParc) return;
    const opts = { shouldDirty: true } as const;
    setValue(`equipements.${rang}.horsParc`, versHorsParc, opts);
    setValue(`equipements.${rang}.equipementId`, "", opts);
    setValue(`equipements.${rang}.designation`, "", opts);
    setValue(`equipements.${rang}.reference`, "", opts);
    setValue(`equipements.${rang}.propriete`, versHorsParc ? "ENTREPRISE" : "", opts);
    clearErrors([
      `equipements.${rang}.equipementId`,
      `equipements.${rang}.designation`,
      `equipements.${rang}.reference`,
      `equipements.${rang}.propriete`,
    ]);
  };

  const changerEtat = (prochain: string) => {
    const opts = { shouldDirty: true, shouldValidate: true } as const;
    setValue(`equipements.${rang}.etat`, prochain, opts);
    if (prochain === "BON") {
      setValue(`equipements.${rang}.dureeArret`, "", { shouldDirty: true });
      clearErrors([`equipements.${rang}.dureeArret`, `equipements.${rang}.observation`]);
    }
  };

  const heuresNum = versNombre(courant?.heuresUtilisation ?? "");
  const arretNum = versNombre(courant?.dureeArret ?? "");
  const resumeChiffre =
    etat === "BON"
      ? heuresNum !== null
        ? t("equipements.resumeCarteHeures", { heures: formaterQuantite(heuresNum) })
        : null
      : arretNum !== null && arretNum > 0
        ? t("equipements.resumeCarteArret", { duree: formaterQuantite(arretNum) })
        : null;

  const observationTrim = (courant?.observation ?? "").trim();
  const descriptionAlerte = courant?.designation?.trim()
    ? `${courant.designation.trim()} — ${observationTrim}`
    : observationTrim;

  return (
    <li>
      <Collapsible
        open={estOuverte}
        onOpenChange={onBasculerOuverte}
        className={cn(
          "group/engin rounded-cadre border bg-card transition-colors",
          aErreur
            ? "border-erreur"
            : etat === "PANNE"
              ? "border-erreur/50"
              : etat === "ENTRETIEN"
                ? "border-avertissement/50"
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
                  className="size-4 shrink-0 text-neutral-400 transition-transform group-data-[state=open]/engin:rotate-90"
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-neutral-900">
                  {courant?.designation || t("equipements.titre", { rang: rang + 1 })}
                </span>
                <span className="flex shrink-0 items-center gap-1.5">
                  {cleAlerte && <BadgeAlerte etat={alertes[cleAlerte]} />}
                  <Badge
                    variante={
                      etat === "PANNE"
                        ? "erreur"
                        : etat === "ENTRETIEN"
                          ? "avertissement"
                          : "succes"
                    }
                  >
                    {t(`equipements.etats.${etat}`)}
                  </Badge>
                </span>
              </span>

              <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pl-6 text-xs text-neutral-500">
                {courant?.reference && <span className="tabular-nums">{courant.reference}</span>}
                {resumeChiffre && (
                  <span className="font-medium text-neutral-700 tabular-nums">{resumeChiffre}</span>
                )}
                {estReprise && <Badge variante="neutre">{t("equipements.reprisVeille")}</Badge>}
                {eqParc?.statut === "EN_PANNE" && (
                  <Badge variante="erreur">{t("equipements.statutParcPanne")}</Badge>
                )}
                {eqParc?.statut === "MAINTENANCE" && (
                  <Badge variante="avertissement">{t("equipements.statutParcMaintenance")}</Badge>
                )}
              </span>
            </button>
          </CollapsibleTrigger>

          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="shrink-0 text-erreur hover:bg-erreur-fond hover:text-erreur"
            aria-label={t("equipements.supprimer", { rang: rang + 1 })}
            onClick={onSupprimer}
          >
            <Trash2 aria-hidden="true" />
          </Button>
        </div>

        <CollapsibleContent className="border-t border-neutral-100 p-3">
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-1.5 rounded-md border border-neutral-200 bg-neutral-50 p-1">
              <button
                type="button"
                aria-pressed={!horsParc}
                disabled={equipementsParc.length === 0 && horsParc}
                onClick={() => basculerSource(false)}
                className={cn(
                  "min-h-9 cursor-pointer rounded-sm border-0 px-2.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                  !horsParc
                    ? "bg-card text-primary-800 shadow-xs"
                    : "bg-transparent text-neutral-600 hover:text-neutral-900",
                )}
              >
                {t("equipements.sourceParc")}
              </button>
              <button
                type="button"
                aria-pressed={horsParc}
                onClick={() => basculerSource(true)}
                className={cn(
                  "min-h-9 cursor-pointer rounded-sm border-0 px-2.5 text-xs font-medium transition-colors",
                  horsParc
                    ? "bg-card text-primary-800 shadow-xs"
                    : "bg-transparent text-neutral-600 hover:text-neutral-900",
                )}
              >
                {t("equipements.sourceHorsParc")}
              </button>
            </div>

            {!horsParc ? (
              <div className="flex flex-col gap-1.5">
                <FormField
                  control={control}
                  name={`equipements.${rang}.equipementId`}
                  render={({ field }) => (
                    <FormItem className="gap-1.5">
                      <FormLabel>
                        {t("equipements.designation")} <Requis />
                      </FormLabel>
                      <FormControl>
                        <Combobox
                          options={optionsParc}
                          valeur={String(field.value ?? "")}
                          onChange={(choisi) => {
                            const selection = parcParId.get(choisi);
                            const opts = { shouldDirty: true, shouldValidate: true } as const;
                            setValue(`equipements.${rang}.equipementId`, choisi, opts);
                            setValue(`equipements.${rang}.horsParc`, false, opts);
                            if (selection) {
                              setValue(`equipements.${rang}.designation`, selection.designation, opts);
                              setValue(`equipements.${rang}.reference`, selection.code, opts);
                              setValue(`equipements.${rang}.propriete`, selection.propriete, opts);
                              if (selection.statut === "EN_PANNE") {
                                setValue(`equipements.${rang}.etat`, "PANNE", opts);
                              } else if (selection.statut === "MAINTENANCE") {
                                setValue(`equipements.${rang}.etat`, "ENTRETIEN", opts);
                              }
                            }
                          }}
                          placeholder={
                            equipementsParc.length > 0
                              ? t("equipements.choisirParc")
                              : t("equipements.aucunDansParc")
                          }
                          largeur="pleine"
                          disabled={equipementsParc.length === 0}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {courant?.equipementId && (
                  <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-600">
                    {courant.reference && <span className="tabular-nums">{courant.reference}</span>}
                    {courant.propriete && (
                      <Badge variante="neutre">{tEnum(`propriete.${courant.propriete}`)}</Badge>
                    )}
                    {eqParc?.statut === "EN_PANNE" && (
                      <Badge variante="erreur">{t("equipements.statutParcPanne")}</Badge>
                    )}
                    {eqParc?.statut === "MAINTENANCE" && (
                      <Badge variante="avertissement">{t("equipements.statutParcMaintenance")}</Badge>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <>
                <div className={RANGEE}>
                  <ChampTexte
                    name={`equipements.${rang}.designation`}
                    libelle={t("equipements.designation")}
                    placeholder={t("equipements.designationExemple")}
                    requis
                  />
                  <ChampTexte
                    name={`equipements.${rang}.reference`}
                    libelle={t("equipements.reference")}
                  />
                </div>
                <ChampPuces
                  name={`equipements.${rang}.propriete`}
                  libelle={t("equipements.propriete")}
                  requis
                  colonnes={2}
                  options={PROPRIETES_EQUIPEMENT.map((valeur) => ({
                    valeur,
                    libelle: tEnum(`propriete.${valeur}`),
                  }))}
                />
              </>
            )}

            <FormField
              control={control}
              name={`equipements.${rang}.etat`}
              render={({ field, fieldState }) => (
                <FormItem className="gap-1.5">
                  <FormLabel>
                    {t("equipements.etat")} <Requis />
                  </FormLabel>
                  <ChoixPuces
                    options={ETATS_EQUIPEMENT.map((valeur) => ({
                      valeur,
                      libelle: t(`equipements.etats.${valeur}`),
                      ton:
                        valeur === "BON"
                          ? "succes"
                          : valeur === "ENTRETIEN"
                            ? "avertissement"
                            : "erreur",
                    }))}
                    valeur={(field.value as (typeof ETATS_EQUIPEMENT)[number] | "") ?? ""}
                    onChange={changerEtat}
                    libelle={t("equipements.etat")}
                    colonnes={3}
                    invalide={Boolean(fieldState.error)}
                  />
                  <FormMessage />
                </FormItem>
              )}
            />

            {etat === "BON" ? (
              <div className="flex flex-col gap-2">
                <div className="w-full sm:max-w-xs">
                  <ChampTexte
                    name={`equipements.${rang}.heuresUtilisation`}
                    libelle={t("equipements.utilisation")}
                    placeholder={t("equipements.utilisationExemple")}
                    inputMode="decimal"
                    suffixe={t("unites.heures")}
                    requis
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {RACCOURCIS_HEURES_ENGIN.map((heures) => {
                    const actif = (courant?.heuresUtilisation ?? "").trim() === heures;
                    return (
                      <button
                        key={heures}
                        type="button"
                        onClick={() =>
                          setValue(`equipements.${rang}.heuresUtilisation`, heures, {
                            shouldDirty: true,
                            shouldValidate: true,
                          })
                        }
                        className={cn(
                          "min-h-9 cursor-pointer rounded-md border px-3 text-xs font-medium tabular-nums transition-colors",
                          "focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                          actif
                            ? "border-primary-500 bg-primary-50 text-primary-800"
                            : "border-neutral-200 bg-card text-neutral-700 hover:bg-neutral-50",
                        )}
                      >
                        {t("equipements.raccourciHeures", { n: heures })}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <>
                <div className={RANGEE}>
                  <ChampTexte
                    name={`equipements.${rang}.dureeArret`}
                    libelle={t("equipements.dureeArret")}
                    placeholder={t("equipements.dureeArretExemple")}
                    inputMode="decimal"
                    suffixe={t("unites.heures")}
                    requis
                  />
                  <ChampTexte
                    name={`equipements.${rang}.heuresUtilisation`}
                    libelle={t("equipements.utilisationAvantArret")}
                    placeholder="0"
                    inputMode="decimal"
                    suffixe={t("unites.heures")}
                  />
                </div>
                <ChampTexte
                  name={`equipements.${rang}.observation`}
                  libelle={etat === "PANNE" ? t("equipements.panne") : t("equipements.observation")}
                  placeholder={t("equipements.panneExemple")}
                  requis
                />
                {etat === "PANNE" && (
                  <>
                    <Signal ton="erreur" icone={<TriangleAlert />}>
                      {t("equipements.panneNotification")}
                    </Signal>
                    {cle && (
                      <BoutonAlerteImmediate
                        alerte={{
                          type: "EQUIPEMENT_PANNE",
                          cle: `equipement:${cle}`,
                          description: descriptionAlerte,
                        }}
                        longueurMesuree={observationTrim.length}
                        alertes={alertes}
                        enLigne={enLigne}
                        onEnvoyerAlerte={onEnvoyerAlerte}
                      />
                    )}
                  </>
                )}
              </>
            )}

            {afficherDetails ? (
              <div className="flex flex-col gap-3 border-t border-neutral-100 pt-3">
                <div className={RANGEE}>
                  <ChampTexte
                    name={`equipements.${rang}.operateur`}
                    libelle={t("equipements.operateur")}
                  />
                  <ChampTexte
                    name={`equipements.${rang}.usage`}
                    libelle={t("equipements.usage")}
                    placeholder={t("equipements.usageExemple")}
                  />
                </div>
                {etat === "BON" && (
                  <ChampTexte
                    name={`equipements.${rang}.observation`}
                    libelle={t("equipements.observation")}
                  />
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setDetailsOuverts(true)}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1 self-start border-0 bg-transparent p-0 text-xs font-medium text-primary-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <Plus className="size-3.5" aria-hidden="true" />
                {etat === "BON"
                  ? t("equipements.ajouterDetails")
                  : t("equipements.ajouterOperateurZone")}
              </button>
            )}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

/* ------------------------------------------------------------------ *
 * Les ruptures de stock et les besoins urgents — quantité numérique + unité.
 * ------------------------------------------------------------------ */

export function SectionBesoins({ materiaux }: { materiaux: MateriauDisponible[] }) {
  const t = useTranslations("journal.saisie");
  const { control, setValue } = useFormContext<ValeursRapport>();
  const lignes = useFieldArray({ control, name: "besoins" });
  const valeurs = useWatch({ control, name: "besoins" });

  const articlesParId = useMemo(
    () => new Map(materiaux.map((m) => [m.materiauId, m])),
    [materiaux],
  );
  const optionsCatalogue = useMemo(
    () =>
      materiaux.map((m) => ({
        valeur: m.materiauId,
        libelle: t("besoins.optionArticle", {
          code: m.code || m.designation,
          designation: m.designation,
          unite: m.unite,
        }),
      })),
    [materiaux, t],
  );

  return (
    <SousRubrique titre={t("sections.besoins")} description={t("besoins.description")}>
      <Signal ton="information" icone={<Info />}>
        {t("besoins.infoCatalogue")}
      </Signal>
      {materiaux.length === 0 && (
        <Signal ton="avertissement" icone={<TriangleAlert />}>
          <span>{t("besoins.aucunCatalogue")}</span>
          <Button variant="link" size="sm" asChild className="ml-1 h-auto p-0">
            <Link href="/stocks">{t("besoins.allerAuCatalogue")}</Link>
          </Button>
        </Signal>
      )}
      {lignes.fields.map((ligne, rang) => {
        const nature = valeurs[rang]?.nature === "URGENT" ? "URGENT" : "RUPTURE";
        return (
          <CarteLigne
            key={ligne.id}
            titre={t("besoins.titre", { nature: t(`besoins.natures.${nature}`), rang: rang + 1 })}
            libelleSupprimer={t("besoins.supprimer", { rang: rang + 1 })}
            onSupprimer={() => lignes.remove(rang)}
          >
            <ChampPuces
              name={`besoins.${rang}.nature`}
              libelle={t("besoins.nature")}
              masquerLibelle
              colonnes={2}
              options={NATURES_BESOIN.map((valeur) => ({
                valeur,
                libelle: t(`besoins.natures.${valeur}`),
                ton: valeur === "RUPTURE" ? "erreur" : "avertissement",
              }))}
            />
            <FormField
              control={control}
              name={`besoins.${rang}.articleId`}
              render={({ field }) => (
                <FormItem className="gap-1.5">
                  <FormLabel>
                    {t("besoins.designation")} <Requis />
                  </FormLabel>
                  <FormControl>
                    <Combobox
                      options={optionsCatalogue}
                      valeur={String(field.value ?? "")}
                      onChange={(choisi) => {
                        const selection = articlesParId.get(choisi);
                        const opts = { shouldDirty: true, shouldValidate: true } as const;
                        setValue(`besoins.${rang}.articleId`, choisi, opts);
                        if (selection) {
                          setValue(`besoins.${rang}.designation`, selection.designation, opts);
                          setValue(`besoins.${rang}.unite`, selection.unite, opts);
                        }
                      }}
                      placeholder={t("besoins.choisirArticle")}
                      largeur="pleine"
                      disabled={materiaux.length === 0}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className={PAIRE}>
              <ChampTexte
                name={`besoins.${rang}.quantite`}
                libelle={t("besoins.quantite")}
                inputMode="decimal"
                placeholder="0"
                requis
              />
              <ChampTexte
                name={`besoins.${rang}.unite`}
                libelle={t("materiaux.unite")}
                placeholder={t("materiaux.uniteExemple")}
                readOnly
                requis
              />
            </div>
            <ChampTexte
              name={`besoins.${rang}.observation`}
              libelle={t("besoins.observation")}
              placeholder={t("besoins.observationExemple")}
            />
          </CarteLigne>
        );
      })}
      <div className={PAIRE}>
        {NATURES_BESOIN.map((nature) => (
          <BoutonAjout
            key={nature}
            disabled={materiaux.length === 0}
            onClick={() => lignes.append(besoinVide(nature))}
          >
            {t(`besoins.natures.${nature}`)}
          </BoutonAjout>
        ))}
      </div>
    </SousRubrique>
  );
}
