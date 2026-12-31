"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CalendarCheck,
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  CheckIcon,
  CircleAlert,
  Diamond,
  ExternalLink,
  Link2,
  ListFilter,
  LoaderCircle,
  Lock,
  Pause,
  Pencil,
  Plus,
  Power,
  RotateCcw,
  Ruler,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { toast } from "sonner";

import {
  Badge,
  BoutonActionTableau,
  DialogueConfirmation,
  EtatChargement,
  TiroirFormulaire,
} from "@/components/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { afficherRechercheListe } from "@/components/ui/champ-variantes";
import { Checkbox } from "@/components/ui/checkbox";
import { Combobox } from "@/components/ui/combobox";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SelecteurDate } from "@/components/ui/SelecteurDate";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  postesIdentiques,
  postesPourRegime,
  premierPosteInvalide,
  REGIMES_ROTATION_PROJET,
  type PosteTravailProjet,
} from "@/features/calendrier";
import { lireCalendrierProjet } from "@/features/calendrier/adaptateur";
import { cleCalendrierProjet } from "@/features/calendrier/cles";
import { EquipesDeLaCase } from "@/features/equipes/components/EquipesDeLaCase";
import { lireVerrouEtudes } from "@/features/etudes/adaptateur";
import { cleDossiersEtudes, cleVerrouEtudes } from "@/features/etudes/cles";
import type { VerrouEtudesProjet } from "@/features/etudes/types";
import { BoutonPermis, PERMISSIONS, useDroits } from "@/features/habilitations";
import {
  ajouterDependanceElement,
  lireDependancesElement,
  lirePlanningGantt,
  reprogrammerTacheGantt,
  successeursADecalerRequis,
  supprimerDependance,
  type SuccesseurADecaler,
} from "@/features/planning/adaptateur";
import { cleDependancesElement, clePlanningGantt } from "@/features/planning/cles";
import {
  candidatsPredecesseurs,
  collecterFeuilles,
  formaterEtiquetteDependance,
  TYPES_DEPENDANCE,
} from "@/features/planning/regles";
import type { TypeDependance } from "@/features/planning/types";
import { listerMotifsReport } from "@/features/projets/adaptateur";
import { CLE_LISTE_PROJETS, CLE_MOTIFS_REPORT, cleProjet } from "@/features/projets/cles";
import { ComboboxModeExecution } from "@/features/projets/components/ComboboxModeExecution";
import { REFERENTIEL_MODES_EXECUTION, useReferentiel } from "@/features/projets/referentiels";
import { projetModifiable } from "@/features/projets/regles";
import type { Projet } from "@/features/projets/types";
import { JUSTIFICATION_MIN } from "@/features/projets/validations";
import { ErreurApi } from "@/lib/api";
import {
  ABSENT,
  centimesEnFrancs,
  ecartDepuisRetard,
  formaterDate,
  formaterEcartAvancement,
  formaterMontant,
  formaterPourcentage,
  formaterQuantite,
  formaterSaisieMontant,
  saisieEnCentimes,
  tonEcartAvancement,
  UNITE_AVANCEMENT,
} from "@/lib/format";
import { cn } from "@/lib/utils";

import {
  cloturerCase,
  creerCase,
  desactiverCase,
  lireArbre,
  listerListes,
  mesurerCase,
  modifierCase,
  planifierCase,
  prolongationsRequises,
  reactiverCase,
  rouvrirCase,
  supprimerCase,
} from "../adaptateur";
import { cleArbre, cleCourbe, CLE_LISTES, cleDecoupage } from "../cles";
import {
  compterDescendants,
  compterDescendantsDesactives,
  deriveSurOrigine,
  estCaseVerrouilleeEtude,
  gestesPossibles,
  LONGUEUR_MIN_MOTIF,
  niveauCibleAjout,
  trouverCase,
  trouverListeDuNiveau,
} from "../regles";
import type {
  ArbreProjet,
  CaseArbre,
  ModeMesure,
  ModificationCase,
  NatureElement,
  NiveauProjet,
  Prolongation,
  UniteMesure,
} from "../types";
import { MODES_MESURE, NATURES_ELEMENT, UNITES_MESURE } from "../types";
import {
  premierMessage,
  schemaDates,
  schemaJustification,
  schemaLibelle,
  schemaMotif,
} from "../validations";
import { Montant, MONTANT_MASQUE, Periode, Physique, Statut } from "./CellulesCase";

const SANS_UNITE = "aucune";
const VALEUR_HERITER_MODE = "__HERITER__";

export type OngletTiroirElement = "general" | "planning" | "equipes";

export interface ParentCreationElement {
  id: string | null;
  libelle?: string;
  commence?: boolean;
  natureDefaut?: NatureElement;
}

export interface PropsTiroirElement {
  projet: Projet;
  /** Identifiant de l'élément affiché (`null` si mode création directe ou fermé). */
  elementId: string | null;
  /** Déclenche le mode création (racine ou sous un parent donné). */
  creationSousParent?: ParentCreationElement | null;
  /** Onglet affiché à l'ouverture (`general` par défaut, `planning` depuis le Gantt). */
  ongletInitial?: OngletTiroirElement;
  /** Place directement le focus sur le bloc de mesure rapide à l'ouverture. */
  focusMesure?: boolean;
  uniteAvancement?: string;
  onFermer: () => void;
}

function messageServeur(erreur: unknown, repli: string): string {
  if (erreur instanceof ErreurApi) {
    const champs = Object.values(erreur.erreursParChamp);
    if (erreur.code === "validation" && champs.length > 0) return champs.join(" ");
    return erreur.message || repli;
  }
  return repli;
}

function nombreOuNull(texte: string): number | null {
  if (texte.trim() === "") return null;
  const nombre = Number(texte.replace(",", "."));
  return Number.isFinite(nombre) ? nombre : null;
}

const REGIME_HERITER_VALEUR = "__HERITER__";

