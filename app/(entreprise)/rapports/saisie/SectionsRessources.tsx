"use client";

import { ArrowUpRight, Check, ChevronRight, Plus, Trash2, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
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
import {
  dureePosteHeures,
  estPosteNuit,
  formaterHeuresSaisie,
  unitesProposees,
} from "@/features/chantier";
import type {
  AlerteImmediate,
  EquipementParcJournal,
  MateriauDisponible,
  PosteTravailJournal,
} from "@/features/chantier";
import {
  besoinVide,
  CONFORMITES,
  ETATS_EQUIPEMENT,
  estRenseigne,
  ligneEquipementVide,
  ligneLivraisonVide,
  ligneMateriauVide,
  NATURES_BESOIN,
  nouvelleCle,
  PROPRIETES_EQUIPEMENT,
  versNombre,
  type ValeursRapport,
} from "@/features/chantier/validations";
import { formaterQuantite } from "@/lib/format";
import { cn } from "@/lib/utils";

import { BoutonAlerteImmediate } from "./BoutonAlerteImmediate";
import {
  BoutonAjout,
  ChampPuces,
  ChampTexte,
  ChoixPuces,
  RANGEE,
  Requis,
  Signal,
  SousRubrique,
  useErreurSection,
} from "./elementsSaisie";
import { BadgeAlerte, type EtatAlerte } from "./SectionsEvenements";

export interface CibleBlocageLien {
  nature: "TECHNIQUE" | "APPROVISIONNEMENT";
  titre: string;
  description: string;
}

type OngletAppro = "consommes" | "recus" | "besoins";

/* ------------------------------------------------------------------ *
 * Étape Matériaux / approvisionnement — 3 onglets compacts avec compteurs :
 * Consommés (stock chantier) · Reçus (traçabilité terrain) · Besoins (DA).
 * ------------------------------------------------------------------ */

export function SectionApprovisionnement({
  afficherConsommes,
  afficherRecus,
  arret = false,
  materiauxStock,
  catalogueArticles,
  onSignalerBlocage,
}: {
  afficherConsommes: boolean;
  afficherRecus: boolean;
  arret?: boolean;
  materiauxStock: MateriauDisponible[];
  catalogueArticles: MateriauDisponible[];
  onSignalerBlocage?: (cible: CibleBlocageLien) => void;
}) {
  const t = useTranslations("journal.saisie");
  const { control } = useFormContext<ValeursRapport>();
  const { errors } = useFormState<ValeursRapport>({
    control,
    name: ["materiaux", "livraisons", "besoins"],
  });
  const nbConsommes = (useWatch({ control, name: "materiaux" }) ?? []).length;
  const nbRecus = (useWatch({ control, name: "livraisons" }) ?? []).length;
  const nbBesoins = (useWatch({ control, name: "besoins" }) ?? []).length;
  const montrerConsommes = afficherConsommes && (!arret || nbConsommes > 0);

  const onglets = useMemo(() => {
    const liste: {
      cle: OngletAppro;
      libelle: string;
      compte: number;
      enErreur: boolean;
    }[] = [];
    if (montrerConsommes) {
      liste.push({
        cle: "consommes",
        libelle: t("materiaux.ongletConsommes"),
        compte: nbConsommes,
        enErreur: Boolean(errors.materiaux),
      });
    }
    if (afficherRecus) {
      liste.push({
        cle: "recus",
        libelle: t("materiaux.ongletRecus"),
        compte: nbRecus,
        enErreur: Boolean(errors.livraisons),
      });
    }
    liste.push({
      cle: "besoins",
      libelle: t("materiaux.ongletBesoins"),
      compte: nbBesoins,
      enErreur: Boolean(errors.besoins),
    });
    return liste;
  }, [
    montrerConsommes,
    afficherRecus,
    nbConsommes,
    nbRecus,
    nbBesoins,
    errors.materiaux,
    errors.livraisons,
    errors.besoins,
    t,
  ]);

  const [ongletChoisi, setOngletChoisi] = useState<OngletAppro>(() =>
    montrerConsommes ? "consommes" : afficherRecus ? "recus" : "besoins",
  );
  const ongletActif = onglets.some((o) => o.cle === ongletChoisi)
    ? ongletChoisi
    : (onglets[0]?.cle ?? "besoins");

  const catalogue = catalogueArticles.length > 0 ? catalogueArticles : materiauxStock;

  return (
    <div className="flex flex-col gap-4">
      <div
        role="tablist"
        aria-label={t("rubriques.materiaux")}
        className={cn(
          "grid gap-1 rounded-cadre border border-neutral-200 bg-neutral-50 p-1",
          onglets.length === 3 ? "grid-cols-3" : onglets.length === 2 ? "grid-cols-2" : "grid-cols-1",
        )}
      >
        {onglets.map((onglet) => {
          const actif = onglet.cle === ongletActif;
          return (
            <button
              key={onglet.cle}
              type="button"
              role="tab"
              aria-selected={actif}
              onClick={() => setOngletChoisi(onglet.cle)}
              className={cn(
                "flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-sm border-0 px-2 py-1.5 text-xs font-medium transition-colors sm:text-sm",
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

      {ongletActif === "consommes" && montrerConsommes && (
        <SectionMateriaux materiaux={materiauxStock} />
      )}
      {ongletActif === "recus" && afficherRecus && <SectionLivraisons materiaux={catalogue} />}
      {ongletActif === "besoins" && (
        <SectionBesoins materiaux={catalogue} onSignalerBlocage={onSignalerBlocage} />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Onglet 1 — Matériaux consommés (déduits du stock chantier à l'approbation).
 * ------------------------------------------------------------------ */

export function SectionMateriaux({ materiaux }: { materiaux: MateriauDisponible[] }) {
  const t = useTranslations("journal.saisie");
  const { control, getValues } = useFormContext<ValeursRapport>();
  const lignes = useFieldArray({ control, name: "materiaux", keyName: "idChamp" });
  const rawValeurs = useWatch({ control, name: "materiaux" });
  const valeurs = useMemo(() => rawValeurs ?? [], [rawValeurs]);
  const erreur = useErreurSection("materiaux");

  const [ouverts, setOuverts] = useState<Set<string>>(() => {
    const initiales = getValues("materiaux") ?? [];
    if (initiales.length <= 2) {
      return new Set(lignes.fields.map((f) => f.idChamp));
    }
    return new Set();
  });

  const stocksParId = useMemo(
    () => new Map(materiaux.map((m) => [m.materiauId, m])),
    [materiaux],
  );
  const optionsStock = useMemo(
    () =>
      materiaux.map((m) => {
        const enAttente = m.stockEnAttenteReception ?? 0;
        const detail =
          m.stockDebut > 0 && enAttente > 0
            ? t("materiaux.detailDispoEtAttente", {
                stock: formaterQuantite(m.stockDebut),
                unite: m.unite,
                attente: formaterQuantite(enAttente),
              })
            : m.stockDebut <= 0 && enAttente > 0
              ? t("materiaux.detailAttenteSeule", {
                  attente: formaterQuantite(enAttente),
                  unite: m.unite,
                })
              : t("materiaux.detailDispo", {
                  stock: formaterQuantite(m.stockDebut),
                  unite: m.unite,
                });
        return {
          valeur: m.materiauId,
          libelle: m.designation,
          detail,
          tonDetail: enAttente > 0 ? ("avertissement" as const) : ("neutre" as const),
        };
      }),
    [materiaux, t],
  );

  const cumulParArticle = new Map<string, number>();
  const idsChoisis = new Set<string>();
  for (const v of valeurs) {
    if (v?.articleId) idsChoisis.add(v.articleId);
    const q = versNombre(v?.quantite ?? "");
    if (v?.articleId && q !== null && q > 0) {
      cumulParArticle.set(v.articleId, (cumulParArticle.get(v.articleId) ?? 0) + q);
    }
  }

  const raccourcisStock = materiaux.filter((m) => !idsChoisis.has(m.materiauId)).slice(0, 6);

  const basculerOuvert = (idChamp: string, etat: boolean) => {
    setOuverts((actuels) => {
      const suivants = new Set(actuels);
      if (etat) suivants.add(idChamp);
      else suivants.delete(idChamp);
      return suivants;
    });
  };

  return (
    <SousRubrique erreur={erreur}>
      {materiaux.length === 0 ? (
        <Signal ton="avertissement" icone={<TriangleAlert />}>
          <span>{t("materiaux.aucunEnStock")}</span>
          <Button variant="link" size="sm" asChild className="ml-1 h-auto p-0">
            <Link href="/stocks">{t("materiaux.allerAuxStocks")}</Link>
          </Button>
        </Signal>
      ) : (
        raccourcisStock.length > 0 && (
          <div className="flex flex-col gap-2 rounded-cadre border border-dashed border-primary-200 bg-primary-50/40 p-3">
            <span className="text-xs font-semibold text-neutral-700">
              {t("materiaux.ajoutRapideStock")}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {raccourcisStock.map((m) => (
                <button
                  key={m.materiauId}
                  type="button"
                  onClick={() => {
                    lignes.append({
                      articleId: m.materiauId,
                      designation: m.designation,
                      quantite: "",
                      unite: m.unite,
                    });
                  }}
                  className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-primary-200 bg-card px-3 py-1 text-xs font-medium text-primary-800 transition-colors hover:bg-primary-50 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <Plus className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{m.designation}</span>
                </button>
              ))}
            </div>
          </div>
        )
      )}

      {lignes.fields.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {lignes.fields.map((ligne, rang) => (
            <CarteConsomme
              key={ligne.idChamp}
              rang={rang}
              materiaux={materiaux}
              stocksParId={stocksParId}
              optionsStock={optionsStock}
              cumulParArticle={cumulParArticle}
              ouvertParDefaut={ouverts.has(ligne.idChamp) || !valeurs[rang]?.quantite}
              onBasculer={(etat) => basculerOuvert(ligne.idChamp, etat)}
              onSupprimer={() => lignes.remove(rang)}
            />
          ))}
        </ul>
      )}

      <BoutonAjout
        disabled={materiaux.length === 0}
        onClick={() => lignes.append(ligneMateriauVide())}
      >
        {t("materiaux.ajouter")}
      </BoutonAjout>
    </SousRubrique>
  );
}

function CarteConsomme({
  rang,
  materiaux,
  stocksParId,
  optionsStock,
  cumulParArticle,
  ouvertParDefaut,
  onBasculer,
  onSupprimer,
}: {
  rang: number;
  materiaux: MateriauDisponible[];
  stocksParId: Map<string, MateriauDisponible>;
  optionsStock: {
    valeur: string;
    libelle: string;
    detail: string;
    tonDetail: "neutre" | "avertissement";
  }[];
  cumulParArticle: Map<string, number>;
  ouvertParDefaut: boolean;
  onBasculer: (etat: boolean) => void;
  onSupprimer: () => void;
}) {
  const t = useTranslations("journal.saisie");
  const { control, setValue } = useFormContext<ValeursRapport>();
  const { errors } = useFormState<ValeursRapport>({ control, name: `materiaux.${rang}` });
  const aErreur = Boolean(errors.materiaux?.[rang]);
  const courant = useWatch({ control, name: `materiaux.${rang}` });
  const [ouvert, setOuvert] = useState(ouvertParDefaut);

  const infoStock = courant?.articleId ? stocksParId.get(courant.articleId) : undefined;
  const cumul = courant?.articleId ? (cumulParArticle.get(courant.articleId) ?? 0) : 0;
  const enAttente = infoStock?.stockEnAttenteReception ?? 0;
  const resteValide = infoStock
    ? Math.round((infoStock.stockDebut - cumul) * 1000) / 1000
    : null;
  const resteAvecAttente = infoStock
    ? Math.round((infoStock.stockDebut + enAttente - cumul) * 1000) / 1000
    : null;
  const qteNum = versNombre(courant?.quantite ?? "");
  const estOuvert = ouvert || aErreur;

  return (
    <li>
      <Collapsible
        open={estOuvert}
        onOpenChange={(etat) => {
          setOuvert(etat);
          onBasculer(etat);
        }}
        className={cn(
          "group/mat rounded-cadre border bg-card transition-colors",
          aErreur ? "border-erreur" : "border-neutral-200",
        )}
      >
        <div className="flex items-center gap-1.5 px-3 py-2.5">
          <CollapsibleTrigger asChild>
            <button
              type="button"
              className="flex min-h-10 min-w-0 flex-1 cursor-pointer items-center gap-2 border-0 bg-transparent p-0 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <ChevronRight
                className="size-4 shrink-0 text-neutral-400 transition-transform group-data-[state=open]/mat:rotate-90"
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold text-neutral-900">
                {courant?.designation || t("materiaux.titre", { rang: rang + 1 })}
              </span>
              {qteNum !== null && qteNum > 0 && (
                <Badge variante="neutre" className="shrink-0 tabular-nums">
                  {t("materiaux.resumeCarteQuantite", {
                    quantite: formaterQuantite(qteNum),
                    unite: courant?.unite || "",
                  }).trim()}
                </Badge>
              )}
            </button>
          </CollapsibleTrigger>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="shrink-0 text-erreur hover:bg-erreur-fond hover:text-erreur"
            aria-label={t("materiaux.supprimer", { rang: rang + 1 })}
            onClick={onSupprimer}
          >
            <Trash2 aria-hidden="true" />
          </Button>
        </div>

        <CollapsibleContent className="border-t border-neutral-100 p-3">
          <div className="flex flex-col gap-3">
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

            <div className="w-full sm:max-w-xs">
              <ChampTexte
                name={`materiaux.${rang}.quantite`}
                libelle={t("materiaux.consomme")}
                inputMode="decimal"
                placeholder="0"
                suffixe={courant?.unite || undefined}
                requis
              />
            </div>

            {infoStock && enAttente > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <Badge variante="avertissement">
                  {t("materiaux.enAttenteReceptionBadge", {
                    quantite: formaterQuantite(enAttente),
                    unite: infoStock.unite,
                  })}
                </Badge>
              </div>
            )}
            {infoStock && resteValide !== null && resteAvecAttente !== null && (
              <p
                className={cn(
                  "m-0 text-xs tabular-nums",
                  resteAvecAttente < 0
                    ? "font-medium text-erreur"
                    : resteValide < 0
                      ? "font-medium text-avertissement"
                      : "text-neutral-600",
                )}
              >
                {resteAvecAttente < 0
                  ? t("materiaux.stockDepasseInline", {
                      stock: formaterQuantite(infoStock.stockDebut + enAttente),
                      unite: infoStock.unite,
                    })
                  : resteValide < 0
                    ? t("materiaux.receptionAValiderAvantApprobation", {
                        quantite: formaterQuantite(enAttente),
                        unite: infoStock.unite,
                      })
                    : t("materiaux.resteDisponible", {
                        reste: formaterQuantite(resteValide),
                        unite: infoStock.unite,
                      })}
              </p>
            )}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

/* ------------------------------------------------------------------ *
 * Onglet 2 — Matériaux reçus (suivi terrain, catalogue ou saisie libre).
 * ------------------------------------------------------------------ */

export function SectionLivraisons({ materiaux }: { materiaux: MateriauDisponible[] }) {
  const t = useTranslations("journal.saisie");
  const { control } = useFormContext<ValeursRapport>();
  const lignes = useFieldArray({ control, name: "livraisons", keyName: "idChamp" });
  const erreur = useErreurSection("livraisons");

  const parDesignation = useMemo(
    () => new Map(materiaux.map((m) => [m.designation, m])),
    [materiaux],
  );
  const optionsDesignations = useMemo(
    () =>
      materiaux.map((m) => ({
        valeur: m.designation,
        libelle: m.designation,
        detail: m.unite,
      })),
    [materiaux],
  );
  const optionsUnites = useMemo(
    () =>
      unitesProposees(materiaux).map((unite) => ({
        valeur: unite,
        libelle: unite,
      })),
    [materiaux],
  );

  return (
    <SousRubrique erreur={erreur}>
      <p className="m-0 text-xs text-neutral-500">{t("livraisons.infoAuditSeul")}</p>

      {lignes.fields.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {lignes.fields.map((ligne, rang) => (
            <CarteLivraison
              key={ligne.idChamp}
              rang={rang}
              parDesignation={parDesignation}
              optionsDesignations={optionsDesignations}
              optionsUnites={optionsUnites}
              onSupprimer={() => lignes.remove(rang)}
            />
          ))}
        </ul>
      )}

      <BoutonAjout onClick={() => lignes.append(ligneLivraisonVide(""))}>
        {t("livraisons.ajouter")}
      </BoutonAjout>
    </SousRubrique>
  );
}

function CarteLivraison({
  rang,
  parDesignation,
  optionsDesignations,
  optionsUnites,
  onSupprimer,
}: {
  rang: number;
  parDesignation: Map<string, MateriauDisponible>;
  optionsDesignations: { valeur: string; libelle: string; detail: string }[];
  optionsUnites: { valeur: string; libelle: string }[];
  onSupprimer: () => void;
}) {
  const t = useTranslations("journal.saisie");
  const tEnum = useTranslations("journal.enumerations");
  const { control, setValue, clearErrors } = useFormContext<ValeursRapport>();
  const { errors } = useFormState<ValeursRapport>({ control, name: `livraisons.${rang}` });
  const aErreur = Boolean(errors.livraisons?.[rang]);
  const courant = useWatch({ control, name: `livraisons.${rang}` });

  const conformite = courant?.conformite || "CONFORME";
  const aDetails = Boolean(
    estRenseigne(courant?.heure ?? "") || estRenseigne(courant?.bonLivraison ?? ""),
  );
  const [ouvert, setOuvert] = useState(true);
  const [detailsOuverts, setDetailsOuverts] = useState(aDetails);
  const afficherDetails = detailsOuverts || aDetails;
  const estOuvert = ouvert || aErreur;
  const qteNum = versNombre(courant?.quantite ?? "");

  const changerConformite = (prochaine: string) => {
    setValue(`livraisons.${rang}.conformite`, prochaine, {
      shouldDirty: true,
      shouldValidate: true,
    });
    if (prochaine === "CONFORME") {
      setValue(`livraisons.${rang}.observation`, "", { shouldDirty: true });
      clearErrors(`livraisons.${rang}.observation`);
    }
  };

  return (
    <li>
      <Collapsible
        open={estOuvert}
        onOpenChange={setOuvert}
        className={cn(
          "group/liv rounded-cadre border bg-card transition-colors",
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
                  className="size-4 shrink-0 text-neutral-400 transition-transform group-data-[state=open]/liv:rotate-90"
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-neutral-900">
                  {courant?.designation || t("livraisons.titre", { rang: rang + 1 })}
                </span>
                <Badge
                  variante={
                    conformite === "CONFORME"
                      ? "succes"
                      : conformite === "PARTIELLE"
                        ? "avertissement"
                        : "erreur"
                  }
                  className="shrink-0"
                >
                  {tEnum(`conformite.${conformite as (typeof CONFORMITES)[number]}`)}
                </Badge>
              </span>
              {(courant?.fournisseur || (qteNum !== null && qteNum > 0)) && (
                <span className="flex flex-wrap items-center gap-x-2 pl-6 text-xs text-neutral-500">
                  {courant?.fournisseur && <span className="truncate">{courant.fournisseur}</span>}
                  {qteNum !== null && qteNum > 0 && (
                    <span className="font-medium text-neutral-700 tabular-nums">
                      {t("materiaux.resumeCarteQuantite", {
                        quantite: formaterQuantite(qteNum),
                        unite: courant?.unite || "",
                      }).trim()}
                    </span>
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
            aria-label={t("livraisons.supprimer", { rang: rang + 1 })}
            onClick={onSupprimer}
          >
            <Trash2 aria-hidden="true" />
          </Button>
        </div>

        <CollapsibleContent className="border-t border-neutral-100 p-3">
          <div className="flex flex-col gap-3">
            <div className={RANGEE}>
              <FormField
                control={control}
                name={`livraisons.${rang}.designation`}
                render={({ field }) => (
                  <FormItem className="gap-1.5">
                    <FormLabel>
                      {t("livraisons.designation")} <Requis />
                    </FormLabel>
                    <FormControl>
                      <Combobox
                        options={optionsDesignations}
                        valeur={String(field.value ?? "")}
                        onChange={(choisi) => {
                          const opts = { shouldDirty: true, shouldValidate: true } as const;
                          field.onChange(choisi);
                          const article = parDesignation.get(choisi);
                          if (article) {
                            setValue(`livraisons.${rang}.unite`, article.unite, opts);
                          }
                        }}
                        placeholder={t("livraisons.choisirOuSaisir")}
                        libelleSaisieLibre={(saisie) => t("livraisons.utiliserLibre", { saisie })}
                        largeur="pleine"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <ChampTexte
                name={`livraisons.${rang}.fournisseur`}
                libelle={t("livraisons.fournisseur")}
                requis
              />
            </div>

            <div className={RANGEE}>
              <ChampTexte
                name={`livraisons.${rang}.quantite`}
                libelle={t("livraisons.quantite")}
                inputMode="decimal"
                placeholder="0"
                requis
              />
              <FormField
                control={control}
                name={`livraisons.${rang}.unite`}
                render={({ field }) => (
                  <FormItem className="gap-1.5">
                    <FormLabel>
                      {t("materiaux.unite")} <Requis />
                    </FormLabel>
                    <FormControl>
                      <Combobox
                        options={optionsUnites}
                        valeur={String(field.value ?? "")}
                        onChange={field.onChange}
                        placeholder={t("livraisons.choisirUnite")}
                        libelleSaisieLibre={(saisie) => t("livraisons.utiliserLibre", { saisie })}
                        largeur="pleine"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={control}
              name={`livraisons.${rang}.conformite`}
              render={({ field, fieldState }) => (
                <FormItem className="gap-1.5">
                  <FormLabel>
                    {t("livraisons.conformite")} <Requis />
                  </FormLabel>
                  <ChoixPuces
                    options={CONFORMITES.map((valeur) => ({
                      valeur,
                      libelle: tEnum(`conformite.${valeur}`),
                      ton:
                        valeur === "CONFORME"
                          ? "succes"
                          : valeur === "PARTIELLE"
                            ? "avertissement"
                            : "erreur",
                    }))}
                    valeur={(field.value as (typeof CONFORMITES)[number] | "") ?? ""}
                    onChange={changerConformite}
                    libelle={t("livraisons.conformite")}
                    colonnes={3}
                    invalide={Boolean(fieldState.error)}
                  />
                  <FormMessage />
                </FormItem>
              )}
            />

            {conformite !== "CONFORME" && (
              <ChampTexte
                name={`livraisons.${rang}.observation`}
                libelle={t("livraisons.anomalie")}
                placeholder={t("livraisons.anomalieExemple")}
                requis
              />
            )}

            {afficherDetails ? (
              <div className={cn(RANGEE, "border-t border-neutral-100 pt-3")}>
                <ChampTexte
                  name={`livraisons.${rang}.heure`}
                  libelle={t("livraisons.heure")}
                  type="time"
                />
                <ChampTexte
                  name={`livraisons.${rang}.bonLivraison`}
                  libelle={t("livraisons.bon")}
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setDetailsOuverts(true)}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1 self-start border-0 bg-transparent p-0 text-xs font-medium text-primary-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <Plus className="size-3.5" aria-hidden="true" />
                {t("livraisons.ajouterDetails")}
              </button>
            )}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </li>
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
  postesTravail,
  onEnvoyerAlerte,
  onSignalerBlocage,
}: {
  equipementsParc?: EquipementParcJournal[];
  alertes: Record<string, EtatAlerte>;
  enLigne?: boolean;
  /** Clés des lignes pré-remplies par reprise de la veille (pour badge discret). */
  clesReprises?: readonly string[];
  postesTravail?: PosteTravailJournal[];
  onEnvoyerAlerte?: (alerte: AlerteImmediate) => void;
  onSignalerBlocage?: (cible: CibleBlocageLien) => void;
}) {
  const t = useTranslations("journal.saisie");
  const { control, getValues } = useFormContext<ValeursRapport>();
  const lignes = useFieldArray({ control, name: "equipements", keyName: "idChamp" });
  const rawValeurs = useWatch({ control, name: "equipements" });
  const valeurs = useMemo(() => rawValeurs ?? [], [rawValeurs]);
  const arret = Boolean(useWatch({ control, name: "arret" }));
  const heureDebut = useWatch({ control, name: "heureDebut" }) ?? "";
  const heureFin = useWatch({ control, name: "heureFin" }) ?? "";
  const poste = useWatch({ control, name: "poste" });
  const dureePoste = !arret
    ? dureePosteHeures(heureDebut, heureFin, estPosteNuit(poste, postesTravail))
    : null;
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
                dureePoste={dureePoste}
                alertes={alertes}
                enLigne={enLigne}
                onBasculerOuverte={(etat) => basculerOuverte(cle, etat)}
                onSupprimer={() => {
                  lignes.remove(rang);
                  basculerOuverte(cle, false);
                }}
                onEnvoyerAlerte={onEnvoyerAlerte}
                onSignalerBlocage={onSignalerBlocage}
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
  dureePoste,
  alertes,
  enLigne,
  onBasculerOuverte,
  onSupprimer,
  onEnvoyerAlerte,
  onSignalerBlocage,
}: {
  rang: number;
  cle: string;
  equipementsParc: EquipementParcJournal[];
  parcParId: Map<string, EquipementParcJournal>;
  idsPrisAilleurs: Set<string>;
  estReprise: boolean;
  ouverte: boolean;
  dureePoste: number | null;
  alertes: Record<string, EtatAlerte>;
  enLigne: boolean;
  onBasculerOuverte: (etat: boolean) => void;
  onSupprimer: () => void;
  onEnvoyerAlerte?: (alerte: AlerteImmediate) => void;
  onSignalerBlocage?: (cible: CibleBlocageLien) => void;
}) {
  const t = useTranslations("journal.saisie");
  const tEnum = useTranslations("journal.enumerations");
  const { control, setValue, clearErrors } = useFormContext<ValeursRapport>();
  const { errors } = useFormState<ValeursRapport>({ control, name: `equipements.${rang}` });
  const aErreur = Boolean(errors.equipements?.[rang]);

  const courant = useWatch({ control, name: `equipements.${rang}` });
  const blocagesCourants = useWatch({ control, name: "blocages" }) ?? [];
  const horsParc = Boolean(courant?.horsParc);
  const etat = courant?.etat || "BON";
  const eqParc = !horsParc && courant?.equipementId ? parcParId.get(courant.equipementId) : undefined;
  const cleAlerte = cle ? `equipement:${cle}` : "";
  const titreBlocagePanne = courant?.designation?.trim()
    ? t("equipements.titreBlocagePanne", { nom: courant.designation.trim() })
    : "";
  const blocageDejaCree = Boolean(
    titreBlocagePanne &&
      blocagesCourants.some(
        (b) => b?.titre?.trim().toLowerCase() === titreBlocagePanne.toLowerCase(),
      ),
  );
  const posteChaine = dureePoste ? formaterHeuresSaisie(dureePoste) : null;
  const afficherPoste = Boolean(
    posteChaine &&
      !RACCOURCIS_HEURES_ENGIN.includes(
        posteChaine as (typeof RACCOURCIS_HEURES_ENGIN)[number],
      ),
  );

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
          const enPanne = eq.statut === "EN_PANNE";
          const enMaint = eq.statut === "MAINTENANCE";
          const detail = enPanne
            ? t("equipements.detailParcStatut", {
                code: eq.code,
                statut: t("equipements.statutParcPanne"),
              })
            : enMaint
              ? t("equipements.detailParcStatut", {
                  code: eq.code,
                  statut: t("equipements.statutParcMaintenance"),
                })
              : eq.code;
          return {
            valeur: eq.equipementId,
            libelle: eq.designation,
            detail,
            tonDetail: enPanne
              ? ("erreur" as const)
              : enMaint
                ? ("avertissement" as const)
                : ("neutre" as const),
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
                              const etatParc =
                                selection.statut === "EN_PANNE"
                                  ? "PANNE"
                                  : selection.statut === "MAINTENANCE"
                                    ? "ENTRETIEN"
                                    : "BON";
                              setValue(`equipements.${rang}.etat`, etatParc, opts);
                              if (etatParc === "BON") {
                                setValue(`equipements.${rang}.dureeArret`, "", {
                                  shouldDirty: true,
                                });
                                clearErrors([
                                  `equipements.${rang}.dureeArret`,
                                  `equipements.${rang}.observation`,
                                ]);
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
                  {eqParc &&
                    etat !==
                      (eqParc.statut === "EN_PANNE"
                        ? "PANNE"
                        : eqParc.statut === "MAINTENANCE"
                          ? "ENTRETIEN"
                          : "BON") && (
                      <p className="m-0 text-xs text-information">
                        {t("equipements.changementStatutApprobation", {
                          statut: t(`equipements.etats.${etat}`),
                        })}
                      </p>
                    )}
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
                  {afficherPoste && posteChaine && (
                    <button
                      type="button"
                      onClick={() =>
                        setValue(`equipements.${rang}.heuresUtilisation`, posteChaine, {
                          shouldDirty: true,
                          shouldValidate: true,
                        })
                      }
                      className={cn(
                        "min-h-9 cursor-pointer rounded-md border px-3 text-xs font-medium tabular-nums transition-colors",
                        "focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                        (courant?.heuresUtilisation ?? "").trim() === posteChaine
                          ? "border-primary-500 bg-primary-50 text-primary-800"
                          : "border-primary-200 bg-primary-50/40 text-primary-800 hover:bg-primary-50",
                      )}
                    >
                      {t("equipements.raccourciPosteHeures", {
                        n: posteChaine.replace(".", ","),
                      })}
                    </button>
                  )}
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
                    {onSignalerBlocage && titreBlocagePanne && (
                      <Button
                        type="button"
                        variant={blocageDejaCree ? "ghost" : "outline"}
                        size="sm"
                        disabled={blocageDejaCree}
                        onClick={() =>
                          onSignalerBlocage({
                            nature: "TECHNIQUE",
                            titre: titreBlocagePanne,
                            description: observationTrim,
                          })
                        }
                        className={cn(
                          "h-9 self-start gap-1.5 text-xs",
                          blocageDejaCree && "text-succes opacity-100",
                        )}
                      >
                        {blocageDejaCree ? (
                          <>
                            <Check className="size-3.5" aria-hidden="true" />
                            {t("equipements.blocageLieCree")}
                          </>
                        ) : (
                          <>
                            <ArrowUpRight className="size-3.5" aria-hidden="true" />
                            {t("equipements.signalerCommeBlocage")}
                          </>
                        )}
                      </Button>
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
 * Onglet 3 — Ruptures de stock et besoins urgents (génère une DA).
 * ------------------------------------------------------------------ */

export function SectionBesoins({
  materiaux,
  onSignalerBlocage,
}: {
  materiaux: MateriauDisponible[];
  onSignalerBlocage?: (cible: CibleBlocageLien) => void;
}) {
  const t = useTranslations("journal.saisie");
  const { control } = useFormContext<ValeursRapport>();
  const lignes = useFieldArray({ control, name: "besoins", keyName: "idChamp" });
  const rawValeurs = useWatch({ control, name: "besoins" });
  const valeurs = useMemo(() => rawValeurs ?? [], [rawValeurs]);
  const rawConsommes = useWatch({ control, name: "materiaux" });

  // Stock restant calculé en direct après les consommations déjà saisies dans l'onglet Consommés.
  const materiauxEnDirect = useMemo(() => {
    const consommeParArticle = new Map<string, number>();
    for (const c of rawConsommes ?? []) {
      const q = versNombre(c?.quantite ?? "");
      if (c?.articleId && q !== null && q > 0) {
        consommeParArticle.set(c.articleId, (consommeParArticle.get(c.articleId) ?? 0) + q);
      }
    }
    if (consommeParArticle.size === 0) return materiaux;
    return materiaux.map((m) => {
      const qCons = consommeParArticle.get(m.materiauId) ?? 0;
      if (qCons <= 0) return m;
      return {
        ...m,
        stockDebut: Math.max(0, Math.round((m.stockDebut - qCons) * 1000) / 1000),
      };
    });
  }, [materiaux, rawConsommes]);

  const articlesParId = useMemo(
    () => new Map(materiauxEnDirect.map((m) => [m.materiauId, m])),
    [materiauxEnDirect],
  );

  const articlesEnBesoins = new Set(
    valeurs.map((v) => v?.articleId).filter((id): id is string => Boolean(id)),
  );
  const articlesSousSeuil = materiauxEnDirect
    .filter(
      (m) =>
        (m.seuilAlerte > 0 && m.stockDebut <= m.seuilAlerte) ||
        (m.stockDebut <= 0 &&
          (rawConsommes ?? []).some((c) => c?.articleId === m.materiauId)),
    )
    .filter((m) => !articlesEnBesoins.has(m.materiauId))
    .slice(0, 6);

  return (
    <SousRubrique>
      <p className="m-0 text-xs text-neutral-500">{t("besoins.infoCatalogue")}</p>

      {materiaux.length === 0 ? (
        <Signal ton="avertissement" icone={<TriangleAlert />}>
          <span>{t("besoins.aucunCatalogue")}</span>
          <Button variant="link" size="sm" asChild className="ml-1 h-auto p-0">
            <Link href="/stocks">{t("besoins.allerAuCatalogue")}</Link>
          </Button>
        </Signal>
      ) : (
        articlesSousSeuil.length > 0 && (
          <div className="flex flex-col gap-2 rounded-cadre border border-dashed border-avertissement/40 bg-avertissement-fond/50 p-3">
            <span className="text-xs font-semibold text-avertissement">
              {t("besoins.ajoutRapideAlerte")}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {articlesSousSeuil.map((m) => (
                <button
                  key={m.materiauId}
                  type="button"
                  onClick={() =>
                    lignes.append({
                      nature: m.stockDebut <= 0 ? "RUPTURE" : "URGENT",
                      articleId: m.materiauId,
                      designation: m.designation,
                      quantite: "",
                      unite: m.unite,
                      observation: "",
                    })
                  }
                  className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-avertissement/40 bg-card px-3 py-1 text-xs font-medium text-neutral-800 transition-colors hover:bg-avertissement-fond focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <Plus className="size-3.5 shrink-0 text-avertissement" aria-hidden="true" />
                  <span className="truncate">{m.designation}</span>
                </button>
              ))}
            </div>
          </div>
        )
      )}

      {lignes.fields.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {lignes.fields.map((ligne, rang) => {
            const nature = valeurs[rang]?.nature === "URGENT" ? "URGENT" : "RUPTURE";
            const idsPrisMemeNature = new Set(
              valeurs
                .filter(
                  (item, idx) =>
                    idx !== rang &&
                    (item?.nature === "URGENT" ? "URGENT" : "RUPTURE") === nature &&
                    Boolean(item?.articleId),
                )
                .map((item) => item.articleId),
            );
            return (
              <CarteBesoin
                key={ligne.idChamp}
                rang={rang}
                materiaux={materiauxEnDirect}
                articlesParId={articlesParId}
                idsPrisMemeNature={idsPrisMemeNature}
                onSupprimer={() => lignes.remove(rang)}
                onSignalerBlocage={onSignalerBlocage}
              />
            );
          })}
        </ul>
      )}

      <BoutonAjout
        disabled={materiaux.length === 0}
        onClick={() => lignes.append(besoinVide("RUPTURE"))}
      >
        {t("besoins.ajouter")}
      </BoutonAjout>
    </SousRubrique>
  );
}

function CarteBesoin({
  rang,
  materiaux,
  articlesParId,
  idsPrisMemeNature,
  onSupprimer,
  onSignalerBlocage,
}: {
  rang: number;
  materiaux: MateriauDisponible[];
  articlesParId: Map<string, MateriauDisponible>;
  idsPrisMemeNature: Set<string>;
  onSupprimer: () => void;
  onSignalerBlocage?: (cible: CibleBlocageLien) => void;
}) {
  const t = useTranslations("journal.saisie");
  const { control, setValue } = useFormContext<ValeursRapport>();
  const { errors } = useFormState<ValeursRapport>({ control, name: `besoins.${rang}` });
  const aErreur = Boolean(errors.besoins?.[rang]);
  const courant = useWatch({ control, name: `besoins.${rang}` });
  const blocagesCourants = useWatch({ control, name: "blocages" }) ?? [];
  const nature = courant?.nature === "URGENT" ? "URGENT" : "RUPTURE";
  const aObs = estRenseigne(courant?.observation ?? "");
  const [ouvert, setOuvert] = useState(true);
  const [obsOuverte, setObsOuverte] = useState(aObs);
  const afficherObs = obsOuverte || aObs;
  const estOuvert = ouvert || aErreur;
  const qteNum = versNombre(courant?.quantite ?? "");
  const titreBlocageRupture =
    nature === "RUPTURE" && courant?.designation?.trim()
      ? t("besoins.titreBlocageRupture", { nom: courant.designation.trim() })
      : "";
  const blocageDejaCree = Boolean(
    titreBlocageRupture &&
      blocagesCourants.some(
        (b) => b?.titre?.trim().toLowerCase() === titreBlocageRupture.toLowerCase(),
      ),
  );

  const optionsCatalogue = useMemo(
    () =>
      materiaux
        .filter((m) => !idsPrisMemeNature.has(m.materiauId) || m.materiauId === courant?.articleId)
        .map((m) => {
          const sousSeuil = m.seuilAlerte > 0 && m.stockDebut <= m.seuilAlerte;
          const detail =
            m.seuilAlerte > 0
              ? t("besoins.detailStockSeuil", {
                  stock: formaterQuantite(m.stockDebut),
                  unite: m.unite,
                  seuil: formaterQuantite(m.seuilAlerte),
                })
              : t("besoins.detailStock", {
                  stock: formaterQuantite(m.stockDebut),
                  unite: m.unite,
                });
          return {
            valeur: m.materiauId,
            libelle: m.designation,
            detail,
            tonDetail:
              m.stockDebut <= 0
                ? ("erreur" as const)
                : sousSeuil
                  ? ("avertissement" as const)
                  : ("neutre" as const),
          };
        }),
    [materiaux, idsPrisMemeNature, courant?.articleId, t],
  );

  return (
    <li>
      <Collapsible
        open={estOuvert}
        onOpenChange={setOuvert}
        className={cn(
          "group/bes rounded-cadre border bg-card transition-colors",
          aErreur ? "border-erreur" : "border-neutral-200",
        )}
      >
        <div className="flex items-center gap-1.5 px-3 py-2.5">
          <CollapsibleTrigger asChild>
            <button
              type="button"
              className="flex min-h-10 min-w-0 flex-1 cursor-pointer items-center gap-2 border-0 bg-transparent p-0 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <ChevronRight
                className="size-4 shrink-0 text-neutral-400 transition-transform group-data-[state=open]/bes:rotate-90"
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold text-neutral-900">
                {courant?.designation ||
                  t("besoins.titre", { nature: t(`besoins.natures.${nature}`), rang: rang + 1 })}
              </span>
              {qteNum !== null && qteNum > 0 && (
                <span className="shrink-0 text-xs font-medium text-neutral-600 tabular-nums">
                  {t("materiaux.resumeCarteQuantite", {
                    quantite: formaterQuantite(qteNum),
                    unite: courant?.unite || "",
                  }).trim()}
                </span>
              )}
              <Badge
                variante={nature === "RUPTURE" ? "erreur" : "avertissement"}
                className="shrink-0"
              >
                {t(`besoins.natures.${nature}`)}
              </Badge>
            </button>
          </CollapsibleTrigger>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="shrink-0 text-erreur hover:bg-erreur-fond hover:text-erreur"
            aria-label={t("besoins.supprimer", { rang: rang + 1 })}
            onClick={onSupprimer}
          >
            <Trash2 aria-hidden="true" />
          </Button>
        </div>

        <CollapsibleContent className="border-t border-neutral-100 p-3">
          <div className="flex flex-col gap-3">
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
            <div className="w-full sm:max-w-xs">
              <ChampTexte
                name={`besoins.${rang}.quantite`}
                libelle={t("besoins.quantite")}
                inputMode="decimal"
                placeholder="0"
                suffixe={courant?.unite || undefined}
                requis
              />
            </div>

            {afficherObs ? (
              <ChampTexte
                name={`besoins.${rang}.observation`}
                libelle={t("besoins.observation")}
                placeholder={t("besoins.observationExemple")}
              />
            ) : (
              <button
                type="button"
                onClick={() => setObsOuverte(true)}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1 self-start border-0 bg-transparent p-0 text-xs font-medium text-primary-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <Plus className="size-3.5" aria-hidden="true" />
                {t("besoins.ajouterObservation")}
              </button>
            )}

            {nature === "RUPTURE" && onSignalerBlocage && titreBlocageRupture && (
              <Button
                type="button"
                variant={blocageDejaCree ? "ghost" : "outline"}
                size="sm"
                disabled={blocageDejaCree}
                onClick={() =>
                  onSignalerBlocage({
                    nature: "APPROVISIONNEMENT",
                    titre: titreBlocageRupture,
                    description: (courant?.observation ?? "").trim(),
                  })
                }
                className={cn(
                  "h-9 self-start gap-1.5 text-xs",
                  blocageDejaCree && "text-succes opacity-100",
                )}
              >
                {blocageDejaCree ? (
                  <>
                    <Check className="size-3.5" aria-hidden="true" />
                    {t("besoins.blocageLieCree")}
                  </>
                ) : (
                  <>
                    <ArrowUpRight className="size-3.5" aria-hidden="true" />
                    {t("besoins.signalerCommeBlocage")}
                  </>
                )}
              </Button>
            )}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}
