"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  CircleAlert,
  ClipboardCheck,
  Clock,
  FilePlus2,
  LoaderCircle,
  Lock,
  Pencil,
  Plus,
  Ruler,
  Search,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import {
  Badge,
  BoutonActionTableau,
  DialogueConfirmation,
  EtatChargement,
  EtatErreur,
  EtatVide,
  GroupeActionsTableau,
  IconeStatutTableau,
  TexteTronque,
} from "@/components/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { lireArbre } from "@/features/decoupage/adaptateur";
import { cleArbre } from "@/features/decoupage/cles";
import { Ecart, Periode, Physique, Statut } from "@/features/decoupage/components/CellulesCase";
import {
  aplatirCases,
  filtrerCasesActives,
  filtrerCasesParNature,
} from "@/features/decoupage/regles";
import type { CaseArbre } from "@/features/decoupage/types";
import { CLE_TOUTES_LISTES_DOCUMENTS_GED } from "@/features/ged/cles";
import { BoutonPermis, PERMISSIONS, useDroits } from "@/features/habilitations";
import { modifierProjet } from "@/features/projets/adaptateur";
import { cleProjet } from "@/features/projets/cles";
import { projetModifiable } from "@/features/projets/regles";
import type { Projet } from "@/features/projets/types";
import { ErreurApi } from "@/lib/api";
import { ABSENT, formaterMontant, formaterSaisieMontant } from "@/lib/format";

import { listerDossiersEtudes, supprimerDossierEtude } from "../adaptateur";
import { cleDossiersEtudes, cleVerrouEtudes } from "../cles";
import {
  dossiersParElementEtude,
  filtrerDossiersEtudes,
  verdictPourEtape,
  type FiltreStatutDossierEtude,
} from "../regles";
import { ETAPES_VISA, type DossierEtude, type EtapeVisa } from "../types";
import { TiroirDossierEtudeFormulaire } from "./TiroirDossierEtudeFormulaire";
import {
  iconeVerdictVisa,
  TiroirExamenDossierEtude,
  varianteStatutDossier,
} from "./TiroirExamenDossierEtude";

const CLES_DISPONIBILITES = ["disponible", "partielle", "en_acquisition", "litige"] as const;
const CLES_DELIMITATIONS = ["borne", "en_cours", "non_borne"] as const;
const CLES_PERMIS_STATUTS = ["obtenu", "instruction", "non_depose", "non_applicable"] as const;
const VALEUR_VIDE = "__vide__";

const FILTRES_STATUT_DOSSIER: readonly FiltreStatutDossierEtude[] = [
  "TOUS",
  "EN_COURS_VISAS",
  "RESERVES_A_LEVER",
  "A_REPRENDRE",
  "VALIDEE_BPE",
  "FOURNIE_MOA",
  "BROUILLON",
  "EN_RETARD",
];

export interface PropsEspaceEtudesProjet {
  projet: Projet;
  onOuvrirElement: (elementId: string, options?: { focusMesure?: boolean }) => void;
  onCreerEtudeDecoupage: () => void;
}

function libelleCourtEtape(etape: EtapeVisa): string {
  switch (etape) {
    case "NORMALISATION":
      return "NORM";
    case "MOE":
      return "MOE";
  }
}

function extraireMessageErreurEtude(e: unknown, repli: string): string {
  if (e instanceof ErreurApi) {
    const champs = Object.values(e.erreursParChamp ?? {});
    if (e.code === "validation" && champs.length > 0) {
      return champs.join(" ");
    }
    return e.message || repli;
  }
  if (e instanceof Error && e.message) return e.message;
  return repli;
}

/**
 * Espace Études & Visas d'un projet (source de vérité unique : découpage + circuit de visas) :
 * 1. Tâches d'études du découpage réel (`Element.nature = "ETUDE"`) avec statut de leur dossier.
 * 2. Foncier & autorisations (emprise, permis de construire et purge des droits).
 * 3. Circuit de visas techniques (BET → Normalisation → MOE) branché sur l'API réelle.
 */
