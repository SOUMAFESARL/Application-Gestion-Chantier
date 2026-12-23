"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  CircleAlert,
  Clock,
  ClipboardCheck,
  ExternalLink,
  FileCheck2,
  FilePlus2,
  LoaderCircle,
  Lock,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
import Link from "next/link";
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
  TiroirFormulaire,
  type VarianteBadge,
} from "@/components/ui";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { SelecteurDate } from "@/components/ui/SelecteurDate";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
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
import type { EtudeProjet, Projet } from "@/features/projets/types";
import { ErreurApi } from "@/lib/api";
import {
  ABSENT,
  formaterDate,
  formaterMontant,
  formaterSaisieMontant,
  saisieEnCentimes,
} from "@/lib/format";
import { cn } from "@/lib/utils";

import {
  accorderDerogationEtude,
  creerDossierEtude,
  deposerVersionEtude,
  enregistrerVisaEtude,
  listerDossiersEtudes,
  supprimerDossierEtude,
} from "../adaptateur";
import { cleDossiersEtudes, cleVerrouEtudes } from "../cles";
import {
  ETAPES_VISA,
  type AvisVisaEtude,
  type DossierEtude,
  type EtapeVisa,
  type PorteeVerrouEtude,
} from "../types";

const CLES_DISPONIBILITES = ["disponible", "partielle", "en_acquisition", "litige"] as const;
const CLES_DELIMITATIONS = ["borne", "en_cours", "non_borne"] as const;
const CLES_PERMIS_STATUTS = ["obtenu", "instruction", "non_depose", "non_applicable"] as const;
const CLES_STATUTS_ETUDE = ["validee", "en_cours", "a_lancer"] as const;
const VALEUR_VIDE = "__vide__";

interface LigneEtudeCle {
  cle: string;
  donnee: EtudeProjet;
}

export interface PropsEspaceEtudesProjet {
  projet: Projet;
  onOuvrirElement: (elementId: string) => void;
  onCreerEtudeDecoupage: () => void;
}

function iconeVerdictVisa(verdict: AvisVisaEtude | "EN_ATTENTE") {
  switch (verdict) {
    case "VSO":
      return { icone: CheckCircle2, ton: "succes" as VarianteBadge };
    case "VAO":
      return { icone: FileCheck2, ton: "avertissement" as VarianteBadge };
    case "REFUSE":
      return { icone: XCircle, ton: "erreur" as VarianteBadge };
    default:
      return { icone: Clock, ton: "neutre" as VarianteBadge };
  }
}

function verdictPourEtape(dossier: DossierEtude, etape: EtapeVisa): AvisVisaEtude | "EN_ATTENTE" {
  const numVersion = dossier.versionCourante?.numero ?? 0;
  const visa = dossier.visas.find(
    (v) => v.etape === etape && v.numeroVersion === numVersion,
  );
  return visa?.avis ?? "EN_ATTENTE";
}

function varianteStatutDossier(statut: DossierEtude["statut"]): VarianteBadge {
  switch (statut) {
    case "VALIDEE_BPE":
    case "FOURNIE_MOA":
      return "succes";
    case "A_REPRENDRE":
      return "erreur";
    case "EN_COURS_VISAS":
      return "avertissement";
    default:
      return "neutre";
  }
}

function libelleCourtEtape(etape: EtapeVisa): string {
  switch (etape) {
    case "NORMALISATION":
      return "NORM";
    case "MOE":
      return "MOE";
  }
}

/**
 * Espace Études & Visas d'un projet :
 * 1. Tâches d'études issues du découpage réel (`Element.nature = "ETUDE"`).
 * 2. Foncier, autorisations et études préalables enregistrés dans la fiche projet.
 * 3. Circuit de visas techniques (BET → Normalisation → MOE) branché sur l'API réelle.
 */