function ajouterHeuresPoste(hhmm: string, deltaHeures: number): string {
  const [h, m] = hhmm.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return "06:00";
  const total = (((h * 60 + m + deltaHeures * 60) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function normaliserCodePosteCase(code: string): string {
  const brut = code.trim().toUpperCase();
  return !brut || brut === "JOUR" ? "JOURNEE" : brut;
}

function listesPostesIdentiques(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((v, idx) => v === b[idx]);
}

function SelecteurPostesCase({
  projetId,
  regimeRotation,
  postesTravail,
  postesAutorises,
  regimeHerite,
  postesTravailHerites,
  effectifsHerites,
  heriteDe,
  disabled,
  raisonLectureSeule,
  onChangeRotation,
}: {
  projetId: string;
  regimeRotation: string;
  postesTravail: PosteTravailProjet[];
  postesAutorises: string[];
  regimeHerite?: string;
  postesTravailHerites?: PosteTravailProjet[];
  effectifsHerites?: string[];
  heriteDe?: string | null;
  disabled?: boolean;
  raisonLectureSeule?: string;
  onChangeRotation: (suivant: {
    regimeRotation: string;
    postesTravail: PosteTravailProjet[];
    postesAutorises: string[];
  }) => void;
}) {
  const t = useTranslations("decoupage.postes");
  const tCalProjet = useTranslations("calendrier.projet");
  const idBase = useId();
  const requeteCal = useQuery({
    queryKey: cleCalendrierProjet(projetId),
    queryFn: ({ signal }) => lireCalendrierProjet(projetId, signal),
  });

  const regimeBase = regimeHerite || requeteCal.data?.regimeRotation || "STANDARD";
  const postesBase = useMemo<PosteTravailProjet[]>(() => {
    if (postesTravailHerites && postesTravailHerites.length > 0) return postesTravailHerites;
    return requeteCal.data?.postesTravail ?? [];
  }, [postesTravailHerites, requeteCal.data]);

  const optionsRestriction = useMemo(() => {
    const base: { code: string; libelle: string }[] = [];
    const vus = new Set<string>();
    for (const p of postesBase) {
      const code = normaliserCodePosteCase(p.code);
      if (vus.has(code)) continue;
      vus.add(code);
      base.push({
        code,
        libelle: t("optionHoraire", { libelle: p.libelle, debut: p.debut, fin: p.fin }),
      });
    }
    if (!vus.has("JOURNEE")) {
      vus.add("JOURNEE");
      base.push({ code: "JOURNEE", libelle: t("journeeStandard") });
    }
    if (!base.some((o) => o.code.includes("NUIT"))) {
      vus.add("NUIT");
      base.push({ code: "NUIT", libelle: t("posteNuit") });
    }
    for (const code of postesAutorises) {
      if (!vus.has(code)) {
        vus.add(code);
        base.push({ code, libelle: code });
      }
    }
    return base;
  }, [postesAutorises, postesBase, t]);

  const libelleRegime = (code: string) =>
    (REGIMES_ROTATION_PROJET as readonly string[]).includes(code)
      ? tCalProjet(`regimes.${code}`)
      : code;

  const resumePostesBase = useMemo(
    () =>
      postesBase
        .map((p) => t("optionHoraire", { libelle: p.libelle, debut: p.debut, fin: p.fin }))
        .join(", "),
    [postesBase, t],
  );

  const libellesHerites = useMemo(() => {
    if (!heriteDe || !effectifsHerites?.length) return "";
    return effectifsHerites
      .map((code) => optionsRestriction.find((o) => o.code === code)?.libelle ?? code)
      .join(", ");
  }, [effectifsHerites, heriteDe, optionsRestriction]);

  const changerRegime = (valeurSelect: string) => {
    if (disabled) return;
    if (valeurSelect === REGIME_HERITER_VALEUR) {
      onChangeRotation({ regimeRotation: "", postesTravail: [], postesAutorises: [] });
      return;
    }
    const generes = postesPourRegime(valeurSelect, {
      jour: tCalProjet("postesModeles.jour"),
      matin: tCalProjet("postesModeles.matin"),
      apresMidi: tCalProjet("postesModeles.apresMidi"),
      nuit: tCalProjet("postesModeles.nuit"),
      continuJour: tCalProjet("postesModeles.continuJour"),
      continuNuit: tCalProjet("postesModeles.continuNuit"),
    });
    if (generes) {
      onChangeRotation({
        regimeRotation: valeurSelect,
        postesTravail: generes,
        postesAutorises: [],
      });
      return;
    }
    const basePerso =
      postesTravail.length > 0
        ? postesTravail
        : postesBase.length > 0
          ? postesBase.map((p) => ({ ...p }))
          : [
              {
                code: "POSTE_1",
                libelle: tCalProjet("nouveauPoste", { numero: 1 }),
                debut: "06:00",
                fin: "14:00",
                chevaucheMinuit: false,
              },
            ];
    onChangeRotation({
      regimeRotation: valeurSelect,
      postesTravail: basePerso,
      postesAutorises: [],
    });
  };

  const majPoste = (index: number, partiel: Partial<PosteTravailProjet>) => {
    if (disabled) return;
    const suivants = postesTravail.map((p, i) => {
      if (i !== index) return p;
      const copie = { ...p, ...partiel };
      copie.chevaucheMinuit = copie.fin < copie.debut;
      return copie;
    });
    onChangeRotation({ regimeRotation, postesTravail: suivants, postesAutorises: [] });
  };

  const ajouterPoste = () => {
    if (disabled) return;
    const codesExistants = new Set(postesTravail.map((p) => p.code.toUpperCase()));
    let numero = postesTravail.length + 1;
    while (codesExistants.has(`POSTE_${numero}`)) {
      numero += 1;
    }
    const dernier = postesTravail[postesTravail.length - 1];
    const debut = dernier?.fin ?? "14:00";
    const fin = ajouterHeuresPoste(debut, 8);
    const nouveau: PosteTravailProjet = {
      code: `POSTE_${numero}`,
      libelle: tCalProjet("nouveauPoste", { numero }),
      debut,
      fin,
      chevaucheMinuit: fin < debut,
    };
    onChangeRotation({
      regimeRotation: "PERSONNALISE",
      postesTravail: [...postesTravail, nouveau],
      postesAutorises: [],
    });
  };

  const supprimerPoste = (index: number) => {
    if (disabled || postesTravail.length <= 1) return;
    onChangeRotation({
      regimeRotation: "PERSONNALISE",
      postesTravail: postesTravail.filter((_, i) => i !== index),
      postesAutorises: [],
    });
  };

  const basculerRestriction = (code: string) => {
    if (disabled) return;
    const suivants = postesAutorises.includes(code)
      ? postesAutorises.filter((c) => c !== code)
      : [...postesAutorises, code];
    onChangeRotation({ regimeRotation: "", postesTravail: [], postesAutorises: suivants });
  };

  const aSurcharge = Boolean(regimeRotation) || postesAutorises.length > 0;

  return (
    <div className="flex flex-col gap-3 rounded-cadre border border-neutral-200 px-3 py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <span className="text-sm font-medium text-neutral-900">{t("libelle")}</span>
          <span className="text-xs text-neutral-500">
            {regimeRotation
              ? t("aideRegimePropre")
              : postesAutorises.length > 0
                ? t("aidePersonnalise")
                : regimeHerite
                  ? t("heriteParentDetail", {
                      regime: libelleRegime(regimeHerite),
                      postes: resumePostesBase,
                    })
                  : libellesHerites
                    ? t("heriteParent", { postes: libellesHerites })
                    : resumePostesBase
                      ? t("heriteChantierDetail", {
                          regime: libelleRegime(regimeBase),
                          postes: resumePostesBase,
                        })
                      : t("heriteChantier")}
          </span>
        </div>
        {aSurcharge && !disabled && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 text-xs"
            onClick={() =>
              onChangeRotation({ regimeRotation: "", postesTravail: [], postesAutorises: [] })
            }
          >
            {t("revenirHeritage")}
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <div className="flex min-w-56 flex-1 flex-col gap-1">
          <Label htmlFor={`${idBase}-regime`} className="text-xs text-neutral-600">
            {t("regimeLabel")}
          </Label>
          <Select
            value={regimeRotation || REGIME_HERITER_VALEUR}
            onValueChange={changerRegime}
            disabled={disabled}
          >
            <SelectTrigger id={`${idBase}-regime`} className="h-9 w-full text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={REGIME_HERITER_VALEUR}>{t("heriterOption")}</SelectItem>
              {REGIMES_ROTATION_PROJET.map((regime) => (
                <SelectItem key={regime} value={regime}>
                  {tCalProjet(`regimes.${regime}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {regimeRotation && !disabled && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={ajouterPoste}
            className="h-9"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            {tCalProjet("ajouterPoste")}
          </Button>
        )}
      </div>

      {regimeRotation && postesTravail.length > 0 && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {postesTravail.map((poste, index) => {
            const estNuit = poste.fin < poste.debut;
            return (
              <div
                key={`${poste.code}-${index}`}
                className="flex flex-col gap-2 rounded-md border border-neutral-200 bg-neutral-50/60 p-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <Input
                    aria-label={tCalProjet("libellePoste")}
                    value={poste.libelle}
                    disabled={disabled}
                    onChange={(e) => majPoste(index, { libelle: e.target.value })}
                    className="h-8 flex-1 bg-card text-xs font-medium"
                  />
                  <Badge variante={estNuit ? "information" : "succes"}>
                    {estNuit
                      ? tCalProjet("badgePosteNuitCourt")
                      : tCalProjet("badgePosteJourCourt")}
                  </Badge>
                  {!disabled && postesTravail.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={tCalProjet("supprimerPoste")}
                      onClick={() => supprimerPoste(index)}
                      className="shrink-0 text-erreur hover:bg-erreur/10 hover:text-erreur"
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </Button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex flex-col gap-1">
                    <Label
                      htmlFor={`${idBase}-poste-${index}-debut`}
                      className="text-xs text-neutral-600"
                    >
                      {tCalProjet("heureDebut")}
                    </Label>
                    <Input
                      id={`${idBase}-poste-${index}-debut`}
                      type="time"
                      value={poste.debut}
                      disabled={disabled}
                      onChange={(e) => majPoste(index, { debut: e.target.value })}
                      className="h-8 bg-card text-xs tabular-nums"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label
                      htmlFor={`${idBase}-poste-${index}-fin`}
                      className="text-xs text-neutral-600"
                    >
                      {tCalProjet("heureFin")}
                    </Label>
                    <Input
                      id={`${idBase}-poste-${index}-fin`}
                      type="time"
                      value={poste.fin}
                      disabled={disabled}
                      onChange={(e) => majPoste(index, { fin: e.target.value })}
                      className="h-8 bg-card text-xs tabular-nums"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!regimeRotation && (postesBase.length > 1 || postesAutorises.length > 0) && (
        <div className="flex flex-col gap-1.5 border-t border-neutral-100 pt-2">
          <span className="text-xs font-medium text-neutral-600">{t("restrictionTitre")}</span>
          <div className="flex flex-wrap gap-2">
            {optionsRestriction.map((opt) => {
              const coche = postesAutorises.includes(opt.code);
              return (
                <label
                  key={opt.code}
                  className={cn(
                    "flex cursor-pointer items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs transition-colors",
                    coche
                      ? "border-primary-400 bg-primary-50/70 font-medium text-primary-900"
                      : "border-neutral-200 bg-neutral-50/50 text-neutral-700 hover:bg-neutral-100",
                    disabled && "cursor-not-allowed opacity-60",
                  )}
                >
                  <Checkbox
                    checked={coche}
                    disabled={disabled}
                    onCheckedChange={() => basculerRestriction(opt.code)}
                  />
                  <span>{opt.libelle}</span>
                </label>
              );
            })}
          </div>
        </div>
      )}

      {disabled && raisonLectureSeule && (
        <p className="m-0 text-xs text-neutral-500">{raisonLectureSeule}</p>
      )}
    </div>
  );
}

/**
 * Tiroir latéral unifié d'un élément du projet (remplace `TiroirCase`, `FenetreGeste` et
 * `PanneauEditionTacheGantt`). Offre trois onglets internes (`Général & Mesure`,
 * `Planning & Dépendances`, `Équipes`) sur desktop et téléphone sans empiler de modales.
 */
export function TiroirElement({
  projet,
  elementId,
  creationSousParent = null,
  ongletInitial = "general",
  focusMesure = false,
  uniteAvancement = UNITE_AVANCEMENT,
  onFermer,
}: PropsTiroirElement) {
  const ouverte = elementId !== null || creationSousParent !== null;
  const [ajoutEnfantLocal, setAjoutEnfantLocal] = useState<ParentCreationElement | null>(null);

  const requeteArbre = useQuery({
    queryKey: cleArbre(projet.id),
    queryFn: ({ signal }) => lireArbre(projet.id, signal),
    enabled: ouverte && projet.decoupageCree,
  });

  if (!ouverte) return null;

  const parentCreation = creationSousParent ?? ajoutEnfantLocal;
  const arbre = requeteArbre.data ?? null;
  const cible = elementId && arbre ? trouverCase(arbre.cases, elementId) : null;

  function fermerTout() {
    setAjoutEnfantLocal(null);
    onFermer();
  }

  if (parentCreation) {
    return (
      <FormulaireCreationElement
        key={`creation-${parentCreation.id ?? "racine"}-${parentCreation.natureDefaut ?? "TRAVAUX"}`}
        projet={projet}
        arbre={arbre}
        parent={parentCreation}
        retourPossible={ajoutEnfantLocal !== null}
        onRetour={() => setAjoutEnfantLocal(null)}
        onFermer={fermerTout}
      />
    );
  }

  if (requeteArbre.isPending || !cible) {
    return (
      <TiroirFormulaire
        ouverte
        onFermer={fermerTout}
        taille="xl"
        titre={ABSENT}
        afficherValidation={false}
      >
        <EtatChargement />
      </TiroirFormulaire>
    );
  }

  return (
    <ContenuEditionElement
      key={`${cible.id}-${ongletInitial}`}
      projet={projet}
      arbre={arbre as ArbreProjet}
      cible={cible}
      ongletInitial={ongletInitial}
      focusMesure={focusMesure}
      uniteAvancement={uniteAvancement}
      onOuvrirCreationSous={(parent) => setAjoutEnfantLocal(parent)}
      onFermer={fermerTout}
    />
  );
}

/* ------------------------------------------------------------------ *
 * Mode création (racine ou sous-élément).
 * ------------------------------------------------------------------ */

function FormulaireCreationElement({
  projet,
  arbre,
  parent,
  retourPossible,
  onRetour,
  onFermer,
}: {
  projet: Projet;
  arbre: ArbreProjet | null;
  parent: ParentCreationElement;
  retourPossible: boolean;
  onRetour: () => void;
  onFermer: () => void;
}) {
  const t = useTranslations("decoupage");
  const tCalProjet = useTranslations("calendrier.projet");
  const client = useQueryClient();
  const { peutSurProjet } = useDroits();
  const peutPoidsNul = peutSurProjet(PERMISSIONS.POIDS_NUL_GERER, projet);
  const peutGererRotation = peutSurProjet(PERMISSIONS.GERER_ROTATION_TACHES, projet);

  const [libelle, setLibelle] = useState("");
  const [code, setCode] = useState("");
  const [nature, setNature] = useState<NatureElement>(parent.natureDefaut ?? "TRAVAUX");
  const [poidsNul, setPoidsNul] = useState(false);
  const [suivreAuJournal, setSuivreAuJournal] = useState(
    (parent.natureDefaut ?? "TRAVAUX") !== "ETUDE",
  );
  const [regimeRotation, setRegimeRotation] = useState("");
  const [postesTravail, setPostesTravail] = useState<PosteTravailProjet[]>([]);
  const [postesAutorises, setPostesAutorises] = useState<string[]>([]);
  const [motif, setMotif] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);

  const parentCase = parent.id && arbre ? trouverCase(arbre.cases, parent.id) : null;
  const parentEnEtude = parentCase?.nature === "ETUDE";
  const natureEffective: NatureElement = parentEnEtude ? "ETUDE" : nature;
  const motifRequis = parent.commence ?? parentCase?.commence ?? false;
  const niveauCible = arbre ? niveauCibleAjout(arbre.niveaux, parentCase) : null;
  const modifie =
    libelle.trim() !== "" ||
    code.trim() !== "" ||
    motif.trim() !== "" ||
    poidsNul ||
    Boolean(regimeRotation) ||
    postesAutorises.length > 0 ||
    (natureEffective !== "ETUDE" && !suivreAuJournal);

  const mutation = useMutation({
    mutationFn: () =>
      creerCase(projet.id, {
        parentId: parent.id,
        libelle: libelle.trim(),
        code: code.trim() || undefined,
        nature: natureEffective,
        poidsNul: peutPoidsNul ? poidsNul : undefined,
        suivreAuJournal: natureEffective === "ETUDE" ? false : suivreAuJournal,
        regimeRotation:
          peutGererRotation && natureEffective !== "ETUDE" && suivreAuJournal && regimeRotation
            ? regimeRotation
            : undefined,
        postesTravail:
          peutGererRotation &&
          natureEffective !== "ETUDE" &&
          suivreAuJournal &&
          regimeRotation &&
          postesTravail.length > 0
            ? postesTravail
            : undefined,
        postesAutorises:
          peutGererRotation &&
          natureEffective !== "ETUDE" &&
          suivreAuJournal &&
          !regimeRotation &&
          postesAutorises.length > 0
            ? postesAutorises
            : undefined,
        motif: motifRequis ? motif.trim() : undefined,
      }),
    onSuccess: async () => {
      toast.success(t("gestes.ajout.succes", { libelle: libelle.trim() }));
      await Promise.all([
        client.invalidateQueries({ queryKey: cleArbre(projet.id) }),
        client.invalidateQueries({ queryKey: cleDecoupage(projet.id) }),
        client.invalidateQueries({ queryKey: clePlanningGantt(projet.id) }),
        client.invalidateQueries({ queryKey: cleProjet(projet.id) }),
        client.invalidateQueries({ queryKey: cleCalendrierProjet(projet.id) }),
        client.invalidateQueries({ queryKey: cleDossiersEtudes(projet.id) }),
        client.invalidateQueries({ queryKey: cleVerrouEtudes(projet.id) }),
      ]);
      onFermer();
    },
    onError: (e) => setErreur(messageServeur(e, t("gestes.erreur"))),
  });

  function soumettre(evenement: React.FormEvent) {
    evenement.preventDefault();
    const refus =
      premierMessage(schemaLibelle.safeParse(libelle)) ??
      (motifRequis ? premierMessage(schemaMotif.safeParse(motif)) : null);
    if (refus) {
      setErreur(refus);
      return;
    }
    if (peutGererRotation && natureEffective !== "ETUDE" && suivreAuJournal && regimeRotation) {
      const invalide = premierPosteInvalide(postesTravail);
      if (invalide) {
        setErreur(
          invalide.raison === "libelle"
            ? tCalProjet("erreurPosteLibelle", { numero: invalide.index + 1 })
            : tCalProjet("erreurPosteHoraire", {
                poste: postesTravail[invalide.index].libelle.trim(),
              }),
        );
        return;
      }
    }
    setErreur(null);
    mutation.mutate();
  }

  return (
    <TiroirFormulaire
      ouverte
      onFermer={onFermer}
      taille="xl"
      modifie={modifie}
      titre={
        parent.libelle
          ? t("gestes.ajout.titreSous", { libelle: parent.libelle })
          : t("gestes.ajout.titreRacine")
      }
      description={t("gestes.ajout.description")}
      sousEnTete={
        retourPossible ? (
          <div className="border-b border-neutral-200 bg-neutral-50 px-6 py-2">
            <Button type="button" variant="ghost" size="sm" onClick={onRetour}>
              <ArrowLeft className="size-4" aria-hidden="true" />
              {t("tiroir.retourFiche")}
            </Button>
          </div>
        ) : undefined
      }
      onSubmit={soumettre}
      enCours={mutation.isPending}
      libelleAnnuler={t("gestes.annuler")}
      libelleValider={t("gestes.ajout.action")}
    >
      <Champ libelle={t("gestes.champs.libelle")}>
        <ChampIntituleCase valeur={libelle} onChange={setLibelle} niveau={niveauCible} autoFocus />
      </Champ>

      <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
        <Champ libelle={t("gestes.champs.code")} aide={t("gestes.champs.codeAide")}>
          <Input value={code} maxLength={30} onChange={(e) => setCode(e.target.value)} />
        </Champ>
        <Champ
          libelle={t("tiroir.nature")}
          aide={parentEnEtude ? t("tiroir.natureHeriteeParentEtude") : undefined}
        >
          <Select
            value={natureEffective}
            disabled={parentEnEtude}
            onValueChange={(v) => {
              const nouvelle = v as NatureElement;
              setNature(nouvelle);
              setSuivreAuJournal(nouvelle !== "ETUDE");
            }}
          >
            <SelectTrigger size="champ" largeur="pleine" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {NATURES_ELEMENT.map((option) => (
                <SelectItem key={option} value={option}>
                  {t(`nature.${option}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Champ>
      </div>

      {(peutPoidsNul || natureEffective !== "ETUDE") && (
        <div className="flex flex-col gap-2.5">
          {peutPoidsNul && (
            <div className="flex items-start justify-between gap-3 rounded-cadre border border-neutral-200 px-3 py-2.5">
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-medium text-neutral-900">
                  {t("poidsNul.libelle")}
                </span>
                <span className="text-xs text-neutral-500">{t("poidsNul.aide")}</span>
              </div>
              <Switch
                checked={poidsNul}
                onCheckedChange={setPoidsNul}
                aria-label={t("poidsNul.libelle")}
              />
            </div>
          )}
          {natureEffective !== "ETUDE" && (
            <div className="flex items-start justify-between gap-3 rounded-cadre border border-neutral-200 px-3 py-2.5">
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-medium text-neutral-900">
                  {t("journal.libelle")}
                </span>
                <span className="text-xs text-neutral-500">{t("journal.aide")}</span>
              </div>
              <Switch
                checked={suivreAuJournal}
                onCheckedChange={setSuivreAuJournal}
                aria-label={t("journal.libelle")}
              />
            </div>
          )}
          {peutGererRotation && natureEffective !== "ETUDE" && suivreAuJournal && (
            <SelecteurPostesCase
              projetId={projet.id}
              regimeRotation={regimeRotation}
              postesTravail={postesTravail}
              postesAutorises={postesAutorises}
              regimeHerite={parentCase?.regimeRotationEffectif || undefined}
              postesTravailHerites={parentCase?.postesTravailEffectifs}
              effectifsHerites={parentCase?.postesAutorisesEffectifs}
              heriteDe={parentCase?.postesAutorisesEffectifs.length ? parentCase.id : null}
              onChangeRotation={(suivant) => {
                setRegimeRotation(suivant.regimeRotation);
                setPostesTravail(suivant.postesTravail);
                setPostesAutorises(suivant.postesAutorises);
              }}
            />
          )}
        </div>
      )}

      {motifRequis && (
        <Champ libelle={t("gestes.champs.motif")} aide={t("gestes.ajout.motifAide")}>
          <Textarea value={motif} onChange={(e) => setMotif(e.target.value)} rows={3} />
        </Champ>
      )}

      {erreur && (
        <Alert variant="erreur">
          <CircleAlert className="size-4" aria-hidden="true" />
          <AlertDescription>{erreur}</AlertDescription>
        </Alert>
      )}
    </TiroirFormulaire>
  );
}

/* ------------------------------------------------------------------ *
 * Mode consultation & édition en 3 onglets.
 * ------------------------------------------------------------------ */

function ContenuEditionElement({
  projet,
  arbre,
  cible,
  ongletInitial,
  focusMesure,
  uniteAvancement,
  onOuvrirCreationSous,
  onFermer,
}: {
  projet: Projet;
  arbre: ArbreProjet;
  cible: CaseArbre;
  ongletInitial: OngletTiroirElement;
  focusMesure: boolean;
  uniteAvancement: string;
  onOuvrirCreationSous: (parent: ParentCreationElement) => void;
  onFermer: () => void;
}) {
  const t = useTranslations("decoupage");
  const tCalProjet = useTranslations("calendrier.projet");
  const [onglet, setOnglet] = useState<OngletTiroirElement>(ongletInitial);
  const [modifieLocal, setModifieLocal] = useState(false);

  const estJalon = cible.estFeuille && cible.modeMesure === "JALON";
  const ecartSigne = ecartDepuisRetard(cible.ecart);
  const tonEcart = tonEcartAvancement(ecartSigne);

  const requeteVerrou = useQuery({
    queryKey: cleVerrouEtudes(projet.id),
    queryFn: ({ signal }) => lireVerrouEtudes(projet.id, signal),
    enabled: projet.natureProjet === "PUBLIC" && cible.estFeuille && cible.nature === "TRAVAUX",
  });
  const verrouEtudes = requeteVerrou.data ?? null;
  const estVerrouilleeEtude = useMemo(
    () =>
      estCaseVerrouilleeEtude(
        cible,
        Boolean(verrouEtudes?.bloqueGlobal),
        new Set(verrouEtudes?.elementsBloquesIds ?? []),
      ),
    [cible, verrouEtudes],
  );

  return (
    <TiroirFormulaire
      ouverte
      onFermer={onFermer}
      taille="xl"
      modifie={modifieLocal}
      afficherValidation={false}
      libelleAnnuler={t("tiroir.fermer")}
      titre={
        <>
          {estJalon && <Diamond className="size-4 shrink-0 text-primary-600" aria-hidden="true" />}
          {cible.numero && (
            <span className="font-mono text-sm text-neutral-500">{cible.numero}</span>
          )}
          <span className="truncate">{cible.libelle}</span>
        </>
      }
      description={cible.niveau.libelle ?? undefined}
      sousEnTete={
        <div className="flex flex-col gap-3 border-b border-neutral-200 bg-neutral-50/70 px-6 py-3">
          {cible.acces === "COMPLET" && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Statut une={cible} variante="badge" verrouilleeEtude={estVerrouilleeEtude} />
              <Badge variante={cible.nature === "ETUDE" ? "information" : "neutre"}>
                {cible.nature === "ETUDE" ? t("nature.badgeEtude") : t("nature.badgeTravaux")}
              </Badge>
              {cible.poidsNul && <Badge variante="neutre">{t("poidsNul.badge")}</Badge>}
              {!cible.suivieAuJournalEffective && cible.nature !== "ETUDE" && (
                <Badge variante="information">{t("journal.badgeHors")}</Badge>
              )}
              {cible.regimeRotationEffectif && cible.nature !== "ETUDE" && (
                <Badge variante="information">
                  {t("postes.badgeRegime", {
                    regime: (REGIMES_ROTATION_PROJET as readonly string[]).includes(
                      cible.regimeRotationEffectif,
                    )
                      ? tCalProjet(`regimes.${cible.regimeRotationEffectif}`)
                      : cible.regimeRotationEffectif,
                  })}
                </Badge>
              )}
              {cible.code && <Badge variante="neutre">{cible.code}</Badge>}
              <span className="ml-auto flex flex-wrap items-center gap-3 tabular-nums">
                <span className="text-neutral-600">
                  {t("tiroir.physique")}{" "}
                  <strong className="font-semibold text-neutral-900">
                    {formaterPourcentage(cible.avancement, uniteAvancement)}
                  </strong>
                </span>
                <span className="text-neutral-600">
                  {t("tiroir.temporel")}{" "}
                  <strong className="font-semibold text-neutral-900">
                    {formaterPourcentage(cible.avancementTemporel, uniteAvancement)}
                  </strong>
                </span>
                <span
                  className={cn(
                    "font-semibold",
                    tonEcart === "erreur" && "text-erreur",
                    tonEcart === "succes" && "text-succes",
                    tonEcart === "neutre" && "text-neutral-700",
                  )}
                >
                  {formaterEcartAvancement(ecartSigne, { unite: uniteAvancement })}
                </span>
              </span>
            </div>
          )}

          <Tabs value={onglet} onValueChange={(v) => setOnglet(v as OngletTiroirElement)}>
            <TabsList aria-label={t("tiroir.ongletsAria")} className="w-full justify-start overflow-x-auto">
              <TabsTrigger value="general">{t("tiroir.ongletGeneral")}</TabsTrigger>
              <TabsTrigger value="planning">{t("tiroir.ongletPlanning")}</TabsTrigger>
              <TabsTrigger value="equipes">{t("tiroir.ongletEquipes")}</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      }
    >
      <Tabs value={onglet} onValueChange={(v) => setOnglet(v as OngletTiroirElement)}>
        <TabsContent value="general" className="mt-0 flex flex-col gap-5">
          <OngletGeneralEtMesure
            projet={projet}
            arbre={arbre}
            cible={cible}
            focusMesure={focusMesure}
            verrouEtudes={verrouEtudes}
            estVerrouilleeEtude={estVerrouilleeEtude}
            onSaleChange={setModifieLocal}
            onOuvrirCreationSous={onOuvrirCreationSous}
            onFermer={onFermer}
          />
        </TabsContent>

        <TabsContent value="planning" className="mt-0 flex flex-col gap-5">
          <OngletPlanningEtDependances
            projet={projet}
            cible={cible}
            onSaleChange={setModifieLocal}
          />
        </TabsContent>

        <TabsContent value="equipes" className="mt-0 flex flex-col gap-4">
          {cible.acces !== "COMPLET" ? (
            <Alert variant="information">
              <CircleAlert className="size-4" aria-hidden="true" />
              <AlertDescription>{t("tiroir.horsPerimetre")}</AlertDescription>
            </Alert>
          ) : (
            <Section titre={t("tiroir.equipes")}>
              <div className="col-span-full flex flex-col gap-2">
                <EquipesDeLaCase
                  projet={projet}
                  caseId={cible.id}
                  equipes={cible.equipes}
                  heriteesDe={cible.equipesHeriteesDe}
                />
              </div>
            </Section>
          )}
          {cible.acces === "COMPLET" && cible.tachesEnDepassement !== null && cible.tachesEnDepassement > 0 && (
            <Alert variant="avertissement">
              <TriangleAlert className="size-4" aria-hidden="true" />
              <AlertDescription>
                {t("tiroir.tachesEnDepassement")} : {cible.tachesEnDepassement}
              </AlertDescription>
            </Alert>
          )}
        </TabsContent>
      </Tabs>
    </TiroirFormulaire>
  );
}

/* ------------------------------------------------------------------ *
 * Onglet 1 : Propriétés, Mesure directe & Cycle de vie.
 * ------------------------------------------------------------------ */

function OngletGeneralEtMesure({
  projet,
  arbre,
  cible,
  focusMesure,
  verrouEtudes,
  estVerrouilleeEtude,
  onSaleChange,
  onOuvrirCreationSous,
  onFermer,
}: {
  projet: Projet;
  arbre: ArbreProjet;
  cible: CaseArbre;
  focusMesure: boolean;
  verrouEtudes: VerrouEtudesProjet | null;
  estVerrouilleeEtude: boolean;
  onSaleChange: (dirty: boolean) => void;
  onOuvrirCreationSous: (parent: ParentCreationElement) => void;
  onFermer: () => void;
}) {
  const t = useTranslations("decoupage");
  const tCalProjet = useTranslations("calendrier.projet");
  const client = useQueryClient();
  const { peutSurProjet, voitMontants } = useDroits();
  const { libelle: libelleMode } = useReferentiel(REFERENTIEL_MODES_EXECUTION);

  const peutDecouper = peutSurProjet(PERMISSIONS.DECOUPER, projet);
  const peutPoidsNul = peutSurProjet(PERMISSIONS.POIDS_NUL_GERER, projet);
  const peutGererRotation = peutSurProjet(PERMISSIONS.GERER_ROTATION_TACHES, projet);
  const peutMesurer = peutSurProjet(PERMISSIONS.MESURER, projet);
  const niveauCible = arbre.niveaux.find((niveau) => niveau.id === cible.niveau.id) ?? null;
  const gestes = gestesPossibles(cible);
  const parentCase = cible.parentId ? trouverCase(arbre.cases, cible.parentId) : null;
  const parentEnEtude = parentCase?.nature === "ETUDE";
  const nbDescendants = compterDescendants(cible);
  const nbDescendantsDesactives = compterDescendantsDesactives(cible);

  const refFormMesure = useRef<HTMLFormElement | null>(null);
  const refChampMesure = useRef<HTMLInputElement | null>(null);

  const dossiersBloquantsCase = useMemo(() => {
    if (!verrouEtudes) return [];
    if (verrouEtudes.bloqueGlobal) return verrouEtudes.dossiersBloquants;
    return verrouEtudes.dossiersBloquants.filter((d) =>
      d.elementsBloquesIds.includes(cible.id),
    );
  }, [cible.id, verrouEtudes]);
  const referencesBloquantes = dossiersBloquantsCase.map((d) => d.reference).join(", ");

  const lienEtudesVerrou =
    dossiersBloquantsCase.length === 1
      ? `/projets/${projet.id}/etudes-dqe?vue=etudes&dossier=${dossiersBloquantsCase[0].id}`
      : `/projets/${projet.id}/etudes-dqe?vue=etudes`;

  useEffect(() => {
    if (!focusMesure) return;
    const rafId = window.requestAnimationFrame(() => {
      refFormMesure.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      if (!estVerrouilleeEtude) {
        refChampMesure.current?.focus();
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [focusMesure, estVerrouilleeEtude]);

  async function invaliderTout() {
    await Promise.all([
      client.invalidateQueries({ queryKey: cleArbre(projet.id) }),
      client.invalidateQueries({ queryKey: cleDecoupage(projet.id) }),
      client.invalidateQueries({ queryKey: cleCourbe(projet.id, null) }),
      client.invalidateQueries({ queryKey: clePlanningGantt(projet.id) }),
      client.invalidateQueries({ queryKey: cleProjet(projet.id) }),
      client.invalidateQueries({ queryKey: cleCalendrierProjet(projet.id) }),
      client.invalidateQueries({ queryKey: CLE_LISTE_PROJETS }),
      client.invalidateQueries({ queryKey: cleDossiersEtudes(projet.id) }),
      client.invalidateQueries({ queryKey: cleVerrouEtudes(projet.id) }),
    ]);
  }

  /* ---- Formulaire mesure rapide (feuille active non clôturée) ---- */
  const modeMesureActif = cible.modeMesure ?? "QUANTITE";
  const [valeurMesure, setValeurMesure] = useState(
    modeMesureActif === "QUANTITE"
      ? String(cible.quantiteRealisee ?? "")
      : modeMesureActif === "POURCENTAGE"
        ? String(cible.pourcentageDeclare ?? "")
        : "",
  );
  const [jalonAtteint, setJalonAtteint] = useState(cible.cloture);
  const [commentaireMesure, setCommentaireMesure] = useState("");
  const [erreurMesure, setErreurMesure] = useState<string | null>(null);

  const mutationMesure = useMutation({
    mutationFn: () =>
      mesurerCase(cible.id, {
        quantiteRealisee: modeMesureActif === "QUANTITE" ? nombreOuNull(valeurMesure) : undefined,
        pourcentageDeclare:
          modeMesureActif === "POURCENTAGE" ? nombreOuNull(valeurMesure) : undefined,
        atteint: modeMesureActif === "JALON" ? jalonAtteint : undefined,
        commentaire: commentaireMesure.trim(),
      }),
    onSuccess: async () => {
      toast.success(t("gestes.mesure.succes", { libelle: cible.libelle }));
      setCommentaireMesure("");
      setErreurMesure(null);
      onSaleChange(false);
      await invaliderTout();
    },
    onError: (e) => setErreurMesure(messageServeur(e, t("gestes.erreur"))),
  });

  function soumettreMesure(evenement: React.FormEvent) {
    evenement.preventDefault();
    if (estVerrouilleeEtude) return;
    if (!commentaireMesure.trim()) {
      setErreurMesure(t("gestes.mesure.commentaireRequis"));
      return;
    }
    if (modeMesureActif !== "JALON" && nombreOuNull(valeurMesure) === null) {
      setErreurMesure(t("gestes.mesure.valeurRequise"));
      return;
    }
    setErreurMesure(null);
    mutationMesure.mutate();
  }

  /* ---- Formulaire propriétés & budget ---- */
  const [libelle, setLibelle] = useState(cible.libelle);
  const [code, setCode] = useState(cible.code);
  const [nature, setNature] = useState<NatureElement>(cible.nature);
  const [poidsNul, setPoidsNul] = useState<boolean>(cible.poidsNul);
  const [suivreAuJournal, setSuivreAuJournal] = useState<boolean>(cible.suivreAuJournal);
  const [regimeRotation, setRegimeRotation] = useState<string>(cible.regimeRotation);
  const [postesTravail, setPostesTravail] = useState<PosteTravailProjet[]>(cible.postesTravail);
  const [postesAutorises, setPostesAutorises] = useState<string[]>(cible.postesAutorises);
  const [modeMesure, setModeMesure] = useState<ModeMesure>(cible.modeMesure ?? "QUANTITE");
  const [unite, setUnite] = useState<UniteMesure | null>(cible.unite);
  const [quantite, setQuantite] = useState(
    cible.quantitePrevue === null ? "" : String(cible.quantitePrevue),
  );
  const montantInitial = cible.estFeuille ? cible.montant : cible.enveloppe;
  const [montant, setMontant] = useState(
    montantInitial === null ? "" : formaterSaisieMontant(String(centimesEnFrancs(montantInitial))),
  );
  const [modeExecution, setModeExecution] = useState(cible.modeExecution);
  const [motifModif, setMotifModif] = useState("");
  const [erreurModif, setErreurModif] = useState<string | null>(null);
  const [payloadCascadeEnAttente, setPayloadCascadeEnAttente] = useState<ModificationCase | null>(
    null,
  );
  const modeFige = cible.estFeuille && cible.commence;
  const changementNatureCascade = !cible.estFeuille && nbDescendants > 0 && nature !== cible.nature;

  const changements = useMemo<ModificationCase>(() => {
    const resultat: ModificationCase = {};
    if (libelle.trim() !== cible.libelle) resultat.libelle = libelle.trim();
    if (code.trim() !== cible.code) resultat.code = code.trim();
    if (nature !== cible.nature) resultat.nature = nature;
    if (peutPoidsNul && poidsNul !== cible.poidsNul) resultat.poidsNul = poidsNul;
    if (peutDecouper && suivreAuJournal !== cible.suivreAuJournal) {
      resultat.suivreAuJournal = suivreAuJournal;
    }
    if (peutGererRotation) {
      if (regimeRotation !== cible.regimeRotation) {
        resultat.regimeRotation = regimeRotation;
        if (regimeRotation) {
          resultat.postesTravail = postesTravail;
        }
      } else if (regimeRotation && !postesIdentiques(postesTravail, cible.postesTravail)) {
        resultat.regimeRotation = regimeRotation;
        resultat.postesTravail = postesTravail;
      }
      if (!listesPostesIdentiques(postesAutorises, cible.postesAutorises)) {
        resultat.postesAutorises = postesAutorises;
      }
    }
    if (modeExecution !== cible.modeExecution) resultat.modeExecution = modeExecution || null;
    if (cible.estFeuille) {
      if (modeMesure !== cible.modeMesure) resultat.modeMesure = modeMesure;
      if (unite !== cible.unite) resultat.unite = unite;
      const nouvelleQuantite = nombreOuNull(quantite);
      if (nouvelleQuantite !== cible.quantitePrevue) resultat.quantitePrevue = nouvelleQuantite;
    }
    if (voitMontants) {
      const centimes = saisieEnCentimes(montant);
      if (centimes !== montantInitial) {
        if (cible.estFeuille) resultat.montant = centimes;
        else resultat.enveloppe = centimes;
      }
    }
    return resultat;
  }, [
    cible,
    code,
    libelle,
    modeExecution,
    modeMesure,
    montant,
    montantInitial,
    nature,
    peutDecouper,
    peutGererRotation,
    peutPoidsNul,
    poidsNul,
    postesAutorises,
    postesTravail,
    quantite,
    regimeRotation,
    suivreAuJournal,
    unite,
    voitMontants,
  ]);

  const modifieProprietes = Object.keys(changements).length > 0;
  const motifModifRequis =
    cible.estFeuille &&
    cible.commence &&
    ("quantitePrevue" in changements || "montant" in changements);

  const mutationModif = useMutation({
    mutationFn: (payload: ModificationCase) => modifierCase(cible.id, payload),
    onSuccess: async () => {
      toast.success(t("gestes.modification.succes", { libelle: libelle.trim() || cible.libelle }));
      setMotifModif("");
      setErreurModif(null);
      setPayloadCascadeEnAttente(null);
      onSaleChange(false);
      await invaliderTout();
    },
    onError: (e) => {
      setPayloadCascadeEnAttente(null);
      setErreurModif(messageServeur(e, t("gestes.erreur")));
    },
  });

  function soumettreProprietes(evenement: React.FormEvent) {
    evenement.preventDefault();
    if (!modifieProprietes) {
      setErreurModif(t("tiroir.aucunChangement"));
      return;
    }
    const refus =
      ("libelle" in changements ? premierMessage(schemaLibelle.safeParse(libelle)) : null) ??
      (motifModifRequis ? premierMessage(schemaMotif.safeParse(motifModif)) : null);
    if (refus) {
      setErreurModif(refus);
      return;
    }
    if ("postesTravail" in changements && regimeRotation) {
      const invalide = premierPosteInvalide(postesTravail);
      if (invalide) {
        setErreurModif(
          invalide.raison === "libelle"
            ? tCalProjet("erreurPosteLibelle", { numero: invalide.index + 1 })
            : tCalProjet("erreurPosteHoraire", {
                poste: postesTravail[invalide.index].libelle.trim(),
              }),
        );
        return;
      }
    }
    setErreurModif(null);
    const payload: ModificationCase = {
      ...changements,
      motif: motifModifRequis ? motifModif.trim() : undefined,
    };
    if (changementNatureCascade) {
      setPayloadCascadeEnAttente(payload);
      return;
    }
    mutationModif.mutate(payload);
  }

  /* ---- Actions de cycle de vie (Clôturer, Rouvrir, Désactiver, Réactiver, Supprimer) ---- */
  const [actionOuverte, setActionOuverte] = useState<
    "cloturer" | "rouvrir" | "desactiver" | "reactiver" | null
  >(null);
  const [motifCycleVie, setMotifCycleVie] = useState("");
  const [inclureDescendants, setInclureDescendants] = useState(false);
  const [erreurCycleVie, setErreurCycleVie] = useState<string | null>(null);
  const [confirmSuppressionOuverte, setConfirmSuppressionOuverte] = useState(false);
  const [erreurSuppression, setErreurSuppression] = useState<string | null>(null);
  const [raisonsRefusSuppression, setRaisonsRefusSuppression] = useState<string[]>([]);

  const mutationCloture = useMutation({
    mutationFn: () => cloturerCase(cible.id),
    onSuccess: async () => {
      toast.success(t("gestes.cloturer.succes", { libelle: cible.libelle }));
      setActionOuverte(null);
      await invaliderTout();
    },
    onError: (e) => setErreurCycleVie(messageServeur(e, t("gestes.erreur"))),
  });

  const mutationReouverture = useMutation({
    mutationFn: () => rouvrirCase(cible.id, motifCycleVie.trim()),
    onSuccess: async () => {
      toast.success(t("gestes.rouvrir.succes", { libelle: cible.libelle }));
      setActionOuverte(null);
      setMotifCycleVie("");
      await invaliderTout();
    },
    onError: (e) => setErreurCycleVie(messageServeur(e, t("gestes.erreur"))),
  });

  const mutationDesactivation = useMutation({
    mutationFn: () => desactiverCase(cible.id, motifCycleVie.trim()),
    onSuccess: async () => {
      toast.success(t("gestes.desactiver.succes", { libelle: cible.libelle }));
      setActionOuverte(null);
      setMotifCycleVie("");
      await invaliderTout();
    },
    onError: (e) => setErreurCycleVie(messageServeur(e, t("gestes.erreur"))),
  });

  const mutationReactivation = useMutation({
    mutationFn: () => reactiverCase(cible.id, inclureDescendants),
    onSuccess: async () => {
      toast.success(t("gestes.reactiver.succes", { libelle: cible.libelle }));
      setActionOuverte(null);
      await invaliderTout();
    },
    onError: (e) => setErreurCycleVie(messageServeur(e, t("gestes.erreur"))),
  });

  const mutationSuppression = useMutation({
    mutationFn: () => supprimerCase(cible.id),
    onSuccess: async () => {
      toast.success(t("gestes.supprimer.succes", { libelle: cible.libelle }));
      setConfirmSuppressionOuverte(false);
      await invaliderTout();
      onFermer();
    },
    onError: (e) => {
      setErreurSuppression(messageServeur(e, t("gestes.erreur")));
      if (e instanceof ErreurApi && Array.isArray(e.details.messages)) {
        setRaisonsRefusSuppression(
          e.details.messages.map((m) => String(m).trim()).filter((m) => m !== "" && m !== e.message),
        );
      } else {
        setRaisonsRefusSuppression([]);
      }
    },
  });

  if (cible.acces !== "COMPLET") {
    return (
      <Alert variant="information">
        <CircleAlert className="size-4" aria-hidden="true" />
        <AlertDescription>{t("tiroir.horsPerimetre")}</AlertDescription>
      </Alert>
    );
  }

  return (
    <>
      {!cible.estActif && (
        <Alert variant="information">
          <CircleAlert className="size-4" aria-hidden="true" />
          <AlertDescription>
            {t("tiroir.caseDesactiveeInfo")}
            {cible.motif ? ` ${t("tiroir.motifDesactivation", { motif: cible.motif })}` : ""}
          </AlertDescription>
        </Alert>
      )}
      {cible.estActif && cible.aCompleter && (
        <Alert variant="avertissement">
          <TriangleAlert className="size-4" aria-hidden="true" />
          <AlertDescription>{t("tiroir.aCompleter")}</AlertDescription>
        </Alert>
      )}
      {cible.estActif && cible.depasseEnveloppe && (
        <Alert variant="avertissement">
          <TriangleAlert className="size-4" aria-hidden="true" />
          <AlertDescription>{t("tiroir.depasseEnveloppe")}</AlertDescription>
        </Alert>
      )}

      {/* Synthèse mesure & montant */}
      <Section titre={t("tiroir.avancement")}>
        <Ligne libelle={t("tiroir.physique")}>
          <Physique une={cible} />
        </Ligne>
        {cible.estFeuille && (
          <>
            <Ligne libelle={t("tiroir.modeMesure")}>
              {cible.modeMesure ? t(`modesMesure.${cible.modeMesure}`) : ABSENT}
            </Ligne>
            {cible.modeMesure === "QUANTITE" && (
              <Ligne libelle={t("tiroir.quantites")}>
                {t("tiroir.quantitesValeur", {
                  realise: formaterQuantite(cible.quantiteRealisee),
                  prevu: formaterQuantite(cible.quantitePrevue),
                  unite: cible.unite ? t(`unites.${cible.unite}`) : "",
                })}
              </Ligne>
            )}
            {cible.modeMesure === "POURCENTAGE" && (
              <Ligne libelle={t("tiroir.pourcentageDeclare")}>
                {cible.pourcentageDeclare === null ? ABSENT : `${cible.pourcentageDeclare} %`}
              </Ligne>
            )}
          </>
        )}
        <Ligne libelle={t("tiroir.montant")}>
          <Montant une={cible} voitMontants={voitMontants} />
        </Ligne>
        {!cible.estFeuille && (
          <Ligne libelle={t("tiroir.enveloppe")}>
            {voitMontants ? formaterMontant(cible.enveloppe) : MONTANT_MASQUE}
          </Ligne>
        )}
        <Ligne libelle={t("tiroir.modeExecution")}>
          {cible.modeExecutionEffectif ? (
            <>
              {libelleMode(cible.modeExecutionEffectif)}
              {!cible.modeExecution && (
                <span className="ml-1.5 text-xs text-neutral-500">{t("tiroir.modeHerite")}</span>
              )}
            </>
          ) : (
            ABSENT
          )}
        </Ligne>
      </Section>

      {/* Sur une tâche d'étude active non clôturée : pas de saisie manuelle (passage direct à 100 % au visa) */}
      {cible.estActif && cible.estFeuille && !cible.cloture && cible.nature === "ETUDE" && (
        <>
          <Separator />
          <div className="flex items-start gap-2.5 rounded-cadre border border-information/25 bg-information-fond px-3.5 py-2.5 text-sm text-information">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{t("tiroir.avancementAutoEtude")}</span>
          </div>
        </>
      )}

      {/* Mesure directe sur une tâche feuille active de travaux */}
      {cible.estActif &&
        cible.estFeuille &&
        !cible.cloture &&
        cible.nature !== "ETUDE" &&
        peutMesurer && (
        <>
          <Separator />
          <form
            ref={refFormMesure}
            noValidate
            onSubmit={soumettreMesure}
            className="flex flex-col gap-3 rounded-cadre border border-solid border-neutral-200 bg-neutral-50 p-3.5"
          >
            <div className="flex items-center gap-2">
              {estVerrouilleeEtude ? (
                <Lock className="size-4 text-avertissement" aria-hidden="true" />
              ) : (
                <Ruler className="size-4 text-primary-600" aria-hidden="true" />
              )}
              <h3 className="m-0 text-sm font-semibold text-neutral-900">
                {t("tiroir.sectionMesureRapide")}
              </h3>
            </div>
            {estVerrouilleeEtude && (
              <Alert variant="avertissement">
                <Lock className="size-4" aria-hidden="true" />
                <AlertDescription className="flex flex-col gap-2">
                  <span>
                    {t("tiroir.verrouEtudeMesure", {
                      references: referencesBloquantes || t("tiroir.verrouEtudeDossiers"),
                    })}
                  </span>
                  <Link
                    href={lienEtudesVerrou}
                    className="inline-flex w-fit items-center gap-1 font-medium text-primary-700 underline underline-offset-2 hover:text-primary-800"
                  >
                    <ExternalLink className="size-3.5" aria-hidden="true" />
                    {t("tiroir.voirEtudesVisas")}
                  </Link>
                </AlertDescription>
              </Alert>
            )}
            {!cible.suivieAuJournalEffective && (
              <Alert variant="information">
                <CircleAlert className="size-4" aria-hidden="true" />
                <AlertDescription>{t("journal.alerteMesureHorsJournal")}</AlertDescription>
              </Alert>
            )}
            {modeMesureActif === "QUANTITE" && (
              <Champ
                libelle={t("gestes.mesure.quantiteRealisee", {
                  unite: cible.unite ? t(`unites.${cible.unite}`) : "",
                })}
                aide={
                  cible.quantitePrevue !== null
                    ? t("gestes.mesure.surPrevu", { prevu: cible.quantitePrevue })
                    : undefined
                }
              >
                <Input
                  ref={refChampMesure}
                  type="number"
                  min={0}
                  step="any"
                  inputMode="decimal"
                  disabled={estVerrouilleeEtude}
                  value={valeurMesure}
                  onChange={(e) => {
                    setValeurMesure(e.target.value);
                    onSaleChange(true);
                  }}
                />
              </Champ>
            )}
            {modeMesureActif === "POURCENTAGE" && (
              <Champ libelle={t("gestes.mesure.pourcentage")}>
                <Input
                  ref={refChampMesure}
                  type="number"
                  min={0}
                  max={100}
                  step="any"
                  inputMode="decimal"
                  disabled={estVerrouilleeEtude}
                  value={valeurMesure}
                  onChange={(e) => {
                    setValeurMesure(e.target.value);
                    onSaleChange(true);
                  }}
                />
              </Champ>
            )}
            {modeMesureActif === "JALON" && (
              <label className="flex cursor-pointer items-center gap-2 text-sm text-neutral-700">
                <Checkbox
                  checked={jalonAtteint}
                  disabled={estVerrouilleeEtude}
                  onCheckedChange={(v) => {
                    setJalonAtteint(v === true);
                    onSaleChange(true);
                  }}
                />
                {t("gestes.mesure.jalonAtteint")}
              </label>
            )}
            <Champ libelle={t("gestes.champs.commentaire")}>
              <Textarea
                rows={2}
                disabled={estVerrouilleeEtude}
                value={commentaireMesure}
                onChange={(e) => {
                  setCommentaireMesure(e.target.value);
                  onSaleChange(true);
                }}
              />
            </Champ>
            {erreurMesure && (
              <Alert variant="erreur">
                <CircleAlert className="size-4" aria-hidden="true" />
                <AlertDescription>{erreurMesure}</AlertDescription>
              </Alert>
            )}
            <div className="flex justify-end">
              <Button
                type="submit"
                size="sm"
                disabled={estVerrouilleeEtude || mutationMesure.isPending}
              >
                {mutationMesure.isPending && (
                  <LoaderCircle className="animate-spin" aria-hidden="true" />
                )}
                {t("gestes.enregistrer")}
              </Button>
            </div>
          </form>
        </>
      )}

      {/* Modification des propriétés de la case active */}
      {cible.estActif && (
        <>
          <Separator />
          <form noValidate onSubmit={soumettreProprietes} className="flex flex-col gap-3.5">
            <div className="flex items-center gap-2">
              <Pencil className="size-4 text-primary-600" aria-hidden="true" />
              <h3 className="m-0 text-sm font-semibold text-neutral-900">
                {t("tiroir.sectionProprietes")}
              </h3>
            </div>

            {!peutDecouper && !peutPoidsNul && !peutGererRotation && (
              <Alert variant="information">
                <CircleAlert className="size-4" aria-hidden="true" />
                <AlertDescription>{t("tiroir.lectureSeule")}</AlertDescription>
              </Alert>
            )}

            <Champ libelle={t("gestes.champs.libelle")}>
              <ChampIntituleCase
                valeur={libelle}
                onChange={(v) => {
                  setLibelle(v);
                  onSaleChange(true);
                }}
                niveau={niveauCible}
                disabled={!peutDecouper}
              />
            </Champ>

            <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
              <Champ libelle={t("gestes.champs.code")} aide={t("gestes.champs.codeAide")}>
                <Input
                  value={code}
                  maxLength={30}
                  disabled={!peutDecouper}
                  onChange={(e) => {
                    setCode(e.target.value);
                    onSaleChange(true);
                  }}
                />
              </Champ>
              <Champ
                libelle={t("tiroir.nature")}
                aide={
                  parentEnEtude && cible.nature === "ETUDE"
                    ? t("tiroir.natureVerrouilleeParParentEtude")
                    : undefined
                }
              >
                <Select
                  value={nature}
                  disabled={!peutDecouper || (parentEnEtude && cible.nature === "ETUDE")}
                  onValueChange={(v) => {
                    const nouvelle = v as NatureElement;
                    setNature(nouvelle);
                    setSuivreAuJournal(nouvelle !== "ETUDE");
                    onSaleChange(true);
                  }}
                >
                  <SelectTrigger size="champ" largeur="pleine" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {NATURES_ELEMENT.map((option) => (
                      <SelectItem key={option} value={option}>
                        {t(`nature.${option}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Champ>
            </div>

            {changementNatureCascade && (
              <Alert variant="avertissement">
                <TriangleAlert className="size-4" aria-hidden="true" />
                <AlertDescription>
                  {t(
                    nature === "ETUDE"
                      ? "tiroir.alerteCascadeVersEtude"
                      : "tiroir.alerteCascadeVersTravaux",
                    { nombre: nbDescendants },
                  )}
                </AlertDescription>
              </Alert>
            )}

            {cible.nature === "TRAVAUX" &&
              nature === "ETUDE" &&
              ((cible.avancement !== null && cible.avancement > 0) || cible.commence) && (
                <Alert variant="avertissement">
                  <TriangleAlert className="size-4" aria-hidden="true" />
                  <AlertDescription>
                    {t("tiroir.alerteBasculeEtudeAvecAvancement", {
                      avancement:
                        cible.avancement !== null ? formaterPourcentage(cible.avancement) : "0 %",
                    })}
                  </AlertDescription>
                </Alert>
              )}

            <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
              <Champ
                libelle={t("gestes.champs.modeExecution")}
                aide={
                  modeFige
                    ? t("gestes.champs.modeExecutionFige")
                    : !cible.modeExecution && cible.modeExecutionEffectif
                      ? t("gestes.champs.modeExecutionHerite", {
                          mode: libelleMode(cible.modeExecutionEffectif),
                        })
                      : t("gestes.champs.modeExecutionAide")
                }
              >
                <div className="flex flex-col gap-1.5">
                  <ComboboxModeExecution
                    valeur={modeExecution === VALEUR_HERITER_MODE ? "" : modeExecution}
                    onChange={(v) => {
                      setModeExecution(v);
                      onSaleChange(true);
                    }}
                    disabled={!peutDecouper || modeFige}
                  />
                  {modeExecution && !modeFige && peutDecouper && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="self-start px-2 text-xs text-neutral-600"
                      onClick={() => {
                        setModeExecution("");
                        onSaleChange(true);
                      }}
                    >
                      {t("gestes.champs.modeExecutionHeriter")}
                    </Button>
                  )}
                </div>
              </Champ>

              {cible.estFeuille && (
                <Champ libelle={t("gestes.champs.modeMesure")}>
                  <Select
                    value={modeMesure}
                    onValueChange={(v) => {
                      setModeMesure(v as ModeMesure);
                      onSaleChange(true);
                    }}
                    disabled={!peutDecouper || cible.commence}
                  >
                    <SelectTrigger size="champ" largeur="pleine" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {MODES_MESURE.map((m) => (
                        <SelectItem key={m} value={m}>
                          {t(`modesMesure.${m}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Champ>
              )}
            </div>

            {cible.estFeuille && modeMesure === "QUANTITE" && (
              <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
                <Champ libelle={t("gestes.champs.unite")}>
                  <Select
                    value={unite ?? SANS_UNITE}
                    onValueChange={(v) => {
                      setUnite(v === SANS_UNITE ? null : (v as UniteMesure));
                      onSaleChange(true);
                    }}
                    disabled={!peutDecouper || cible.commence}
                  >
                    <SelectTrigger size="champ" largeur="pleine" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={SANS_UNITE}>{t("gestes.champs.sansUnite")}</SelectItem>
                      {UNITES_MESURE.map((u) => (
                        <SelectItem key={u} value={u}>
                          {t(`unites.${u}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Champ>
                <Champ libelle={t("gestes.champs.quantitePrevue")}>
                  <Input
                    type="number"
                    min={0}
                    step="any"
                    inputMode="decimal"
                    value={quantite}
                    disabled={!peutDecouper}
                    onChange={(e) => {
                      setQuantite(e.target.value);
                      onSaleChange(true);
                    }}
                  />
                </Champ>
              </div>
            )}

            {voitMontants && (
              <Champ
                libelle={
                  cible.estFeuille ? t("gestes.champs.montant") : t("gestes.champs.enveloppe")
                }
                aide={cible.estFeuille ? undefined : t("gestes.champs.enveloppeAide")}
              >
                <Input
                  type="text"
                  inputMode="numeric"
                  value={montant}
                  disabled={!peutDecouper}
                  placeholder={t("gestes.champs.montantPlaceholder")}
                  className="tabular-nums"
                  onChange={(e) => {
                    setMontant(formaterSaisieMontant(e.target.value));
                    onSaleChange(true);
                  }}
                />
              </Champ>
            )}

            {(peutPoidsNul || nature !== "ETUDE") && (
              <div className="flex flex-col gap-2.5">
                {peutPoidsNul && (
                  <div className="flex items-start justify-between gap-3 rounded-cadre border border-neutral-200 px-3 py-2.5">
                    <div className="flex flex-col gap-0.5">
                      <span className="text-sm font-medium text-neutral-900">
                        {t("poidsNul.libelle")}
                      </span>
                      <span className="text-xs text-neutral-500">{t("poidsNul.aide")}</span>
                    </div>
                    <Switch
                      checked={poidsNul}
                      onCheckedChange={(checked) => {
                        setPoidsNul(checked);
                        onSaleChange(true);
                      }}
                      aria-label={t("poidsNul.libelle")}
                    />
                  </div>
                )}
                {nature !== "ETUDE" && (
                  <div className="flex items-start justify-between gap-3 rounded-cadre border border-neutral-200 px-3 py-2.5">
                    <div className="flex flex-col gap-0.5">
                      <span className="text-sm font-medium text-neutral-900">
                        {t("journal.libelle")}
                      </span>
                      <span className="text-xs text-neutral-500">{t("journal.aide")}</span>
                    </div>
                    <Switch
                      checked={suivreAuJournal}
                      disabled={!peutDecouper}
                      onCheckedChange={(checked) => {
                        setSuivreAuJournal(checked);
                        onSaleChange(true);
                      }}
                      aria-label={t("journal.libelle")}
                    />
                  </div>
                )}
                {nature !== "ETUDE" && suivreAuJournal && (
                  <SelecteurPostesCase
                    projetId={projet.id}
                    regimeRotation={regimeRotation}
                    postesTravail={postesTravail}
                    postesAutorises={postesAutorises}
                    regimeHerite={
                      cible.regimeRotationHeriteDe ? cible.regimeRotationEffectif : undefined
                    }
                    postesTravailHerites={
                      cible.regimeRotationHeriteDe ? cible.postesTravailEffectifs : undefined
                    }
                    effectifsHerites={cible.postesAutorisesEffectifs}
                    heriteDe={cible.postesAutorisesHeritesDe}
                    disabled={!peutGererRotation}
                    raisonLectureSeule={
                      !peutGererRotation ? t("postes.lectureSeulePermission") : undefined
                    }
                    onChangeRotation={(suivant) => {
                      setRegimeRotation(suivant.regimeRotation);
                      setPostesTravail(suivant.postesTravail);
                      setPostesAutorises(suivant.postesAutorises);
                      onSaleChange(true);
                    }}
                  />
                )}
              </div>
            )}

            {motifModifRequis && (
              <Champ libelle={t("gestes.champs.motif")} aide={t("gestes.modification.motifAide")}>
                <Textarea
                  value={motifModif}
                  rows={2}
                  onChange={(e) => {
                    setMotifModif(e.target.value);
                    onSaleChange(true);
                  }}
                />
              </Champ>
            )}

            {erreurModif && (
              <Alert variant="erreur">
                <CircleAlert className="size-4" aria-hidden="true" />
                <AlertDescription>{erreurModif}</AlertDescription>
              </Alert>
            )}

            {(peutDecouper || peutPoidsNul || peutGererRotation) && (
              <div className="flex justify-end">
                <Button
                  type="submit"
                  size="sm"
                  disabled={!modifieProprietes || mutationModif.isPending}
                >
                  {mutationModif.isPending && (
                    <LoaderCircle className="animate-spin" aria-hidden="true" />
                  )}
                  {t("gestes.enregistrer")}
                </Button>
              </div>
            )}
          </form>
        </>
      )}

      {/* Actions de cycle de vie */}
      {gestes.length > 0 && (
        <>
          <Separator />
          <section className="flex flex-col gap-3">
            <h3 className="m-0 text-sm font-semibold text-neutral-900">
              {t("tiroir.sectionCycleVie")}
            </h3>
            <div className="flex flex-wrap gap-2">
              {gestes.includes("ajouter") && (
                <BoutonPermis
                  type="button"
                  size="sm"
                  variant="outline"
                  permis={peutSurProjet(PERMISSIONS.DECOUPER, projet)}
                  permission={PERMISSIONS.DECOUPER}
                  onClick={() =>
                    onOuvrirCreationSous({
                      id: cible.id,
                      libelle: cible.libelle,
                      commence: cible.commence,
                      natureDefaut: cible.nature,
                    })
                  }
                >
                  <Plus className="size-4" aria-hidden="true" />
                  {t("gestes.boutons.ajouter")}
                </BoutonPermis>
              )}
              {gestes.includes("cloturer") && (
                <BoutonPermis
                  type="button"
                  size="sm"
                  variant="secondary"
                  permis={peutMesurer}
                  permission={PERMISSIONS.MESURER}
                  onClick={() => {
                    setErreurCycleVie(null);
                    setActionOuverte(actionOuverte === "cloturer" ? null : "cloturer");
                  }}
                >
                  <CheckCheck className="size-4" aria-hidden="true" />
                  {t("gestes.boutons.cloturer")}
                </BoutonPermis>
              )}
              {gestes.includes("rouvrir") && (
                <BoutonPermis
                  type="button"
                  size="sm"
                  variant="secondary"
                  permis={peutMesurer}
                  permission={PERMISSIONS.MESURER}
                  onClick={() => {
                    setErreurCycleVie(null);
                    setActionOuverte(actionOuverte === "rouvrir" ? null : "rouvrir");
                  }}
                >
                  <RotateCcw className="size-4" aria-hidden="true" />
                  {t("gestes.boutons.rouvrir")}
                </BoutonPermis>
              )}
              {gestes.includes("desactiver") && (
                <BoutonPermis
                  type="button"
                  size="sm"
                  variant="outline"
                  permis={peutDecouper}
                  permission={PERMISSIONS.DECOUPER}
                  onClick={() => {
                    setErreurCycleVie(null);
                    setActionOuverte(actionOuverte === "desactiver" ? null : "desactiver");
                  }}
                >
                  <Pause className="size-4" aria-hidden="true" />
                  {t("gestes.boutons.desactiver")}
                </BoutonPermis>
              )}
              {gestes.includes("reactiver") && (
                <BoutonPermis
                  type="button"
                  size="sm"
                  variant="default"
                  permis={peutDecouper}
                  permission={PERMISSIONS.DECOUPER}
                  onClick={() => {
                    setErreurCycleVie(null);
                    setActionOuverte(actionOuverte === "reactiver" ? null : "reactiver");
                  }}
                >
                  <Power className="size-4" aria-hidden="true" />
                  {t("gestes.boutons.reactiver")}
                </BoutonPermis>
              )}
              {gestes.includes("supprimer") && (
                <BoutonPermis
                  type="button"
                  size="sm"
                  variant="destructive"
                  permis={peutDecouper}
                  permission={PERMISSIONS.DECOUPER}
                  onClick={() => {
                    setErreurSuppression(null);
                    setRaisonsRefusSuppression([]);
                    setConfirmSuppressionOuverte(true);
                  }}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                  {t("gestes.boutons.supprimer")}
                </BoutonPermis>
              )}
            </div>

            {actionOuverte === "cloturer" && (
              <div className="flex flex-col gap-3 rounded-cadre border border-solid border-neutral-200 bg-neutral-50 p-3.5 text-sm">
                <p className="m-0 text-neutral-700">{t("gestes.cloturer.description")}</p>
                {estVerrouilleeEtude && (
                  <Alert variant="avertissement">
                    <Lock className="size-4" aria-hidden="true" />
                    <AlertDescription className="flex flex-col gap-2">
                      <span>
                        {t("tiroir.verrouEtudeCloture", {
                          references: referencesBloquantes || t("tiroir.verrouEtudeDossiers"),
                        })}
                      </span>
                      <Link
                        href={lienEtudesVerrou}
                        className="inline-flex w-fit items-center gap-1 font-medium text-primary-700 underline underline-offset-2 hover:text-primary-800"
                      >
                        <ExternalLink className="size-3.5" aria-hidden="true" />
                        {t("tiroir.voirEtudesVisas")}
                      </Link>
                    </AlertDescription>
                  </Alert>
                )}
                {erreurCycleVie && (
                  <Alert variant="erreur">
                    <CircleAlert className="size-4" aria-hidden="true" />
                    <AlertDescription>{erreurCycleVie}</AlertDescription>
                  </Alert>
                )}
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setActionOuverte(null)}
                  >
                    {t("gestes.annuler")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={estVerrouilleeEtude || mutationCloture.isPending}
                    onClick={() => mutationCloture.mutate()}
                  >
                    {mutationCloture.isPending && (
                      <LoaderCircle className="animate-spin" aria-hidden="true" />
                    )}
                    {t("gestes.cloturer.action")}
                  </Button>
                </div>
              </div>
            )}

            {actionOuverte === "rouvrir" && (
              <div className="flex flex-col gap-3 rounded-cadre border border-solid border-neutral-200 bg-neutral-50 p-3.5 text-sm">
                <p className="m-0 text-neutral-700">{t("gestes.rouvrir.description")}</p>
                <Champ libelle={t("gestes.champs.motif")}>
                  <Textarea
                    rows={2}
                    value={motifCycleVie}
                    onChange={(e) => setMotifCycleVie(e.target.value)}
                  />
                </Champ>
                {erreurCycleVie && (
                  <Alert variant="erreur">
                    <CircleAlert className="size-4" aria-hidden="true" />
                    <AlertDescription>{erreurCycleVie}</AlertDescription>
                  </Alert>
                )}
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setActionOuverte(null)}
                  >
                    {t("gestes.annuler")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={mutationReouverture.isPending}
                    onClick={() => {
                      const refus = premierMessage(schemaMotif.safeParse(motifCycleVie));
                      if (refus) {
                        setErreurCycleVie(refus);
                        return;
                      }
                      setErreurCycleVie(null);
                      mutationReouverture.mutate();
                    }}
                  >
                    {mutationReouverture.isPending && (
                      <LoaderCircle className="animate-spin" aria-hidden="true" />
                    )}
                    {t("gestes.rouvrir.action")}
                  </Button>
                </div>
              </div>
            )}

            {actionOuverte === "desactiver" && (
              <div className="flex flex-col gap-3 rounded-cadre border border-solid border-neutral-200 bg-neutral-50 p-3.5 text-sm">
                <Alert variant="avertissement">
                  <TriangleAlert className="size-4" aria-hidden="true" />
                  <AlertDescription>
                    {nbDescendants > 0
                      ? t("gestes.desactiver.avertissementCascade", { nombre: nbDescendants })
                      : t("gestes.desactiver.avertissementFeuille")}
                  </AlertDescription>
                </Alert>
                <Champ
                  libelle={t("gestes.champs.motif")}
                  aide={t("gestes.desactiver.motifAide", {
                    actuel: motifCycleVie.trim().length,
                    min: LONGUEUR_MIN_MOTIF,
                  })}
                >
                  <Textarea
                    rows={2}
                    value={motifCycleVie}
                    placeholder={t("gestes.desactiver.motifPlaceholder")}
                    onChange={(e) => setMotifCycleVie(e.target.value)}
                  />
                </Champ>
                {erreurCycleVie && (
                  <Alert variant="erreur">
                    <CircleAlert className="size-4" aria-hidden="true" />
                    <AlertDescription>{erreurCycleVie}</AlertDescription>
                  </Alert>
                )}
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setActionOuverte(null)}
                  >
                    {t("gestes.annuler")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={mutationDesactivation.isPending}
                    onClick={() => {
                      const refus = premierMessage(schemaMotif.safeParse(motifCycleVie));
                      if (refus) {
                        setErreurCycleVie(refus);
                        return;
                      }
                      setErreurCycleVie(null);
                      mutationDesactivation.mutate();
                    }}
                  >
                    {mutationDesactivation.isPending && (
                      <LoaderCircle className="animate-spin" aria-hidden="true" />
                    )}
                    {t("gestes.desactiver.action")}
                  </Button>
                </div>
              </div>
            )}

            {actionOuverte === "reactiver" && (
              <div className="flex flex-col gap-3 rounded-cadre border border-solid border-neutral-200 bg-neutral-50 p-3.5 text-sm">
                <p className="m-0 text-neutral-700">{t("gestes.reactiver.description")}</p>
                {nbDescendantsDesactives > 0 && (
                  <label className="flex cursor-pointer items-center gap-2 text-sm text-neutral-800">
                    <Checkbox
                      checked={inclureDescendants}
                      onCheckedChange={(v) => setInclureDescendants(v === true)}
                    />
                    {t("gestes.reactiver.inclureDescendants", {
                      nombre: nbDescendantsDesactives,
                    })}
                  </label>
                )}
                {erreurCycleVie && (
                  <Alert variant="erreur">
                    <CircleAlert className="size-4" aria-hidden="true" />
                    <AlertDescription>{erreurCycleVie}</AlertDescription>
                  </Alert>
                )}
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setActionOuverte(null)}
                  >
                    {t("gestes.annuler")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={mutationReactivation.isPending}
                    onClick={() => mutationReactivation.mutate()}
                  >
                    {mutationReactivation.isPending && (
                      <LoaderCircle className="animate-spin" aria-hidden="true" />
                    )}
                    {t("gestes.reactiver.action")}
                  </Button>
                </div>
              </div>
            )}
          </section>
        </>
      )}

      <DialogueConfirmation
        ouvert={payloadCascadeEnAttente !== null}
        onFermer={() => !mutationModif.isPending && setPayloadCascadeEnAttente(null)}
        titre={t("tiroir.confirmCascadeNatureTitre")}
        description={t(
          nature === "ETUDE"
            ? "tiroir.confirmCascadeVersEtude"
            : "tiroir.confirmCascadeVersTravaux",
          { libelle: cible.libelle, nombre: nbDescendants },
        )}
        libelleConfirmer={t("tiroir.confirmCascadeAction")}
        libelleAnnuler={t("gestes.annuler")}
        enCours={mutationModif.isPending}
        onConfirmer={() => {
          if (payloadCascadeEnAttente) {
            mutationModif.mutate(payloadCascadeEnAttente);
          }
        }}
      />

      <DialogueConfirmation
        ouvert={confirmSuppressionOuverte}
        onFermer={() => !mutationSuppression.isPending && setConfirmSuppressionOuverte(false)}
        titre={t("gestes.supprimer.titre", { libelle: cible.libelle })}
        description={t("gestes.supprimer.description")}
        libelleConfirmer={t("gestes.supprimer.action")}
        libelleAnnuler={t("gestes.annuler")}
        enCours={mutationSuppression.isPending}
        variante="destructive"
        onConfirmer={() => mutationSuppression.mutate()}
      >
        <div className="flex flex-col gap-2">
          <Alert variant="avertissement">
            <TriangleAlert className="size-4" aria-hidden="true" />
            <AlertDescription>
              <p className="m-0">
                {nbDescendants > 0
                  ? t("gestes.supprimer.avertissementCascade", { nombre: nbDescendants })
                  : t("gestes.supprimer.avertissementFeuille")}
              </p>
              <p className="m-0 mt-1 text-xs">{t("gestes.supprimer.avertissementConditions")}</p>
            </AlertDescription>
          </Alert>
          {erreurSuppression && (
            <Alert variant="erreur">
              <CircleAlert className="size-4" aria-hidden="true" />
              <AlertDescription>{erreurSuppression}</AlertDescription>
            </Alert>
          )}
          {raisonsRefusSuppression.length > 0 && (
            <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-xs text-erreur">
              {raisonsRefusSuppression.map((raison, idx) => (
                <li key={idx}>{raison}</li>
              ))}
            </ul>
          )}
        </div>
      </DialogueConfirmation>
    </>
  );
}

/* ------------------------------------------------------------------ *
 * Onglet 2 : Dates directes, Reprogrammation (RG-11) & Dépendances.
 * ------------------------------------------------------------------ */

function SyntheseDatesPlanning({ cible }: { cible: CaseArbre }) {
  const t = useTranslations("decoupage.tiroir");
  return (
    <Section titre={t("dates")}>
      <Ligne libelle={t("prevues")}>
        <Periode
          debut={cible.dateDebutPrevue}
          fin={cible.dateFinPrevue}
          calculees={cible.datesCalculees}
        />
        {cible.datesCalculees && (
          <span className="ml-1.5 text-xs text-neutral-500">{t("datesCalculees")}</span>
        )}
      </Ligne>
      <Ligne libelle={t("origine")}>
        <Periode debut={cible.dateDebutBaseline} fin={cible.dateFinBaseline} />
      </Ligne>
      <Ligne libelle={t("finContractuelle")}>{formaterDate(cible.dateFinContractuelle)}</Ligne>
      <Ligne libelle={t("derive")}>
        <Derive
          finPrevue={cible.dateFinPrevue}
          finOrigine={cible.dateFinBaseline}
          joursAccordes={cible.joursAccordes}
        />
      </Ligne>
      {(cible.dateDebutReelle || cible.dateFinReelle) && (
        <Ligne libelle={t("reelles")}>
          <Periode debut={cible.dateDebutReelle} fin={cible.dateFinReelle} />
        </Ligne>
      )}
    </Section>
  );
}

function AideDejaPlanifiee() {
  const t = useTranslations("decoupage.tiroir");
  return (
    <p className="m-0 flex items-center gap-1.5 text-xs text-neutral-500">
      <CalendarCheck className="size-3.5 shrink-0" aria-hidden="true" />
      {t("dejaPlanifiee")}
    </p>
  );
}

function OngletPlanningEtDependances({
  projet,
  cible,
  onSaleChange,
}: {
  projet: Projet;
  cible: CaseArbre;
  onSaleChange: (dirty: boolean) => void;
}) {
  const t = useTranslations("planning");
  const client = useQueryClient();
  const { peutSurProjet } = useDroits();

  const peutPlanifier =
    cible.estActif &&
    peutSurProjet(PERMISSIONS.PLANIFIER, projet) &&
    projetModifiable(projet);
  const estJalon = cible.estFeuille && cible.modeMesure === "JALON";
  const estDejaPlanifiee = Boolean(cible.dateDebutPrevue && cible.dateFinPrevue);

  const [dateDebut, setDateDebut] = useState(cible.dateDebutPrevue ?? "");
  const [dateFin, setDateFin] = useState(cible.dateFinPrevue ?? "");
  const [motifId, setMotifId] = useState("");
  const [justification, setJustification] = useState("");
  const [prolongations, setProlongations] = useState<Prolongation[] | null>(null);
  const [successeursDecalage, setSuccesseursDecalage] = useState<SuccesseurADecaler[] | null>(
    null,
  );
  const [successeursConfirmes, setSuccesseursConfirmes] = useState<Set<string>>(() => new Set());
  const [erreurDates, setErreurDates] = useState<string | null>(null);

  const [predecesseurChoisi, setPredecesseurChoisi] = useState("");
  const [typeLienChoisi, setTypeLienChoisi] = useState<TypeDependance>("FS");
  const [decalageJoursSaisi, setDecalageJoursSaisi] = useState("0");
  const [erreurDependance, setErreurDependance] = useState<string | null>(null);

  const datesOntChange =
    dateDebut !== (cible.dateDebutPrevue ?? "") || dateFin !== (cible.dateFinPrevue ?? "");
  const besoinMotifs =
    (estDejaPlanifiee && datesOntChange) ||
    prolongations !== null ||
    successeursDecalage !== null;

  const requeteMotifs = useQuery({
    queryKey: CLE_MOTIFS_REPORT,
    queryFn: ({ signal }) => listerMotifsReport(signal),
    enabled: besoinMotifs,
  });

  const requetePlanning = useQuery({
    queryKey: clePlanningGantt(projet.id),
    queryFn: ({ signal }) => lirePlanningGantt(projet.id, signal),
    enabled: cible.estFeuille && cible.estActif,
  });

  const requeteDependances = useQuery({
    queryKey: cleDependancesElement(cible.id),
    queryFn: ({ signal }) => lireDependancesElement(cible.id, signal),
    enabled: cible.estFeuille && cible.estActif,
  });

  const toutesFeuilles = useMemo(
    () => collecterFeuilles(requetePlanning.data?.cases ?? []),
    [requetePlanning.data?.cases],
  );
  const predecesseursIds = useMemo(
    () => new Set((requeteDependances.data?.predecesseurs ?? []).map((p) => p.id)),
    [requeteDependances.data?.predecesseurs],
  );
  const candidats = useMemo(
    () => candidatsPredecesseurs(toutesFeuilles, cible.id, predecesseursIds),
    [toutesFeuilles, cible.id, predecesseursIds],
  );

  async function invaliderPlanningEtArbre() {
    await Promise.all([
      client.invalidateQueries({ queryKey: clePlanningGantt(projet.id) }),
      client.invalidateQueries({ queryKey: cleArbre(projet.id) }),
      client.invalidateQueries({ queryKey: cleDecoupage(projet.id) }),
      client.invalidateQueries({ queryKey: cleProjet(projet.id) }),
      client.invalidateQueries({ queryKey: CLE_LISTE_PROJETS }),
      client.invalidateQueries({ queryKey: cleDependancesElement(cible.id) }),
    ]);
  }

  const mutationPlanifier = useMutation({
    mutationFn: (prolonger: boolean) =>
      planifierCase(cible.id, {
        dateDebutPrevue: dateDebut || null,
        dateFinPrevue: dateFin || null,
        prolonger,
        motifId: prolonger ? motifId : null,
        justification: prolonger ? justification.trim() : undefined,
      }),
    onSuccess: async () => {
      toast.success(t("tiroir.planificationSucces", { libelle: cible.libelle }));
      setProlongations(null);
      setErreurDates(null);
      onSaleChange(false);
      await invaliderPlanningEtArbre();
    },
    onError: (e) => {
      const aProlonger = prolongationsRequises(e);
      if (aProlonger) {
        setProlongations(aProlonger);
        return;
      }
      setErreurDates(messageServeur(e, t("tiroir.erreurDates")));
    },
  });

  const mutationReprogrammer = useMutation({
    mutationFn: (parametres: { prolonger: boolean; decalerSuccesseurs?: string[] }) =>
      reprogrammerTacheGantt(cible.id, {
        dateDebutPrevue: dateDebut || null,
        dateFinPrevue: dateFin,
        motifId,
        justification: justification.trim(),
        prolonger: parametres.prolonger,
        decalerSuccesseurs: parametres.decalerSuccesseurs,
      }),
    onSuccess: async (resultat) => {
      toast.success(
        resultat.alerteDg
          ? `${t("tiroir.reprogrammationSucces", { libelle: cible.libelle })} ${t("tiroir.alerteDg")}`
          : t("tiroir.reprogrammationSucces", { libelle: cible.libelle }),
      );
      setProlongations(null);
      setSuccesseursDecalage(null);
      setSuccesseursConfirmes(new Set());
      setMotifId("");
      setJustification("");
      setErreurDates(null);
      onSaleChange(false);
      await invaliderPlanningEtArbre();
    },
    onError: (e) => {
      const aProlonger = prolongationsRequises(e);
      if (aProlonger) {
        setProlongations(aProlonger);
        return;
      }
      const aDecaler = successeursADecalerRequis(e);
      if (aDecaler) {
        setSuccesseursDecalage(aDecaler);
        setSuccesseursConfirmes(new Set(aDecaler.map((s) => s.id)));
        return;
      }
      setErreurDates(messageServeur(e, t("tiroir.erreurDates")));
    },
  });

  const mutationAjouterDependance = useMutation({
    mutationFn: (parametres: {
      predecesseurId: string;
      typeLien: TypeDependance;
      decalageJours: number;
    }) =>
      ajouterDependanceElement(cible.id, parametres.predecesseurId, {
        typeLien: parametres.typeLien,
        decalageJours: parametres.decalageJours,
      }),
    onSuccess: async () => {
      toast.success(t("tiroir.dependanceAjoutee"));
      setPredecesseurChoisi("");
      setTypeLienChoisi("FS");
      setDecalageJoursSaisi("0");
      setErreurDependance(null);
      await invaliderPlanningEtArbre();
    },
    onError: (e) => setErreurDependance(messageServeur(e, t("tiroir.erreurDependance"))),
  });

  const mutationSupprimerDependance = useMutation({
    mutationFn: (dependanceId: string) => supprimerDependance(dependanceId),
    onSuccess: async () => {
      toast.success(t("tiroir.dependanceSupprimee"));
      setErreurDependance(null);
      await invaliderPlanningEtArbre();
    },
    onError: (e) => setErreurDependance(messageServeur(e, t("tiroir.erreurDependance"))),
  });

  function soumettreDates(evenement: React.FormEvent) {
    evenement.preventDefault();
    const refusDates = premierMessage(
      schemaDates.safeParse({ debut: dateDebut || null, fin: dateFin || null }),
    );
    if (refusDates) {
      setErreurDates(refusDates);
      return;
    }

    if (estDejaPlanifiee) {
      if (!dateFin) {
        setErreurDates(t("tiroir.erreurDateFinRequise"));
        return;
      }
      if (!motifId) {
        setErreurDates(t("tiroir.erreurMotifRequis"));
        return;
      }
      const refusJustif = premierMessage(schemaJustification.safeParse(justification));
      if (refusJustif) {
        setErreurDates(refusJustif);
        return;
      }
      setErreurDates(null);
      mutationReprogrammer.mutate({
        prolonger: prolongations !== null,
        decalerSuccesseurs: successeursDecalage ? [...successeursConfirmes] : undefined,
      });
      return;
    }

    if (prolongations !== null) {
      if (!motifId) {
        setErreurDates(t("tiroir.erreurMotifRequis"));
        return;
      }
      const refusJustif = premierMessage(schemaJustification.safeParse(justification));
      if (refusJustif) {
        setErreurDates(refusJustif);
        return;
      }
    }
    setErreurDates(null);
    mutationPlanifier.mutate(prolongations !== null);
  }

  const enCoursDates = mutationPlanifier.isPending || mutationReprogrammer.isPending;
  const longueurJustification = justification.trim().length;
  const predecesseurs = requeteDependances.data?.predecesseurs ?? [];
  const successeurs = requeteDependances.data?.successeurs ?? [];

  return (
    <>
      <SyntheseDatesPlanning cible={cible} />

      <Separator />

      {/* Formulaire direct des dates sans cadenas bloquant */}
      <section className="flex flex-col gap-3.5">
        <div className="flex items-center gap-2">
          {estDejaPlanifiee ? (
            <CalendarClock className="size-4 text-primary-600" aria-hidden="true" />
          ) : (
            <Calendar className="size-4 text-primary-600" aria-hidden="true" />
          )}
          <h3 className="m-0 text-sm font-semibold text-neutral-900">
            {estDejaPlanifiee ? t("tiroir.sectionReprogrammer") : t("tiroir.sectionPlanifier")}
          </h3>
        </div>

        {!peutPlanifier && (
          <Alert variant="information">
            <CircleAlert className="size-4" aria-hidden="true" />
            <AlertDescription>{t("tiroir.lectureSeuleInfo")}</AlertDescription>
          </Alert>
        )}

        <form noValidate onSubmit={soumettreDates} className="flex flex-col gap-3.5">
          <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
            <Champ libelle={t("tiroir.dateDebut")}>
              <SelecteurDate
                valeur={dateDebut}
                onChange={(v) => {
                  setDateDebut(v);
                  if (estJalon || (v && dateFin && v > dateFin)) setDateFin(v);
                  setProlongations(null);
                  setSuccesseursDecalage(null);
                  onSaleChange(true);
                }}
                placeholder={t("tiroir.choisirDate")}
                disabled={!peutPlanifier || enCoursDates}
              />
            </Champ>
            <Champ libelle={t("tiroir.dateFin")}>
              <SelecteurDate
                valeur={dateFin}
                onChange={(v) => {
                  setDateFin(v);
                  if (estJalon) setDateDebut(v);
                  setProlongations(null);
                  setSuccesseursDecalage(null);
                  onSaleChange(true);
                }}
                auPlusTot={estJalon ? undefined : dateDebut || undefined}
                placeholder={t("tiroir.choisirDate")}
                disabled={!peutPlanifier || enCoursDates}
              />
            </Champ>
          </div>

          {estJalon && (
            <p className="m-0 text-xs text-neutral-500">{t("tiroir.jalonDateUniqueAide")}</p>
          )}

          {prolongations && (
            <Alert variant="avertissement">
              <AlertTriangle className="size-4" aria-hidden="true" />
              <AlertDescription>
                <p className="m-0 font-medium">{t("tiroir.prolongationRequise")}</p>
                <ul className="m-0 mt-1.5 list-disc pl-4 text-xs">
                  {prolongations.map((item) => (
                    <li key={`${item.type}-${item.id}`}>
                      {t("tiroir.ligneProlongation", {
                        libelle: item.libelle,
                        debutAvant: formaterDate(item.dateDebutAvant),
                        finAvant: formaterDate(item.dateFinAvant),
                        debutApres: formaterDate(item.dateDebutApres),
                        finApres: formaterDate(item.dateFinApres),
                      })}
                    </li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          )}

          {successeursDecalage && (
            <Alert variant="avertissement">
              <AlertTriangle className="size-4" aria-hidden="true" />
              <AlertDescription className="w-full">
                <p className="m-0 font-medium">{t("tiroir.decalageRequis")}</p>
                <ul className="m-0 mt-2 flex list-none flex-col gap-2 p-0 text-xs">
                  {successeursDecalage.map((succ) => (
                    <li key={succ.id} className="flex items-start gap-2">
                      <Checkbox
                        checked={successeursConfirmes.has(succ.id)}
                        onCheckedChange={(v) =>
                          setSuccesseursConfirmes((prev) => {
                            const next = new Set(prev);
                            if (v === true) next.add(succ.id);
                            else next.delete(succ.id);
                            return next;
                          })
                        }
                      />
                      <span>
                        <strong>{succ.libelle}</strong>{" "}
                        {t("tiroir.ligneDecalage", {
                          debutAvant: formaterDate(succ.dateDebutAvant),
                          debutApres: formaterDate(succ.dateDebutApres),
                          jours: succ.jours,
                        })}
                      </span>
                    </li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          )}

          {peutPlanifier && besoinMotifs && (
            <>
              <Champ libelle={t("tiroir.motifReport")}>
                <Combobox
                  largeur="pleine"
                  options={(requeteMotifs.data ?? []).map((m) => ({
                    valeur: m.id,
                    libelle: m.libelle,
                  }))}
                  valeur={motifId}
                  onChange={(v) => {
                    setMotifId(v);
                    onSaleChange(true);
                  }}
                  placeholder={t("tiroir.motifPlaceholder")}
                  aria-label={t("tiroir.motifReport")}
                  disabled={enCoursDates || requeteMotifs.isPending}
                />
              </Champ>
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label className="font-medium text-neutral-700">{t("tiroir.justification")}</label>
                  <span
                    className={cn(
                      "tabular-nums",
                      longueurJustification >= JUSTIFICATION_MIN
                        ? "text-neutral-500"
                        : "font-medium text-avertissement",
                    )}
                  >
                    {t("tiroir.compteurJustification", {
                      actuel: longueurJustification,
                      min: JUSTIFICATION_MIN,
                    })}
                  </span>
                </div>
                <Textarea
                  value={justification}
                  rows={3}
                  disabled={enCoursDates}
                  placeholder={t("tiroir.justificationPlaceholder")}
                  onChange={(e) => {
                    setJustification(e.target.value);
                    onSaleChange(true);
                  }}
                />
              </div>
            </>
          )}

          {estDejaPlanifiee && !datesOntChange && !prolongations && !successeursDecalage && (
            <AideDejaPlanifiee />
          )}

          {erreurDates && (
            <Alert variant="erreur">
              <CircleAlert className="size-4" aria-hidden="true" />
              <AlertDescription>{erreurDates}</AlertDescription>
            </Alert>
          )}

          {peutPlanifier && (
            <div className="flex justify-end">
              <Button type="submit" size="sm" disabled={enCoursDates}>
                {enCoursDates && <LoaderCircle className="animate-spin" aria-hidden="true" />}
                {prolongations || successeursDecalage
                  ? t("tiroir.confirmerReport")
                  : estDejaPlanifiee
                    ? t("tiroir.actionReprogrammer")
                    : t("tiroir.actionPlanifier")}
              </Button>
            </div>
          )}
        </form>
      </section>

      <Separator />

      {/* Dépendances entre tâches */}
      <section className="flex flex-col gap-3.5">
        <div className="flex items-center gap-2">
          <Link2 className="size-4 text-primary-600" aria-hidden="true" />
          <h3 className="m-0 text-sm font-semibold text-neutral-900">
            {t("tiroir.sectionDependances")}
          </h3>
        </div>

        {!cible.estFeuille || !cible.estActif ? (
          <p className="m-0 text-xs text-neutral-500">{t("tiroir.dependancesParentInfo")}</p>
        ) : requeteDependances.isPending ? (
          <div className="flex items-center gap-2 py-2 text-xs text-neutral-500">
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            <span>{t("tiroir.chargementDependances")}</span>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-neutral-600">
                {t("tiroir.predecesseursTitre")}
              </span>
              {predecesseurs.length === 0 ? (
                <p className="m-0 rounded-cadre border border-dashed border-neutral-200 bg-neutral-50 px-3 py-2.5 text-xs text-neutral-500">
                  {t("tiroir.aucunPredecesseur")}
                </p>
              ) : (
                <ul className="m-0 flex list-none flex-col gap-2 p-0">
                  {predecesseurs.map((lien) => {
                    const depuisDebut = lien.typeLien === "SS" || lien.typeLien === "SF";
                    return (
                      <li
                        key={lien.lienId}
                        className="flex items-center justify-between gap-2 rounded-cadre border border-solid border-neutral-200 bg-neutral-0 px-3 py-2 text-xs"
                      >
                        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span className="flex items-center gap-1.5">
                            <span className="truncate font-medium text-neutral-900">
                              {lien.visible && lien.libelle
                                ? lien.libelle
                                : t("tiroir.tacheHorsPerimetre")}
                            </span>
                            <Badge variante="neutre">
                              {formaterEtiquetteDependance(lien.typeLien, lien.decalageJours)}
                            </Badge>
                          </span>
                          <span className="text-neutral-500 tabular-nums">
                            {depuisDebut
                              ? t("tiroir.debutPredecesseur", {
                                  date: formaterDate(lien.dateDebutPrevue),
                                })
                              : t("tiroir.finPredecesseur", {
                                  date: formaterDate(lien.dateFinPrevue),
                                })}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {lien.respectee === true && (
                            <Badge
                              variante="succes"
                              icone={<CheckCircle2 className="size-3" aria-hidden="true" />}
                            >
                              {t("tiroir.lienRespecte")}
                            </Badge>
                          )}
                          {lien.respectee === false && (
                            <Badge
                              variante="erreur"
                              icone={<AlertTriangle className="size-3" aria-hidden="true" />}
                            >
                              {t("tiroir.lienNonRespecte")}
                            </Badge>
                          )}
                          {peutPlanifier && (
                            <BoutonActionTableau
                              icone={<Trash2 />}
                              libelle={t("tiroir.supprimerDependance")}
                              ton="erreur"
                              disabled={mutationSupprimerDependance.isPending}
                              onClick={() => mutationSupprimerDependance.mutate(lien.lienId)}
                            />
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {peutPlanifier && (
              <div className="flex flex-col gap-2.5 rounded-cadre border border-solid border-neutral-200 bg-neutral-50 p-3">
                <label className="text-xs font-medium text-neutral-700">
                  {t("tiroir.ajouterPredecesseur")}
                </label>
                <Combobox
                  largeur="pleine"
                  options={candidats.map((candidat) => ({
                    valeur: candidat.id,
                    libelle: `${candidat.numero ? `${candidat.numero} ` : ""}${candidat.libelle}`,
                  }))}
                  valeur={predecesseurChoisi}
                  onChange={setPredecesseurChoisi}
                  placeholder={
                    candidats.length > 0
                      ? t("tiroir.choisirPredecesseur")
                      : t("tiroir.aucunCandidat")
                  }
                  aria-label={t("tiroir.ajouterPredecesseur")}
                  disabled={mutationAjouterDependance.isPending || candidats.length === 0}
                />

                <div className="grid grid-cols-[1fr_7.5rem_auto] items-end gap-2 max-sm:grid-cols-1">
                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] font-medium text-neutral-600">
                      {t("tiroir.typeLien")}
                    </label>
                    <Select
                      value={typeLienChoisi}
                      onValueChange={(v) => setTypeLienChoisi(v as TypeDependance)}
                      disabled={mutationAjouterDependance.isPending || candidats.length === 0}
                    >
                      <SelectTrigger size="champ" largeur="pleine" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TYPES_DEPENDANCE.map((option) => (
                          <SelectItem key={option} value={option}>
                            {t(`typesLien.${option}`)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] font-medium text-neutral-600">
                      {t("tiroir.decalageJours")}
                    </label>
                    <Input
                      type="number"
                      step={1}
                      value={decalageJoursSaisi}
                      onChange={(e) => setDecalageJoursSaisi(e.target.value)}
                      aria-label={t("tiroir.decalageJours")}
                      disabled={mutationAjouterDependance.isPending || candidats.length === 0}
                      className="h-9 bg-neutral-0 text-sm tabular-nums"
                    />
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!predecesseurChoisi || mutationAjouterDependance.isPending}
                    onClick={() => {
                      if (!predecesseurChoisi) return;
                      const brut = decalageJoursSaisi.trim();
                      const decalage =
                        brut === "" || brut === "-" || brut === "+"
                          ? 0
                          : Number.parseInt(brut, 10);
                      if (!Number.isFinite(decalage)) {
                        setErreurDependance(t("tiroir.erreurDecalageInvalide"));
                        return;
                      }
                      setErreurDependance(null);
                      mutationAjouterDependance.mutate({
                        predecesseurId: predecesseurChoisi,
                        typeLien: typeLienChoisi,
                        decalageJours: decalage,
                      });
                    }}
                    className="h-9 shrink-0 bg-neutral-0"
                  >
                    {mutationAjouterDependance.isPending ? (
                      <LoaderCircle className="animate-spin" aria-hidden="true" />
                    ) : (
                      <Plus className="size-4" aria-hidden="true" />
                    )}
                    <span>{t("tiroir.actionAjouterLien")}</span>
                  </Button>
                </div>
                <p className="m-0 text-[11px] text-neutral-500">{t("tiroir.decalageJoursAide")}</p>
              </div>
            )}

            {erreurDependance && (
              <Alert variant="erreur">
                <CircleAlert className="size-4" aria-hidden="true" />
                <AlertDescription>{erreurDependance}</AlertDescription>
              </Alert>
            )}

            {successeurs.length > 0 && (
              <div className="flex flex-col gap-2 pt-1">
                <span className="text-xs font-medium text-neutral-600">
                  {t("tiroir.successeursTitre")}
                </span>
                <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                  {successeurs.map((lien) => (
                    <li
                      key={lien.lienId}
                      className="flex items-center justify-between gap-2 rounded-cadre border border-solid border-neutral-100 bg-neutral-50 px-3 py-2 text-xs text-neutral-700"
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <ArrowRight className="size-3.5 shrink-0 text-neutral-400" aria-hidden="true" />
                        <span className="truncate font-medium">
                          {lien.visible && lien.libelle
                            ? lien.libelle
                            : t("tiroir.tacheHorsPerimetre")}
                        </span>
                        <Badge variante="neutre">
                          {formaterEtiquetteDependance(lien.typeLien, lien.decalageJours)}
                        </Badge>
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5 text-neutral-500 tabular-nums">
                        {lien.respectee === false && (
                          <Badge
                            variante="erreur"
                            icone={<AlertTriangle className="size-3" aria-hidden="true" />}
                          >
                            {t("tiroir.lienNonRespecte")}
                          </Badge>
                        )}
                        <span>
                          {formaterDate(
                            lien.typeLien === "FF" || lien.typeLien === "SF"
                              ? lien.dateFinPrevue
                              : lien.dateDebutPrevue,
                          )}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </section>
    </>
  );
}

/* ------------------------------------------------------------------ *
 * Sous-composants utilitaires partagés.
 * ------------------------------------------------------------------ */

function Champ({ libelle, aide, children }: { libelle: string; aide?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5 text-sm font-medium text-neutral-700">
      <span>{libelle}</span>
      {children}
      {aide && <span className="text-xs font-normal text-neutral-500">{aide}</span>}
    </div>
  );
}

function Section({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="m-0 text-sm font-semibold text-neutral-900">{titre}</h3>
      <dl className="m-0 grid grid-cols-[minmax(8rem,auto)_1fr] gap-x-4 gap-y-1.5 text-sm">
        {children}
      </dl>
    </section>
  );
}

function Ligne({ libelle, children }: { libelle: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-neutral-500">{libelle}</dt>
      <dd className="m-0 text-neutral-900">{children}</dd>
    </>
  );
}

function Derive({
  finPrevue,
  finOrigine,
  joursAccordes,
}: {
  finPrevue: string | null;
  finOrigine: string | null;
  joursAccordes: number;
}) {
  const t = useTranslations("decoupage.dates");
  const derive = deriveSurOrigine({ finPrevue, finOrigine, joursAccordes });
  if (!derive) return <>{ABSENT}</>;
  if (derive.jours <= 0) return <span className="text-succes">{t("surOrigine")}</span>;
  const cle = derive.accordes > 0 ? "deriveAvecAvenants" : "derive";
  const signe = `+${derive.jours}`;
  return (
    <span className={cn("tabular-nums", derive.horsAvenant > 0 ? "text-avertissement" : "text-neutral-700")}>
      {t(cle, { jours: signe, accordes: derive.accordes })}
    </span>
  );
}

function ChampIntituleCase({
  valeur,
  onChange,
  niveau,
  disabled,
  autoFocus,
}: {
  valeur: string;
  onChange: (valeur: string) => void;
  niveau: NiveauProjet | null;
  disabled?: boolean;
  autoFocus?: boolean;
}) {
  const t = useTranslations("decoupage.gestes.champs");
  const [ouvert, setOuvert] = useState(false);
  const requeteListes = useQuery({
    queryKey: CLE_LISTES,
    queryFn: ({ signal }) => listerListes(signal),
    enabled: Boolean(niveau?.liste) && !disabled,
  });
  const liste = trouverListeDuNiveau(requeteListes.data ?? [], niveau?.liste);

  const groupes = useMemo(() => {
    if (!liste) return [];
    const ordre = new Map<string, typeof liste.valeurs>();
    for (const entree of liste.valeurs) {
      const cle = entree.groupe || "";
      ordre.set(cle, [...(ordre.get(cle) ?? []), entree]);
    }
    return [...ordre.entries()];
  }, [liste]);

  if (!liste || liste.valeurs.length === 0 || disabled) {
    return (
      <Input
        value={valeur}
        maxLength={200}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        autoFocus={autoFocus}
      />
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Input
        value={valeur}
        maxLength={200}
        onChange={(e) => onChange(e.target.value)}
        placeholder={t("saisirOuChoisir")}
        autoFocus={autoFocus}
        className="min-w-0 flex-1"
      />
      <Popover open={ouvert} onOpenChange={setOuvert} modal>
        <PopoverTrigger asChild>
          <Button type="button" variant="outline" size="sm" className="shrink-0">
            <ListFilter />
            {t("listeValeurs")}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-72 p-0" align="end">
          <Command shouldFilter={afficherRechercheListe(liste.valeurs.length)}>
            {afficherRechercheListe(liste.valeurs.length) && (
              <CommandInput placeholder={t("rechercherDansListe")} />
            )}
            <CommandList>
              <CommandEmpty>{t("aucuneValeur")}</CommandEmpty>
              {groupes.map(([groupe, entrees]) => (
                <CommandGroup
                  key={groupe}
                  heading={groupe || undefined}
                  className="[&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-primary"
                >
                  {entrees.map((entree) => {
                    const selectionne = valeur.trim().toLowerCase() === entree.libelle.toLowerCase();
                    return (
                      <CommandItem
                        key={entree.id}
                        value={entree.libelle}
                        onSelect={() => {
                          onChange(entree.libelle.slice(0, 200));
                          setOuvert(false);
                        }}
                      >
                        <span className="truncate">{entree.libelle}</span>
                        <CheckIcon className={cn("ml-auto", selectionne ? "opacity-100" : "opacity-0")} />
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              ))}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}
