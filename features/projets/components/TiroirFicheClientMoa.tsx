"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Eye, FileText, Plus, RefreshCw, Trash2, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { toast } from "sonner";

import { ChampTelephone } from "@/components/metier/ChampTelephone";
import {
  Badge,
  BoutonActionTableau,
  TiroirFormulaire,
} from "@/components/ui";
import { Button } from "@/components/ui/button";
import { Combobox, type OptionCombobox } from "@/components/ui/combobox";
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
import { Textarea } from "@/components/ui/textarea";
import { paysEntreprise } from "@/features/configuration/api";
import { lireArbre } from "@/features/decoupage/adaptateur";
import { cleArbre } from "@/features/decoupage/cles";
import { CLE_TOUTES_LISTES_DOCUMENTS_GED } from "@/features/ged/cles";
import { useDroits } from "@/features/habilitations";
import {
  lireProjet,
  listerAffectationsCollaborateurs,
  modifierProjet,
} from "@/features/projets/adaptateur";
import {
  CLE_LISTE_PROJETS,
  cleAffectationsCollaborateurs,
  cleProjet,
} from "@/features/projets/cles";
import { collecterPerimetresArbre, projetModifiable } from "@/features/projets/regles";
import type {
  BailleurProjet,
  DifficulteProjet,
  EtapeAvenirProjet,
  InformationsComplementairesProjet,
  IntervenantExterneDynamique,
  IntervenantExterneProjet,
  Projet,
  RecommandationProjet,
} from "@/features/projets/types";
import { afficherTelephone } from "@/features/referentiels/telephone";
import { cleTiers, listerTiers } from "@/features/tiers/adaptateur";
import { ComboboxTiers } from "@/features/tiers/components/ComboboxTiers";
import type { ErreurApi } from "@/lib/api";
import { formaterSaisieMontant } from "@/lib/format";
import { cn } from "@/lib/utils";

type OngletMoa = "s1" | "s2" | "s4" | "s5" | "s7" | "s8";

const ONGLETS_MOA: readonly OngletMoa[] = ["s1", "s2", "s4", "s5", "s7", "s8"];

const CLES_DISPONIBILITES = ["disponible", "partielle", "en_acquisition", "litige"] as const;
const CLES_DELIMITATIONS = ["borne", "en_cours", "non_borne"] as const;
const CLES_PERMIS_STATUTS = ["obtenu", "instruction", "non_depose", "non_applicable"] as const;

const CLES_SECTEURS = [
  "batiment",
  "infrastructures",
  "education",
  "sante",
  "hydraulique",
  "energie",
  "industrie",
  "autre",
] as const;

const CLES_REGIMES = ["ttc", "ht_exonere", "tva_suspendue"] as const;
const CLES_MODES_FIN = ["budget_etat", "conjoint", "ext_pret", "ext_don", "ppp"] as const;
const CLES_SOURCES_FIN = ["fonds_propres", "credit_bancaire", "mixte", "vefa"] as const;
const CLES_STATUTS_FIN = ["acquis", "partiel", "en_negociation"] as const;
const CLES_CONTRACTUALISATIONS = [
  "entreprise_generale",
  "lots_separes",
  "conception_realisation",
  "regie",
] as const;
const CLES_GRAVITES = ["critique", "majeure", "moderee"] as const;
const CLES_STATUTS_DIFFICULTE = ["ouvert", "en_traitement", "resolu"] as const;
const VALEUR_VIDE = "__vide__";

interface LigneCle<T> {
  cle: string;
  donnee: T;
}

interface EtatMoa {
  description: string;
  infos: InformationsComplementairesProjet;
  objectifsTexte: string;
  impactsTexte: string;
  bailleurs: LigneCle<BailleurProjet>[];
  difficultes: LigneCle<DifficulteProjet>[];
  recos: LigneCle<RecommandationProjet>[];
  intervenants: LigneCle<IntervenantExterneProjet>[];
  etapes: LigneCle<EtapeAvenirProjet>[];
}