export function EspaceEtudesProjet({
  projet,
  onOuvrirElement,
  onCreerEtudeDecoupage,
}: PropsEspaceEtudesProjet) {
  const requeteArbre = useQuery({
    queryKey: cleArbre(projet.id),
    queryFn: ({ signal }) => lireArbre(projet.id, signal),
    enabled: projet.decoupageCree,
  });

  const casesActives = useMemo(
    () => (requeteArbre.data ? filtrerCasesActives(requeteArbre.data.cases) : []),
    [requeteArbre.data],
  );
  const casesEtudes = useMemo(() => {
    const filtre = filtrerCasesParNature(casesActives, "ETUDE");
    return aplatirCases(filtre).filter(
      (une) => une.acces === "COMPLET" && (une.estFeuille || une.nature === "ETUDE"),
    );
  }, [casesActives]);
  const tousElementsActifs = useMemo(
    () => aplatirCases(casesActives).filter((une) => une.acces === "COMPLET"),
    [casesActives],
  );

  return (
    <div className="flex flex-col gap-6">
      <SectionTachesEtudes
        projet={projet}
        enChargement={projet.decoupageCree && requeteArbre.isPending}
        enErreur={projet.decoupageCree && requeteArbre.isError}
        onReessayer={() => void requeteArbre.refetch()}
        taches={casesEtudes}
        onOuvrirElement={onOuvrirElement}
        onCreerEtudeDecoupage={onCreerEtudeDecoupage}
      />

      <SectionFoncierEtAutorisations key={projet.id} projet={projet} />

      <SectionCircuitVisas
        key={`visas-${projet.id}`}
        projet={projet}
        elementsCiblables={tousElementsActifs}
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
  onOuvrirElement,
  onCreerEtudeDecoupage,
}: {
  projet: Projet;
  enChargement: boolean;
  enErreur: boolean;
  onReessayer: () => void;
  taches: CaseArbre[];
  onOuvrirElement: (id: string) => void;
  onCreerEtudeDecoupage: () => void;
}) {
  const t = useTranslations("etudes.livrablesDecoupage");
  const { peutSurProjet } = useDroits();
  const peutDecouper =
    projet.decoupageCree &&
    peutSurProjet(PERMISSIONS.DECOUPER, projet) &&
    projetModifiable(projet);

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
            <Table className="w-full min-w-[780px] table-fixed">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-[300px]">
                    <TexteTronque texte={t("colonneElement")} variante="colonne" />
                  </TableHead>
                  <TableHead className="w-[185px]">
                    <TexteTronque texte={t("colonneDates")} variante="colonne" />
                  </TableHead>
                  <TableHead className="w-[100px]">
                    <TexteTronque texte={t("colonnePhysique")} variante="colonne" />
                  </TableHead>
                  <TableHead className="w-[90px]">
                    <TexteTronque texte={t("colonneEcart")} variante="colonne" />
                  </TableHead>
                  <TableHead className="w-[72px]">
                    <TexteTronque texte={t("colonneStatut")} variante="colonne" />
                  </TableHead>
                  <TableHead className="w-[68px] text-right">
                    <TexteTronque texte={t("colonneActions")} variante="colonne" />
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {taches.map((une) => (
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
                      <BoutonActionTableau
                        icone={<Pencil />}
                        libelle={t("actionOuvrir")}
                        onClick={() => onOuvrirElement(une.id)}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="flex flex-col gap-2.5 md:hidden">
            {taches.map((une) => (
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
                  <Statut une={une} variante="icone" />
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
            ))}
          </div>
        </>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ *
 * 2. Foncier, autorisations & études préalables (`informationsComplementaires`).
 * ------------------------------------------------------------------ */

function SectionFoncierEtAutorisations({ projet }: { projet: Projet }) {
  const t = useTranslations("etudes.foncier");
  const tGenerique = useTranslations("uiGenerique");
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
  const [etudes, setEtudes] = useState<LigneEtudeCle[]>(() =>
    (infos.etudes ?? []).map((donnee, idx) => ({
      cle: `etude-${idx}-${donnee.nom}`,
      donnee,
    })),
  );
  const [etudeASupprimerCle, setEtudeASupprimerCle] = useState<string | null>(null);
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
          etudes: etudes
            .map((ligne) => ({
              ...ligne.donnee,
              nom: ligne.donnee.nom.trim(),
              prestataire: ligne.donnee.prestataire.trim(),
            }))
            .filter((item) => item.nom !== "" || item.prestataire !== ""),
        },
      }),
    onSuccess: async () => {
      toast.success(t("enregistre"));
      setErreur(null);
      await client.invalidateQueries({ queryKey: cleProjet(projet.id) });
    },
    onError: (e) => {
      const msg = e instanceof ErreurApi && e.message ? e.message : t("erreurEnregistrement");
      setErreur(msg);
      toast.error(msg);
    },
  });

  function ajouterEtude() {
    setEtudes((prev) => [
      ...prev,
      {
        cle: `etude-${Date.now().toString(36)}-${prev.length}`,
        donnee: { nom: "", statut: "en_cours", avancement: "", prestataire: "", montant: "" },
      },
    ]);
  }

  function modifierLigneEtude(cle: string, modif: Partial<EtudeProjet>) {
    setEtudes((prev) =>
      prev.map((ligne) =>
        ligne.cle === cle ? { ...ligne, donnee: { ...ligne.donnee, ...modif } } : ligne,
      ),
    );
  }

  return (
    <section className="flex flex-col gap-4 rounded-cadre border border-solid border-neutral-200 bg-neutral-0 p-4 shadow-sm sm:p-5">
      <div className="flex flex-col gap-1">
        <h2 className="m-0 text-base font-semibold text-neutral-900">{t("titre")}</h2>
        <p className="m-0 text-sm text-neutral-600">{t("description")}</p>
      </div>

      <ChampsFoncierEtAutorisations
        peutModifier={peutModifier}
        voitMontants={voitMontants}
        disponibilite={disponibilite}
        onDisponibiliteChange={setDisponibilite}
        delimitation={delimitation}
        onDelimitationChange={setDelimitation}
        titreFoncier={titreFoncier}
        onTitreFoncierChange={setTitreFoncier}
        permisStatut={permisStatut}
        onPermisStatutChange={setPermisStatut}
        permisNum={permisNum}
        onPermisNumChange={setPermisNum}
        purgeTotal={purgeTotal}
        onPurgeTotalChange={setPurgeTotal}
        purgeEngage={purgeEngage}
        onPurgeEngageChange={setPurgeEngage}
        purgePaye={purgePaye}
        onPurgePayeChange={setPurgePaye}
        etudes={etudes}
        libelleAjouterEtude={t("ajouterEtude")}
        libelleRetirerEtude={t("retirerEtude")}
        onAjouterEtude={ajouterEtude}
        onModifierEtude={modifierLigneEtude}
        onDemanderSuppression={setEtudeASupprimerCle}
      />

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
            {t("enregistrer")}
          </Button>
        </div>
      )}

      <DialogueConfirmation
        ouvert={etudeASupprimerCle !== null}
        onFermer={() => setEtudeASupprimerCle(null)}
        titre={t("confirmerSuppressionTitre")}
        description={t("confirmerSuppressionDescription")}
        libelleConfirmer={t("retirerEtude")}
        libelleAnnuler={tGenerique("annuler")}
        variante="destructive"
        onConfirmer={() => {
          if (etudeASupprimerCle) {
            setEtudes((prev) => prev.filter((item) => item.cle !== etudeASupprimerCle));
          }
          setEtudeASupprimerCle(null);
        }}
      />
    </section>
  );
}