export function EspaceEtudesProjet({
  projet,
  onOuvrirElement,
  onCreerEtudeDecoupage,
}: PropsEspaceEtudesProjet) {
  const params = useSearchParams();
  const dossierUrlId = params.get("dossier");

  const requeteArbre = useQuery({
    queryKey: cleArbre(projet.id),
    queryFn: ({ signal }) => lireArbre(projet.id, signal),
    enabled: projet.decoupageCree,
  });

  const requeteDossiers = useQuery({
    queryKey: cleDossiersEtudes(projet.id),
    queryFn: ({ signal }) => listerDossiersEtudes(projet.id, signal),
  });

  const [dossierExamineSelectionId, setDossierExamineSelectionId] = useState<string | null>(
    dossierUrlId,
  );
  const [dernierDossierUrlId, setDernierDossierUrlId] = useState<string | null>(dossierUrlId);
  if (dossierUrlId !== dernierDossierUrlId) {
    setDernierDossierUrlId(dossierUrlId);
    if (dossierUrlId) {
      setDossierExamineSelectionId(dossierUrlId);
    }
  }
  const [creationDossierPourElementId, setCreationDossierPourElementId] = useState<string | null>(
    null,
  );
  const [formulaireDossierOuvert, setFormulaireDossierOuvert] = useState(false);

  const casesActives = useMemo(
    () => (requeteArbre.data ? filtrerCasesActives(requeteArbre.data.cases) : []),
    [requeteArbre.data],
  );

  // Tâches d'études strictement de nature ETUDE (pour le tableau ET pour le sélecteur de liaison).
  const casesEtudes = useMemo(() => {
    const filtre = filtrerCasesParNature(casesActives, "ETUDE");
    return aplatirCases(filtre).filter(
      (une) => une.acces === "COMPLET" && une.nature === "ETUDE",
    );
  }, [casesActives]);

  // Lots et tâches de nature TRAVAUX (pour le ciblage explicite du verrou marché public).
  const elementsTravaux = useMemo(() => {
    const filtre = filtrerCasesParNature(casesActives, "TRAVAUX");
    return aplatirCases(filtre).filter(
      (une) => une.acces === "COMPLET" && une.nature === "TRAVAUX",
    );
  }, [casesActives]);

  const dossiers = useMemo(() => requeteDossiers.data ?? [], [requeteDossiers.data]);
  const dossiersParElement = useMemo(
    () => dossiersParElementEtude(dossiers, casesEtudes),
    [dossiers, casesEtudes],
  );

  return (
    <div className="flex flex-col gap-6">
      <SectionTachesEtudes
        projet={projet}
        enChargement={projet.decoupageCree && requeteArbre.isPending}
        enErreur={projet.decoupageCree && requeteArbre.isError}
        onReessayer={() => void requeteArbre.refetch()}
        taches={casesEtudes}
        dossiersParElement={dossiersParElement}
        onOuvrirElement={onOuvrirElement}
        onCreerEtudeDecoupage={onCreerEtudeDecoupage}
        onOuvrirDossier={(dossierId) => setDossierExamineSelectionId(dossierId)}
        onCreerDossierPourElement={(elementId) => {
          setCreationDossierPourElementId(elementId);
          setFormulaireDossierOuvert(true);
        }}
      />

      <SectionFoncierEtAutorisations key={projet.id} projet={projet} />

      <SectionCircuitVisas
        key={`visas-${projet.id}`}
        projet={projet}
        dossiers={dossiers}
        enChargement={requeteDossiers.isPending}
        enErreur={requeteDossiers.isError}
        onReessayer={() => void requeteDossiers.refetch()}
        elementsEtudes={casesEtudes}
        elementsTravaux={elementsTravaux}
        dossierExamineId={dossierExamineSelectionId}
        onDossierExamineIdChange={setDossierExamineSelectionId}
        formulaireCreationOuvert={formulaireDossierOuvert}
        elementInitialCreationId={creationDossierPourElementId}
        onOuvrirCreation={() => {
          setCreationDossierPourElementId(null);
          setFormulaireDossierOuvert(true);
        }}
        onFermerCreation={() => {
          setFormulaireDossierOuvert(false);
          setCreationDossierPourElementId(null);
        }}
        onCreerEtudeDecoupage={onCreerEtudeDecoupage}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * 1. Livrables / Tâches d'études du découpage réel (`nature = "ETUDE"`).
 * ------------------------------------------------------------------ */

function SectionTachesEtudes({
  projet,
  enChargement,
  enErreur,
  onReessayer,
  taches,
  dossiersParElement,
  onOuvrirElement,
  onCreerEtudeDecoupage,
  onOuvrirDossier,
  onCreerDossierPourElement,
}: {
  projet: Projet;
  enChargement: boolean;
  enErreur: boolean;
  onReessayer: () => void;
  taches: CaseArbre[];
  dossiersParElement: Map<string, DossierEtude[]>;
  onOuvrirElement: (id: string, options?: { focusMesure?: boolean }) => void;
  onCreerEtudeDecoupage: () => void;
  onOuvrirDossier: (dossierId: string) => void;
  onCreerDossierPourElement: (elementId: string) => void;
}) {
  const t = useTranslations("etudes.livrablesDecoupage");
  const tVisas = useTranslations("etudes.visas");
  const { peutSurProjet } = useDroits();
  const modifiable = projetModifiable(projet);
  const peutDecouper =
    projet.decoupageCree && peutSurProjet(PERMISSIONS.DECOUPER, projet) && modifiable;
  const peutMesurer = peutSurProjet(PERMISSIONS.MESURER, projet) && modifiable;
  const peutCreerDossier =
    modifiable &&
    (peutSurProjet(PERMISSIONS.ETUDES_GERER, projet) ||
      peutSurProjet(PERMISSIONS.ETUDES_DEPOSER, projet));

  return (
    <section className="flex flex-col gap-4 rounded-cadre border border-solid border-neutral-200 bg-neutral-0 p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="m-0 text-base font-semibold text-neutral-900">{t("titre")}</h2>
          <p className="m-0 text-sm text-neutral-600">{t("description")}</p>
        </div>
        {projet.decoupageCree && (
          <BoutonPermis
            type="button"
            size="sm"
            permis={peutDecouper}
            permission={PERMISSIONS.DECOUPER}
            onClick={onCreerEtudeDecoupage}
          >
            <Plus className="size-4" aria-hidden="true" />
            {t("ajouter")}
          </BoutonPermis>
        )}
      </div>

      {!projet.decoupageCree ? (
        <Alert variant="information">
          <CircleAlert className="size-4" aria-hidden="true" />
          <AlertDescription>{t("sansDecoupage")}</AlertDescription>
        </Alert>
      ) : enChargement ? (
        <EtatChargement />
      ) : enErreur ? (
        <EtatErreur onReessayer={onReessayer} />
      ) : taches.length === 0 ? (
        <EtatVide titre={t("vide")} />
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-cadre border border-solid border-neutral-200 md:block">
            <Table className="w-full min-w-[960px] table-fixed">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-[270px]">
                    <TexteTronque texte={t("colonneElement")} variante="colonne" />
                  </TableHead>
                  <TableHead className="w-[210px]">
                    <TexteTronque texte={t("colonneDossierVisa")} variante="colonne" />
                  </TableHead>
                  <TableHead className="w-[175px]">
                    <TexteTronque texte={t("colonneDates")} variante="colonne" />
                  </TableHead>
                  <TableHead className="w-[95px]">
                    <TexteTronque texte={t("colonnePhysique")} variante="colonne" />
                  </TableHead>
                  <TableHead className="w-[82px]">
                    <TexteTronque texte={t("colonneEcart")} variante="colonne" />
                  </TableHead>
                  <TableHead className="w-[62px]">
                    <TexteTronque texte={t("colonneStatut")} variante="colonne" />
                  </TableHead>
                  <TableHead className="w-[96px] text-right">
                    <TexteTronque texte={t("colonneActions")} variante="colonne" />
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {taches.map((une) => {
                  const dossiersLies = dossiersParElement.get(une.id) ?? [];
                  const peutMesurerLigne = peutMesurer && une.estFeuille && une.estActif && !une.cloture;
                  return (
                    <TableRow
                      key={une.id}
                      onClick={() => onOuvrirElement(une.id)}
                      className="cursor-pointer transition-colors"
                    >
                      <TableCell className="overflow-hidden">
                        <div className="flex items-center gap-2">
                          {une.numero && (
                            <span className="shrink-0 font-mono text-xs text-neutral-500">
                              {une.numero}
                            </span>
                          )}
                          <TexteTronque texte={une.libelle} />
                        </div>
                      </TableCell>
                      <TableCell
                        className="overflow-hidden"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {dossiersLies.length > 0 ? (
                          <div className="flex flex-wrap items-center gap-1">
                            {dossiersLies.slice(0, 2).map((d) => (
                              <button
                                key={d.id}
                                type="button"
                                onClick={() => onOuvrirDossier(d.id)}
                                className="cursor-pointer border-0 bg-transparent p-0 text-left"
                              >
                                <Badge variante={varianteStatutDossier(d.statut)}>
                                  {`${d.reference} · ${tVisas(`statuts.${d.statut}`)}`}
                                </Badge>
                              </button>
                            ))}
                            {dossiersLies.length > 2 && (
                              <Badge variante="neutre">{`+${dossiersLies.length - 2}`}</Badge>
                            )}
                          </div>
                        ) : peutCreerDossier ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs text-primary-700"
                            onClick={() => onCreerDossierPourElement(une.id)}
                          >
                            <FilePlus2 className="size-3.5" aria-hidden="true" />
                            {t("creerDossierLie")}
                          </Button>
                        ) : (
                          <span className="text-xs text-neutral-400">{t("aucunDossierLie")}</span>
                        )}
                      </TableCell>
                      <TableCell className="overflow-hidden">
                        <Periode
                          debut={une.dateDebutPrevue}
                          fin={une.dateFinPrevue}
                          calculees={une.datesCalculees}
                        />
                      </TableCell>
                      <TableCell className="overflow-hidden">
                        <Physique une={une} />
                      </TableCell>
                      <TableCell className="overflow-hidden">
                        <Ecart valeur={une.ecart} />
                      </TableCell>
                      <TableCell>
                        <Statut une={une} variante="icone" />
                      </TableCell>
                      <TableCell
                        className="text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <GroupeActionsTableau
                          actions={[
                            ...(peutMesurerLigne
                              ? [
                                  {
                                    id: "mesurer",
                                    icone: <Ruler />,
                                    libelle: t("actionMesurer"),
                                    onClick: () =>
                                      onOuvrirElement(une.id, { focusMesure: true }),
                                  },
                                ]
                              : []),
                            {
                              id: "ouvrir",
                              icone: <Pencil />,
                              libelle: t("actionOuvrir"),
                              onClick: () => onOuvrirElement(une.id),
                            },
                          ]}
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          <div className="flex flex-col gap-2.5 md:hidden">
            {taches.map((une) => {
              const dossiersLies = dossiersParElement.get(une.id) ?? [];
              const peutMesurerLigne =
                peutMesurer && une.estFeuille && une.estActif && !une.cloture;
              return (
                <div
                  key={une.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onOuvrirElement(une.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onOuvrirElement(une.id);
                    }
                  }}
                  className="flex cursor-pointer flex-col gap-2 rounded-cadre border border-solid border-neutral-200 bg-neutral-0 p-3.5 text-left"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      {une.numero && (
                        <span className="mr-1.5 font-mono text-xs text-neutral-500">
                          {une.numero}
                        </span>
                      )}
                      <span className="font-medium text-neutral-900">{une.libelle}</span>
                    </div>
                    <div
                      className="flex shrink-0 items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {peutMesurerLigne && (
                        <BoutonActionTableau
                          icone={<Ruler />}
                          libelle={t("actionMesurer")}
                          onClick={() => onOuvrirElement(une.id, { focusMesure: true })}
                        />
                      )}
                      <Statut une={une} variante="icone" />
                    </div>
                  </div>
                  <div
                    className="flex flex-wrap items-center gap-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {dossiersLies.length > 0 ? (
                      dossiersLies.map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => onOuvrirDossier(d.id)}
                          className="cursor-pointer border-0 bg-transparent p-0"
                        >
                          <Badge variante={varianteStatutDossier(d.statut)}>
                            {`${d.reference} · ${tVisas(`statuts.${d.statut}`)}`}
                          </Badge>
                        </button>
                      ))
                    ) : peutCreerDossier ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs text-primary-700"
                        onClick={() => onCreerDossierPourElement(une.id)}
                      >
                        <FilePlus2 className="size-3.5" aria-hidden="true" />
                        {t("creerDossierLie")}
                      </Button>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-600">
                    <Periode
                      debut={une.dateDebutPrevue}
                      fin={une.dateFinPrevue}
                      calculees={une.datesCalculees}
                    />
                    <div className="flex items-center gap-2">
                      <Physique une={une} />
                      <Ecart valeur={une.ecart} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ *
 * 2. Foncier & autorisations uniquement (emprise, permis, purge).
 *    Le tableau libre « Études préalables » est retiré (source de vérité unique = découpage + visas).
 * ------------------------------------------------------------------ */

function SectionFoncierEtAutorisations({ projet }: { projet: Projet }) {
  const tFoncier = useTranslations("etudes.foncier");
  const t = useTranslations("ficheProjet.configuration");
  const titreSection = tFoncier("titre");
  const descriptionSection = tFoncier("description");
  const libelleEnregistrer = tFoncier("enregistrer");
  const client = useQueryClient();
  const { peutSurProjet, voitMontants } = useDroits();
  const peutModifier =
    peutSurProjet("projets.ecrire", projet) && projetModifiable(projet);

  const infos = projet.informationsComplementaires;
  const [disponibilite, setDisponibilite] = useState(infos.disponibilite ?? "");
  const [delimitation, setDelimitation] = useState(infos.delimitation ?? "");
  const [titreFoncier, setTitreFoncier] = useState(infos.titre_foncier ?? "");
  const [permisStatut, setPermisStatut] = useState(infos.permis_statut ?? "");
  const [permisNum, setPermisNum] = useState(infos.permis_num ?? "");
  const [purgeTotal, setPurgeTotal] = useState(infos.purge_total ?? "");
  const [purgeEngage, setPurgeEngage] = useState(infos.purge_engage ?? "");
  const [purgePaye, setPurgePaye] = useState(infos.purge_paye ?? "");
  const [erreur, setErreur] = useState<string | null>(null);

  const sauvegarde = useMutation({
    mutationFn: () =>
      modifierProjet(projet.id, {
        informationsComplementaires: {
          ...projet.informationsComplementaires,
          disponibilite,
          delimitation,
          titre_foncier: titreFoncier.trim(),
          permis_statut: permisStatut,
          permis_num: permisNum.trim(),
          ...(voitMontants
            ? {
                purge_total: purgeTotal,
                purge_engage: purgeEngage,
                purge_paye: purgePaye,
              }
            : {}),
        },
      }),
    onSuccess: async () => {
      toast.success(tFoncier("enregistre"));
      setErreur(null);
      await client.invalidateQueries({ queryKey: cleProjet(projet.id) });
    },
    onError: (e) => {
      const msg = e instanceof ErreurApi && e.message ? e.message : tFoncier("erreurEnregistrement");
      setErreur(msg);
      toast.error(msg);
    },
  });

  return (
    <section className="flex flex-col gap-4 rounded-cadre border border-solid border-neutral-200 bg-neutral-0 p-4 shadow-sm sm:p-5">
      <div className="flex flex-col gap-1">
        <h2 className="m-0 text-base font-semibold text-neutral-900">{titreSection}</h2>
        <p className="m-0 text-sm text-neutral-600">{descriptionSection}</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label>{t("champs.disponibilite")}</Label>
          <Select
            value={disponibilite || VALEUR_VIDE}
            disabled={!peutModifier}
            onValueChange={(v) => setDisponibilite(v === VALEUR_VIDE ? "" : v)}
          >
            <SelectTrigger size="champ" largeur="pleine" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={VALEUR_VIDE}>{ABSENT}</SelectItem>
              {CLES_DISPONIBILITES.map((cle) => (
                <SelectItem key={cle} value={cle}>
                  {t(`options.disponibilites.${cle}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label>{t("champs.delimitation")}</Label>
          <Select
            value={delimitation || VALEUR_VIDE}
            disabled={!peutModifier}
            onValueChange={(v) => setDelimitation(v === VALEUR_VIDE ? "" : v)}
          >
            <SelectTrigger size="champ" largeur="pleine" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={VALEUR_VIDE}>{ABSENT}</SelectItem>
              {CLES_DELIMITATIONS.map((cle) => (
                <SelectItem key={cle} value={cle}>
                  {t(`options.delimitations.${cle}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label>{t("champs.titreFoncier")}</Label>
          <Input
            value={titreFoncier}
            disabled={!peutModifier}
            placeholder={t("champs.titreFoncierPlaceholder")}
            onChange={(e) => setTitreFoncier(e.target.value)}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label>{t("champs.permisStatut")}</Label>
          <Select
            value={permisStatut || VALEUR_VIDE}
            disabled={!peutModifier}
            onValueChange={(v) => setPermisStatut(v === VALEUR_VIDE ? "" : v)}
          >
            <SelectTrigger size="champ" largeur="pleine" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={VALEUR_VIDE}>{ABSENT}</SelectItem>
              {CLES_PERMIS_STATUTS.map((cle) => (
                <SelectItem key={cle} value={cle}>
                  {t(`options.permisStatuts.${cle}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label>{t("champs.permisNum")}</Label>
          <Input
            value={permisNum}
            disabled={!peutModifier}
            placeholder={t("champs.permisNumPlaceholder")}
            onChange={(e) => setPermisNum(e.target.value)}
          />
        </div>

        {voitMontants && (
          <>
            <div className="flex flex-col gap-1.5">
              <Label>{t("champs.purgeTotal")}</Label>
              <Input
                inputMode="numeric"
                value={purgeTotal}
                disabled={!peutModifier}
                placeholder={t("champs.purgeTotalPlaceholder")}
                className="tabular-nums"
                onChange={(e) => setPurgeTotal(formaterSaisieMontant(e.target.value))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>{t("champs.purgeEngage")}</Label>
              <Input
                inputMode="numeric"
                value={purgeEngage}
                disabled={!peutModifier}
                placeholder={t("champs.purgeEngagePlaceholder")}
                className="tabular-nums"
                onChange={(e) => setPurgeEngage(formaterSaisieMontant(e.target.value))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>{t("champs.purgePaye")}</Label>
              <Input
                inputMode="numeric"
                value={purgePaye}
                disabled={!peutModifier}
                placeholder={t("champs.purgePayePlaceholder")}
                className="tabular-nums"
                onChange={(e) => setPurgePaye(formaterSaisieMontant(e.target.value))}
              />
            </div>
          </>
        )}
      </div>

      {erreur && (
        <Alert variant="erreur">
          <CircleAlert className="size-4" aria-hidden="true" />
          <AlertDescription>{erreur}</AlertDescription>
        </Alert>
      )}

      {peutModifier && (
        <div className="flex justify-end">
          <Button
            type="button"
            size="sm"
            disabled={sauvegarde.isPending}
            onClick={() => sauvegarde.mutate()}
          >
            {sauvegarde.isPending && (
              <LoaderCircle className="animate-spin" aria-hidden="true" />
            )}
            {libelleEnregistrer}
          </Button>
        </div>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ *
 * 3. Circuit de Visas Techniques (`BET → Normalisation → MOE`, API réelle).
 * ------------------------------------------------------------------ */

function SectionCircuitVisas({
  projet,
  dossiers,
  enChargement,
  enErreur,
  onReessayer,
  elementsEtudes,
  elementsTravaux,
  dossierExamineId,
  onDossierExamineIdChange,
  formulaireCreationOuvert,
  elementInitialCreationId,
  onOuvrirCreation,
  onFermerCreation,
  onCreerEtudeDecoupage,
}: {
  projet: Projet;
  dossiers: DossierEtude[];
  enChargement: boolean;
  enErreur: boolean;
  onReessayer: () => void;
  elementsEtudes: CaseArbre[];
  elementsTravaux: CaseArbre[];
  dossierExamineId: string | null;
  onDossierExamineIdChange: (id: string | null) => void;
  formulaireCreationOuvert: boolean;
  elementInitialCreationId: string | null;
  onOuvrirCreation: () => void;
  onFermerCreation: () => void;
  onCreerEtudeDecoupage: () => void;
}) {
  const t = useTranslations("etudes.visas");
  const tGenerique = useTranslations("uiGenerique");
  const tDt = useTranslations("dataTable");
  const queryClient = useQueryClient();
  const { peutSurProjet, voitMontants } = useDroits();

  const modifiable = projetModifiable(projet);
  const peutCreer =
    modifiable &&
    (peutSurProjet(PERMISSIONS.ETUDES_GERER, projet) ||
      peutSurProjet(PERMISSIONS.ETUDES_DEPOSER, projet));
  const peutGerer = modifiable && peutSurProjet(PERMISSIONS.ETUDES_GERER, projet);

  const [recherche, setRecherche] = useState("");
  const [filtreStatut, setFiltreStatut] = useState<FiltreStatutDossierEtude>("TOUS");
  const [dossierEdition, setDossierEdition] = useState<DossierEtude | null>(null);
  const [dossierASupprimer, setDossierASupprimer] = useState<DossierEtude | null>(null);

  const invalidationComplete = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: cleDossiersEtudes(projet.id) }),
      queryClient.invalidateQueries({ queryKey: cleVerrouEtudes(projet.id) }),
      queryClient.invalidateQueries({ queryKey: cleArbre(projet.id) }),
      queryClient.invalidateQueries({ queryKey: CLE_TOUTES_LISTES_DOCUMENTS_GED }),
    ]);
  };

  const suppression = useMutation({
    mutationFn: (id: string) => supprimerDossierEtude(projet.id, id),
    onSuccess: async (_res, id) => {
      if (dossierExamineId === id) onDossierExamineIdChange(null);
      if (dossierASupprimer) {
        toast.success(t("suppression.succes", { code: dossierASupprimer.reference }));
      }
      setDossierASupprimer(null);
      await invalidationComplete();
    },
    onError: (e) => {
      toast.error(extraireMessageErreurEtude(e, t("erreurs.generique")));
      setDossierASupprimer(null);
    },
  });

  const dossiersFiltres = useMemo(
    () => filtrerDossiersEtudes(dossiers, recherche, filtreStatut),
    [dossiers, recherche, filtreStatut],
  );

  const dossierExamine = useMemo(
    () => dossiers.find((item) => item.id === dossierExamineId) ?? null,
    [dossiers, dossierExamineId],
  );

  const optionsFiltreStatut = useMemo(
    () =>
      FILTRES_STATUT_DOSSIER.map((cle) => ({
        valeur: cle,
        libelle: t(`filtresStatut.${cle}`),
      })),
    [t],
  );

  const filtresActifs = recherche.trim() !== "" || filtreStatut !== "TOUS";

  return (
    <section className="flex flex-col gap-4 rounded-cadre border border-solid border-neutral-200 bg-neutral-0 p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="m-0 text-base font-semibold text-neutral-900">{t("titre")}</h2>
          <p className="m-0 text-sm text-neutral-600">{t("description")}</p>
        </div>
        {peutCreer && (
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setDossierEdition(null);
              onOuvrirCreation();
            }}
          >
            <FilePlus2 className="size-4" aria-hidden="true" />
            {t("deposer")}
          </Button>
        )}
      </div>

      {projet.natureProjet === "PUBLIC" && (
        <Alert variant="avertissement">
          <Lock className="size-4" aria-hidden="true" />
          <AlertDescription>{t("bandeauMarchePublic")}</AlertDescription>
        </Alert>
      )}

      {enChargement && <EtatChargement />}
      {enErreur && <EtatErreur onReessayer={onReessayer} />}

      {!enChargement && !enErreur && (
        <>
          {dossiers.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-60 max-w-sm flex-1">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-neutral-400"
                  aria-hidden="true"
                />
                <Input
                  value={recherche}
                  onChange={(e) => setRecherche(e.target.value)}
                  placeholder={t("filtreRecherchePlaceholder")}
                  className="pl-9"
                />
              </div>
              <Combobox
                options={optionsFiltreStatut}
                valeur={filtreStatut}
                onChange={(v) => setFiltreStatut((v || "TOUS") as FiltreStatutDossierEtude)}
                placeholder={t("filtresStatut.TOUS")}
                taille="sm"
                largeur="compacte"
                className="w-56"
                aria-label={t("colonnes.statut")}
              />
              {filtresActifs && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setRecherche("");
                    setFiltreStatut("TOUS");
                  }}
                >
                  {tDt("reinitialiserFiltres")}
                </Button>
              )}
            </div>
          )}

          {dossiersFiltres.length === 0 ? (
            <EtatVide titre={t("videTitre")} description={t("videAide")} />
          ) : (
            <>
              <div className="hidden overflow-x-auto rounded-cadre border border-solid border-neutral-200 md:block">
                <Table className="w-full min-w-[940px] table-fixed">
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="w-[100px]">
                        <TexteTronque texte={t("colonnes.code")} variante="colonne" />
                      </TableHead>
                      <TableHead className="w-[270px]">
                        <TexteTronque texte={t("colonnes.titre")} variante="colonne" />
                      </TableHead>
                      <TableHead className="w-[62px]">
                        <TexteTronque texte={t("colonnes.indice")} variante="colonne" />
                      </TableHead>
                      <TableHead className="w-[88px]">
                        <TexteTronque texte={t("colonnes.normalisation")} variante="colonne" />
                      </TableHead>
                      <TableHead className="w-[70px]">
                        <TexteTronque texte={t("colonnes.moe")} variante="colonne" />
                      </TableHead>
                      <TableHead className="w-[155px]">
                        <TexteTronque texte={t("colonnes.statut")} variante="colonne" />
                      </TableHead>
                      {voitMontants && (
                        <TableHead className="w-[110px] text-right">
                          <TexteTronque texte={t("colonnes.honoraires")} variante="colonne" />
                        </TableHead>
                      )}
                      <TableHead className="w-[116px] text-right">
                        <TexteTronque texte={t("colonnes.actions")} variante="colonne" />
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {dossiersFiltres.map((item) => {
                      const vNorm = verdictPourEtape(item, "NORMALISATION");
                      const vMoe = verdictPourEtape(item, "MOE");
                      const cfgNorm = iconeVerdictVisa(vNorm);
                      const cfgMoe = iconeVerdictVisa(vMoe);
                      return (
                        <TableRow
                          key={item.id}
                          onClick={() => onDossierExamineIdChange(item.id)}
                          className="cursor-pointer transition-colors"
                        >
                          <TableCell className="overflow-hidden font-mono text-xs">
                            <TexteTronque texte={item.reference} />
                          </TableCell>
                          <TableCell className="overflow-hidden">
                            <div className="flex flex-col gap-0.5">
                              <TexteTronque texte={item.titre} />
                              <div className="flex flex-wrap items-center gap-1.5">
                                {item.tiersBetNom && (
                                  <span className="inline-flex items-center gap-1 truncate text-xs text-neutral-600">
                                    <Building2 className="size-3 shrink-0" aria-hidden="true" />
                                    {item.tiersBetNom}
                                  </span>
                                )}
                                <span className="truncate text-xs text-neutral-500">
                                  {item.porteeVerrou === "CIBLEE" && item.elements.length > 0
                                    ? item.elements.map((e) => e.libelle).join(", ")
                                    : t(`portees.${item.porteeVerrou}`)}
                                </span>
                                {item.demarreSousDerogation && (
                                  <Badge variante="avertissement">
                                    {t("badges.sousDerogation")}
                                  </Badge>
                                )}
                                {item.suiviDelai.estEnRetardInstruction && (
                                  <Badge variante="erreur" icone={<Clock aria-hidden="true" />}>
                                    {t("delai.badgeRetard", {
                                      jours: item.suiviDelai.joursRetardInstruction,
                                    })}
                                  </Badge>
                                )}
                                {item.avertissementVerrouSansCible && (
                                  <Badge
                                    variante="avertissement"
                                    icone={<TriangleAlert aria-hidden="true" />}
                                  >
                                    {t("verrou.badgeSansCible")}
                                  </Badge>
                                )}
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variante="neutre">
                              {item.versionCourante ? `v${item.versionCourante.numero}` : ABSENT}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <IconeStatutTableau
                              icone={cfgNorm.icone}
                              ton={cfgNorm.ton}
                              libelle={`${t("etapes.NORMALISATION")} : ${t(`verdicts.${vNorm}`)}`}
                            />
                          </TableCell>
                          <TableCell>
                            <IconeStatutTableau
                              icone={cfgMoe.icone}
                              ton={cfgMoe.ton}
                              libelle={`${t("etapes.MOE")} : ${t(`verdicts.${vMoe}`)}`}
                            />
                          </TableCell>
                          <TableCell>
                            <Badge variante={varianteStatutDossier(item.statut)}>
                              {t(`statuts.${item.statut}`)}
                            </Badge>
                          </TableCell>
                          {voitMontants && (
                            <TableCell className="text-right tabular-nums text-xs">
                              {item.coutPrestataireCentimes !== null
                                ? formaterMontant(item.coutPrestataireCentimes)
                                : ABSENT}
                            </TableCell>
                          )}
                          <TableCell
                            className="text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <GroupeActionsTableau
                              actions={[
                                {
                                  id: "examiner",
                                  icone: <ClipboardCheck />,
                                  libelle: t("actions.examiner"),
                                  onClick: () => onDossierExamineIdChange(item.id),
                                },
                                ...(peutGerer
                                  ? [
                                      {
                                        id: "modifier",
                                        icone: <Pencil />,
                                        libelle: t("actions.modifier"),
                                        onClick: () => setDossierEdition(item),
                                      },
                                      {
                                        id: "supprimer",
                                        icone: <Trash2 />,
                                        libelle: t("actions.supprimer"),
                                        ton: "erreur" as const,
                                        onClick: () => setDossierASupprimer(item),
                                      },
                                    ]
                                  : []),
                              ]}
                            />
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              <div className="flex flex-col gap-2.5 md:hidden">
                {dossiersFiltres.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => onDossierExamineIdChange(item.id)}
                    className="flex cursor-pointer flex-col gap-2.5 rounded-cadre border border-solid border-neutral-200 bg-neutral-0 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-neutral-500">
                          <span className="font-mono">{item.reference}</span>
                          <Badge variante="neutre">
                            {item.versionCourante ? `v${item.versionCourante.numero}` : ABSENT}
                          </Badge>
                          {item.suiviDelai.estEnRetardInstruction && (
                            <Badge variante="erreur">
                              {t("delai.badgeRetard", {
                                jours: item.suiviDelai.joursRetardInstruction,
                              })}
                            </Badge>
                          )}
                        </div>
                        <p className="m-0 mt-0.5 font-medium text-neutral-900">{item.titre}</p>
                        {item.tiersBetNom && (
                          <p className="m-0 mt-0.5 text-xs text-neutral-500">{item.tiersBetNom}</p>
                        )}
                      </div>
                      <Badge variante={varianteStatutDossier(item.statut)}>
                        {t(`statuts.${item.statut}`)}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 pt-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {ETAPES_VISA.map((etape) => {
                          const v = verdictPourEtape(item, etape);
                          const cfg = iconeVerdictVisa(v);
                          return (
                            <div
                              key={etape}
                              className="flex items-center gap-1 text-xs text-neutral-600"
                            >
                              <span>{libelleCourtEtape(etape)}</span>
                              <IconeStatutTableau
                                icone={cfg.icone}
                                ton={cfg.ton}
                                libelle={t(`verdicts.${v}`)}
                              />
                            </div>
                          );
                        })}
                        {item.demarreSousDerogation && (
                          <Badge variante="avertissement">{t("badges.sousDerogation")}</Badge>
                        )}
                      </div>
                      {peutGerer && (
                        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                          <BoutonActionTableau
                            icone={<Pencil />}
                            libelle={t("actions.modifier")}
                            onClick={() => setDossierEdition(item)}
                          />
                          <BoutonActionTableau
                            icone={<Trash2 />}
                            libelle={t("actions.supprimer")}
                            ton="erreur"
                            onClick={() => setDossierASupprimer(item)}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}

      <TiroirDossierEtudeFormulaire
        ouverte={formulaireCreationOuvert || dossierEdition !== null}
        projet={projet}
        dossierEdition={dossierEdition}
        elementInitialId={elementInitialCreationId}
        elementsEtudes={elementsEtudes}
        elementsTravaux={elementsTravaux}
        onCreerEtudeDecoupage={onCreerEtudeDecoupage}
        onFermer={() => {
          setDossierEdition(null);
          onFermerCreation();
        }}
        onEnregistre={async (dossier, mode) => {
          setDossierEdition(null);
          onFermerCreation();
          toast.success(
            mode === "edition"
              ? t("edition.succes", { code: dossier.reference })
              : t("depot.succes", { code: dossier.reference }),
          );
          await invalidationComplete();
        }}
      />

      {dossierExamine && dossierEdition === null && (
        <TiroirExamenDossierEtude
          key={dossierExamine.id}
          projet={projet}
          dossier={dossierExamine}
          modifiable={modifiable}
          peutGerer={peutGerer}
          onModifier={() => setDossierEdition(dossierExamine)}
          onFermer={() => onDossierExamineIdChange(null)}
          onMaj={invalidationComplete}
        />
      )}

      <DialogueConfirmation
        ouvert={dossierASupprimer !== null}
        onFermer={() => setDossierASupprimer(null)}
        titre={
          dossierASupprimer
            ? t("suppression.titre", { code: dossierASupprimer.reference })
            : ""
        }
        description={t("suppression.description")}
        libelleConfirmer={t("suppression.action")}
        libelleAnnuler={tGenerique("annuler")}
        variante="destructive"
        enCours={suppression.isPending}
        onConfirmer={() => {
          if (dossierASupprimer) suppression.mutate(dossierASupprimer.id);
        }}
      />
    </section>
  );
}
