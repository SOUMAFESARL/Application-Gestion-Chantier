"use client";

import { Info, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useId, useMemo } from "react";
import { useFieldArray, useFormContext, useWatch } from "react-hook-form";

import { Badge } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
  PROPRIETES_EQUIPEMENT,
  versNombre,
  type ValeursRapport,
} from "@/features/chantier/validations";

import { BoutonAlerteImmediate } from "./BoutonAlerteImmediate";
import {
  BoutonAjout,
  CarteLigne,
  ChampPuces,
  ChampTexte,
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
 * Les engins et équipements — heures d'utilisation, usage et alerte panne.
 * ------------------------------------------------------------------ */

export function SectionEquipements({
  equipementsParc = [],
  alertes,
  enLigne = true,
  onEnvoyerAlerte,
}: {
  equipementsParc?: EquipementParcJournal[];
  alertes: Record<string, EtatAlerte>;
  enLigne?: boolean;
  onEnvoyerAlerte?: (alerte: AlerteImmediate) => void;
}) {
  const t = useTranslations("journal.saisie");
  const tEnum = useTranslations("journal.enumerations");
  const { control, setValue } = useFormContext<ValeursRapport>();
  const lignes = useFieldArray({ control, name: "equipements" });
  const valeurs = useWatch({ control, name: "equipements" });
  const erreur = useErreurSection("equipements");
  const idBase = useId();

  const parcParId = useMemo(
    () => new Map(equipementsParc.map((e) => [e.equipementId, e])),
    [equipementsParc],
  );
  const optionsParc = useMemo(
    () =>
      equipementsParc.map((eq) => ({
        valeur: eq.equipementId,
        libelle: t("equipements.optionParc", {
          type: t(`equipements.typesParc.${eq.typeEquipement}`),
          code: eq.code,
          designation: eq.designation,
        }),
        groupe: eq.estAffecteIci
          ? t("equipements.groupeAffectes")
          : t("equipements.groupeAutres"),
      })),
    [equipementsParc, t],
  );

  return (
    <SousRubrique
      titre={t("sections.equipements")}
      description={t("equipements.description")}
      erreur={erreur}
    >
      <Signal ton="information" icone={<Info />}>
        {t("equipements.infoParc")}
      </Signal>
      {lignes.fields.map((ligne, rang) => {
        const courant = valeurs[rang];
        const horsParc = Boolean(courant?.horsParc);
        const etat = courant?.etat;
        const cleAlerte = courant?.cle ? `equipement:${courant.cle}` : "";
        const idHorsParc = `${idBase}-hors-parc-${rang}`;
        return (
          <CarteLigne
            key={ligne.id}
            titre={courant?.designation || t("equipements.titre", { rang: rang + 1 })}
            complement={
              <span className="flex flex-wrap items-center gap-1.5">
                {cleAlerte && <BadgeAlerte etat={alertes[cleAlerte]} />}
                {etat && etat !== "BON" && (
                  <Badge variante={etat === "PANNE" ? "erreur" : "avertissement"}>
                    {t(`equipements.etats.${etat}`)}
                  </Badge>
                )}
              </span>
            }
            libelleSupprimer={t("equipements.supprimer", { rang: rang + 1 })}
            onSupprimer={() => lignes.remove(rang)}
          >
            <div className="flex items-center gap-2 rounded-cadre border border-neutral-200 bg-neutral-50 px-3 py-2">
              <Checkbox
                id={idHorsParc}
                checked={horsParc}
                onCheckedChange={(checked: boolean | "indeterminate") => {
                  const actif = checked === true;
                  const opts = { shouldDirty: true, shouldValidate: true } as const;
                  setValue(`equipements.${rang}.horsParc`, actif, opts);
                  if (actif) {
                    setValue(`equipements.${rang}.equipementId`, "", opts);
                  }
                }}
              />
              <label htmlFor={idHorsParc} className="cursor-pointer text-sm text-neutral-800">
                {t("equipements.horsParcLabel")}
              </label>
            </div>

            {!horsParc && (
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
            )}

            <div className={RANGEE}>
              <ChampTexte
                name={`equipements.${rang}.designation`}
                libelle={t("equipements.designation")}
                placeholder={t("equipements.designationExemple")}
                readOnly={!horsParc}
                requis
              />
              <ChampTexte
                name={`equipements.${rang}.reference`}
                libelle={t("equipements.reference")}
                readOnly={!horsParc}
              />
            </div>
            <div className={RANGEE}>
              {(!etat || etat === "BON") && (
                <ChampTexte
                  name={`equipements.${rang}.heuresUtilisation`}
                  libelle={t("equipements.utilisation")}
                  placeholder={t("equipements.utilisationExemple")}
                  inputMode="decimal"
                  suffixe={t("unites.heures")}
                  requis={etat === "BON"}
                />
              )}
              <ChampTexte name={`equipements.${rang}.operateur`} libelle={t("equipements.operateur")} />
            </div>
            <ChampTexte
              name={`equipements.${rang}.usage`}
              libelle={t("equipements.usage")}
              placeholder={t("equipements.usageExemple")}
            />
            {horsParc ? (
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
            ) : (
              courant?.propriete && (
                <div className="flex items-center gap-2 text-xs text-neutral-600">
                  <span>{t("equipements.propriete")}</span>
                  <Badge variante="neutre">{tEnum(`propriete.${courant.propriete}`)}</Badge>
                </div>
              )
            )}
            <ChampPuces
              name={`equipements.${rang}.etat`}
              libelle={t("equipements.etat")}
              requis
              colonnes={3}
              options={ETATS_EQUIPEMENT.map((valeur) => ({
                valeur,
                libelle: t(`equipements.etats.${valeur}`),
                ton: valeur === "BON" ? "succes" : valeur === "ENTRETIEN" ? "avertissement" : "erreur",
              }))}
            />
            {etat && etat !== "BON" && (
              <ChampTexte
                name={`equipements.${rang}.dureeArret`}
                libelle={t("equipements.dureeArret")}
                placeholder={t("equipements.dureeArretExemple")}
                inputMode="decimal"
                suffixe={t("unites.heures")}
                requis
              />
            )}
            <ChampTexte
              name={`equipements.${rang}.observation`}
              libelle={etat === "PANNE" ? t("equipements.panne") : t("equipements.observation")}
              placeholder={etat === "BON" ? undefined : t("equipements.panneExemple")}
              requis={Boolean(etat && etat !== "BON")}
            />
            {etat === "PANNE" && (
              <>
                <Signal ton="erreur" icone={<TriangleAlert />}>
                  {t("equipements.panneNotification")}
                </Signal>
                {courant?.cle && (
                  <BoutonAlerteImmediate
                    alerte={{
                      type: "EQUIPEMENT_PANNE",
                      cle: `equipement:${courant.cle}`,
                      description: `${courant.designation || ""} ${courant.observation || ""}`.trim(),
                    }}
                    alertes={alertes}
                    enLigne={enLigne}
                    onEnvoyerAlerte={onEnvoyerAlerte}
                  />
                )}
              </>
            )}
          </CarteLigne>
        );
      })}
      <BoutonAjout onClick={() => lignes.append(ligneEquipementVide())}>{t("equipements.ajouter")}</BoutonAjout>
    </SousRubrique>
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