function ChampsFoncierEtAutorisations({
  peutModifier,
  voitMontants,
  disponibilite,
  onDisponibiliteChange,
  delimitation,
  onDelimitationChange,
  titreFoncier,
  onTitreFoncierChange,
  permisStatut,
  onPermisStatutChange,
  permisNum,
  onPermisNumChange,
  purgeTotal,
  onPurgeTotalChange,
  purgeEngage,
  onPurgeEngageChange,
  purgePaye,
  onPurgePayeChange,
  etudes,
  libelleAjouterEtude,
  libelleRetirerEtude,
  onAjouterEtude,
  onModifierEtude,
  onDemanderSuppression,
}: {
  peutModifier: boolean;
  voitMontants: boolean;
  disponibilite: string;
  onDisponibiliteChange: (v: string) => void;
  delimitation: string;
  onDelimitationChange: (v: string) => void;
  titreFoncier: string;
  onTitreFoncierChange: (v: string) => void;
  permisStatut: string;
  onPermisStatutChange: (v: string) => void;
  permisNum: string;
  onPermisNumChange: (v: string) => void;
  purgeTotal: string;
  onPurgeTotalChange: (v: string) => void;
  purgeEngage: string;
  onPurgeEngageChange: (v: string) => void;
  purgePaye: string;
  onPurgePayeChange: (v: string) => void;
  etudes: LigneEtudeCle[];
  libelleAjouterEtude: string;
  libelleRetirerEtude: string;
  onAjouterEtude: () => void;
  onModifierEtude: (cle: string, modif: Partial<EtudeProjet>) => void;
  onDemanderSuppression: (cle: string) => void;
}) {
  const t = useTranslations("ficheProjet.configuration");

  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label>{t("champs.disponibilite")}</Label>
          <Select
            value={disponibilite || VALEUR_VIDE}
            disabled={!peutModifier}
            onValueChange={(v) => onDisponibiliteChange(v === VALEUR_VIDE ? "" : v)}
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
            onValueChange={(v) => onDelimitationChange(v === VALEUR_VIDE ? "" : v)}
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
            onChange={(e) => onTitreFoncierChange(e.target.value)}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label>{t("champs.permisStatut")}</Label>
          <Select
            value={permisStatut || VALEUR_VIDE}
            disabled={!peutModifier}
            onValueChange={(v) => onPermisStatutChange(v === VALEUR_VIDE ? "" : v)}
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
            onChange={(e) => onPermisNumChange(e.target.value)}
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
                onChange={(e) => onPurgeTotalChange(formaterSaisieMontant(e.target.value))}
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
                onChange={(e) => onPurgeEngageChange(formaterSaisieMontant(e.target.value))}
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
                onChange={(e) => onPurgePayeChange(formaterSaisieMontant(e.target.value))}
              />
            </div>
          </>
        )}
      </div>

      <Separator />

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="m-0 text-sm font-semibold text-neutral-900">
            {t("tableaux.etudes.titre")}
          </h3>
          {peutModifier && (
            <Button type="button" variant="outline" size="sm" onClick={onAjouterEtude}>
              <Plus className="size-4" aria-hidden="true" />
              {libelleAjouterEtude}
            </Button>
          )}
        </div>

        {etudes.length > 0 && (
          <div className="flex flex-col gap-2.5">
            {etudes.map((ligne) => (
              <div
                key={ligne.cle}
                className="grid grid-cols-1 gap-2 rounded-cadre border border-solid border-neutral-200 bg-neutral-50/70 p-3 sm:grid-cols-2 lg:grid-cols-[2fr_1.3fr_0.8fr_1.5fr_auto]"
              >
                <Input
                  value={ligne.donnee.nom}
                  disabled={!peutModifier}
                  placeholder={t("tableaux.etudes.nom")}
                  aria-label={t("tableaux.etudes.nom")}
                  onChange={(e) => onModifierEtude(ligne.cle, { nom: e.target.value })}
                />
                <Select
                  value={ligne.donnee.statut || "en_cours"}
                  disabled={!peutModifier}
                  onValueChange={(v) => onModifierEtude(ligne.cle, { statut: v })}
                >
                  <SelectTrigger size="champ" largeur="pleine" className="w-full bg-neutral-0">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CLES_STATUTS_ETUDE.map((cle) => (
                      <SelectItem key={cle} value={cle}>
                        {t(`options.statutsEtude.${cle}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input
                  value={ligne.donnee.avancement}
                  disabled={!peutModifier}
                  placeholder={t("tableaux.etudes.avancement")}
                  aria-label={t("tableaux.etudes.avancement")}
                  className="bg-neutral-0 tabular-nums"
                  onChange={(e) => onModifierEtude(ligne.cle, { avancement: e.target.value })}
                />
                <Input
                  value={ligne.donnee.prestataire}
                  disabled={!peutModifier}
                  placeholder={t("tableaux.etudes.prestataire")}
                  aria-label={t("tableaux.etudes.prestataire")}
                  className="bg-neutral-0"
                  onChange={(e) => onModifierEtude(ligne.cle, { prestataire: e.target.value })}
                />
                <div className="flex items-center justify-end gap-2">
                  {voitMontants && (
                    <Input
                      inputMode="numeric"
                      value={ligne.donnee.montant}
                      disabled={!peutModifier}
                      placeholder={t("tableaux.etudes.montant")}
                      aria-label={t("tableaux.etudes.montant")}
                      className="w-32 bg-neutral-0 tabular-nums"
                      onChange={(e) =>
                        onModifierEtude(ligne.cle, {
                          montant: formaterSaisieMontant(e.target.value),
                        })
                      }
                    />
                  )}
                  {peutModifier && (
                    <BoutonActionTableau
                      icone={<Trash2 />}
                      libelle={libelleRetirerEtude}
                      ton="erreur"
                      onClick={() => onDemanderSuppression(ligne.cle)}
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ *
 * 3. Circuit de Visas Techniques (`BET → Normalisation → MOE`, API réelle).
 * ------------------------------------------------------------------ */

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

function SectionCircuitVisas({
  projet,
  elementsCiblables,
}: {
  projet: Projet;
  elementsCiblables: CaseArbre[];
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

  const requete = useQuery({
    queryKey: cleDossiersEtudes(projet.id),
    queryFn: ({ signal }) => listerDossiersEtudes(projet.id, signal),
  });

  const [recherche, setRecherche] = useState("");
  const [depotOuvert, setDepotOuvert] = useState(false);
  const [dossierExamineId, setDossierExamineId] = useState<string | null>(null);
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
      if (dossierExamineId === id) setDossierExamineId(null);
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

  const dossiers = useMemo(() => requete.data ?? [], [requete.data]);

  const dossiersFiltres = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    if (!q) return dossiers;
    return dossiers.filter(
      (item) =>
        item.reference.toLowerCase().includes(q) ||
        item.titre.toLowerCase().includes(q) ||
        item.elements.some((el) => el.libelle.toLowerCase().includes(q)),
    );
  }, [dossiers, recherche]);

  const dossierExamine = useMemo(
    () => dossiers.find((item) => item.id === dossierExamineId) ?? null,
    [dossiers, dossierExamineId],
  );

  return (
    <section className="flex flex-col gap-4 rounded-cadre border border-solid border-neutral-200 bg-neutral-0 p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="m-0 text-base font-semibold text-neutral-900">{t("titre")}</h2>
          <p className="m-0 text-sm text-neutral-600">{t("description")}</p>
        </div>
        {peutCreer && (
          <Button type="button" size="sm" onClick={() => setDepotOuvert(true)}>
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

      {requete.isPending && <EtatChargement />}
      {requete.isError && <EtatErreur onReessayer={() => void requete.refetch()} />}

      {!requete.isPending && !requete.isError && (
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
              {recherche.trim() !== "" && (
                <Button type="button" variant="ghost" size="sm" onClick={() => setRecherche("")}>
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
                <Table className="w-full min-w-[860px] table-fixed">
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="w-[108px]">
                        <TexteTronque texte={t("colonnes.code")} variante="colonne" />
                      </TableHead>
                      <TableHead className="w-[240px]">
                        <TexteTronque texte={t("colonnes.titre")} variante="colonne" />
                      </TableHead>
                      <TableHead className="w-[62px]">
                        <TexteTronque texte={t("colonnes.indice")} variante="colonne" />
                      </TableHead>
                      <TableHead className="w-[96px]">
                        <TexteTronque texte={t("colonnes.normalisation")} variante="colonne" />
                      </TableHead>
                      <TableHead className="w-[74px]">
                        <TexteTronque texte={t("colonnes.moe")} variante="colonne" />
                      </TableHead>
                      <TableHead className="w-[138px]">
                        <TexteTronque texte={t("colonnes.statut")} variante="colonne" />
                      </TableHead>
                      {voitMontants && (
                        <TableHead className="w-[116px] text-right">
                          <TexteTronque texte={t("colonnes.honoraires")} variante="colonne" />
                        </TableHead>
                      )}
                      <TableHead className="w-[96px] text-right">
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
                          onClick={() => setDossierExamineId(item.id)}
                          className="cursor-pointer transition-colors"
                        >
                          <TableCell className="overflow-hidden font-mono text-xs">
                            <TexteTronque texte={item.reference} />
                          </TableCell>
                          <TableCell className="overflow-hidden">
                            <div className="flex flex-col gap-0.5">
                              <TexteTronque texte={item.titre} />
                              <div className="flex flex-wrap items-center gap-1.5">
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
                                  onClick: () => setDossierExamineId(item.id),
                                },
                                ...(peutGerer
                                  ? [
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
                    onClick={() => setDossierExamineId(item.id)}
                    className="flex cursor-pointer flex-col gap-2.5 rounded-cadre border border-solid border-neutral-200 bg-neutral-0 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-neutral-500">
                          <span className="font-mono">{item.reference}</span>
                          <Badge variante="neutre">
                            {item.versionCourante ? `v${item.versionCourante.numero}` : ABSENT}
                          </Badge>
                        </div>
                        <p className="m-0 mt-0.5 font-medium text-neutral-900">{item.titre}</p>
                      </div>
                      <Badge variante={varianteStatutDossier(item.statut)}>
                        {t(`statuts.${item.statut}`)}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 pt-2">
                      <div className="flex items-center gap-2">
                        {ETAPES_VISA.map((etape) => {
                          const v = verdictPourEtape(item, etape);
                          const cfg = iconeVerdictVisa(v);
                          return (
                            <div key={etape} className="flex items-center gap-1 text-xs text-neutral-600">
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
                        <div onClick={(e) => e.stopPropagation()}>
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

      <TiroirCreationDossier
        ouverte={depotOuvert}
        projet={projet}
        elementsCiblables={elementsCiblables}
        onFermer={() => setDepotOuvert(false)}
        onCree={async (dossier) => {
          setDepotOuvert(false);
          toast.success(t("depot.succes", { code: dossier.reference }));
          await invalidationComplete();
        }}
      />

      {dossierExamine && (
        <TiroirExamenDossier
          projet={projet}
          dossier={dossierExamine}
          modifiable={modifiable}
          onFermer={() => setDossierExamineId(null)}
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

function TiroirCreationDossier({
  ouverte,
  projet,
  elementsCiblables,
  onFermer,
  onCree,
}: {
  ouverte: boolean;
  projet: Projet;
  elementsCiblables: CaseArbre[];
  onFermer: () => void;
  onCree: (dossier: DossierEtude) => Promise<void>;
}) {
  const t = useTranslations("etudes.visas");
  const tGenerique = useTranslations("uiGenerique");
  const { voitMontants } = useDroits();

  const [reference, setReference] = useState("");
  const [titre, setTitre] = useState("");
  const [portee, setPortee] = useState<PorteeVerrouEtude>("CIBLEE");
  const [elementId, setElementId] = useState("");
  const [fournieParMoa, setFournieParMoa] = useState(false);
  const [honoraires, setHonoraires] = useState("");
  const [fichier, setFichier] = useState<File | null>(null);
  const [justificatifMoa, setJustificatifMoa] = useState<File | null>(null);
  const [commentaire, setCommentaire] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);

  const optionsElements = useMemo(
    () =>
      elementsCiblables.map((el) => ({
        valeur: el.id,
        libelle: `${el.numero ? `${el.numero} ` : ""}${el.libelle}`,
      })),
    [elementsCiblables],
  );

  const reinitialiser = () => {
    setReference("");
    setTitre("");
    setPortee("CIBLEE");
    setElementId("");
    setFournieParMoa(false);
    setHonoraires("");
    setFichier(null);
    setJustificatifMoa(null);
    setCommentaire("");
    setErreur(null);
  };

  const creation = useMutation({
    mutationFn: () =>
      creerDossierEtude(projet.id, {
        reference,
        titre,
        porteeVerrou: portee,
        elementsIds: elementId ? [elementId] : [],
        fournieParMoa,
        justificatifMoaFichier: justificatifMoa,
        coutPrestataireCentimes:
          voitMontants && honoraires.trim() !== "" ? saisieEnCentimes(honoraires) : null,
        fichier,
        commentaireDepot: commentaire,
      }),
    onSuccess: async (dossier) => {
      reinitialiser();
      await onCree(dossier);
    },
    onError: (e) => setErreur(extraireMessageErreurEtude(e, t("erreurs.generique"))),
  });

  function soumettre(evenement: React.FormEvent) {
    evenement.preventDefault();
    setErreur(null);
    if (!titre.trim()) {
      setErreur(t("erreurs.champsRequis"));
      return;
    }
    if (fournieParMoa && projet.natureProjet === "PUBLIC" && !justificatifMoa && !fichier) {
      setErreur(t("erreurs.justificatifRequisPublic"));
      return;
    }
    creation.mutate();
  }

  return (
    <TiroirFormulaire
      ouverte={ouverte}
      onFermer={onFermer}
      taille="lg"
      modifie={Boolean(reference || titre || fichier || justificatifMoa || commentaire || honoraires)}
      enCours={creation.isPending}
      titre={t("depot.titre")}
      description={t("depot.description")}
      onSubmit={soumettre}
      libelleAnnuler={tGenerique("annuler")}
      libelleValider={t("depot.valider")}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label>{t("depot.code")}</Label>
          <Input
            value={reference}
            placeholder={t("depot.codePlaceholder")}
            onChange={(e) => setReference(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>{t("depot.portee")}</Label>
          <Select value={portee} onValueChange={(v) => setPortee(v as PorteeVerrouEtude)}>
            <SelectTrigger size="champ" largeur="pleine" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="CIBLEE">{t("portees.CIBLEE")}</SelectItem>
              <SelectItem value="GLOBALE">{t("portees.GLOBALE")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label>{t("depot.titreChamp")}</Label>
        <Input
          value={titre}
          placeholder={t("depot.titrePlaceholder")}
          onChange={(e) => setTitre(e.target.value)}
        />
      </div>

      {optionsElements.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <Label>{t("depot.elementLie")}</Label>
          <Combobox
            largeur="pleine"
            options={optionsElements}
            valeur={elementId}
            onChange={setElementId}
            placeholder={t("depot.elementPlaceholder")}
            aria-label={t("depot.elementLie")}
          />
        </div>
      )}

      <label className="flex cursor-pointer items-center gap-2 text-sm text-neutral-800">
        <Checkbox
          checked={fournieParMoa}
          onCheckedChange={(c) => setFournieParMoa(c === true)}
        />
        <span>{t("depot.fournieParMoa")}</span>
      </label>

      {fournieParMoa && (
        <div className="flex flex-col gap-1.5">
          <Label>{t("depot.justificatifMoa")}</Label>
          <Input
            type="file"
            accept=".pdf,.dwg,.jpg,.jpeg,.png"
            onChange={(e) => setJustificatifMoa(e.target.files?.[0] ?? null)}
          />
        </div>
      )}

      {voitMontants && (
        <div className="flex flex-col gap-1.5">
          <Label>{t("depot.honoraires")}</Label>
          <Input
            value={honoraires}
            inputMode="numeric"
            className="tabular-nums"
            placeholder={t("depot.honorairesPlaceholder")}
            onChange={(e) => setHonoraires(formaterSaisieMontant(e.target.value))}
          />
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <Label>{t("depot.fichier")}</Label>
        <Input
          type="file"
          accept=".pdf,.dwg"
          onChange={(e) => setFichier(e.target.files?.[0] ?? null)}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label>{t("depot.commentaire")}</Label>
        <Textarea
          rows={3}
          value={commentaire}
          onChange={(e) => setCommentaire(e.target.value)}
        />
      </div>

      {erreur && (
        <Alert variant="erreur">
          <CircleAlert className="size-4" aria-hidden="true" />
          <AlertDescription>{erreur}</AlertDescription>
        </Alert>
      )}
    </TiroirFormulaire>
  );
}

function TiroirExamenDossier({
  projet,
  dossier,
  modifiable,
  onFermer,
  onMaj,
}: {
  projet: Projet;
  dossier: DossierEtude;
  modifiable: boolean;
  onFermer: () => void;
  onMaj: () => Promise<void>;
}) {
  const t = useTranslations("etudes.visas");
  const tGenerique = useTranslations("uiGenerique");
  const { peutSurProjet } = useDroits();

  const [avis, setAvis] = useState<AvisVisaEtude | "">("");
  const [dateDecision, setDateDecision] = useState(() => new Date().toISOString().slice(0, 10));
  const [commentaireVisa, setCommentaireVisa] = useState("");
  const [justificatifVisa, setJustificatifVisa] = useState<File | null>(null);
  const [nouveauFichier, setNouveauFichier] = useState<File | null>(null);
  const [noteRevision, setNoteRevision] = useState("");
  const [motifDerogation, setMotifDerogation] = useState("");
  const [accordMoaFichier, setAccordMoaFichier] = useState<File | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const etapeVisaActive: EtapeVisa | null =
    dossier.statut === "EN_COURS_VISAS" &&
    (dossier.etapeCourante === "NORMALISATION" || dossier.etapeCourante === "MOE")
      ? dossier.etapeCourante
      : null;

  const peutViserEtape =
    modifiable &&
    etapeVisaActive !== null &&
    ((etapeVisaActive === "NORMALISATION" &&
      (peutSurProjet(PERMISSIONS.ETUDES_VISER_NORMALISATION, projet) ||
        peutSurProjet(PERMISSIONS.ETUDES_ENREGISTRER_VISA_TIERS, projet))) ||
      (etapeVisaActive === "MOE" &&
        (peutSurProjet(PERMISSIONS.ETUDES_VISER_MOE, projet) ||
          peutSurProjet(PERMISSIONS.ETUDES_ENREGISTRER_VISA_TIERS, projet))));

  const peutDeposerRevision =
    modifiable &&
    !dossier.fournieParMoa &&
    (peutSurProjet(PERMISSIONS.ETUDES_DEPOSER, projet) ||
      peutSurProjet(PERMISSIONS.ETUDES_GERER, projet));

  const peutDeroger =
    modifiable &&
    projet.natureProjet === "PUBLIC" &&
    dossier.estVerrouilleTravaux &&
    peutSurProjet(PERMISSIONS.ETUDES_DEROGER_VERROU, projet);

  const mutationVisa = useMutation({
    mutationFn: () => {
      if (!etapeVisaActive || !avis) throw new Error(t("examen.verdictRequis"));
      if (projet.natureProjet === "PUBLIC" && !justificatifVisa) {
        throw new Error(t("erreurs.justificatifRequisPublic"));
      }
      return enregistrerVisaEtude(projet.id, dossier.id, {
        etape: etapeVisaActive,
        avis,
        dateDecision,
        commentaire: commentaireVisa,
        justificatifFichier: justificatifVisa,
      });
    },
    onSuccess: async () => {
      setAvis("");
      setCommentaireVisa("");
      setJustificatifVisa(null);
      setErreur(null);
      toast.success(
        t("examen.visaEnregistre", {
          etape: etapeVisaActive ? t(`etapes.${etapeVisaActive}`) : "",
        }),
      );
      await onMaj();
    },
    onError: (e) => setErreur(extraireMessageErreurEtude(e, t("erreurs.generique"))),
  });

  const mutationRevision = useMutation({
    mutationFn: () => {
      if (!nouveauFichier) throw new Error(t("erreurs.fichierRequis"));
      return deposerVersionEtude(projet.id, dossier.id, {
        fichier: nouveauFichier,
        commentaire: noteRevision,
      });
    },
    onSuccess: async (maj) => {
      setNouveauFichier(null);
      setNoteRevision("");
      setErreur(null);
      toast.success(
        t("examen.revisionAjoutee", {
          indice: `v${maj.versionCourante?.numero ?? 1}`,
        }),
      );
      await onMaj();
    },
    onError: (e) => setErreur(extraireMessageErreurEtude(e, t("erreurs.generique"))),
  });

  const mutationDerogation = useMutation({
    mutationFn: () => {
      if (motifDerogation.trim().length < 30) {
        throw new Error(t("derogation.motifCourt"));
      }
      if (!accordMoaFichier) {
        throw new Error(t("derogation.accordRequis"));
      }
      return accorderDerogationEtude(projet.id, dossier.id, {
        motif: motifDerogation,
        accordMoaFichier,
      });
    },
    onSuccess: async () => {
      setMotifDerogation("");
      setAccordMoaFichier(null);
      setErreur(null);
      toast.success(t("derogation.succes"));
      await onMaj();
    },
    onError: (e) => setErreur(extraireMessageErreurEtude(e, t("erreurs.generique"))),
  });

  return (
    <TiroirFormulaire
      ouverte
      onFermer={onFermer}
      taille="lg"
      afficherValidation={false}
      libelleAnnuler={tGenerique("fermer")}
      titre={t("examen.titre", { code: dossier.reference })}
      description={dossier.titre}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Badge variante={varianteStatutDossier(dossier.statut)}>
          {t(`statuts.${dossier.statut}`)}
        </Badge>
        {dossier.versionCourante && (
          <Badge variante="neutre">{`v${dossier.versionCourante.numero}`}</Badge>
        )}
        {dossier.demarreSousDerogation && (
          <Badge variante="avertissement">{t("badges.sousDerogation")}</Badge>
        )}
        {dossier.documentBpeId && (
          <Link
            href={`/projets/${projet.id}/documents?doc=${dossier.documentBpeId}`}
            className="inline-flex items-center gap-1 text-xs font-medium text-primary-700 underline-offset-2 hover:underline"
          >
            <ExternalLink className="size-3.5" aria-hidden="true" />
            {t("examen.ouvrirPlanBpe")}
          </Link>
        )}
      </div>

      {/* Chaîne des 2 étapes de visa après dépôt BET */}
      <div className="grid grid-cols-2 gap-2">
        {ETAPES_VISA.map((itemEtape) => {
          const verdict = verdictPourEtape(dossier, itemEtape);
          const cfg = iconeVerdictVisa(verdict);
          const actif = etapeVisaActive === itemEtape;
          return (
            <div
              key={itemEtape}
              className={cn(
                "flex flex-col gap-1.5 rounded-cadre border border-solid p-2.5",
                actif ? "border-primary-500 bg-primary-50/70" : "border-neutral-200 bg-neutral-0",
              )}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-semibold text-neutral-900">
                  {t(`etapes.${itemEtape}`)}
                </span>
                <IconeStatutTableau
                  icone={cfg.icone}
                  ton={cfg.ton}
                  libelle={t(`verdicts.${verdict}`)}
                />
              </div>
              <span className="text-[11px] text-neutral-600">{t(`verdictsCourts.${verdict}`)}</span>
            </div>
          );
        })}
      </div>

      {erreur && (
        <Alert variant="erreur">
          <CircleAlert className="size-4" aria-hidden="true" />
          <AlertDescription>{erreur}</AlertDescription>
        </Alert>
      )}

      {/* Formulaire de visa de l'étape active */}
      {peutViserEtape && etapeVisaActive && (
        <div className="flex flex-col gap-3 rounded-cadre border border-solid border-neutral-200 bg-neutral-50 p-3.5">
          <span className="text-sm font-semibold text-neutral-900">
            {t(`etapes.${etapeVisaActive}`)}
          </span>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label>{t("examen.verdict")}</Label>
              <Select
                value={avis || VALEUR_VIDE}
                onValueChange={(v) => setAvis(v === VALEUR_VIDE ? "" : (v as AvisVisaEtude))}
              >
                <SelectTrigger size="champ" largeur="pleine" className="w-full bg-neutral-0">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={VALEUR_VIDE}>{ABSENT}</SelectItem>
                  <SelectItem value="VSO">{t("verdicts.VSO")}</SelectItem>
                  <SelectItem value="VAO">{t("verdicts.VAO")}</SelectItem>
                  <SelectItem value="REFUSE">{t("verdicts.REFUSE")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>{t("examen.dateDecision")}</Label>
              <SelecteurDate
                valeur={dateDecision}
                onChange={setDateDecision}
                disabled={mutationVisa.isPending}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>{t("examen.justificatif")}</Label>
            <Input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.dwg"
              className="bg-neutral-0"
              onChange={(e) => setJustificatifVisa(e.target.files?.[0] ?? null)}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>{t("examen.observation")}</Label>
            <Textarea
              rows={2}
              value={commentaireVisa}
              className="bg-neutral-0"
              placeholder={t("examen.observationPlaceholder")}
              onChange={(e) => setCommentaireVisa(e.target.value)}
            />
          </div>

          <div className="flex justify-end">
            <Button
              type="button"
              size="sm"
              disabled={mutationVisa.isPending}
              onClick={() => mutationVisa.mutate()}
            >
              {mutationVisa.isPending && <LoaderCircle className="size-4 animate-spin" />}
              {t("examen.enregistrerVisa")}
            </Button>
          </div>
        </div>
      )}

      {/* Nouvelle révision */}
      {peutDeposerRevision && (
        <>
          <Separator />
          <div className="flex flex-col gap-3 rounded-cadre border border-solid border-neutral-200 p-3.5">
            <span className="text-sm font-semibold text-neutral-900">
              {t("examen.depotRevisionTitre", {
                indice: `v${(dossier.versionCourante?.numero ?? 0) + 1}`,
              })}
            </span>
            <p className="m-0 text-xs text-neutral-600">{t("examen.avertissementResetVisas")}</p>
            <Input
              type="file"
              accept=".pdf,.dwg"
              onChange={(e) => setNouveauFichier(e.target.files?.[0] ?? null)}
            />
            <Textarea
              rows={2}
              value={noteRevision}
              placeholder={t("examen.commentaire")}
              onChange={(e) => setNoteRevision(e.target.value)}
            />
            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={mutationRevision.isPending}
                onClick={() => mutationRevision.mutate()}
              >
                <Upload className="size-4" aria-hidden="true" />
                {t("examen.validerRevision")}
              </Button>
            </div>
          </div>
        </>
      )}

      {/* Dérogation Direction (marché public uniquement) */}
      {projet.natureProjet === "PUBLIC" && (dossier.derogations.length > 0 || peutDeroger) && (
        <>
          <Separator />
          <div className="flex flex-col gap-3 rounded-cadre border border-solid border-neutral-200 p-3.5">
            <div className="flex items-center gap-2">
              <ShieldAlert className="size-4 text-avertissement" aria-hidden="true" />
              <span className="text-sm font-semibold text-neutral-900">
                {t("derogation.titre")}
              </span>
            </div>
            {dossier.derogations.map((der) => (
              <Alert key={der.id} variant="avertissement">
                <AlertTitle>{t("badges.sousDerogation")}</AlertTitle>
                <AlertDescription>
                  <p className="m-0">{der.motif}</p>
                  <span className="mt-1 block text-xs">
                    {`${der.accordeParNom} · ${formaterDate(der.accordeLe)}`}
                  </span>
                </AlertDescription>
              </Alert>
            ))}
            {peutDeroger && (
              <div className="flex flex-col gap-2.5">
                <Textarea
                  rows={3}
                  value={motifDerogation}
                  placeholder={t("derogation.motifPlaceholder")}
                  onChange={(e) => setMotifDerogation(e.target.value)}
                />
                <div className="flex flex-col gap-1.5">
                  <Label>{t("derogation.accordMoa")}</Label>
                  <Input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={(e) => setAccordMoaFichier(e.target.files?.[0] ?? null)}
                  />
                </div>
                <div className="flex justify-end">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={mutationDerogation.isPending}
                    onClick={() => mutationDerogation.mutate()}
                  >
                    {t("derogation.action")}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* Historique des visas */}
      {dossier.visas.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="text-xs font-semibold text-neutral-700">
            {t("examen.historiqueVisas")}
          </span>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {dossier.visas.map((v) => {
              const cfg = iconeVerdictVisa(v.avis);
              return (
                <li
                  key={v.id}
                  className="flex flex-col gap-1 rounded-cadre border border-solid border-neutral-200 bg-neutral-0 px-3 py-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 font-medium text-neutral-900">
                      <Badge variante="neutre">{`v${v.numeroVersion}`}</Badge>
                      {t(`etapes.${v.etape}`)}
                      <IconeStatutTableau
                        icone={cfg.icone}
                        ton={cfg.ton}
                        libelle={t(`verdicts.${v.avis}`)}
                      />
                    </span>
                    <span className="text-neutral-500 tabular-nums">
                      {formaterDate(v.dateDecision)}
                    </span>
                  </div>
                  {v.auteurNom && <span className="text-neutral-500">{v.auteurNom}</span>}
                  {v.commentaire && <p className="m-0 text-neutral-700">{v.commentaire}</p>}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Historique des versions */}
      {dossier.versions.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="text-xs font-semibold text-neutral-700">
            {t("examen.historiqueRevisions")}
          </span>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {dossier.versions.map((rev) => (
              <li
                key={rev.id}
                className="flex flex-col gap-1 rounded-cadre border border-solid border-neutral-200 bg-neutral-0 px-3 py-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-neutral-900">
                    {t("examen.indiceCourant", {
                      indice: `v${rev.numero}`,
                      fichier: rev.nomFichier,
                    })}
                  </span>
                  <span className="text-neutral-500 tabular-nums">
                    {rev.deposeLe ? formaterDate(rev.deposeLe) : ABSENT}
                  </span>
                </div>
                {rev.commentaire && <p className="m-0 text-neutral-600">{rev.commentaire}</p>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </TiroirFormulaire>
  );
}
