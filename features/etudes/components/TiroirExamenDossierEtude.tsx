"use client";

import { useMutation } from "@tanstack/react-query";
import {
  Ban,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CircleAlert,
  Clock,
  ExternalLink,
  FileCheck2,
  FilePen,
  FileText,
  LoaderCircle,
  Lock,
  Pencil,
  ShieldAlert,
  ShieldCheck,
  TriangleAlert,
  Upload,
  UserCheck,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import {
  Badge,
  IconeStatutTableau,
  TiroirFormulaire,
  type VarianteBadge,
} from "@/components/ui";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelecteurDate } from "@/components/ui/SelecteurDate";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { ZoneDepotFichiers } from "@/components/ui/zone-depot-fichiers";
import { PERMISSIONS, useDroits } from "@/features/habilitations";
import type { Projet } from "@/features/projets/types";
import { ErreurApi } from "@/lib/api";
import { ABSENT, formaterDate, formaterTailleFichier } from "@/lib/format";
import { cn } from "@/lib/utils";

import {
  accorderDerogationEtude,
  deposerVersionEtude,
  enregistrerVisaEtude,
  leverReservesEtude,
  revoquerDerogationEtude,
} from "../adaptateur";
import {
  codeErreurFichierEtude,
  dernierVaoActif,
  LONGUEUR_MIN_MOTIF_DEROGATION,
  LONGUEUR_MIN_MOTIF_REVOCATION,
  MAX_FICHIERS_ETUDE,
  regrouperVersionsParNumero,
  verdictPourEtape,
} from "../regles";
import {
  ETAPES_VISA,
  type AvisVisaDecision,
  type AvisVisaEtude,
  type DossierEtude,
  type EtapeVisa,
} from "../types";
import {
  ActionsFichierEtude,
  VisionneuseFichierEtude,
  type CibleApercuEtude,
} from "./VisionneuseFichierEtude";

const EXTENSIONS_LIVRABLE = [".pdf", ".dwg"] as const;
const EXTENSIONS_JUSTIFICATIF = [".pdf", ".dwg", ".jpg", ".jpeg", ".png", ".webp"] as const;

const CARTES_VERDICT_VISA = [
  {
    code: "VSO" as const,
    icone: CheckCircle2,
    classeActif: "border-succes bg-succes-fond",
    classeIcone: "text-succes",
  },
  {
    code: "VAO" as const,
    icone: CircleAlert,
    classeActif: "border-avertissement bg-avertissement-fond",
    classeIcone: "text-avertissement",
  },
  {
    code: "REFUSE" as const,
    icone: XCircle,
    classeActif: "border-erreur bg-erreur-fond",
    classeIcone: "text-erreur",
  },
] as const;

function Ast() {
  return (
    <span className="ml-0.5 text-erreur" aria-hidden="true">
      *
    </span>
  );
}

