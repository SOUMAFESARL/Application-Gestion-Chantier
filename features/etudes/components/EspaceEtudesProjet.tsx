"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  CircleAlert,
  Clock,
  ClipboardCheck,
  FileCheck2,
  FilePlus2,
  LoaderCircle,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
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
import { BoutonPermis, PERMISSIONS, useDroits } from "@/features/habilitations";
import { modifierProjet } from "@/features/projets/adaptateur";
import { cleProjet } from "@/features/projets/cles";
import { projetModifiable } from "@/features/projets/regles";
import type { EtudeProjet, Projet } from "@/features/projets/types";
import { ErreurApi } from "@/lib/api";
import { ABSENT, formaterDate, formaterSaisieMontant } from "@/lib/format";
import { cn } from "@/lib/utils";

import {
  creerLivrableEtude,
  deposerNouvelleRevision,
  enregistrerDecisionVisa,
  enregistrerLivrablesEtudesSimules,
  etapeActiveCircuit,
  indiceRevisionSuivant,
  lireLivrablesEtudesSimules,
  verdictGlobalLivrable,
} from "../simulation";
import {
  ETAPES_VISA,
  type EtapeVisa,
  type LivrableEtude,
  type PorteeLivrable,
  type VerdictVisa,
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

function iconeVerdictVisa(verdict: VerdictVisa) {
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

function libelleCourtEtape(etape: EtapeVisa): string {
  switch (etape) {
    case "BET":
      return "BET";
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
 * 3. Circuit de visas techniques (BET → Normalisation → MOE) simulé localement.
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
 * 3. Circuit de Visas Techniques (`BET → Normalisation → MOE`, localStorage).
 * ------------------------------------------------------------------ */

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

  const [livrables, setLivrables] = useState<LivrableEtude[]>(() =>
    lireLivrablesEtudesSimules(projet.id),
  );
  const [recherche, setRecherche] = useState("");
  const [depotOuvert, setDepotOuvert] = useState(false);
  const [livrableExamineId, setLivrableExamineId] = useState<string | null>(null);
  const [livrableASupprimer, setLivrableASupprimer] = useState<LivrableEtude | null>(null);

  function sauvegarder(suivants: LivrableEtude[]) {
    setLivrables(suivants);
    enregistrerLivrablesEtudesSimules(projet.id, suivants);
  }

  const livrablesFiltres = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    if (!q) return livrables;
    return livrables.filter(
      (item) =>
        item.code.toLowerCase().includes(q) ||
        item.titre.toLowerCase().includes(q) ||
        (item.elementLibelle?.toLowerCase().includes(q) ?? false),
    );
  }, [livrables, recherche]);

  const livrableExamine = useMemo(
    () => livrables.find((item) => item.id === livrableExamineId) ?? null,
    [livrables, livrableExamineId],
  );

  return (
    <section className="flex flex-col gap-4 rounded-cadre border border-solid border-neutral-200 bg-neutral-0 p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="m-0 text-base font-semibold text-neutral-900">{t("titre")}</h2>
          <p className="m-0 text-sm text-neutral-600">{t("description")}</p>
        </div>
        <Button type="button" size="sm" onClick={() => setDepotOuvert(true)}>
          <FilePlus2 className="size-4" aria-hidden="true" />
          {t("deposer")}
        </Button>
      </div>

      <Alert variant="information">
        <CircleAlert className="size-4" aria-hidden="true" />
        <AlertDescription>{t("bandeauSimulation")}</AlertDescription>
      </Alert>

      {livrables.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-60 flex-1 max-w-sm">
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

      {livrablesFiltres.length === 0 ? (
        <EtatVide titre={t("videTitre")} description={t("videAide")} />
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-cadre border border-solid border-neutral-200 md:block">
            <Table className="w-full min-w-[820px] table-fixed">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-[120px]">
                    <TexteTronque texte={t("colonnes.code")} variante="colonne" />
                  </TableHead>
                  <TableHead className="w-[260px]">
                    <TexteTronque texte={t("colonnes.titre")} variante="colonne" />
                  </TableHead>
                  <TableHead className="w-[64px]">
                    <TexteTronque texte={t("colonnes.indice")} variante="colonne" />
                  </TableHead>
                  <TableHead className="w-[74px]">
                    <TexteTronque texte={t("colonnes.bet")} variante="colonne" />
                  </TableHead>
                  <TableHead className="w-[96px]">
                    <TexteTronque texte={t("colonnes.normalisation")} variante="colonne" />
                  </TableHead>
                  <TableHead className="w-[74px]">
                    <TexteTronque texte={t("colonnes.moe")} variante="colonne" />
                  </TableHead>
                  <TableHead className="w-[74px]">
                    <TexteTronque texte={t("colonnes.statut")} variante="colonne" />
                  </TableHead>
                  <TableHead className="w-[92px] text-right">
                    <TexteTronque texte={t("colonnes.actions")} variante="colonne" />
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {livrablesFiltres.map((item) => {
                  const globalVerdict = verdictGlobalLivrable(item);
                  const globalCfg = iconeVerdictVisa(globalVerdict);
                  return (
                    <TableRow
                      key={item.id}
                      onClick={() => setLivrableExamineId(item.id)}
                      className="cursor-pointer transition-colors"
                    >
                      <TableCell className="overflow-hidden font-mono text-xs">
                        <TexteTronque texte={item.code} />
                      </TableCell>
                      <TableCell className="overflow-hidden">
                        <div className="flex flex-col gap-0.5">
                          <TexteTronque texte={item.titre} />
                          <span className="truncate text-xs text-neutral-500">
                            {item.portee === "CIBLE" && item.elementLibelle
                              ? item.elementLibelle
                              : t(`portees.${item.portee}`)}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variante="neutre">{item.revisionCourante}</Badge>
                      </TableCell>
                      {ETAPES_VISA.map((etape) => {
                        const verdict = item.circuit[etape].verdict;
                        const cfg = iconeVerdictVisa(verdict);
                        return (
                          <TableCell key={etape}>
                            <IconeStatutTableau
                              icone={cfg.icone}
                              ton={cfg.ton}
                              libelle={`${t(`etapes.${etape}`)} : ${t(`verdicts.${verdict}`)}`}
                            />
                          </TableCell>
                        );
                      })}
                      <TableCell>
                        <IconeStatutTableau
                          icone={globalCfg.icone}
                          ton={globalCfg.ton}
                          libelle={t(`verdicts.${globalVerdict}`)}
                        />
                      </TableCell>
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
                              onClick: () => setLivrableExamineId(item.id),
                            },
                            {
                              id: "supprimer",
                              icone: <Trash2 />,
                              libelle: t("actions.supprimer"),
                              ton: "erreur",
                              onClick: () => setLivrableASupprimer(item),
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
            {livrablesFiltres.map((item) => {
              const globalVerdict = verdictGlobalLivrable(item);
              const globalCfg = iconeVerdictVisa(globalVerdict);
              return (
                <div
                  key={item.id}
                  onClick={() => setLivrableExamineId(item.id)}
                  className="flex cursor-pointer flex-col gap-2.5 rounded-cadre border border-solid border-neutral-200 bg-neutral-0 p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-xs text-neutral-500">
                        <span className="font-mono">{item.code}</span>
                        <Badge variante="neutre">{item.revisionCourante}</Badge>
                      </div>
                      <p className="m-0 mt-0.5 font-medium text-neutral-900">{item.titre}</p>
                    </div>
                    <IconeStatutTableau
                      icone={globalCfg.icone}
                      ton={globalCfg.ton}
                      libelle={t(`verdicts.${globalVerdict}`)}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-neutral-100 pt-2">
                    <div className="flex items-center gap-2">
                      {ETAPES_VISA.map((etape) => {
                        const verdict = item.circuit[etape].verdict;
                        const cfg = iconeVerdictVisa(verdict);
                        return (
                          <div key={etape} className="flex items-center gap-1 text-xs text-neutral-600">
                            <span>{libelleCourtEtape(etape)}</span>
                            <IconeStatutTableau
                              icone={cfg.icone}
                              ton={cfg.ton}
                              libelle={t(`verdicts.${verdict}`)}
                            />
                          </div>
                        );
                      })}
                    </div>
                    <div onClick={(e) => e.stopPropagation()}>
                      <BoutonActionTableau
                        icone={<Trash2 />}
                        libelle={t("actions.supprimer")}
                        ton="erreur"
                        onClick={() => setLivrableASupprimer(item)}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      <TiroirDepotLivrable
        ouverte={depotOuvert}
        elementsCiblables={elementsCiblables}
        onFermer={() => setDepotOuvert(false)}
        onCreer={(livrable) => {
          sauvegarder([livrable, ...livrables]);
          setDepotOuvert(false);
          toast.success(t("depot.succes", { code: livrable.code }));
        }}
      />

      {livrableExamine && (
        <TiroirExamenVisa
          livrable={livrableExamine}
          onFermer={() => setLivrableExamineId(null)}
          onMettreAJour={(maj) =>
            sauvegarder(livrables.map((item) => (item.id === maj.id ? maj : item)))
          }
        />
      )}

      <DialogueConfirmation
        ouvert={livrableASupprimer !== null}
        onFermer={() => setLivrableASupprimer(null)}
        titre={
          livrableASupprimer
            ? t("suppression.titre", { code: livrableASupprimer.code })
            : ""
        }
        description={t("suppression.description")}
        libelleConfirmer={t("suppression.action")}
        libelleAnnuler={tGenerique("annuler")}
        variante="destructive"
        onConfirmer={() => {
          if (livrableASupprimer) {
            sauvegarder(livrables.filter((item) => item.id !== livrableASupprimer.id));
            toast.success(t("suppression.succes", { code: livrableASupprimer.code }));
            if (livrableExamineId === livrableASupprimer.id) setLivrableExamineId(null);
          }
          setLivrableASupprimer(null);
        }}
      />
    </section>
  );
}

function TiroirDepotLivrable({
  ouverte,
  elementsCiblables,
  onFermer,
  onCreer,
}: {
  ouverte: boolean;
  elementsCiblables: CaseArbre[];
  onFermer: () => void;
  onCreer: (livrable: LivrableEtude) => void;
}) {
  const t = useTranslations("etudes.visas");
  const tGenerique = useTranslations("uiGenerique");
  const [code, setCode] = useState("");
  const [titre, setTitre] = useState("");
  const [portee, setPortee] = useState<PorteeLivrable>("GLOBAL");
  const [elementId, setElementId] = useState("");
  const [nomFichier, setNomFichier] = useState("");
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

  function soumettre(evenement: React.FormEvent) {
    evenement.preventDefault();
    if (!code.trim() || !titre.trim()) {
      setErreur(t("erreurs.champsRequis"));
      return;
    }
    if (portee === "CIBLE" && !elementId) {
      setErreur(t("erreurs.elementRequis"));
      return;
    }
    const elementCible = elementsCiblables.find((e) => e.id === elementId);
    onCreer(
      creerLivrableEtude({
        code,
        titre,
        portee,
        elementId: portee === "CIBLE" ? elementId : null,
        elementLibelle: elementCible
          ? `${elementCible.numero ? `${elementCible.numero} ` : ""}${elementCible.libelle}`
          : null,
        nomFichier,
        commentaire,
      }),
    );
    setCode("");
    setTitre("");
    setPortee("GLOBAL");
    setElementId("");
    setNomFichier("");
    setCommentaire("");
    setErreur(null);
  }

  return (
    <TiroirFormulaire
      ouverte={ouverte}
      onFermer={onFermer}
      taille="lg"
      modifie={Boolean(code || titre || nomFichier || commentaire)}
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
            value={code}
            placeholder={t("depot.codePlaceholder")}
            onChange={(e) => setCode(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>{t("depot.portee")}</Label>
          <Select value={portee} onValueChange={(v) => setPortee(v as PorteeLivrable)}>
            <SelectTrigger size="champ" largeur="pleine" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="GLOBAL">{t("portees.GLOBAL")}</SelectItem>
              <SelectItem value="CIBLE" disabled={optionsElements.length === 0}>
                {t("portees.CIBLE")}
              </SelectItem>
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

      {portee === "CIBLE" && (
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

      <div className="flex flex-col gap-1.5">
        <Label>{t("depot.fichier")}</Label>
        <Input
          value={nomFichier}
          placeholder={t("depot.fichierPlaceholder")}
          onChange={(e) => setNomFichier(e.target.value)}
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

function TiroirExamenVisa({
  livrable,
  onFermer,
  onMettreAJour,
}: {
  livrable: LivrableEtude;
  onFermer: () => void;
  onMettreAJour: (maj: LivrableEtude) => void;
}) {
  const t = useTranslations("etudes.visas");
  const tGenerique = useTranslations("uiGenerique");
  const [etape, setEtape] = useState<EtapeVisa>(() => etapeActiveCircuit(livrable));
  const [verdictChoisi, setVerdictChoisi] = useState<"VSO" | "VAO" | "REFUSE" | "">(() => {
    const existant = livrable.circuit[etapeActiveCircuit(livrable)].verdict;
    return existant === "EN_ATTENTE" ? "" : existant;
  });
  const [observation, setObservation] = useState(
    () => livrable.circuit[etapeActiveCircuit(livrable)].observation,
  );
  const [nouveauFichier, setNouveauFichier] = useState("");
  const [noteRevision, setNoteRevision] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);

  const prochainIndice = indiceRevisionSuivant(livrable.revisionCourante);

  function selectionnerEtape(nouvelleEtape: EtapeVisa) {
    setEtape(nouvelleEtape);
    const v = livrable.circuit[nouvelleEtape].verdict;
    setVerdictChoisi(v === "EN_ATTENTE" ? "" : v);
    setObservation(livrable.circuit[nouvelleEtape].observation);
    setErreur(null);
  }

  function validerDecision() {
    if (!verdictChoisi) {
      setErreur(t("examen.verdictRequis"));
      return;
    }
    const maj = enregistrerDecisionVisa(livrable, etape, verdictChoisi, observation);
    onMettreAJour(maj);
    toast.success(t("examen.visaEnregistre", { etape: t(`etapes.${etape}`) }));
    setErreur(null);
  }

  function publierRevision() {
    const maj = deposerNouvelleRevision(livrable, {
      nomFichier: nouveauFichier,
      commentaire: noteRevision,
    });
    onMettreAJour(maj);
    setNouveauFichier("");
    setNoteRevision("");
    selectionnerEtape("BET");
    toast.success(t("examen.revisionAjoutee", { indice: maj.revisionCourante }));
  }

  return (
    <TiroirFormulaire
      ouverte
      onFermer={onFermer}
      taille="lg"
      afficherValidation={false}
      libelleAnnuler={tGenerique("fermer")}
      titre={t("examen.titre", { code: livrable.code })}
      description={livrable.titre}
    >
      {/* Chaîne des 3 étapes */}
      <div className="grid grid-cols-3 gap-2">
        {ETAPES_VISA.map((itemEtape) => {
          const decision = livrable.circuit[itemEtape];
          const cfg = iconeVerdictVisa(decision.verdict);
          const actif = etape === itemEtape;
          return (
            <button
              key={itemEtape}
              type="button"
              onClick={() => selectionnerEtape(itemEtape)}
              className={cn(
                "flex cursor-pointer flex-col gap-1.5 rounded-cadre border border-solid p-2.5 text-left transition-colors",
                actif
                  ? "border-primary-500 bg-primary-50/70"
                  : "border-neutral-200 bg-neutral-0 hover:bg-neutral-50",
              )}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-semibold text-neutral-900">
                  {t(`etapes.${itemEtape}`)}
                </span>
                <IconeStatutTableau
                  icone={cfg.icone}
                  ton={cfg.ton}
                  libelle={t(`verdicts.${decision.verdict}`)}
                />
              </div>
              <span className="text-[11px] text-neutral-600">
                {t(`verdictsCourts.${decision.verdict}`)}
              </span>
            </button>
          );
        })}
      </div>

      {/* Formulaire visa de l'étape active */}
      <div className="flex flex-col gap-3 rounded-cadre border border-solid border-neutral-200 bg-neutral-50 p-3.5">
        <div className="flex flex-col gap-1.5">
          <Label>{t("examen.verdict")}</Label>
          <Select
            value={verdictChoisi || VALEUR_VIDE}
            onValueChange={(v) =>
              setVerdictChoisi(v === VALEUR_VIDE ? "" : (v as "VSO" | "VAO" | "REFUSE"))
            }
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
          <Label>{t("examen.observation")}</Label>
          <Textarea
            rows={2}
            value={observation}
            className="bg-neutral-0"
            placeholder={t("examen.observationPlaceholder")}
            onChange={(e) => setObservation(e.target.value)}
          />
        </div>

        {erreur && (
          <Alert variant="erreur">
            <CircleAlert className="size-4" aria-hidden="true" />
            <AlertDescription>{erreur}</AlertDescription>
          </Alert>
        )}

        <div className="flex justify-end">
          <Button type="button" size="sm" onClick={validerDecision}>
            {t("examen.enregistrerVisa")}
          </Button>
        </div>
      </div>

      <Separator />

      {/* Nouvelle révision */}
      <div className="flex flex-col gap-3 rounded-cadre border border-solid border-neutral-200 p-3.5">
        <span className="text-sm font-semibold text-neutral-900">
          {t("examen.depotRevisionTitre", { indice: prochainIndice })}
        </span>
        <Input
          value={nouveauFichier}
          placeholder={t("examen.fichier")}
          onChange={(e) => setNouveauFichier(e.target.value)}
        />
        <Textarea
          rows={2}
          value={noteRevision}
          placeholder={t("examen.commentaire")}
          onChange={(e) => setNoteRevision(e.target.value)}
        />
        <div className="flex justify-end">
          <Button type="button" size="sm" variant="outline" onClick={publierRevision}>
            <Upload className="size-4" aria-hidden="true" />
            {t("examen.validerRevision")}
          </Button>
        </div>
      </div>

      {/* Historique des révisions */}
      <div className="flex flex-col gap-2">
        <span className="text-xs font-semibold text-neutral-700">
          {t("examen.historiqueRevisions")}
        </span>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {livrable.revisions.map((rev) => (
            <li
              key={rev.id}
              className="flex flex-col gap-1 rounded-cadre border border-solid border-neutral-200 bg-neutral-0 px-3 py-2 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-neutral-900">
                  {t("examen.indiceCourant", {
                    indice: rev.indice,
                    fichier: rev.nomFichier,
                  })}
                </span>
                <span className="text-neutral-500 tabular-nums">{formaterDate(rev.dateDepot)}</span>
              </div>
              {rev.commentaire && <p className="m-0 text-neutral-600">{rev.commentaire}</p>}
            </li>
          ))}
        </ul>
      </div>
    </TiroirFormulaire>
  );
}