function creerCle(): string {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function envelopper<T>(items: readonly T[]): LigneCle<T>[] {
  return items.map((donnee) => ({ cle: creerCle(), donnee }));
}

function normaliserMontantTexte(valeur: string | undefined): string {
  if (!valeur) return "";
  const propre = valeur.trim();
  if (/^[\d\s]+$/.test(propre)) {
    return formaterSaisieMontant(propre);
  }
  return valeur;
}

function dateAujourdhuiIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const j = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${j}`;
}

function intervenantsDynamiquesVersLignes(
  intervenants: readonly IntervenantExterneDynamique[],
): IntervenantExterneProjet[] {
  return intervenants.map((item) => ({
    role: item.role || "",
    org: item.org || item.nom,
    lot: item.perimetre || "",
    perimetre: item.perimetre || "",
    tiers_id: item.tiersId,
    element_id: item.perimetres[0]?.id ?? null,
  }));
}

function etatInitialDepuisProjet(projet: Projet): EtatMoa {
  const infos = projet.informationsComplementaires ?? {};
  const intervenantsInitiaux: IntervenantExterneProjet[] =
    infos.intervenants && infos.intervenants.length > 0
      ? infos.intervenants.map((intv) => ({
          ...intv,
          perimetre: intv.perimetre ?? intv.lot ?? "",
          lot: intv.perimetre ?? intv.lot ?? "",
        }))
      : projet.intervenantsExternes.length > 0
        ? intervenantsDynamiquesVersLignes(projet.intervenantsExternes)
        : [];

  return {
    description: projet.description ?? "",
    infos: {
      ...infos,
      phase: infos.phase || projet.phaseActuelle || "",
      date_situation: infos.date_situation || dateAujourdhuiIso(),
      etat_effectif: normaliserMontantTexte(infos.etat_effectif),
      etat_decaissement: normaliserMontantTexte(infos.etat_decaissement),
      coordonnateur: infos.coordonnateur ?? { nom: "", tel: "", email: "" },
    },
    objectifsTexte: (infos.objectifs ?? []).join("\n"),
    impactsTexte: (infos.impacts ?? []).join("\n"),
    bailleurs: envelopper(
      (infos.bailleurs ?? []).map((b) => ({
        ...b,
        effectif: normaliserMontantTexte(b.effectif),
        decaisse: normaliserMontantTexte(b.decaisse),
      })),
    ),
    difficultes: envelopper(infos.difficultes ?? []),
    recos: envelopper(infos.recos ?? []),
    intervenants: envelopper(intervenantsInitiaux),
    etapes: envelopper(infos.etapes ?? []),
  };
}

function ChampSelect({
  id,
  label,
  valeur,
  options,
  placeholder,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  valeur: string;
  options: { cle: string; libelle: string }[];
  placeholder: string;
  disabled?: boolean;
  onChange: (valeur: string) => void;
}) {
  const optionsValides = options.filter((opt) => opt.libelle.length > 0);
  const valeurHorsListe =
    Boolean(valeur) && !optionsValides.some((opt) => opt.libelle === valeur);

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="text-xs font-semibold text-neutral-700">
        {label}
      </Label>
      <Select
        value={valeur}
        disabled={disabled}
        onValueChange={(nouvelleValeur) =>
          onChange(nouvelleValeur === VALEUR_VIDE ? "" : nouvelleValeur)
        }
      >
        <SelectTrigger id={id} size="champ" largeur="pleine">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={VALEUR_VIDE} className="text-muted-foreground">
            {placeholder}
          </SelectItem>
          {valeurHorsListe && <SelectItem value={valeur}>{valeur}</SelectItem>}
          {optionsValides.map((opt) => (
            <SelectItem key={opt.cle} value={opt.libelle}>
              {opt.libelle}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function SelecteurCellule({
  valeur,
  options,
  disabled,
  ariaLabel,
  onChange,
}: {
  valeur: string;
  options: { cle: string; libelle: string }[];
  disabled?: boolean;
  ariaLabel?: string;
  onChange: (valeur: string) => void;
}) {
  const optionsValides = options.filter((opt) => opt.libelle.length > 0);
  const valeurHorsListe =
    Boolean(valeur) && !optionsValides.some((opt) => opt.libelle === valeur);

  return (
    <Select value={valeur || undefined} disabled={disabled} onValueChange={onChange}>
      <SelectTrigger
        size="sm"
        largeur="moyenne"
        aria-label={ariaLabel}
        className="w-full bg-card px-2 text-xs shadow-none"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {valeurHorsListe && <SelectItem value={valeur}>{valeur}</SelectItem>}
        {optionsValides.map((opt) => (
          <SelectItem key={opt.cle} value={opt.libelle}>
            {opt.libelle}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export interface PropsTiroirFicheClientMoa {
  projet: Projet;
  ouverte: boolean;
  suspendre?: boolean;
  onFermer: () => void;
  onEnregistre?: (projetMaj: Projet) => void;
  onApercuPdf?: () => void;
  afficherLienApercu?: boolean;
}

/**
 * Tiroir dédié aux informations éditoriales de la fiche client imprimable (PDF MOA).
 * N'altère jamais les montants réels du devis des travaux, ni les dates, ni l'espace Études/Foncier.
 */
export function TiroirFicheClientMoa({
  projet,
  ouverte,
  suspendre = false,
  onFermer,
  onEnregistre,
  onApercuPdf,
  afficherLienApercu = true,
}: PropsTiroirFicheClientMoa) {
  if (!ouverte) return null;
  return (
    <ContenuTiroirMoa
      key={projet.id}
      projet={projet}
      ouverte={ouverte}
      suspendre={suspendre}
      onFermer={onFermer}
      onEnregistre={onEnregistre}
      onApercuPdf={onApercuPdf}
      afficherLienApercu={afficherLienApercu}
    />
  );
}

function ContenuTiroirMoa({
  projet,
  ouverte,
  suspendre = false,
  onFermer,
  onEnregistre,
  onApercuPdf,
  afficherLienApercu,
}: PropsTiroirFicheClientMoa) {
  const t = useTranslations("ficheProjet.configuration");
  const tMoa = useTranslations("ficheProjet.moaDrawer");
  const tCreation = useTranslations("projets.tiroirCreation");
  const clientRequetes = useQueryClient();
  const { peutSurProjet, voitMontants } = useDroits();
  const peutModifier = peutSurProjet("projets.ecrire", projet) && projetModifiable(projet);
  const estPublic = projet.natureProjet === "PUBLIC";

  const [onglet, setOnglet] = useState<OngletMoa>("s1");
  const [etat, setEtat] = useState<EtatMoa>(() => etatInitialDepuisProjet(projet));
  const [modifie, setModifie] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [syncEnCours, setSyncEnCours] = useState(false);
  const [pays, setPays] = useState("");

  useEffect(() => {
    let vivant = true;
    paysEntreprise().then((code) => {
      if (vivant) setPays(code);
    });
    return () => {
      vivant = false;
    };
  }, []);

  const requeteArbre = useQuery({
    queryKey: cleArbre(projet.id),
    queryFn: ({ signal }) => lireArbre(projet.id, signal),
    enabled: ouverte && projet.decoupageCree,
  });

  const requeteAffectations = useQuery({
    queryKey: cleAffectationsCollaborateurs(projet.id),
    queryFn: ({ signal }) => listerAffectationsCollaborateurs(projet.id, signal),
    enabled: ouverte,
  });

  const requeteTousTiers = useQuery({
    queryKey: cleTiers(),
    queryFn: ({ signal }) => listerTiers(undefined, signal),
    enabled: ouverte,
  });

  const optionsPhases = useMemo(() => {
    if (projet.phasesDisponibles.length > 0) {
      return projet.phasesDisponibles.map((p) => ({
        cle: p.id,
        libelle: p.libelle,
      }));
    }
    return (requeteArbre.data?.cases ?? [])
      .filter((une) => une.estActif && une.acces === "COMPLET")
      .map((une) => ({ cle: une.id, libelle: une.libelle }));
  }, [projet.phasesDisponibles, requeteArbre.data?.cases]);

  const perimetresArbre = useMemo(
    () => collecterPerimetresArbre(requeteArbre.data?.cases ?? []),
    [requeteArbre.data?.cases],
  );

  const optionsPerimetre = useMemo<OptionCombobox[]>(
    () =>
      perimetresArbre.map((p) => ({
        valeur: p.chemin,
        libelle: p.numero ? `${p.numero} · ${p.chemin}` : p.chemin,
        groupe: p.niveauLibelle || undefined,
      })),
    [perimetresArbre],
  );

  const affectationsActives = useMemo(
    () => (requeteAffectations.data ?? []).filter((a) => a.estActif && !a.dateFin),
    [requeteAffectations.data],
  );

  const optionsMembresProjet = useMemo<OptionCombobox[]>(
    () =>
      affectationsActives.map((a) => ({
        valeur: a.utilisateur.nomComplet,
        libelle: a.roleProjetLibelle
          ? `${a.utilisateur.nomComplet} — ${a.roleProjetLibelle}`
          : a.utilisateur.nomComplet,
      })),
    [affectationsActives],
  );

  const contactMoaDynamique = useMemo(
    () =>
      [
        projet.client.telephone ? afficherTelephone(projet.client.telephone) : null,
        projet.client.email,
      ]
        .filter(Boolean)
        .join(" · "),
    [projet.client.email, projet.client.telephone],
  );

  function majDescription(valeur: string) {
    setModifie(true);
    setEtat((prev) => ({ ...prev, description: valeur }));
  }

  function majInfo<K extends keyof InformationsComplementairesProjet>(
    cle: K,
    valeur: InformationsComplementairesProjet[K],
  ) {
    setModifie(true);
    setEtat((prev) => ({
      ...prev,
      infos: { ...prev.infos, [cle]: valeur },
    }));
  }

  function majListe<K extends "bailleurs" | "difficultes" | "recos" | "intervenants" | "etapes">(
    cle: K,
    lignes: EtatMoa[K],
  ) {
    setModifie(true);
    setEtat((prev) => ({ ...prev, [cle]: lignes }));
  }

  async function synchroniserIntervenants() {
    setSyncEnCours(true);
    try {
      const projetFrais = await lireProjet(projet.id);
      clientRequetes.setQueryData(cleProjet(projet.id), projetFrais);
      const lignes = intervenantsDynamiquesVersLignes(projetFrais.intervenantsExternes);
      majListe("intervenants", envelopper(lignes));
      if (lignes.length === 0) {
        toast.info(t("syncIntervenantsSucces", { nombre: 0 }));
      } else {
        toast.success(t("syncIntervenantsSucces", { nombre: lignes.length }));
      }
    } catch (err) {
      const cause = err as ErreurApi;
      toast.error(cause.message || tMoa("erreurEnregistrement"));
    } finally {
      setSyncEnCours(false);
    }
  }

  async function enregistrer(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    if (!peutModifier || enCours) return;
    setEnCours(true);
    try {
      const objectifs = etat.objectifsTexte
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
      const impacts = etat.impactsTexte
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);

      const baseInfos = projet.informationsComplementaires ?? {};
      const infosComposees: InformationsComplementairesProjet = {
        ...baseInfos,
        ...etat.infos,
        titre_foncier: (etat.infos.titre_foncier ?? "").trim(),
        permis_num: (etat.infos.permis_num ?? "").trim(),
        phase: etat.infos.phase || projet.phaseActuelle || "",
        contact: contactMoaDynamique || baseInfos.contact,
        objectifs,
        impacts,
        bailleurs: etat.bailleurs.map((l) => l.donnee),
        difficultes: etat.difficultes.map((l) => l.donnee),
        recos: etat.recos.map((l) => l.donnee),
        intervenants: etat.intervenants.map((l) => l.donnee),
        etapes: etat.etapes.map((l) => l.donnee),
      };

      const projetMaj = await modifierProjet(projet.id, {
        description: etat.description,
        informationsComplementaires: infosComposees,
      });

      clientRequetes.setQueryData(cleProjet(projet.id), projetMaj);
      void clientRequetes.invalidateQueries({ queryKey: CLE_LISTE_PROJETS });
      void clientRequetes.invalidateQueries({ queryKey: CLE_TOUTES_LISTES_DOCUMENTS_GED });
      setModifie(false);
      toast.success(tMoa("succesEnregistrement"));
      onEnregistre?.(projetMaj);
      onFermer();
    } catch (err) {
      const cause = err as ErreurApi;
      toast.error(cause.message || tMoa("erreurEnregistrement"));
    } finally {
      setEnCours(false);
    }
  }

  const coordonnateur = etat.infos.coordonnateur ?? { nom: "", tel: "", email: "" };
  const phaseEffective = etat.infos.phase || projet.phaseActuelle || "";

  const barreOnglets = (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-neutral-50/70 px-6 py-2.5">
      <nav aria-label={tMoa("navigationOnglets")} className="flex flex-wrap gap-1">
        {ONGLETS_MOA.map((id) => {
          const actif = onglet === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setOnglet(id)}
              aria-current={actif ? "page" : undefined}
              className={cn(
                "cursor-pointer rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors",
                actif
                  ? "border-primary-300 bg-primary-50 text-primary-800"
                  : "border-transparent bg-transparent text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900",
              )}
            >
              {tMoa(`onglets.${id}`)}
            </button>
          );
        })}
      </nav>
      <Badge variante={estPublic ? "secondaire" : "primaire"}>
        {estPublic ? t("badgePublic") : t("badgePrive")}
      </Badge>
    </div>
  );

  return (
    <TiroirFormulaire
      ouverte={ouverte && !suspendre}
      onFermer={onFermer}
      modifie={modifie}
      taille="2xl"
      titre={tMoa("titre")}
      description={tMoa("sousTitre")}
      sousEnTete={barreOnglets}
      onSubmit={peutModifier ? enregistrer : undefined}
      afficherValidation={peutModifier}
      libelleValider={tMoa("enregistrer")}
      libelleEnCours={tMoa("enregistrementEnCours")}
      enCours={enCours}
      piedSupplementaire={
        afficherLienApercu ? (
          onApercuPdf ? (
            <Button
              type="button"
              variant="outline"
              onClick={onApercuPdf}
              className="sm:mr-auto"
            >
              <Eye aria-hidden="true" />
              {tMoa("apercuPdf")}
            </Button>
          ) : (
            <Button type="button" variant="outline" asChild className="sm:mr-auto">
              <Link href={`/projets/${projet.id}/fiche`}>
                <FileText aria-hidden="true" />
                {tMoa("apercuPdf")}
              </Link>
            </Button>
          )
        ) : undefined
      }
    >
      {onglet === "s1" && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-4 max-sm:grid-cols-1">
            {estPublic && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="moa-num-fiche" className="text-xs font-semibold text-neutral-700">
                  {t("champs.numeroFiche")}
                </Label>
                <Input
                  id="moa-num-fiche"
                  value={etat.infos.numero_fiche ?? ""}
                  placeholder={t("champs.numeroFichePlaceholder")}
                  onChange={(e) => majInfo("numero_fiche", e.target.value)}
                  disabled={!peutModifier || enCours}
                />
              </div>
            )}

            <ChampSelect
              id="moa-secteur"
              label={t("champs.secteur")}
              valeur={etat.infos.secteur ?? ""}
              placeholder={t("selectionner")}
              disabled={!peutModifier || enCours}
              options={CLES_SECTEURS.map((cle) => ({
                cle,
                libelle: t(`options.secteurs.${cle}`),
              }))}
              onChange={(val) => majInfo("secteur", val)}
            />

            <ChampSelect
              id="moa-phase"
              label={t("champs.phase")}
              valeur={phaseEffective}
              placeholder={
                optionsPhases.length > 0 ? t("selectionner") : t("champs.aucunePhaseDecoupage")
              }
              disabled={!peutModifier || enCours}
              options={optionsPhases}
              onChange={(val) => majInfo("phase", val)}
            />

            {estPublic && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="moa-region" className="text-xs font-semibold text-neutral-700">
                  {t("champs.region")}
                </Label>
                <Input
                  id="moa-region"
                  value={etat.infos.region ?? ""}
                  placeholder={t("champs.regionPlaceholder")}
                  onChange={(e) => majInfo("region", e.target.value)}
                  disabled={!peutModifier || enCours}
                />
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="moa-contact" className="text-xs font-semibold text-neutral-700">
                {t("champs.contact")}
              </Label>
              <Input
                id="moa-contact"
                value={contactMoaDynamique}
                placeholder={t("champs.contactMoaAuto")}
                readOnly
                className="bg-neutral-100"
              />
            </div>

            {estPublic && (
              <>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="moa-tutelle" className="text-xs font-semibold text-neutral-700">
                    {t("champs.tutelle")}
                  </Label>
                  <Input
                    id="moa-tutelle"
                    value={etat.infos.tutelle ?? ""}
                    placeholder={t("champs.tutellePlaceholder")}
                    onChange={(e) => majInfo("tutelle", e.target.value)}
                    disabled={!peutModifier || enCours}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="moa-delegue" className="text-xs font-semibold text-neutral-700">
                    {t("champs.delegue")}
                  </Label>
                  <Input
                    id="moa-delegue"
                    value={etat.infos.delegue ?? ""}
                    placeholder={t("champs.deleguePlaceholder")}
                    onChange={(e) => majInfo("delegue", e.target.value)}
                    disabled={!peutModifier || enCours}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="moa-agence" className="text-xs font-semibold text-neutral-700">
                    {t("champs.agence")}
                  </Label>
                  <Input
                    id="moa-agence"
                    value={etat.infos.agence ?? ""}
                    placeholder={t("champs.agencePlaceholder")}
                    onChange={(e) => majInfo("agence", e.target.value)}
                    disabled={!peutModifier || enCours}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="moa-operateur" className="text-xs font-semibold text-neutral-700">
                    {t("champs.operateur")}
                  </Label>
                  <Input
                    id="moa-operateur"
                    value={etat.infos.operateur ?? ""}
                    placeholder={t("champs.operateurPlaceholder")}
                    onChange={(e) => majInfo("operateur", e.target.value)}
                    disabled={!peutModifier || enCours}
                  />
                </div>

                <ChampSelect
                  id="moa-regime"
                  label={t("champs.regime")}
                  valeur={etat.infos.regime ?? ""}
                  placeholder={t("selectionner")}
                  disabled={!peutModifier || enCours}
                  options={CLES_REGIMES.map((cle) => ({
                    cle,
                    libelle: t(`options.regimes.${cle}`),
                  }))}
                  onChange={(val) => majInfo("regime", val)}
                />
              </>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="moa-desc" className="text-xs font-semibold text-neutral-700">
              {t("champs.description")}
            </Label>
            <Textarea
              id="moa-desc"
              rows={3}
              value={etat.description}
              onChange={(e) => majDescription(e.target.value)}
              disabled={!peutModifier || enCours}
            />
          </div>

          {estPublic && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="moa-interet" className="text-xs font-semibold text-neutral-700">
                {t("champs.interet")}
              </Label>
              <Textarea
                id="moa-interet"
                rows={2}
                value={etat.infos.interet ?? ""}
                placeholder={t("champs.interetPlaceholder")}
                onChange={(e) => majInfo("interet", e.target.value)}
                disabled={!peutModifier || enCours}
              />
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="moa-objectifs" className="text-xs font-semibold text-neutral-700">
              {t("champs.objectifs")}
            </Label>
            <Textarea
              id="moa-objectifs"
              rows={3}
              value={etat.objectifsTexte}
              placeholder={t("champs.objectifsPlaceholder")}
              onChange={(e) => {
                setModifie(true);
                setEtat((prev) => ({ ...prev, objectifsTexte: e.target.value }));
              }}
              disabled={!peutModifier || enCours}
            />
          </div>
        </div>
      )}

      {onglet === "s2" && (
        <div className="flex flex-col gap-4">
          {estPublic ? (
            <div className="grid grid-cols-2 gap-4 max-sm:grid-cols-1">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="moa-unite-cap" className="text-xs font-semibold text-neutral-700">
                  {t("champs.uniteCapacite")}
                </Label>
                <Input
                  id="moa-unite-cap"
                  value={etat.infos.unite_capacite ?? ""}
                  placeholder={t("champs.uniteCapacitePlaceholder")}
                  onChange={(e) => majInfo("unite_capacite", e.target.value)}
                  disabled={!peutModifier || enCours}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="moa-cap-projet" className="text-xs font-semibold text-neutral-700">
                  {t("champs.capaciteProjet")}
                </Label>
                <Input
                  id="moa-cap-projet"
                  value={etat.infos.capacite_projet ?? ""}
                  placeholder={t("champs.capaciteProjetPlaceholder")}
                  onChange={(e) => majInfo("capacite_projet", e.target.value)}
                  disabled={!peutModifier || enCours}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="moa-cap-terme" className="text-xs font-semibold text-neutral-700">
                  {t("champs.capaciteTerme")}
                </Label>
                <Input
                  id="moa-cap-terme"
                  value={etat.infos.capacite_terme ?? ""}
                  placeholder={t("champs.capaciteTermePlaceholder")}
                  onChange={(e) => majInfo("capacite_terme", e.target.value)}
                  disabled={!peutModifier || enCours}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="moa-lits" className="text-xs font-semibold text-neutral-700">
                  {t("champs.lits")}
                </Label>
                <Input
                  id="moa-lits"
                  value={etat.infos.lits ?? ""}
                  placeholder={t("champs.litsPlaceholder")}
                  onChange={(e) => majInfo("lits", e.target.value)}
                  disabled={!peutModifier || enCours}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="moa-sup-ha" className="text-xs font-semibold text-neutral-700">
                  {t("champs.superficieHa")}
                </Label>
                <Input
                  id="moa-sup-ha"
                  value={etat.infos.superficie_ha ?? ""}
                  placeholder={t("champs.superficieHaPlaceholder")}
                  onChange={(e) => majInfo("superficie_ha", e.target.value)}
                  disabled={!peutModifier || enCours}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="moa-surf-batie" className="text-xs font-semibold text-neutral-700">
                  {t("champs.surfaceBatie")}
                </Label>
                <Input
                  id="moa-surf-batie"
                  value={etat.infos.surface_batie ?? ""}
                  placeholder={t("champs.surfaceBatiePlaceholder")}
                  onChange={(e) => majInfo("surface_batie", e.target.value)}
                  disabled={!peutModifier || enCours}
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 max-sm:grid-cols-1">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="moa-surf-prive" className="text-xs font-semibold text-neutral-700">
                  {t("champs.surfaceBatie")}
                </Label>
                <Input
                  id="moa-surf-prive"
                  value={etat.infos.surface_batie ?? ""}
                  placeholder={t("champs.surfaceBatiePlaceholder")}
                  onChange={(e) => majInfo("surface_batie", e.target.value)}
                  disabled={!peutModifier || enCours}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="moa-terrain" className="text-xs font-semibold text-neutral-700">
                  {t("champs.terrainM2")}
                </Label>
                <Input
                  id="moa-terrain"
                  value={etat.infos.terrain_m2 ?? ""}
                  placeholder={t("champs.terrainM2Placeholder")}
                  onChange={(e) => majInfo("terrain_m2", e.target.value)}
                  disabled={!peutModifier || enCours}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="moa-niveaux" className="text-xs font-semibold text-neutral-700">
                  {t("champs.niveaux")}
                </Label>
                <Input
                  id="moa-niveaux"
                  value={etat.infos.niveaux ?? ""}
                  placeholder={t("champs.niveauxPlaceholder")}
                  onChange={(e) => majInfo("niveaux", e.target.value)}
                  disabled={!peutModifier || enCours}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="moa-usage" className="text-xs font-semibold text-neutral-700">
                  {t("champs.usage")}
                </Label>
                <Input
                  id="moa-usage"
                  value={etat.infos.usage ?? ""}
                  placeholder={t("champs.usagePlaceholder")}
                  onChange={(e) => majInfo("usage", e.target.value)}
                  disabled={!peutModifier || enCours}
                />
              </div>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="moa-perimetre" className="text-xs font-semibold text-neutral-700">
              {t("champs.perimetre")}
            </Label>
            <Textarea
              id="moa-perimetre"
              rows={2}
              value={etat.infos.perimetre ?? ""}
              placeholder={t("champs.perimetrePlaceholder")}
              onChange={(e) => majInfo("perimetre", e.target.value)}
              disabled={!peutModifier || enCours}
            />
          </div>

          {estPublic && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="moa-offre" className="text-xs font-semibold text-neutral-700">
                {t("champs.offreFormation")}
              </Label>
              <Textarea
                id="moa-offre"
                rows={2}
                value={etat.infos.offre_formation ?? ""}
                placeholder={t("champs.offreFormationPlaceholder")}
                onChange={(e) => majInfo("offre_formation", e.target.value)}
                disabled={!peutModifier || enCours}
              />
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="moa-impacts" className="text-xs font-semibold text-neutral-700">
              {t("champs.impacts")}
            </Label>
            <Textarea
              id="moa-impacts"
              rows={3}
              value={etat.impactsTexte}
              placeholder={t("champs.impactsPlaceholder")}
              onChange={(e) => {
                setModifie(true);
                setEtat((prev) => ({ ...prev, impactsTexte: e.target.value }));
              }}
              disabled={!peutModifier || enCours}
            />
          </div>
        </div>
      )}

      {onglet === "s4" && (
        <div className="flex flex-col gap-4">
          {estPublic ? (
            <div className="grid grid-cols-2 gap-4 max-sm:grid-cols-1">
              <ChampSelect
                id="moa-mode-fin"
                label={t("champs.modeFin")}
                valeur={etat.infos.mode_fin ?? ""}
                placeholder={t("selectionner")}
                disabled={!peutModifier || enCours}
                options={CLES_MODES_FIN.map((cle) => ({
                  cle,
                  libelle: t(`options.modesFin.${cle}`),
                }))}
                onChange={(val) => majInfo("mode_fin", val)}
              />

              <ChampSelect
                id="moa-statut-fin"
                label={t("champs.statutFin")}
                valeur={etat.infos.statut_fin ?? ""}
                placeholder={t("selectionner")}
                disabled={!peutModifier || enCours}
                options={CLES_STATUTS_FIN.map((cle) => ({
                  cle,
                  libelle: t(`options.statutsFin.${cle}`),
                }))}
                onChange={(val) => majInfo("statut_fin", val)}
              />

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="moa-imputation" className="text-xs font-semibold text-neutral-700">
                  {t("champs.etatImputation")}
                </Label>
                <Input
                  id="moa-imputation"
                  value={etat.infos.etat_imputation ?? ""}
                  placeholder={t("champs.etatImputationPlaceholder")}
                  onChange={(e) => majInfo("etat_imputation", e.target.value)}
                  disabled={!peutModifier || enCours}
                />
              </div>

              {voitMontants && (
                <>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="moa-eff" className="text-xs font-semibold text-neutral-700">
                      {t("champs.etatEffectif")}
                    </Label>
                    <Input
                      id="moa-eff"
                      value={etat.infos.etat_effectif ?? ""}
                      placeholder={t("champs.etatEffectifPlaceholder")}
                      inputMode="numeric"
                      className="tabular-nums"
                      onChange={(e) =>
                        majInfo("etat_effectif", formaterSaisieMontant(e.target.value))
                      }
                      disabled={!peutModifier || enCours}
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="moa-dec" className="text-xs font-semibold text-neutral-700">
                      {t("champs.etatDecaissement")}
                    </Label>
                    <Input
                      id="moa-dec"
                      value={etat.infos.etat_decaissement ?? ""}
                      placeholder={t("champs.etatDecaissementPlaceholder")}
                      inputMode="numeric"
                      className="tabular-nums"
                      onChange={(e) =>
                        majInfo("etat_decaissement", formaterSaisieMontant(e.target.value))
                      }
                      disabled={!peutModifier || enCours}
                    />
                  </div>
                </>
              )}

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="moa-proc" className="text-xs font-semibold text-neutral-700">
                  {t("champs.procedure")}
                </Label>
                <Input
                  id="moa-proc"
                  value={etat.infos.procedure ?? ""}
                  placeholder={t("champs.procedurePlaceholder")}
                  onChange={(e) => majInfo("procedure", e.target.value)}
                  disabled={!peutModifier || enCours}
                />
              </div>

              <div className="col-span-full flex flex-col gap-1.5">
                <Label htmlFor="moa-texte-app" className="text-xs font-semibold text-neutral-700">
                  {t("champs.texteApplicable")}
                </Label>
                <Input
                  id="moa-texte-app"
                  value={etat.infos.texte_applicable ?? ""}
                  placeholder={t("champs.texteApplicablePlaceholder")}
                  onChange={(e) => majInfo("texte_applicable", e.target.value)}
                  disabled={!peutModifier || enCours}
                />
              </div>

              <div className="col-span-full flex flex-col gap-1.5">
                <Label htmlFor="moa-hist-fin" className="text-xs font-semibold text-neutral-700">
                  {t("champs.historique")}
                </Label>
                <Textarea
                  id="moa-hist-fin"
                  rows={2}
                  value={etat.infos.historique ?? ""}
                  placeholder={t("champs.historiquePlaceholder")}
                  onChange={(e) => majInfo("historique", e.target.value)}
                  disabled={!peutModifier || enCours}
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 max-sm:grid-cols-1">
              <ChampSelect
                id="moa-source-fin"
                label={t("champs.sourceFin")}
                valeur={etat.infos.source_fin ?? ""}
                placeholder={t("selectionner")}
                disabled={!peutModifier || enCours}
                options={CLES_SOURCES_FIN.map((cle) => ({
                  cle,
                  libelle: t(`options.sourcesFin.${cle}`),
                }))}
                onChange={(val) => majInfo("source_fin", val)}
              />

              <ChampSelect
                id="moa-statut-fin-prive"
                label={t("champs.statutFin")}
                valeur={etat.infos.statut_fin ?? ""}
                placeholder={t("selectionner")}
                disabled={!peutModifier || enCours}
                options={CLES_STATUTS_FIN.map((cle) => ({
                  cle,
                  libelle: t(`options.statutsFin.${cle}`),
                }))}
                onChange={(val) => majInfo("statut_fin", val)}
              />

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="moa-etab" className="text-xs font-semibold text-neutral-700">
                  {t("champs.etablissement")}
                </Label>
                <Input
                  id="moa-etab"
                  value={etat.infos.etablissement ?? ""}
                  placeholder={t("champs.etablissementPlaceholder")}
                  onChange={(e) => majInfo("etablissement", e.target.value)}
                  disabled={!peutModifier || enCours}
                />
              </div>

              <ChampSelect
                id="moa-contract"
                label={t("champs.contractualisation")}
                valeur={etat.infos.contractualisation ?? ""}
                placeholder={t("selectionner")}
                disabled={!peutModifier || enCours}
                options={CLES_CONTRACTUALISATIONS.map((cle) => ({
                  cle,
                  libelle: t(`options.contractualisations.${cle}`),
                }))}
                onChange={(val) => majInfo("contractualisation", val)}
              />

              {voitMontants && (
                <>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="moa-eff-prive" className="text-xs font-semibold text-neutral-700">
                      {t("champs.etatEffectif")}
                    </Label>
                    <Input
                      id="moa-eff-prive"
                      value={etat.infos.etat_effectif ?? ""}
                      placeholder={t("champs.etatEffectifPlaceholder")}
                      inputMode="numeric"
                      className="tabular-nums"
                      onChange={(e) =>
                        majInfo("etat_effectif", formaterSaisieMontant(e.target.value))
                      }
                      disabled={!peutModifier || enCours}
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="moa-dec-prive" className="text-xs font-semibold text-neutral-700">
                      {t("champs.etatDecaissement")}
                    </Label>
                    <Input
                      id="moa-dec-prive"
                      value={etat.infos.etat_decaissement ?? ""}
                      placeholder={t("champs.etatDecaissementPlaceholder")}
                      inputMode="numeric"
                      className="tabular-nums"
                      onChange={(e) =>
                        majInfo("etat_decaissement", formaterSaisieMontant(e.target.value))
                      }
                      disabled={!peutModifier || enCours}
                    />
                  </div>
                </>
              )}
            </div>
          )}

          {/* Bailleurs / Conventions de financement */}
          <div className="flex flex-col gap-2 border-0 border-t border-solid border-neutral-200 pt-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-neutral-800">
                {t("tableaux.bailleurs.titre")}
              </span>
              {peutModifier && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() =>
                    majListe("bailleurs", [
                      ...etat.bailleurs,
                      {
                        cle: creerCle(),
                        donnee: {
                          org: "",
                          type: "",
                          signature: "",
                          limite: "",
                          effectif: "",
                          decaisse: "",
                        },
                      },
                    ])
                  }
                >
                  <Plus className="size-3.5" aria-hidden="true" />
                  {t("ajouterLigne")}
                </Button>
              )}
            </div>
            {etat.bailleurs.length === 0 ? (
              <p className="m-0 rounded-md border border-dashed border-neutral-200 py-4 text-center text-xs text-neutral-500">
                {t("aucuneLigne")}
              </p>
            ) : (
              <div className="overflow-x-auto rounded-md border border-solid border-neutral-200">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-0 border-b border-solid border-neutral-200 bg-neutral-50 text-left font-semibold text-neutral-700">
                      <th className="min-w-36 p-2">{t("tableaux.bailleurs.org")}</th>
                      <th className="min-w-28 p-2">{t("tableaux.bailleurs.type")}</th>
                      <th className="min-w-48 p-2">{t("tableaux.bailleurs.signature")}</th>
                      <th className="min-w-48 p-2">{t("tableaux.bailleurs.limite")}</th>
                      {voitMontants && (
                        <>
                          <th className="w-32 p-2">{t("tableaux.bailleurs.effectif")}</th>
                          <th className="w-32 p-2">{t("tableaux.bailleurs.decaisse")}</th>
                        </>
                      )}
                      {peutModifier && <th className="w-10 p-2" />}
                    </tr>
                  </thead>
                  <tbody>
                    {etat.bailleurs.map((ligne, idx) => {
                      const majLigne = (cleChamp: keyof BailleurProjet, val: string) => {
                        const copie = [...etat.bailleurs];
                        copie[idx] = {
                          ...ligne,
                          donnee: { ...ligne.donnee, [cleChamp]: val },
                        };
                        majListe("bailleurs", copie);
                      };
                      return (
                        <tr
                          key={ligne.cle}
                          className="border-0 border-b border-solid border-neutral-100 last:border-b-0"
                        >
                          <td className="p-1.5">
                            <Input
                              value={ligne.donnee.org}
                              onChange={(e) => majLigne("org", e.target.value)}
                              disabled={!peutModifier}
                              className="h-8 text-xs"
                            />
                          </td>
                          <td className="p-1.5">
                            <Input
                              value={ligne.donnee.type}
                              onChange={(e) => majLigne("type", e.target.value)}
                              disabled={!peutModifier}
                              className="h-8 text-xs"
                            />
                          </td>
                          <td className="p-1.5">
                            <SelecteurDate
                              valeur={ligne.donnee.signature}
                              onChange={(val) => majLigne("signature", val)}
                              placeholder={tCreation("champDateChoisir")}
                              disabled={!peutModifier}
                            />
                          </td>
                          <td className="p-1.5">
                            <SelecteurDate
                              valeur={ligne.donnee.limite}
                              onChange={(val) => majLigne("limite", val)}
                              placeholder={tCreation("champDateChoisir")}
                              disabled={!peutModifier}
                            />
                          </td>
                          {voitMontants && (
                            <>
                              <td className="p-1.5">
                                <Input
                                  value={ligne.donnee.effectif}
                                  inputMode="numeric"
                                  onChange={(e) =>
                                    majLigne("effectif", formaterSaisieMontant(e.target.value))
                                  }
                                  disabled={!peutModifier}
                                  className="h-8 text-xs tabular-nums"
                                />
                              </td>
                              <td className="p-1.5">
                                <Input
                                  value={ligne.donnee.decaisse}
                                  inputMode="numeric"
                                  onChange={(e) =>
                                    majLigne("decaisse", formaterSaisieMontant(e.target.value))
                                  }
                                  disabled={!peutModifier}
                                  className="h-8 text-xs tabular-nums"
                                />
                              </td>
                            </>
                          )}
                          {peutModifier && (
                            <td className="p-1.5 text-center">
                              <BoutonActionTableau
                                icone={<Trash2 />}
                                libelle={t("supprimerLigne")}
                                ton="erreur"
                                onClick={() =>
                                  majListe(
                                    "bailleurs",
                                    etat.bailleurs.filter((b) => b.cle !== ligne.cle),
                                  )
                                }
                              />
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {onglet === "s5" && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-4 max-sm:grid-cols-1">
            <ChampSelect
              id="moa-disponibilite"
              label={t("champs.disponibilite")}
              valeur={etat.infos.disponibilite ?? ""}
              placeholder={t("selectionner")}
              disabled={!peutModifier || enCours}
              options={CLES_DISPONIBILITES.map((cle) => ({
                cle,
                libelle: t(`options.disponibilites.${cle}`),
              }))}
              onChange={(val) => majInfo("disponibilite", val)}
            />

            <ChampSelect
              id="moa-delimitation"
              label={t("champs.delimitation")}
              valeur={etat.infos.delimitation ?? ""}
              placeholder={t("selectionner")}
              disabled={!peutModifier || enCours}
              options={CLES_DELIMITATIONS.map((cle) => ({
                cle,
                libelle: t(`options.delimitations.${cle}`),
              }))}
              onChange={(val) => majInfo("delimitation", val)}
            />

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="moa-titre-foncier" className="text-xs font-semibold text-neutral-700">
                {t("champs.titreFoncier")}
              </Label>
              <Input
                id="moa-titre-foncier"
                value={etat.infos.titre_foncier ?? ""}
                placeholder={t("champs.titreFoncierPlaceholder")}
                onChange={(e) => majInfo("titre_foncier", e.target.value)}
                disabled={!peutModifier || enCours}
              />
            </div>

            <ChampSelect
              id="moa-permis-statut"
              label={t("champs.permisStatut")}
              valeur={etat.infos.permis_statut ?? ""}
              placeholder={t("selectionner")}
              disabled={!peutModifier || enCours}
              options={CLES_PERMIS_STATUTS.map((cle) => ({
                cle,
                libelle: t(`options.permisStatuts.${cle}`),
              }))}
              onChange={(val) => majInfo("permis_statut", val)}
            />

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="moa-permis-num" className="text-xs font-semibold text-neutral-700">
                {t("champs.permisNum")}
              </Label>
              <Input
                id="moa-permis-num"
                value={etat.infos.permis_num ?? ""}
                placeholder={t("champs.permisNumPlaceholder")}
                onChange={(e) => majInfo("permis_num", e.target.value)}
                disabled={!peutModifier || enCours}
              />
            </div>

            {voitMontants && (
              <>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="moa-purge-total" className="text-xs font-semibold text-neutral-700">
                    {t("champs.purgeTotal")}
                  </Label>
                  <Input
                    id="moa-purge-total"
                    inputMode="numeric"
                    value={etat.infos.purge_total ?? ""}
                    placeholder={t("champs.purgeTotalPlaceholder")}
                    className="tabular-nums"
                    onChange={(e) => majInfo("purge_total", formaterSaisieMontant(e.target.value))}
                    disabled={!peutModifier || enCours}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="moa-purge-engage" className="text-xs font-semibold text-neutral-700">
                    {t("champs.purgeEngage")}
                  </Label>
                  <Input
                    id="moa-purge-engage"
                    inputMode="numeric"
                    value={etat.infos.purge_engage ?? ""}
                    placeholder={t("champs.purgeEngagePlaceholder")}
                    className="tabular-nums"
                    onChange={(e) => majInfo("purge_engage", formaterSaisieMontant(e.target.value))}
                    disabled={!peutModifier || enCours}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="moa-purge-paye" className="text-xs font-semibold text-neutral-700">
                    {t("champs.purgePaye")}
                  </Label>
                  <Input
                    id="moa-purge-paye"
                    inputMode="numeric"
                    value={etat.infos.purge_paye ?? ""}
                    placeholder={t("champs.purgePayePlaceholder")}
                    className="tabular-nums"
                    onChange={(e) => majInfo("purge_paye", formaterSaisieMontant(e.target.value))}
                    disabled={!peutModifier || enCours}
                  />
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {onglet === "s7" && (
        <div className="flex flex-col gap-5">
          {/* Difficultés & blocages */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-neutral-800">
                {t("tableaux.difficultes.titre")}
              </span>
              {peutModifier && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() =>
                    majListe("difficultes", [
                      ...etat.difficultes,
                      {
                        cle: creerCle(),
                        donnee: {
                          desc: "",
                          gravite: t("options.gravites.majeure"),
                          date: "",
                          statut: t("options.statutsDifficulte.ouvert"),
                        },
                      },
                    ])
                  }
                >
                  <Plus className="size-3.5" aria-hidden="true" />
                  {t("ajouterLigne")}
                </Button>
              )}
            </div>
            {etat.difficultes.length === 0 ? (
              <p className="m-0 rounded-md border border-dashed border-neutral-200 py-4 text-center text-xs text-neutral-500">
                {t("aucuneLigne")}
              </p>
            ) : (
              <div className="overflow-x-auto rounded-md border border-solid border-neutral-200">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-0 border-b border-solid border-neutral-200 bg-neutral-50 text-left font-semibold text-neutral-700">
                      <th className="min-w-48 p-2">{t("tableaux.difficultes.desc")}</th>
                      <th className="w-40 p-2">{t("tableaux.difficultes.gravite")}</th>
                      <th className="min-w-48 p-2">{t("tableaux.difficultes.date")}</th>
                      <th className="w-40 p-2">{t("tableaux.difficultes.statut")}</th>
                      {peutModifier && <th className="w-10 p-2" />}
                    </tr>
                  </thead>
                  <tbody>
                    {etat.difficultes.map((ligne, idx) => {
                      const majLigne = (cleChamp: keyof DifficulteProjet, val: string) => {
                        const copie = [...etat.difficultes];
                        copie[idx] = {
                          ...ligne,
                          donnee: { ...ligne.donnee, [cleChamp]: val },
                        };
                        majListe("difficultes", copie);
                      };
                      return (
                        <tr
                          key={ligne.cle}
                          className="border-0 border-b border-solid border-neutral-100 last:border-b-0"
                        >
                          <td className="p-1.5">
                            <Input
                              value={ligne.donnee.desc}
                              onChange={(e) => majLigne("desc", e.target.value)}
                              disabled={!peutModifier}
                              className="h-8 text-xs"
                            />
                          </td>
                          <td className="p-1.5">
                            <SelecteurCellule
                              valeur={ligne.donnee.gravite}
                              onChange={(val) => majLigne("gravite", val)}
                              disabled={!peutModifier}
                              ariaLabel={t("tableaux.difficultes.gravite")}
                              options={CLES_GRAVITES.map((cle) => ({
                                cle,
                                libelle: t(`options.gravites.${cle}`),
                              }))}
                            />
                          </td>
                          <td className="p-1.5">
                            <SelecteurDate
                              valeur={ligne.donnee.date}
                              onChange={(val) => majLigne("date", val)}
                              placeholder={tCreation("champDateChoisir")}
                              disabled={!peutModifier}
                            />
                          </td>
                          <td className="p-1.5">
                            <SelecteurCellule
                              valeur={ligne.donnee.statut}
                              onChange={(val) => majLigne("statut", val)}
                              disabled={!peutModifier}
                              ariaLabel={t("tableaux.difficultes.statut")}
                              options={CLES_STATUTS_DIFFICULTE.map((cle) => ({
                                cle,
                                libelle: t(`options.statutsDifficulte.${cle}`),
                              }))}
                            />
                          </td>
                          {peutModifier && (
                            <td className="p-1.5 text-center">
                              <BoutonActionTableau
                                icone={<Trash2 />}
                                libelle={t("supprimerLigne")}
                                ton="erreur"
                                onClick={() =>
                                  majListe(
                                    "difficultes",
                                    etat.difficultes.filter((d) => d.cle !== ligne.cle),
                                  )
                                }
                              />
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Recommandations & décisions attendues */}
          <div className="flex flex-col gap-2 border-0 border-t border-solid border-neutral-200 pt-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-neutral-800">
                {t("tableaux.recos.titre")}
              </span>
              {peutModifier && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() =>
                    majListe("recos", [
                      ...etat.recos,
                      {
                        cle: creerCle(),
                        donnee: { texte: "", dest: "", echeance: "", responsable_id: null },
                      },
                    ])
                  }
                >
                  <Plus className="size-3.5" aria-hidden="true" />
                  {t("ajouterLigne")}
                </Button>
              )}
            </div>
            {etat.recos.length === 0 ? (
              <p className="m-0 rounded-md border border-dashed border-neutral-200 py-4 text-center text-xs text-neutral-500">
                {t("aucuneLigne")}
              </p>
            ) : (
              <div className="overflow-x-auto rounded-md border border-solid border-neutral-200">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-0 border-b border-solid border-neutral-200 bg-neutral-50 text-left font-semibold text-neutral-700">
                      <th className="min-w-44 p-2">{t("tableaux.recos.texte")}</th>
                      <th className="w-56 p-2">{t("tableaux.recos.dest")}</th>
                      <th className="min-w-48 p-2">{t("tableaux.recos.echeance")}</th>
                      {peutModifier && <th className="w-10 p-2" />}
                    </tr>
                  </thead>
                  <tbody>
                    {etat.recos.map((ligne, idx) => (
                      <tr
                        key={ligne.cle}
                        className="border-0 border-b border-solid border-neutral-100 last:border-b-0"
                      >
                        <td className="p-1.5">
                          <Input
                            value={ligne.donnee.texte}
                            onChange={(e) => {
                              const copie = [...etat.recos];
                              copie[idx] = {
                                ...ligne,
                                donnee: { ...ligne.donnee, texte: e.target.value },
                              };
                              majListe("recos", copie);
                            }}
                            disabled={!peutModifier}
                            className="h-8 text-xs"
                          />
                        </td>
                        <td className="p-1.5">
                          <Combobox
                            largeur="pleine"
                            options={optionsMembresProjet}
                            valeur={ligne.donnee.dest}
                            onChange={(val) => {
                              const membre = affectationsActives.find(
                                (a) => a.utilisateur.nomComplet === val,
                              );
                              const copie = [...etat.recos];
                              copie[idx] = {
                                ...ligne,
                                donnee: {
                                  ...ligne.donnee,
                                  dest: val,
                                  responsable_id: membre?.utilisateur.id ?? null,
                                },
                              };
                              majListe("recos", copie);
                            }}
                            libelleSaisieLibre={(saisie) => t("utiliserValeurLibre", { saisie })}
                            placeholder={t("tableaux.recos.destPlaceholder")}
                            placeholderRecherche={t("rechercherMembreOuSaisir")}
                            aucunResultat={t("aucunMembreProjet")}
                            disabled={!peutModifier}
                            className="h-8 text-xs"
                          />
                        </td>
                        <td className="p-1.5">
                          <SelecteurDate
                            valeur={ligne.donnee.echeance}
                            onChange={(val) => {
                              const copie = [...etat.recos];
                              copie[idx] = {
                                ...ligne,
                                donnee: { ...ligne.donnee, echeance: val },
                              };
                              majListe("recos", copie);
                            }}
                            placeholder={tCreation("champDateChoisir")}
                            disabled={!peutModifier}
                          />
                        </td>
                        {peutModifier && (
                          <td className="p-1.5 text-center">
                            <BoutonActionTableau
                              icone={<Trash2 />}
                              libelle={t("supprimerLigne")}
                              ton="erreur"
                              onClick={() =>
                                majListe(
                                  "recos",
                                  etat.recos.filter((r) => r.cle !== ligne.cle),
                                )
                              }
                            />
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {onglet === "s8" && (
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-2 gap-4 max-sm:grid-cols-1">
            <div className="flex flex-col gap-1.5">
              <Label className="text-xs font-semibold text-neutral-700">
                {t("champs.dateSituation")}
              </Label>
              <SelecteurDate
                valeur={etat.infos.date_situation ?? ""}
                onChange={(val) => majInfo("date_situation", val)}
                placeholder={tCreation("champDateChoisir")}
                disabled={!peutModifier || enCours}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="moa-taux" className="text-xs font-semibold text-neutral-700">
                {t("champs.tauxSaisi")}
              </Label>
              <Input
                id="moa-taux"
                value={etat.infos.taux_saisi ?? ""}
                placeholder={String(projet.avancementReel)}
                onChange={(e) => majInfo("taux_saisi", e.target.value)}
                disabled={!peutModifier || enCours}
              />
              <span className="text-[11px] text-neutral-500">
                {t("champs.tauxSaisiAide", { valeur: projet.avancementReel })}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="moa-etat-narratif" className="text-xs font-semibold text-neutral-700">
              {t("champs.etatNarratif")}
            </Label>
            <Textarea
              id="moa-etat-narratif"
              rows={3}
              value={etat.infos.etat_narratif ?? ""}
              placeholder={t("champs.etatNarratifPlaceholder")}
              onChange={(e) => majInfo("etat_narratif", e.target.value)}
              disabled={!peutModifier || enCours}
            />
          </div>

          {estPublic && (
            <div className="grid grid-cols-3 gap-4 border-0 border-t border-solid border-neutral-200 pt-4 max-sm:grid-cols-1">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="moa-coord-nom" className="text-xs font-semibold text-neutral-700">
                  {t("champs.coordNom")}
                </Label>
                <Input
                  id="moa-coord-nom"
                  value={coordonnateur.nom}
                  placeholder={t("champs.coordNomPlaceholder")}
                  onChange={(e) =>
                    majInfo("coordonnateur", { ...coordonnateur, nom: e.target.value })
                  }
                  disabled={!peutModifier || enCours}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label className="text-xs font-semibold text-neutral-700">
                  {t("champs.coordTel")}
                </Label>
                <ChampTelephone
                  paysDefaut={pays}
                  international
                  valeur={coordonnateur.tel}
                  onChange={(val) => majInfo("coordonnateur", { ...coordonnateur, tel: val })}
                  disabled={!peutModifier || enCours}
                  className="h-10"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="moa-coord-email" className="text-xs font-semibold text-neutral-700">
                  {t("champs.coordEmail")}
                </Label>
                <Input
                  id="moa-coord-email"
                  value={coordonnateur.email}
                  placeholder={t("champs.coordEmailPlaceholder")}
                  onChange={(e) =>
                    majInfo("coordonnateur", { ...coordonnateur, email: e.target.value })
                  }
                  disabled={!peutModifier || enCours}
                />
              </div>
            </div>
          )}

          {/* Intervenants externes */}
          <div className="flex flex-col gap-2 border-0 border-t border-solid border-neutral-200 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-neutral-800">
                {t("tableaux.intervenants.titre")}
              </span>
              {peutModifier && (
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs"
                    disabled={syncEnCours}
                    onClick={() => void synchroniserIntervenants()}
                  >
                    {syncEnCours ? (
                      <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <RefreshCw className="size-3.5" aria-hidden="true" />
                    )}
                    {t("synchroniserIntervenants")}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() =>
                      majListe("intervenants", [
                        ...etat.intervenants,
                        {
                          cle: creerCle(),
                          donnee: {
                            role: "",
                            org: "",
                            lot: "",
                            perimetre: "",
                            tiers_id: null,
                            element_id: null,
                          },
                        },
                      ])
                    }
                  >
                    <Plus className="size-3.5" aria-hidden="true" />
                    {t("ajouterLigne")}
                  </Button>
                </div>
              )}
            </div>
            {etat.intervenants.length === 0 ? (
              <p className="m-0 rounded-md border border-dashed border-neutral-200 py-4 text-center text-xs text-neutral-500">
                {t("aucuneLigne")}
              </p>
            ) : (
              <div className="overflow-x-auto rounded-md border border-solid border-neutral-200">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-0 border-b border-solid border-neutral-200 bg-neutral-50 text-left font-semibold text-neutral-700">
                      <th className="min-w-36 p-2">{t("tableaux.intervenants.role")}</th>
                      <th className="min-w-48 p-2">{t("tableaux.intervenants.org")}</th>
                      <th className="min-w-48 p-2">{t("tableaux.intervenants.lot")}</th>
                      {peutModifier && <th className="w-10 p-2" />}
                    </tr>
                  </thead>
                  <tbody>
                    {etat.intervenants.map((ligne, idx) => (
                      <tr
                        key={ligne.cle}
                        className="border-0 border-b border-solid border-neutral-100 last:border-b-0"
                      >
                        <td className="p-1.5">
                          <Input
                            value={ligne.donnee.role}
                            onChange={(e) => {
                              const copie = [...etat.intervenants];
                              copie[idx] = {
                                ...ligne,
                                donnee: { ...ligne.donnee, role: e.target.value },
                              };
                              majListe("intervenants", copie);
                            }}
                            disabled={!peutModifier}
                            className="h-8 text-xs"
                          />
                        </td>
                        <td className="p-1.5">
                          <ComboboxTiers
                            paysDefaut={pays}
                            valeur={ligne.donnee.org}
                            onChange={(val) => {
                              const tiers = (requeteTousTiers.data ?? []).find(
                                (item) =>
                                  item.raisonSociale.trim().toLowerCase() === val.trim().toLowerCase(),
                              );
                              const copie = [...etat.intervenants];
                              copie[idx] = {
                                ...ligne,
                                donnee: {
                                  ...ligne.donnee,
                                  org: val,
                                  tiers_id: tiers?.id ?? null,
                                },
                              };
                              majListe("intervenants", copie);
                            }}
                            disabled={!peutModifier}
                            className="h-8 text-xs"
                          />
                        </td>
                        <td className="p-1.5">
                          <Combobox
                            largeur="pleine"
                            options={optionsPerimetre}
                            valeur={ligne.donnee.perimetre ?? ligne.donnee.lot}
                            onChange={(val) => {
                              const perim = perimetresArbre.find((p) => p.chemin === val);
                              const copie = [...etat.intervenants];
                              copie[idx] = {
                                ...ligne,
                                donnee: {
                                  ...ligne.donnee,
                                  lot: val,
                                  perimetre: val,
                                  element_id: perim?.id ?? null,
                                },
                              };
                              majListe("intervenants", copie);
                            }}
                            libelleSaisieLibre={(saisie) => t("utiliserValeurLibre", { saisie })}
                            placeholder={t("tableaux.intervenants.perimetrePlaceholder")}
                            placeholderRecherche={t("rechercherPerimetre")}
                            aucunResultat={t("aucunPerimetre")}
                            disabled={!peutModifier}
                            className="h-8 text-xs"
                          />
                        </td>
                        {peutModifier && (
                          <td className="p-1.5 text-center">
                            <BoutonActionTableau
                              icone={<Trash2 />}
                              libelle={t("supprimerLigne")}
                              ton="erreur"
                              onClick={() =>
                                majListe(
                                  "intervenants",
                                  etat.intervenants.filter((item) => item.cle !== ligne.cle),
                                )
                              }
                            />
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Prochaines étapes */}
          <div className="flex flex-col gap-2 border-0 border-t border-solid border-neutral-200 pt-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-neutral-800">
                {t("tableaux.etapes.titre")}
              </span>
              {peutModifier && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() =>
                    majListe("etapes", [
                      ...etat.etapes,
                      {
                        cle: creerCle(),
                        donnee: { etape: "", echeance: "", resp: "", responsable_id: null },
                      },
                    ])
                  }
                >
                  <Plus className="size-3.5" aria-hidden="true" />
                  {t("ajouterLigne")}
                </Button>
              )}
            </div>
            {etat.etapes.length === 0 ? (
              <p className="m-0 rounded-md border border-dashed border-neutral-200 py-4 text-center text-xs text-neutral-500">
                {t("aucuneLigne")}
              </p>
            ) : (
              <div className="overflow-x-auto rounded-md border border-solid border-neutral-200">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-0 border-b border-solid border-neutral-200 bg-neutral-50 text-left font-semibold text-neutral-700">
                      <th className="min-w-44 p-2">{t("tableaux.etapes.etape")}</th>
                      <th className="min-w-48 p-2">{t("tableaux.etapes.echeance")}</th>
                      <th className="w-56 p-2">{t("tableaux.etapes.resp")}</th>
                      {peutModifier && <th className="w-10 p-2" />}
                    </tr>
                  </thead>
                  <tbody>
                    {etat.etapes.map((ligne, idx) => (
                      <tr
                        key={ligne.cle}
                        className="border-0 border-b border-solid border-neutral-100 last:border-b-0"
                      >
                        <td className="p-1.5">
                          <Input
                            value={ligne.donnee.etape}
                            onChange={(e) => {
                              const copie = [...etat.etapes];
                              copie[idx] = {
                                ...ligne,
                                donnee: { ...ligne.donnee, etape: e.target.value },
                              };
                              majListe("etapes", copie);
                            }}
                            disabled={!peutModifier}
                            className="h-8 text-xs"
                          />
                        </td>
                        <td className="p-1.5">
                          <SelecteurDate
                            valeur={ligne.donnee.echeance}
                            onChange={(val) => {
                              const copie = [...etat.etapes];
                              copie[idx] = {
                                ...ligne,
                                donnee: { ...ligne.donnee, echeance: val },
                              };
                              majListe("etapes", copie);
                            }}
                            placeholder={tCreation("champDateChoisir")}
                            disabled={!peutModifier}
                          />
                        </td>
                        <td className="p-1.5">
                          <Combobox
                            largeur="pleine"
                            options={optionsMembresProjet}
                            valeur={ligne.donnee.resp}
                            onChange={(val) => {
                              const membre = affectationsActives.find(
                                (a) => a.utilisateur.nomComplet === val,
                              );
                              const copie = [...etat.etapes];
                              copie[idx] = {
                                ...ligne,
                                donnee: {
                                  ...ligne.donnee,
                                  resp: val,
                                  responsable_id: membre?.utilisateur.id ?? null,
                                },
                              };
                              majListe("etapes", copie);
                            }}
                            libelleSaisieLibre={(saisie) => t("utiliserValeurLibre", { saisie })}
                            placeholder={t("tableaux.etapes.respPlaceholder")}
                            placeholderRecherche={t("rechercherMembreOuSaisir")}
                            aucunResultat={t("aucunMembreProjet")}
                            disabled={!peutModifier}
                            className="h-8 text-xs"
                          />
                        </td>
                        {peutModifier && (
                          <td className="p-1.5 text-center">
                            <BoutonActionTableau
                              icone={<Trash2 />}
                              libelle={t("supprimerLigne")}
                              ton="erreur"
                              onClick={() =>
                                majListe(
                                  "etapes",
                                  etat.etapes.filter((item) => item.cle !== ligne.cle),
                                )
                              }
                            />
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Note du chef de projet */}
          <div className="flex flex-col gap-1.5 border-0 border-t border-solid border-neutral-200 pt-4">
            <Label htmlFor="moa-note-cp" className="text-xs font-semibold text-neutral-700">
              {t("champs.noteCp")}
            </Label>
            <Textarea
              id="moa-note-cp"
              rows={3}
              value={etat.infos.note_cp ?? ""}
              placeholder={t("champs.noteCpPlaceholder")}
              onChange={(e) => majInfo("note_cp", e.target.value)}
              disabled={!peutModifier || enCours}
            />
          </div>
        </div>
      )}

      {!peutModifier && (
        <div className="flex items-center gap-2 rounded-md border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs text-neutral-600">
          <CheckCircle2 className="size-4 shrink-0 text-neutral-500" aria-hidden="true" />
          <span>{t("legendePublic")}</span>
        </div>
      )}
    </TiroirFormulaire>
  );
}