function extraireMessageErreur(e: unknown, repli: string): string {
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

export function iconeVerdictVisa(verdict: AvisVisaEtude | "EN_ATTENTE") {
  switch (verdict) {
    case "VSO":
    case "LEVEE_RESERVES":
      return { icone: CheckCircle2, ton: "succes" as VarianteBadge };
    case "VAO":
      return { icone: FileCheck2, ton: "avertissement" as VarianteBadge };
    case "REFUSE":
      return { icone: XCircle, ton: "erreur" as VarianteBadge };
    default:
      return { icone: Clock, ton: "neutre" as VarianteBadge };
  }
}

export function iconeStatutDossier(statut: DossierEtude["statut"]) {
  switch (statut) {
    case "VALIDEE_BPE":
      return { icone: ShieldCheck, ton: "succes" as VarianteBadge };
    case "FOURNIE_MOA":
      return { icone: CheckCircle2, ton: "succes" as VarianteBadge };
    case "RESERVES_A_LEVER":
      return { icone: CircleAlert, ton: "avertissement" as VarianteBadge };
    case "A_REPRENDRE":
      return { icone: XCircle, ton: "erreur" as VarianteBadge };
    case "EN_COURS_VISAS":
      return { icone: Clock, ton: "information" as VarianteBadge };
    case "BROUILLON":
    default:
      return { icone: FilePen, ton: "neutre" as VarianteBadge };
  }
}

export function varianteStatutDossier(statut: DossierEtude["statut"]): VarianteBadge {
  switch (statut) {
    case "VALIDEE_BPE":
    case "FOURNIE_MOA":
      return "succes";
    case "A_REPRENDRE":
      return "erreur";
    case "RESERVES_A_LEVER":
      return "avertissement";
    case "EN_COURS_VISAS":
      return "information";
    default:
      return "neutre";
  }
}

interface Props {
  projet: Projet;
  dossier: DossierEtude;
  modifiable: boolean;
  peutGerer: boolean;
  onModifier: () => void;
  onFermer: () => void;
  onMaj: () => Promise<void>;
}

export function TiroirExamenDossierEtude({
  projet,
  dossier,
  modifiable,
  peutGerer,
  onModifier,
  onFermer,
  onMaj,
}: Props) {
  const t = useTranslations("etudes.visas");
  const tGenerique = useTranslations("uiGenerique");
  const { peutSurProjet } = useDroits();

  const estPublic = projet.natureProjet === "PUBLIC";
  const [apercuActif, setApercuActif] = useState<CibleApercuEtude | null>(null);

  // Formulaire visa
  const [avis, setAvis] = useState<AvisVisaDecision | "">("");
  const [dateDecision, setDateDecision] = useState(() => new Date().toISOString().slice(0, 10));
  const [commentaireVisa, setCommentaireVisa] = useState("");
  const [fichiersJustifVisa, setFichiersJustifVisa] = useState<File[]>([]);
  const [estVisaTiers, setEstVisaTiers] = useState(false);
  const [auteurNomTiers, setAuteurNomTiers] = useState("");

  // Formulaire levée des réserves VAO
  const [dateLevee, setDateLevee] = useState(() => new Date().toISOString().slice(0, 10));
  const [commentaireLevee, setCommentaireLevee] = useState("");
  const [fichiersJustifLevee, setFichiersJustifLevee] = useState<File[]>([]);
  const [estLeveeTiers, setEstLeveeTiers] = useState(false);
  const [auteurNomLeveeTiers, setAuteurNomLeveeTiers] = useState("");

  // Formulaire nouvelle révision (ouvert d'emblée uniquement quand le dossier est à reprendre)
  const [revisionOuverte, setRevisionOuverte] = useState(dossier.statut === "A_REPRENDRE");
  const [fichiersRevision, setFichiersRevision] = useState<File[]>([]);
  const [noteRevision, setNoteRevision] = useState("");

  // Formulaire dérogation & révocation
  const [derogationFormOuvert, setDerogationFormOuvert] = useState(false);
  const [motifDerogation, setMotifDerogation] = useState("");
  const [fichiersAccordMoa, setFichiersAccordMoa] = useState<File[]>([]);
  const [revocationId, setRevocationId] = useState<string | null>(null);
  const [motifRevocation, setMotifRevocation] = useState("");

  // Erreurs affichées au pied de chaque bloc d'action concerné
  const [erreurVisa, setErreurVisa] = useState<string | null>(null);
  const [erreurLevee, setErreurLevee] = useState<string | null>(null);
  const [erreurRevision, setErreurRevision] = useState<string | null>(null);
  const [erreurDerogation, setErreurDerogation] = useState<string | null>(null);
  const [erreurRevocation, setErreurRevocation] = useState<string | null>(null);

  const peutEnregistrerVisaTiers = peutSurProjet(
    PERMISSIONS.ETUDES_ENREGISTRER_VISA_TIERS,
    projet,
  );

  const etapeVisaActive: EtapeVisa | null =
    dossier.statut === "EN_COURS_VISAS" &&
    (dossier.etapeCourante === "NORMALISATION" || dossier.etapeCourante === "MOE")
      ? dossier.etapeCourante
      : null;

  const etapeReservesActive: EtapeVisa | null =
    dossier.statut === "RESERVES_A_LEVER" &&
    (dossier.etapeCourante === "NORMALISATION" || dossier.etapeCourante === "MOE")
      ? dossier.etapeCourante
      : null;

  const peutViser = (etape: EtapeVisa | null) =>
    modifiable &&
    etape !== null &&
    ((etape === "NORMALISATION" &&
      (peutSurProjet(PERMISSIONS.ETUDES_VISER_NORMALISATION, projet) ||
        peutEnregistrerVisaTiers)) ||
      (etape === "MOE" &&
        (peutSurProjet(PERMISSIONS.ETUDES_VISER_MOE, projet) ||
          peutEnregistrerVisaTiers)));

  const peutViserEtape = peutViser(etapeVisaActive);
  const peutLeverReserves = peutViser(etapeReservesActive);

  const peutDeposerRevision =
    modifiable &&
    !dossier.fournieParMoa &&
    (peutSurProjet(PERMISSIONS.ETUDES_DEPOSER, projet) ||
      peutSurProjet(PERMISSIONS.ETUDES_GERER, projet));

  const peutGererDerogation =
    modifiable &&
    estPublic &&
    peutSurProjet(PERMISSIONS.ETUDES_DEROGER_VERROU, projet);

  const peutAccorderDerogation = peutGererDerogation && dossier.estVerrouilleTravaux;

  const vaoCourant = dernierVaoActif(dossier);

  function refuserLivrable(f: File): string | null {
    const code = codeErreurFichierEtude(f, EXTENSIONS_LIVRABLE);
    return code ? t(`fichiers.erreurs.${code}`, { extensions: ".pdf, .dwg" }) : null;
  }

  function refuserJustificatif(f: File): string | null {
    const code = codeErreurFichierEtude(f, EXTENSIONS_JUSTIFICATIF);
    return code
      ? t(`fichiers.erreurs.${code}`, { extensions: ".pdf, .dwg, .jpg, .png" })
      : null;
  }

  const mutationVisa = useMutation({
    mutationFn: () => {
      setErreurVisa(null);
      if (!etapeVisaActive || !avis) throw new Error(t("examen.verdictRequis"));
      if ((avis === "VAO" || avis === "REFUSE") && !commentaireVisa.trim()) {
        throw new Error(t("examen.observationRequise"));
      }
      if (estPublic && fichiersJustifVisa.length === 0) {
        throw new Error(t("erreurs.justificatifRequisPublic"));
      }
      if (estVisaTiers && !auteurNomTiers.trim()) {
        throw new Error(t("examen.signataireTiersRequis"));
      }
      return enregistrerVisaEtude(projet.id, dossier.id, {
        etape: etapeVisaActive,
        avis,
        dateDecision,
        commentaire: commentaireVisa,
        justificatifsFichiers: fichiersJustifVisa,
        estVisaTiers,
        auteurNom: estVisaTiers ? auteurNomTiers : undefined,
      });
    },
    onSuccess: async () => {
      setAvis("");
      setCommentaireVisa("");
      setFichiersJustifVisa([]);
      setEstVisaTiers(false);
      setAuteurNomTiers("");
      setErreurVisa(null);
      toast.success(
        t("examen.visaEnregistre", {
          etape: etapeVisaActive ? t(`etapes.${etapeVisaActive}`) : "",
        }),
      );
      await onMaj();
    },
    onError: (e) => setErreurVisa(extraireMessageErreur(e, t("erreurs.generique"))),
  });

  const mutationLevee = useMutation({
    mutationFn: () => {
      setErreurLevee(null);
      if (!commentaireLevee.trim()) {
        throw new Error(t("leveeReserves.commentaireRequis"));
      }
      if (estPublic && fichiersJustifLevee.length === 0) {
        throw new Error(t("erreurs.justificatifRequisPublic"));
      }
      if (estLeveeTiers && !auteurNomLeveeTiers.trim()) {
        throw new Error(t("examen.signataireTiersRequis"));
      }
      return leverReservesEtude(projet.id, dossier.id, {
        dateDecision: dateLevee,
        commentaire: commentaireLevee,
        justificatifsFichiers: fichiersJustifLevee,
        estVisaTiers: estLeveeTiers,
        auteurNom: estLeveeTiers ? auteurNomLeveeTiers : undefined,
      });
    },
    onSuccess: async () => {
      setCommentaireLevee("");
      setFichiersJustifLevee([]);
      setEstLeveeTiers(false);
      setAuteurNomLeveeTiers("");
      setErreurLevee(null);
      toast.success(t("leveeReserves.succes"));
      await onMaj();
    },
    onError: (e) => setErreurLevee(extraireMessageErreur(e, t("erreurs.generique"))),
  });

  const mutationRevision = useMutation({
    mutationFn: () => {
      setErreurRevision(null);
      if (fichiersRevision.length === 0) throw new Error(t("erreurs.fichierRequis"));
      return deposerVersionEtude(projet.id, dossier.id, {
        fichiers: fichiersRevision,
        commentaire: noteRevision,
      });
    },
    onSuccess: async (maj) => {
      setFichiersRevision([]);
      setNoteRevision("");
      setRevisionOuverte(false);
      setErreurRevision(null);
      toast.success(
        t("examen.revisionAjoutee", {
          indice: `v${maj.versionCourante?.numero ?? 1}`,
        }),
      );
      await onMaj();
    },
    onError: (e) => setErreurRevision(extraireMessageErreur(e, t("erreurs.generique"))),
  });

  const mutationDerogation = useMutation({
    mutationFn: () => {
      setErreurDerogation(null);
      if (motifDerogation.trim().length < LONGUEUR_MIN_MOTIF_DEROGATION) {
        throw new Error(t("derogation.motifCourt"));
      }
      if (fichiersAccordMoa.length === 0) {
        throw new Error(t("derogation.accordRequis"));
      }
      return accorderDerogationEtude(projet.id, dossier.id, {
        motif: motifDerogation,
        accordsMoaFichiers: fichiersAccordMoa,
      });
    },
    onSuccess: async () => {
      setMotifDerogation("");
      setFichiersAccordMoa([]);
      setDerogationFormOuvert(false);
      setErreurDerogation(null);
      toast.success(t("derogation.succes"));
      await onMaj();
    },
    onError: (e) => setErreurDerogation(extraireMessageErreur(e, t("erreurs.generique"))),
  });

  const mutationRevocation = useMutation({
    mutationFn: (derogationId: string) => {
      setErreurRevocation(null);
      if (motifRevocation.trim().length < LONGUEUR_MIN_MOTIF_REVOCATION) {
        throw new Error(t("derogation.motifRevocationCourt"));
      }
      return revoquerDerogationEtude(projet.id, dossier.id, derogationId, motifRevocation);
    },
    onSuccess: async () => {
      setRevocationId(null);
      setMotifRevocation("");
      setErreurRevocation(null);
      toast.success(t("derogation.revoqueeSucces"));
      await onMaj();
    },
    onError: (e) => setErreurRevocation(extraireMessageErreur(e, t("erreurs.generique"))),
  });

  const suivi = dossier.suiviDelai;
  const cfgStatutDossier = iconeStatutDossier(dossier.statut);
  const IconeStatutDossier = cfgStatutDossier.icone;

  return (
    <>
      <TiroirFormulaire
        ouverte={!apercuActif}
        onFermer={onFermer}
        taille="xl"
        afficherValidation={false}
        afficherMentionObligatoire={
          peutViserEtape ||
          peutLeverReserves ||
          (peutDeposerRevision && revisionOuverte) ||
          (peutAccorderDerogation && derogationFormOuvert) ||
          revocationId !== null
        }
        libelleAnnuler={tGenerique("fermer")}
        titre={t("examen.titre", { code: dossier.reference })}
        description={dossier.titre}
      >
        {/* Bandeau de synthèse & bouton Modifier */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge
              variante={varianteStatutDossier(dossier.statut)}
              icone={<IconeStatutDossier aria-hidden="true" />}
            >
              {t(`statuts.${dossier.statut}`)}
            </Badge>
            {dossier.versionCourante && (
              <Badge variante="neutre">{`v${dossier.versionCourante.numero}`}</Badge>
            )}
            {dossier.tiersBetNom && (
              <Badge variante="neutre" icone={<Building2 aria-hidden="true" />}>
                {dossier.tiersBetNom}
              </Badge>
            )}
            {dossier.demarreSousDerogation && (
              <Badge variante="avertissement">{t("badges.sousDerogation")}</Badge>
            )}
            {suivi.estEnRetardInstruction ? (
              <Badge variante="erreur" icone={<Clock aria-hidden="true" />}>
                {t("delai.badgeRetard", { jours: suivi.joursRetardInstruction })}
              </Badge>
            ) : suivi.dateEcheanceInstruction ? (
              <Badge variante="neutre" icone={<Clock aria-hidden="true" />}>
                {t("delai.badgeEcheance", {
                  date: formaterDate(suivi.dateEcheanceInstruction),
                })}
              </Badge>
            ) : null}
          </div>
          {peutGerer && (
            <Button type="button" variant="outline" size="sm" onClick={onModifier}>
              <Pencil className="size-3.5" aria-hidden="true" />
              {t("actions.modifier")}
            </Button>
          )}
        </div>

        {/* Pièces principales consultables (version courante / plans BPE fusionnés si identiques, justificatifs MOA) */}
        <div className="flex flex-col gap-2.5 rounded-cadre border border-solid border-neutral-200 bg-neutral-50/70 p-3.5">
          <span className="text-sm font-semibold text-neutral-900">
            {t("fichiers.sectionTitre")}
          </span>

          {(() => {
            const fichiersCourants = dossier.versionCourante?.fichiers ?? [];
            const docsBpe = dossier.documentsBpe;
            const bpeCouvreCourants =
              docsBpe.length > 0 &&
              fichiersCourants.length > 0 &&
              fichiersCourants.every((fc) =>
                docsBpe.some(
                  (bpe) =>
                    bpe.documentId === fc.documentId ||
                    (Boolean(bpe.nomFichier) && bpe.nomFichier === fc.nomFichier),
                ),
              );

            return (
              <>
                {fichiersCourants.length > 0 && !bpeCouvreCourants ? (
                  <div className="flex flex-col gap-2">
                    {dossier.versionCourante && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500">
                        <span>
                          {t("fichiers.versionCouranteMeta", {
                            indice: `v${dossier.versionCourante.numero}`,
                            date: dossier.versionCourante.deposeLe
                              ? formaterDate(dossier.versionCourante.deposeLe)
                              : ABSENT,
                          })}
                        </span>
                        {fichiersCourants.length > 1 && (
                          <Badge variante="neutre">
                            {t("fichiers.compteurPieces", { nombre: fichiersCourants.length })}
                          </Badge>
                        )}
                      </div>
                    )}
                    {fichiersCourants.map((piece) => (
                      <div
                        key={piece.documentId}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-neutral-200 bg-neutral-0 px-3 py-2"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                          <FileText
                            className="size-4 shrink-0 text-primary-600"
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <p className="m-0 truncate text-sm font-medium text-neutral-900">
                              {piece.nomFichier ||
                                `v${dossier.versionCourante?.numero ?? 1}`}
                            </p>
                            {piece.taille > 0 && (
                              <p className="m-0 text-xs text-neutral-500 tabular-nums">
                                {formaterTailleFichier(piece.taille)}
                              </p>
                            )}
                          </div>
                        </div>
                        <ActionsFichierEtude
                          projetId={projet.id}
                          dossierId={dossier.id}
                          documentId={piece.documentId}
                          versionId={piece.versionId}
                          nom={`${dossier.reference} (v${dossier.versionCourante?.numero ?? 1}) — ${piece.nomFichier}`}
                          nomFichier={
                            piece.nomFichier ||
                            `${dossier.reference}_v${dossier.versionCourante?.numero ?? 1}.pdf`
                          }
                          mimeType={piece.mimeType}
                          onConsulter={setApercuActif}
                        />
                      </div>
                    ))}
                  </div>
                ) : fichiersCourants.length === 0 && docsBpe.length === 0 ? (
                  <p className="m-0 text-xs text-neutral-500">{t("fichiers.aucunLivrable")}</p>
                ) : null}

                {docsBpe.length > 0 && (
                  <div className="flex flex-col gap-2 rounded-md border border-succes/30 bg-succes/5 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <ShieldCheck className="size-4 shrink-0 text-succes" aria-hidden="true" />
                        <span className="text-xs font-semibold text-succes">
                          {docsBpe.length > 1
                            ? t("examen.plansBpeLibelle")
                            : t("examen.planBpeLibelle")}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {bpeCouvreCourants && dossier.versionCourante && (
                          <span className="text-xs text-neutral-500">
                            {t("fichiers.versionCouranteMeta", {
                              indice: `v${dossier.versionCourante.numero}`,
                              date: dossier.versionCourante.deposeLe
                                ? formaterDate(dossier.versionCourante.deposeLe)
                                : ABSENT,
                            })}
                          </span>
                        )}
                        {docsBpe.length > 1 && (
                          <Badge variante="succes">
                            {t("fichiers.compteurPieces", { nombre: docsBpe.length })}
                          </Badge>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      {docsBpe.map((bpe) => (
                        <div
                          key={bpe.documentId}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-succes/20 bg-neutral-0 px-3 py-2"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="m-0 truncate text-sm font-medium text-neutral-900">
                              {bpe.nomFichier || t("examen.planBpeLibelle")}
                            </p>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              {bpe.taille > 0 && (
                                <span className="text-xs text-neutral-500 tabular-nums">
                                  {formaterTailleFichier(bpe.taille)}
                                </span>
                              )}
                              <Link
                                href={`/projets/${projet.id}/documents?doc=${bpe.documentId}`}
                                className="inline-flex items-center gap-1 text-xs font-medium text-primary-700 underline-offset-2 hover:underline"
                              >
                                <ExternalLink className="size-3" aria-hidden="true" />
                                {t("examen.ouvrirPlanBpe")}
                              </Link>
                            </div>
                          </div>
                          <ActionsFichierEtude
                            projetId={projet.id}
                            dossierId={dossier.id}
                            documentId={bpe.documentId}
                            nom={`${dossier.reference} (BPE) — ${bpe.nomFichier}`}
                            nomFichier={bpe.nomFichier || `${dossier.reference}_BPE.pdf`}
                            mimeType={bpe.mimeType}
                            onConsulter={setApercuActif}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            );
          })()}

          {dossier.justificatifsMoa.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-neutral-500">
                  {t("examen.justificatifMoaLibelle")}
                </span>
                {dossier.justificatifsMoa.length > 1 && (
                  <Badge variante="neutre">
                    {t("fichiers.compteurPieces", {
                      nombre: dossier.justificatifsMoa.length,
                    })}
                  </Badge>
                )}
              </div>
              {dossier.justificatifsMoa.map((justif) => (
                <div
                  key={justif.documentId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-neutral-200 bg-neutral-0 px-3 py-2"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <FileCheck2
                      className="size-4 shrink-0 text-neutral-600"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="m-0 truncate text-xs font-medium text-neutral-800">
                        {justif.nomFichier || t("examen.justificatifMoaLibelle")}
                      </p>
                      {justif.taille > 0 && (
                        <p className="m-0 text-[11px] text-neutral-500 tabular-nums">
                          {formaterTailleFichier(justif.taille)}
                        </p>
                      )}
                    </div>
                  </div>
                  <ActionsFichierEtude
                    projetId={projet.id}
                    dossierId={dossier.id}
                    documentId={justif.documentId}
                    nom={`${dossier.reference} — ${justif.nomFichier || t("depot.justificatifMoa")}`}
                    nomFichier={justif.nomFichier || `${dossier.reference}_MOA.pdf`}
                    mimeType={justif.mimeType}
                    onConsulter={setApercuActif}
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Portée du verrou marché public & tâches travaux effectivement bloquées (masqué si étude fournie MOA) */}
        {estPublic && !dossier.fournieParMoa && (
          <div className="flex flex-col gap-2 rounded-cadre border border-solid border-neutral-200 bg-neutral-0 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-sm font-semibold text-neutral-900">
                <Lock className="size-4 text-neutral-600" aria-hidden="true" />
                {t("verrou.titreSection")}
              </span>
              <Badge variante="neutre">{t(`portees.${dossier.porteeVerrou}`)}</Badge>
            </div>

            {dossier.avertissementVerrouSansCible ? (
              <Alert variant="avertissement">
                <TriangleAlert className="size-4" aria-hidden="true" />
                <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                  <span>{t("verrou.avertissementSansCible")}</span>
                  {peutGerer && (
                    <Button type="button" variant="outline" size="sm" onClick={onModifier}>
                      {t("verrou.definirCibles")}
                    </Button>
                  )}
                </AlertDescription>
              </Alert>
            ) : dossier.porteeVerrou === "GLOBALE" ? (
              <p className="m-0 text-xs text-neutral-600">
                {dossier.estVerrouilleTravaux
                  ? t("verrou.globalActif")
                  : t("verrou.globalLeve")}
              </p>
            ) : (
              <div className="flex flex-col gap-1.5">
                <p className="m-0 text-xs text-neutral-600">
                  {dossier.estVerrouilleTravaux
                    ? t("verrou.tachesVerrouillees", {
                        nombre: dossier.elementsTravauxBloques.length,
                      })
                    : t("verrou.tachesCouvertesLevees", {
                        nombre: dossier.elementsTravauxBloques.length,
                      })}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {dossier.elementsTravauxBloques.map((el) => (
                    <Badge key={el.id} variante={dossier.estVerrouilleTravaux ? "avertissement" : "neutre"}>
                      {el.code ? `${el.code} · ${el.libelle}` : el.libelle}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Chaîne des 2 étapes de visa après dépôt BET (non applicable si étude fournie MOA) */}
        {dossier.fournieParMoa ? (
          <div className="flex items-start gap-2.5 rounded-cadre border border-succes/30 bg-succes-fond px-3.5 py-2.5 text-sm text-succes">
            <FileCheck2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{t("examen.fournieMoaSansCircuit")}</span>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {ETAPES_VISA.map((itemEtape) => {
              const verdict = verdictPourEtape(dossier, itemEtape);
              const cfg = iconeVerdictVisa(verdict);
              const actif = etapeVisaActive === itemEtape;
              const enReserves = etapeReservesActive === itemEtape;
              return (
                <div
                  key={itemEtape}
                  className={cn(
                    "flex flex-col gap-1.5 rounded-cadre border border-solid p-2.5",
                    enReserves
                      ? "border-avertissement bg-avertissement/10"
                      : actif
                        ? "border-primary-500 bg-primary-50/70"
                        : "border-neutral-200 bg-neutral-0",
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
                  <span className="text-[11px] text-neutral-600">
                    {enReserves ? t("statuts.RESERVES_A_LEVER") : t(`verdictsCourts.${verdict}`)}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* Bloc VAO — Réserves à lever (bloquant jusqu'à v+1 ou confirmation explicite) */}
        {etapeReservesActive && (
          <div className="flex flex-col gap-3 rounded-cadre border border-solid border-avertissement/60 bg-avertissement/5 p-3.5">
            <Alert variant="avertissement">
              <TriangleAlert className="size-4" aria-hidden="true" />
              <AlertTitle>
                {t("leveeReserves.alerteTitre")}
              </AlertTitle>
              <AlertDescription className="flex flex-col gap-1">
                <span>{t("leveeReserves.alerteDescription")}</span>
                {vaoCourant?.commentaire && (
                  <span className="font-medium text-neutral-900">
                    {t("leveeReserves.observationsVao", { texte: vaoCourant.commentaire })}
                  </span>
                )}
              </AlertDescription>
            </Alert>

            {peutLeverReserves && (
              <div className="flex flex-col gap-3">
                <span className="text-sm font-semibold text-neutral-900">
                  {t("leveeReserves.formulaireTitre", {
                    etape: t(`etapes.${etapeReservesActive}`),
                  })}
                </span>

                <div className="flex flex-col gap-1.5">
                  <Label>
                    {t("leveeReserves.dateDecision")}
                    <Ast />
                  </Label>
                  <SelecteurDate
                    valeur={dateLevee}
                    onChange={setDateLevee}
                    disabled={mutationLevee.isPending}
                  />
                </div>

                {peutEnregistrerVisaTiers && (
                  <div className="flex flex-col gap-2 rounded-md border border-neutral-200 bg-neutral-0 p-2.5">
                    <label className="flex cursor-pointer items-center gap-2 text-sm text-neutral-800">
                      <Checkbox
                        checked={estLeveeTiers}
                        onCheckedChange={(c) => setEstLeveeTiers(c === true)}
                      />
                      <span>{t("examen.visaTiersCase")}</span>
                    </label>
                    {estLeveeTiers && (
                      <div className="flex flex-col gap-1">
                        <Label>
                          {t("examen.signataireTiers")}
                          <Ast />
                        </Label>
                        <Input
                          value={auteurNomLeveeTiers}
                          placeholder={t("examen.signataireTiersPlaceholder")}
                          onChange={(e) => setAuteurNomLeveeTiers(e.target.value)}
                        />
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-col gap-1.5">
                  <Label>
                    {t("leveeReserves.justificatif")}
                    {estPublic && <Ast />}
                  </Label>
                  <ZoneDepotFichiers
                    fichiers={fichiersJustifLevee}
                    onChange={setFichiersJustifLevee}
                    multiple
                    maximum={MAX_FICHIERS_ETUDE}
                    accept=".pdf,.dwg,.jpg,.jpeg,.png,.webp"
                    refuser={refuserJustificatif}
                    consigne={t("fichiers.consigneJustificatif")}
                    disabled={mutationLevee.isPending}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label>
                    {t("leveeReserves.commentaire")}
                    <Ast />
                  </Label>
                  <Textarea
                    rows={2}
                    value={commentaireLevee}
                    className="bg-neutral-0"
                    placeholder={t("leveeReserves.commentairePlaceholder")}
                    onChange={(e) => setCommentaireLevee(e.target.value)}
                  />
                </div>

                {erreurLevee && (
                  <Alert variant="erreur">
                    <CircleAlert className="size-4" aria-hidden="true" />
                    <AlertDescription>{erreurLevee}</AlertDescription>
                  </Alert>
                )}

                <div className="flex justify-end">
                  <Button
                    type="button"
                    size="sm"
                    disabled={mutationLevee.isPending}
                    onClick={() => mutationLevee.mutate()}
                  >
                    {mutationLevee.isPending && (
                      <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                    )}
                    {t("leveeReserves.valider")}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Formulaire de visa de l'étape active */}
        {peutViserEtape && etapeVisaActive && (
          <div className="flex flex-col gap-3 rounded-cadre border border-solid border-neutral-200 bg-neutral-50/70 p-3.5">
            <span className="text-sm font-semibold text-neutral-900">
              {t(`etapes.${etapeVisaActive}`)}
            </span>

            <div className="flex flex-col gap-1.5">
              <Label>
                {t("examen.verdict")}
                <Ast />
              </Label>
              <div
                role="radiogroup"
                aria-label={t("examen.verdict")}
                className="grid grid-cols-1 gap-2 sm:grid-cols-3"
              >
                {CARTES_VERDICT_VISA.map(({ code, icone: IconeVerdict, classeActif, classeIcone }) => {
                  const actif = avis === code;
                  return (
                    <button
                      key={code}
                      type="button"
                      role="radio"
                      aria-checked={actif}
                      onClick={() => {
                        setAvis(code);
                        setErreurVisa(null);
                      }}
                      className={cn(
                        "flex cursor-pointer items-start gap-2 rounded-cadre border border-solid p-2.5 text-left transition-colors",
                        actif
                          ? classeActif
                          : "border-neutral-200 bg-neutral-0 hover:bg-neutral-50",
                      )}
                    >
                      <IconeVerdict
                        className={cn(
                          "mt-0.5 size-4 shrink-0",
                          actif ? classeIcone : "text-neutral-400",
                        )}
                        aria-hidden="true"
                      />
                      <span className="flex flex-col gap-0.5">
                        <span className="text-sm font-semibold text-neutral-900">
                          {t(`verdictsCourts.${code}`)}
                        </span>
                        <span className="text-xs text-neutral-600">
                          {t(`verdictsDescriptions.${code}`)}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-1.5 sm:max-w-xs">
              <Label>
                {t("examen.dateDecision")}
                <Ast />
              </Label>
              <SelecteurDate
                valeur={dateDecision}
                onChange={setDateDecision}
                disabled={mutationVisa.isPending}
              />
            </div>

            {avis === "VAO" && (
              <Alert variant="information">
                <CircleAlert className="size-4" aria-hidden="true" />
                <AlertDescription>{t("examen.infoVaoBloquant")}</AlertDescription>
              </Alert>
            )}

            {peutEnregistrerVisaTiers && (
              <div className="flex flex-col gap-2 rounded-md border border-neutral-200 bg-neutral-0 p-2.5">
                <label className="flex cursor-pointer items-center gap-2 text-sm text-neutral-800">
                  <Checkbox
                    checked={estVisaTiers}
                    onCheckedChange={(c) => setEstVisaTiers(c === true)}
                  />
                  <span>{t("examen.visaTiersCase")}</span>
                </label>
                {estVisaTiers && (
                  <div className="flex flex-col gap-1">
                    <Label>
                      {t("examen.signataireTiers")}
                      <Ast />
                    </Label>
                    <Input
                      value={auteurNomTiers}
                      placeholder={t("examen.signataireTiersPlaceholder")}
                      onChange={(e) => setAuteurNomTiers(e.target.value)}
                    />
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <Label>
                {t("examen.justificatif")}
                {estPublic && <Ast />}
              </Label>
              <ZoneDepotFichiers
                fichiers={fichiersJustifVisa}
                onChange={setFichiersJustifVisa}
                multiple
                maximum={MAX_FICHIERS_ETUDE}
                accept=".pdf,.dwg,.jpg,.jpeg,.png,.webp"
                refuser={refuserJustificatif}
                consigne={t("fichiers.consigneJustificatif")}
                disabled={mutationVisa.isPending}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label>
                {t("examen.observation")}
                {(avis === "VAO" || avis === "REFUSE") && <Ast />}
              </Label>
              <Textarea
                rows={2}
                value={commentaireVisa}
                className="bg-neutral-0"
                placeholder={t("examen.observationPlaceholder")}
                onChange={(e) => setCommentaireVisa(e.target.value)}
              />
            </div>

            {erreurVisa && (
              <Alert variant="erreur">
                <CircleAlert className="size-4" aria-hidden="true" />
                <AlertDescription>{erreurVisa}</AlertDescription>
              </Alert>
            )}

            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                disabled={mutationVisa.isPending}
                onClick={() => mutationVisa.mutate()}
              >
                {mutationVisa.isPending && (
                  <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                )}
                {t("examen.enregistrerVisa")}
              </Button>
            </div>
          </div>
        )}

        {/* Nouvelle révision (dépliée d'emblée si À reprendre, repliable sinon) */}
        {peutDeposerRevision && (
          <>
            <Separator />
            <div className="flex flex-col gap-3 rounded-cadre border border-solid border-neutral-200 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-sm font-semibold text-neutral-900">
                  <Upload className="size-4 text-neutral-600" aria-hidden="true" />
                  {t("examen.depotRevisionTitre", {
                    indice: `v${(dossier.versionCourante?.numero ?? 0) + 1}`,
                  })}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setRevisionOuverte((o) => !o);
                    setErreurRevision(null);
                  }}
                >
                  {revisionOuverte ? (
                    <>
                      <ChevronUp className="size-3.5" aria-hidden="true" />
                      {t("examen.replierFormulaire")}
                    </>
                  ) : (
                    <>
                      <ChevronDown className="size-3.5" aria-hidden="true" />
                      {t("examen.deplierRevision")}
                    </>
                  )}
                </Button>
              </div>

              {revisionOuverte && (
                <>
                  <p className="m-0 text-xs text-neutral-600">
                    {dossier.statut === "VALIDEE_BPE"
                      ? t("examen.avertissementResetPostBpe")
                      : t("examen.avertissementResetVisas")}
                  </p>
                  <div className="flex flex-col gap-1.5">
                    <Label>
                      {t("examen.fichier")}
                      <Ast />
                    </Label>
                    <ZoneDepotFichiers
                      fichiers={fichiersRevision}
                      onChange={setFichiersRevision}
                      multiple
                      maximum={MAX_FICHIERS_ETUDE}
                      accept=".pdf,.dwg"
                      refuser={refuserLivrable}
                      consigne={t("fichiers.consigneLivrable")}
                      disabled={mutationRevision.isPending}
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="etude-note-revision">{t("examen.commentaire")}</Label>
                    <Textarea
                      id="etude-note-revision"
                      rows={2}
                      value={noteRevision}
                      placeholder={t("examen.commentairePlaceholder")}
                      onChange={(e) => setNoteRevision(e.target.value)}
                    />
                  </div>
                  {erreurRevision && (
                    <Alert variant="erreur">
                      <CircleAlert className="size-4" aria-hidden="true" />
                      <AlertDescription>{erreurRevision}</AlertDescription>
                    </Alert>
                  )}
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      size="sm"
                      variant={dossier.statut === "A_REPRENDRE" ? "default" : "outline"}
                      disabled={mutationRevision.isPending}
                      onClick={() => mutationRevision.mutate()}
                    >
                      {mutationRevision.isPending ? (
                        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Upload className="size-4" aria-hidden="true" />
                      )}
                      {t("examen.validerRevision")}
                    </Button>
                  </div>
                </>
              )}
            </div>
          </>
        )}

        {/* Dérogation Direction (marché public uniquement) */}
        {estPublic && (dossier.derogations.length > 0 || peutAccorderDerogation) && (
          <>
            <Separator />
            <div className="flex flex-col gap-3 rounded-cadre border border-solid border-neutral-200 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="size-4 text-avertissement" aria-hidden="true" />
                  <span className="text-sm font-semibold text-neutral-900">
                    {t("derogation.titre")}
                  </span>
                </div>
                {peutAccorderDerogation && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setDerogationFormOuvert((o) => !o);
                      setErreurDerogation(null);
                    }}
                  >
                    {derogationFormOuvert ? (
                      <>
                        <ChevronUp className="size-3.5" aria-hidden="true" />
                        {t("examen.replierFormulaire")}
                      </>
                    ) : (
                      <>
                        <ChevronDown className="size-3.5" aria-hidden="true" />
                        {t("derogation.ouvrirFormulaire")}
                      </>
                    )}
                  </Button>
                )}
              </div>
              {dossier.derogations.map((der) => (
                <div
                  key={der.id}
                  className={cn(
                    "flex flex-col gap-2 rounded-cadre border border-solid p-3 text-xs",
                    der.estActive
                      ? "border-avertissement/60 bg-avertissement/5"
                      : "border-neutral-200 bg-neutral-50/70",
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge
                      variante={
                        der.estActive ? "avertissement" : der.estRevoquee ? "erreur" : "succes"
                      }
                    >
                      {der.estActive
                        ? t("badges.sousDerogation")
                        : der.estRevoquee
                          ? t("derogation.badgeRevoquee")
                          : t("derogation.badgeClotureeBpe")}
                    </Badge>
                    <span className="text-neutral-500 tabular-nums">
                      {`${der.accordeParNom} · ${formaterDate(der.accordeLe)}`}
                    </span>
                  </div>
                  <p className="m-0 text-neutral-800">{der.motif}</p>
                  {!der.estActive && der.clotureeLe && (
                    <p className="m-0 text-neutral-600">
                      {t("derogation.clotureDetail", {
                        date: formaterDate(der.clotureeLe),
                        auteur: der.clotureeParNom || ABSENT,
                        motif: der.motifCloture || ABSENT,
                      })}
                    </p>
                  )}
                  <div className="flex flex-col gap-1.5 pt-1">
                    {der.accordsMoa.map((accord) => (
                      <div
                        key={accord.documentId}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-neutral-200 bg-neutral-0 px-2.5 py-1.5"
                      >
                        <span className="min-w-0 flex-1 truncate text-neutral-700">
                          {accord.nomFichier || t("derogation.accordMoaCourt")}
                        </span>
                        <ActionsFichierEtude
                          projetId={projet.id}
                          dossierId={dossier.id}
                          documentId={accord.documentId}
                          nom={`${dossier.reference} — ${accord.nomFichier || t("derogation.accordMoaCourt")}`}
                          nomFichier={
                            accord.nomFichier || `${dossier.reference}_accord_MOA.pdf`
                          }
                          mimeType={accord.mimeType}
                          onConsulter={setApercuActif}
                        />
                      </div>
                    ))}
                    {der.estActive && peutGererDerogation && revocationId !== der.id && (
                      <div className="flex justify-end pt-0.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          onClick={() => {
                            setRevocationId(der.id);
                            setMotifRevocation("");
                            setErreurRevocation(null);
                          }}
                        >
                          <Ban className="size-3.5" aria-hidden="true" />
                          {t("derogation.revoquer")}
                        </Button>
                      </div>
                    )}
                  </div>
                  {revocationId === der.id && (
                    <div className="flex flex-col gap-2 rounded-md border border-erreur/30 bg-neutral-0 p-2.5">
                      <Label>
                        {t("derogation.motifRevocation")}
                        <Ast />
                      </Label>
                      <Textarea
                        rows={2}
                        value={motifRevocation}
                        placeholder={t("derogation.motifRevocationPlaceholder")}
                        onChange={(e) => setMotifRevocation(e.target.value)}
                      />
                      {erreurRevocation && (
                        <Alert variant="erreur">
                          <CircleAlert className="size-4" aria-hidden="true" />
                          <AlertDescription>{erreurRevocation}</AlertDescription>
                        </Alert>
                      )}
                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setRevocationId(null);
                            setErreurRevocation(null);
                          }}
                        >
                          {tGenerique("annuler")}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          disabled={mutationRevocation.isPending}
                          onClick={() => mutationRevocation.mutate(der.id)}
                        >
                          {mutationRevocation.isPending && (
                            <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                          )}
                          {t("derogation.confirmerRevocation")}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
              {peutAccorderDerogation && derogationFormOuvert && (
                <div className="flex flex-col gap-2.5">
                  <div className="flex flex-col gap-1.5">
                    <Label>
                      {t("derogation.motifChamp")}
                      <Ast />
                    </Label>
                    <Textarea
                      rows={3}
                      value={motifDerogation}
                      placeholder={t("derogation.motifPlaceholder")}
                      onChange={(e) => setMotifDerogation(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label>
                      {t("derogation.accordMoa")}
                      <Ast />
                    </Label>
                    <ZoneDepotFichiers
                      fichiers={fichiersAccordMoa}
                      onChange={setFichiersAccordMoa}
                      multiple
                      maximum={MAX_FICHIERS_ETUDE}
                      accept=".pdf,.jpg,.jpeg,.png,.webp"
                      refuser={refuserJustificatif}
                      consigne={t("fichiers.consigneAccordMoa")}
                      disabled={mutationDerogation.isPending}
                    />
                  </div>
                  {erreurDerogation && (
                    <Alert variant="erreur">
                      <CircleAlert className="size-4" aria-hidden="true" />
                      <AlertDescription>{erreurDerogation}</AlertDescription>
                    </Alert>
                  )}
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={mutationDerogation.isPending}
                      onClick={() => mutationDerogation.mutate()}
                    >
                      {mutationDerogation.isPending && (
                        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                      )}
                      {t("derogation.action")}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {/* Historique des visas & levées de réserves */}
        {dossier.visas.length > 0 && (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold text-neutral-900">
              {t("examen.historiqueVisas")}
            </span>
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {dossier.visas.map((v) => {
                const cfg = iconeVerdictVisa(v.avis);
                return (
                  <li
                    key={v.id}
                    className="flex flex-col gap-1.5 rounded-cadre border border-solid border-neutral-200 bg-neutral-0 px-3 py-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex flex-wrap items-center gap-1.5 font-medium text-neutral-900">
                        <Badge variante="neutre">{`v${v.numeroVersion}`}</Badge>
                        {t(`etapes.${v.etape}`)}
                        <IconeStatutTableau
                          icone={cfg.icone}
                          ton={cfg.ton}
                          libelle={t(`verdicts.${v.avis}`)}
                        />
                        <span className="text-neutral-600">{t(`verdictsCourts.${v.avis}`)}</span>
                      </span>
                      <span className="text-neutral-500 tabular-nums">
                        {formaterDate(v.dateDecision)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-neutral-500">
                      {v.auteurNom && <span>{v.auteurNom}</span>}
                      {v.estVisaTiers && (
                        <Badge variante="information" icone={<UserCheck aria-hidden="true" />}>
                          {t("examen.badgeVisaTiers")}
                        </Badge>
                      )}
                    </div>
                    {v.commentaire && <p className="m-0 text-neutral-700">{v.commentaire}</p>}
                    {v.justificatifs.length > 0 && (
                      <div className="flex flex-col gap-1.5 border-t border-neutral-100 pt-1.5">
                        {v.justificatifs.map((justif) => (
                          <div
                            key={justif.documentId}
                            className="flex flex-wrap items-center justify-between gap-2"
                          >
                            <span className="min-w-0 flex-1 truncate text-neutral-600">
                              {justif.nomFichier || t("examen.justificatifCourt")}
                            </span>
                            <ActionsFichierEtude
                              projetId={projet.id}
                              dossierId={dossier.id}
                              documentId={justif.documentId}
                              nom={`${dossier.reference} v${v.numeroVersion} — ${justif.nomFichier || t(`etapes.${v.etape}`)}`}
                              nomFichier={
                                justif.nomFichier || `${dossier.reference}_justificatif.pdf`
                              }
                              mimeType={justif.mimeType}
                              onConsulter={setApercuActif}
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {/* Historique des versions (affiché uniquement à partir de 2 versions distinctes) */}
        {(() => {
          const groupesVersions = regrouperVersionsParNumero(dossier.versions);
          if (groupesVersions.length <= 1) return null;
          return (
            <div className="flex flex-col gap-2">
              <span className="text-sm font-semibold text-neutral-900">
                {t("examen.historiqueRevisions")}
              </span>
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {groupesVersions.map((groupe) => (
                  <li
                    key={groupe.numero}
                    className="flex flex-col gap-2 rounded-cadre border border-solid border-neutral-200 bg-neutral-0 px-3 py-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex flex-wrap items-center gap-1.5 font-medium text-neutral-900">
                        <Badge variante="neutre">{`v${groupe.numero}`}</Badge>
                        {t("examen.versionGroupeTitre", { indice: `v${groupe.numero}` })}
                        {groupe.fichiers.length > 1 && (
                          <Badge variante="neutre">
                            {t("fichiers.compteurPieces", { nombre: groupe.fichiers.length })}
                          </Badge>
                        )}
                      </span>
                      <span className="text-neutral-500 tabular-nums">
                        {groupe.deposeLe ? formaterDate(groupe.deposeLe) : ABSENT}
                      </span>
                    </div>
                    {groupe.commentaire && (
                      <p className="m-0 text-neutral-600">{groupe.commentaire}</p>
                    )}
                    <div className="flex flex-col gap-1.5 border-t border-neutral-100 pt-1.5">
                      {groupe.fichiers.map((rev) => (
                        <div
                          key={`${rev.documentId ?? rev.id}-${rev.id}`}
                          className="flex flex-wrap items-center justify-between gap-2"
                        >
                          <div className="min-w-0 flex-1">
                            <span className="block truncate font-medium text-neutral-800">
                              {rev.nomFichier}
                            </span>
                            {rev.taille > 0 && (
                              <span className="text-[11px] text-neutral-500 tabular-nums">
                                {formaterTailleFichier(rev.taille)}
                              </span>
                            )}
                          </div>
                          {(rev.documentId || dossier.versionCourante?.documentId) && (
                            <ActionsFichierEtude
                              projetId={projet.id}
                              dossierId={dossier.id}
                              documentId={rev.documentId || dossier.versionCourante?.documentId || ""}
                              versionId={rev.id}
                              nom={`${dossier.reference} (v${rev.numero}) — ${rev.nomFichier}`}
                              nomFichier={rev.nomFichier}
                              mimeType={rev.mimeType}
                              onConsulter={setApercuActif}
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          );
        })()}
      </TiroirFormulaire>

      <VisionneuseFichierEtude
        projetId={projet.id}
        dossierId={dossier.id}
        cible={apercuActif}
        onFermer={() => setApercuActif(null)}
      />
    </>
  );
}
