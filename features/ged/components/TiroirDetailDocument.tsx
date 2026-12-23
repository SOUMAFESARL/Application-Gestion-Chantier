"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  FolderTree,
  History,
  Layers,
  Lock,
  Maximize2,
  Pencil,
  Share2,
  ShieldCheck,
  Star,
  Tag,
  Trash2,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { VisionneusePhotos } from "@/components/metier/VisionneusePhotos";
import { Badge, EtatChargement, EtatVide } from "@/components/ui";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useDroits } from "@/features/habilitations";
import { ErreurApi } from "@/lib/api";
import { ABSENT, formaterDateHeure, formaterTailleFichier } from "@/lib/format";

import {
  declencherTelechargementBlob,
  lireDocumentGed,
  listerHistoriqueDocumentGed,
  modifierDocumentGed,
  telechargerDocumentGed,
  telechargerVersionDocumentGed,
} from "../adaptateur";
import {
  CLE_TOUTES_LISTES_DOCUMENTS_GED,
  cleDetailDocumentGed,
  cleHistoriqueDocumentGed,
} from "../cles";
import {
  estApiGedIndisponible,
  extraireExtensionFichier,
  formaterEmpreinteCourte,
  joindreInfosGed,
  joindreTitreProjetGed,
  lienSourceDocument,
  peutAjouterVersionDocument,
  peutEpinglerDocument,
  peutModifierMetadonneesDocument,
  peutPartagerDocument,
  peutSupprimerDocument,
  peutTelechargerGed,
  peutVoirHistoriqueDocument,
  typeApercuDocument,
} from "../regles";
import type { DocumentGed, VersionDocumentGed } from "../types";
import { SelecteurCategoriePhoto, SelecteurTacheProjet } from "./ChampsClassementPhoto";

export type OngletDetailGed = "metadonnees" | "versions" | "journal";

interface Props {
  ouverte: boolean;
  document: DocumentGed | null;
  ongletInitial?: OngletDetailGed;
  suspendreApercu?: boolean;
  onFermer: () => void;
  onDemanderNouvelleVersion?: (document: DocumentGed) => void;
  onDemanderPartage?: (document: DocumentGed) => void;
  onDemanderSuppression?: (document: DocumentGed) => void;
  onBasculerReference?: (document: DocumentGed) => void;
  epingleEnCours?: boolean;
}

/**
 * Tiroir de détail d'un document GED :
 * - Aperçu direct intégré (PDF & image avec zoom plein écran) sans polluer l'audit de téléchargement ;
 * - Édition des métadonnées (titre/description pour dépôts manuels, catégorie photo & tâche même sur photos auto) ;
 * - Historique des versions et journal d'audit.
 */
export function TiroirDetailDocument(props: Props) {
  if (!props.ouverte || !props.document) return null;
  const cle = `${props.document.id}-${props.ongletInitial ?? "metadonnees"}`;
  return <ContenuTiroirDetail key={cle} {...props} document={props.document} />;
}

function ContenuTiroirDetail({
  ouverte,
  document,
  ongletInitial = "metadonnees",
  suspendreApercu = false,
  onFermer,
  onDemanderNouvelleVersion,
  onDemanderPartage,
  onDemanderSuppression,
  onBasculerReference,
  epingleEnCours = false,
}: Omit<Props, "document"> & { document: DocumentGed }) {
  const t = useTranslations("ged");
  const clientRequetes = useQueryClient();
  const { droits } = useDroits();

  const [onglet, setOnglet] = useState<OngletDetailGed>(ongletInitial);
  const [telechargementId, setTelechargementId] = useState<string | null>(null);
  const [detailsTechniquesOuverts, setDetailsTechniquesOuverts] = useState(false);

  const [etatUrlApercu, setEtatUrlApercu] = useState<{ blob: Blob; url: string } | null>(null);
  const [clePdfPret, setClePdfPret] = useState<string | null>(null);
  const [visionneuseOuverte, setVisionneuseOuverte] = useState(false);
  const [pdfPleinEcran, setPdfPleinEcran] = useState(false);

  useEffect(() => {
    if (!pdfPleinEcran) return;
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPdfPleinEcran(false);
    };
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, [pdfPleinEcran]);

  const [editionOuverte, setEditionOuverte] = useState(false);
  const [nomEdition, setNomEdition] = useState(document.nom);
  const [descriptionEdition, setDescriptionEdition] = useState(document.description);
  const [categoriePhotoEdition, setCategoriePhotoEdition] = useState(
    document.categoriePhoto ?? "",
  );
  const [elementIdEdition, setElementIdEdition] = useState(document.elementId ?? "");

  const docId = document.id;

  const requeteDetail = useQuery({
    queryKey: cleDetailDocumentGed(docId),
    queryFn: ({ signal }) => lireDocumentGed(docId, signal),
    enabled: ouverte && Boolean(docId),
    retry: false,
  });

  const docEffectif = requeteDetail.data ?? document;

  const autoriseHistorique = peutVoirHistoriqueDocument(droits, docEffectif);

  const requeteHistorique = useQuery({
    queryKey: cleHistoriqueDocumentGed(docId),
    queryFn: ({ signal }) => listerHistoriqueDocumentGed(docId, signal),
    enabled: ouverte && Boolean(docId) && autoriseHistorique && onglet === "journal",
    retry: false,
  });

  const versionActive = docEffectif.versionActive ?? docEffectif.versions?.[0] ?? null;
  const formatApercu = typeApercuDocument(
    versionActive?.mimeType,
    versionActive?.nomFichier,
  );
  const autoriseTelechargement = peutTelechargerGed(droits);
  const cleApercu = `${docId}:${versionActive?.id ?? "v0"}`;

  const requeteApercu = useQuery({
    queryKey: ["ged", "apercu-inline", cleApercu],
    queryFn: ({ signal }) => telechargerDocumentGed(docId, signal, true),
    enabled: ouverte && Boolean(docId) && Boolean(formatApercu) && autoriseTelechargement,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  useEffect(() => {
    const blob = requeteApercu.data;
    if (!blob) return;
    const urlObjet = URL.createObjectURL(blob);
    const idFrame = window.requestAnimationFrame(() => {
      setEtatUrlApercu({ blob, url: urlObjet });
    });
    return () => {
      window.cancelAnimationFrame(idFrame);
      URL.revokeObjectURL(urlObjet);
    };
  }, [requeteApercu.data]);

  useEffect(() => {
    if (!ouverte || formatApercu !== "pdf") return;
    const timer = window.setTimeout(() => setClePdfPret(cleApercu), 550);
    return () => window.clearTimeout(timer);
  }, [cleApercu, formatApercu, ouverte]);

  const apercuUrl =
    requeteApercu.data && etatUrlApercu?.blob === requeteApercu.data
      ? etatUrlApercu.url
      : null;
  const tiroirPretPourPdf = formatApercu === "pdf" && clePdfPret === cleApercu;
  const apercuErreur = requeteApercu.isError;
  const apercuChargement = requeteApercu.isPending;

  const mutationMeta = useMutation({
    mutationFn: async () => {
      if (!docEffectif) throw new Error("document");
      const modif: Parameters<typeof modifierDocumentGed>[1] = {};
      if (!docEffectif.estAutomatique) {
        modif.nom = nomEdition;
        modif.description = descriptionEdition;
      }
      if (docEffectif.categorie === "PHOTOS") {
        modif.categoriePhoto = categoriePhotoEdition;
        modif.elementId = elementIdEdition || null;
      }
      return modifierDocumentGed(docEffectif.id, modif);
    },
    onSuccess: (maj) => {
      void clientRequetes.invalidateQueries({ queryKey: CLE_TOUTES_LISTES_DOCUMENTS_GED });
      void clientRequetes.invalidateQueries({ queryKey: cleDetailDocumentGed(maj.id) });
      setEditionOuverte(false);
      toast.success(t("detail.succesMeta"));
    },
    onError: (err) => {
      toast.error(err instanceof ErreurApi ? err.message : t("erreurs.metaEchouee"));
    },
  });

  if (!docEffectif) return null;

  const versions = docEffectif.versions ?? (versionActive ? [versionActive] : []);
  const extension = extraireExtensionFichier(versionActive?.nomFichier);
  const routeSource = lienSourceDocument(docEffectif);
  const autoriseVersion = peutAjouterVersionDocument(droits, docEffectif);
  const autorisePartage = peutPartagerDocument(droits, docEffectif);
  const autoriseSuppression = peutSupprimerDocument(droits, docEffectif);
  const autoriseReference = peutEpinglerDocument(droits, docEffectif);
  const autoriseEditionMeta = peutModifierMetadonneesDocument(droits, docEffectif);

  async function telechargerActif() {
    if (!docEffectif) return;
    setTelechargementId("actif");
    try {
      const blob = await telechargerDocumentGed(docEffectif.id);
      const nomFichier = versionActive?.nomFichier || `${docEffectif.nom}.${extension.toLowerCase() || "bin"}`;
      declencherTelechargementBlob(blob, nomFichier);
      toast.success(t("actions.telechargementLance", { nom: nomFichier }));
    } catch (erreur) {
      toast.error(
        erreur instanceof ErreurApi ? erreur.message : t("erreurs.telechargementEchoue"),
      );
    } finally {
      setTelechargementId(null);
    }
  }

  async function telechargerVersion(ver: VersionDocumentGed) {
    if (!docEffectif) return;
    setTelechargementId(ver.id);
    try {
      const blob = await telechargerVersionDocumentGed(docEffectif.id, ver.id);
      const nomFichier = ver.nomFichier || `${docEffectif.nom}-${ver.numero}`;
      declencherTelechargementBlob(blob, nomFichier);
      toast.success(t("actions.telechargementLance", { nom: nomFichier }));
    } catch (erreur) {
      toast.error(
        erreur instanceof ErreurApi ? erreur.message : t("erreurs.telechargementEchoue"),
      );
    } finally {
      setTelechargementId(null);
    }
  }

  return (
    <>
      <Sheet open={ouverte && !pdfPleinEcran} onOpenChange={(etat) => !etat && onFermer()}>
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl"
        >
          <SheetHeader className="border-b border-neutral-200 px-5 py-4 text-left">
            <div className="flex flex-wrap items-center gap-1.5 pr-6">
              <Badge variante="neutre">{t(`categories.${docEffectif.categorie}`)}</Badge>
              {versionActive && (
                <Badge variante="secondaire">{versionActive.numero}</Badge>
              )}
              {docEffectif.estValideBpe && (
                <Badge variante="succes" icone={<ShieldCheck aria-hidden="true" />}>
                  {t("badges.valideBpe")}
                </Badge>
              )}
              {docEffectif.estReference && (
                <Badge variante="avertissement" icone={<Star aria-hidden="true" />}>
                  {t("detail.badgeReference")}
                </Badge>
              )}
              {docEffectif.projetModifiable === false && (
                <Badge variante="neutre" icone={<Lock aria-hidden="true" />}>
                  {t("badges.projetClos")}
                </Badge>
              )}
            </div>
            <SheetTitle className="pt-1 text-base leading-snug text-neutral-900">
              {docEffectif.nom}
            </SheetTitle>
            <SheetDescription className="truncate">
              {joindreTitreProjetGed(docEffectif.projetReference, docEffectif.projetNom) || ABSENT}
            </SheetDescription>
          </SheetHeader>

          <Tabs
            value={onglet}
            onValueChange={(v) => setOnglet(v as OngletDetailGed)}
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <div className="border-b border-neutral-200 px-5 pt-2.5">
              <TabsList aria-label={t("detail.navigationOnglets")} className="w-full justify-start">
                <TabsTrigger value="metadonnees">
                  <FileText className="size-4" aria-hidden="true" />
                  {t("detail.onglets.metadonnees")}
                </TabsTrigger>
                <TabsTrigger value="versions">
                  <Layers className="size-4" aria-hidden="true" />
                  {t("detail.onglets.versions")} ({versions.length})
                </TabsTrigger>
                {autoriseHistorique && (
                  <TabsTrigger value="journal">
                    <History className="size-4" aria-hidden="true" />
                    {t("detail.onglets.journal")}
                  </TabsTrigger>
                )}
              </TabsList>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
              <TabsContent value="metadonnees" className="mt-0 flex flex-col gap-4">
                {docEffectif.estAutomatique && (
                  <Alert variant="information" fermable={false}>
                    <Lock aria-hidden="true" />
                    <AlertTitle>{t("detail.bandeauAutoTitreSimple")}</AlertTitle>
                    <AlertDescription>{t("detail.automatiqueDescription")}</AlertDescription>
                  </Alert>
                )}

                {docEffectif.projetModifiable === false && (
                  <Alert variant="avertissement" fermable={false}>
                    <AlertDescription>{t("erreurs.projetClosLectureSeule")}</AlertDescription>
                  </Alert>
                )}

                {(routeSource ||
                  (docEffectif.projetId &&
                    (docEffectif.categorie === "CONTRATS" ||
                      docEffectif.categorie === "ETUDES_VISAS"))) && (
                  <div className="flex flex-wrap gap-2">
                    {routeSource && (
                      <Button type="button" variant="outline" size="sm" asChild>
                        <Link href={routeSource}>
                          <ExternalLink aria-hidden="true" />
                          {t(`detail.lienSource.${docEffectif.origine}`)}
                        </Link>
                      </Button>
                    )}
                    {docEffectif.projetId &&
                      docEffectif.categorie === "CONTRATS" &&
                      docEffectif.origine !== "F1_CONTRAT" && (
                        <Button type="button" variant="outline" size="sm" asChild>
                          <Link href={`/projets/${docEffectif.projetId}/avenants`}>
                            <ExternalLink aria-hidden="true" />
                            {t("raccourcis.ouvrirContrats")}
                          </Link>
                        </Button>
                      )}
                    {docEffectif.projetId && docEffectif.categorie === "CONTRATS" && (
                      <Button type="button" variant="outline" size="sm" asChild>
                        <Link href={`/projets/${docEffectif.projetId}/fiche`}>
                          <ExternalLink aria-hidden="true" />
                          {t("raccourcis.ouvrirFicheMoa")}
                        </Link>
                      </Button>
                    )}
                    {docEffectif.projetId && docEffectif.categorie === "ETUDES_VISAS" && (
                      <Button type="button" variant="outline" size="sm" asChild>
                        <Link href={`/projets/${docEffectif.projetId}/etudes-dqe`}>
                          <ExternalLink aria-hidden="true" />
                          {t("detail.lienEtudes")}
                        </Link>
                      </Button>
                    )}
                  </div>
                )}

                {autoriseTelechargement && (
                  <div className="flex flex-col gap-2 rounded-lg border border-neutral-200 bg-neutral-50/70 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wide text-neutral-600">
                        {t("detail.apercuTitre")}
                      </span>
                      {formatApercu === "image" && apercuUrl && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setVisionneuseOuverte(true)}
                        >
                          <Maximize2 aria-hidden="true" />
                          {t("detail.ouvrirPleinEcran")}
                        </Button>
                      )}
                    </div>

                    {formatApercu === null ? (
                      <div className="flex flex-col items-start gap-2 rounded-md border border-dashed border-neutral-300 bg-white p-4">
                        <p className="m-0 text-sm font-medium text-neutral-900">
                          {t("detail.apercuIndisponibleTitre")}
                        </p>
                        <p className="m-0 text-xs text-neutral-600">
                          {t("detail.apercuIndisponibleDescription", {
                            extension: extension || "BIN",
                          })}
                        </p>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={telechargementId === "actif"}
                          onClick={() => void telechargerActif()}
                        >
                          <Download aria-hidden="true" />
                          {t("actions.telecharger")}
                        </Button>
                      </div>
                    ) : apercuChargement ? (
                      <div className="flex h-48 items-center justify-center rounded-md bg-white text-xs text-neutral-500">
                        {t("detail.chargementApercu")}
                      </div>
                    ) : apercuErreur || !apercuUrl ? (
                      <div className="flex h-36 items-center justify-center rounded-md bg-white text-xs text-erreur">
                        {t("detail.erreurApercu")}
                      </div>
                    ) : formatApercu === "image" ? (
                      <button
                        type="button"
                        onClick={() => setVisionneuseOuverte(true)}
                        aria-label={t("detail.ouvrirPleinEcran")}
                        className="group relative flex max-h-72 cursor-zoom-in items-center justify-center overflow-hidden rounded-md bg-white p-1"
                      >
                        <img
                          src={apercuUrl}
                          alt={docEffectif.nom}
                          className="max-h-72 w-auto rounded object-contain"
                        />
                      </button>
                    ) : suspendreApercu || visionneuseOuverte || !tiroirPretPourPdf ? (
                      <div className="flex h-[420px] items-center justify-center rounded-md border border-neutral-200 bg-white text-xs text-neutral-500">
                        {t("detail.chargementApercu")}
                      </div>
                    ) : (
                      <div className="relative overflow-hidden rounded-md border border-neutral-200 bg-white">
                        <div className="flex items-center justify-end gap-1.5 border-b border-neutral-200 bg-neutral-50 px-2.5 py-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setPdfPleinEcran(true)}
                            aria-label={t("detail.ouvrirPleinEcran")}
                          >
                            <Maximize2 className="size-3.5" aria-hidden="true" />
                            <span>{t("detail.ouvrirPleinEcran")}</span>
                          </Button>
                        </div>
                        <iframe
                          src={`${apercuUrl}#toolbar=1&navpanes=0`}
                          title={docEffectif.nom}
                          className="h-[420px] w-full border-0 bg-white"
                        />
                      </div>
                    )}
                  </div>
                )}

                {editionOuverte ? (
                  <div className="flex flex-col gap-3 rounded-lg border border-primary-200 bg-primary-50/40 p-4">
                    <h3 className="m-0 text-sm font-semibold text-neutral-900">
                      {docEffectif.estAutomatique
                        ? t("detail.editionPhotoMeta")
                        : t("detail.editionTitre")}
                    </h3>

                    {!docEffectif.estAutomatique && (
                      <>
                        <div className="flex flex-col gap-1.5">
                          <Label htmlFor="ged-detail-nom">
                            {t("depot.champNom")}
                            <span className="ml-0.5 text-erreur" aria-hidden="true">
                              *
                            </span>
                          </Label>
                          <Input
                            id="ged-detail-nom"
                            value={nomEdition}
                            onChange={(e) => setNomEdition(e.target.value)}
                            disabled={mutationMeta.isPending}
                          />
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <Label htmlFor="ged-detail-description">
                            {t("detail.champs.description")}
                          </Label>
                          <Textarea
                            id="ged-detail-description"
                            value={descriptionEdition}
                            onChange={(e) => setDescriptionEdition(e.target.value)}
                            disabled={mutationMeta.isPending}
                          />
                        </div>
                      </>
                    )}

                    {docEffectif.categorie === "PHOTOS" && (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="flex flex-col gap-1.5">
                          <Label htmlFor="ged-detail-cat-photo">
                            {t("detail.categoriePhoto")}
                          </Label>
                          <SelecteurCategoriePhoto
                            id="ged-detail-cat-photo"
                            valeur={categoriePhotoEdition}
                            onChange={setCategoriePhotoEdition}
                            disabled={mutationMeta.isPending}
                          />
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <Label htmlFor="ged-detail-tache">
                            {t("detail.tacheAssociee")}
                          </Label>
                          <SelecteurTacheProjet
                            id="ged-detail-tache"
                            projetId={docEffectif.projetId}
                            valeur={elementIdEdition}
                            onChange={setElementIdEdition}
                            disabled={mutationMeta.isPending}
                          />
                        </div>
                      </div>
                    )}

                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={mutationMeta.isPending}
                        onClick={() => setEditionOuverte(false)}
                      >
                        {t("actions.annuler")}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={
                          mutationMeta.isPending ||
                          (!docEffectif.estAutomatique && !nomEdition.trim())
                        }
                        onClick={() => mutationMeta.mutate()}
                      >
                        {t("detail.enregistrerMeta")}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3 rounded-lg border border-neutral-200 bg-white p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {docEffectif.categoriePhoto && (
                          <Badge variante="neutre" icone={<Tag aria-hidden="true" />}>
                            {docEffectif.categoriePhoto}
                          </Badge>
                        )}
                        {docEffectif.elementLibelle && (
                          <Badge variante="information" icone={<FolderTree aria-hidden="true" />}>
                            {joindreInfosGed(docEffectif.elementCode, docEffectif.elementLibelle)}
                          </Badge>
                        )}
                      </div>
                      {autoriseEditionMeta && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setNomEdition(docEffectif.nom);
                            setDescriptionEdition(docEffectif.description);
                            setCategoriePhotoEdition(docEffectif.categoriePhoto ?? "");
                            setElementIdEdition(docEffectif.elementId ?? "");
                            setEditionOuverte(true);
                          }}
                        >
                          <Pencil aria-hidden="true" />
                          {docEffectif.estAutomatique
                            ? t("detail.editionPhotoMeta")
                            : t("detail.editionTitre")}
                        </Button>
                      )}
                    </div>

                    <dl className="m-0 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                      <div>
                        <dt className="text-xs text-neutral-500">{t("detail.champs.nomFichier")}</dt>
                        <dd className="m-0 font-medium break-all text-neutral-900">
                          {versionActive?.nomFichier || ABSENT}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-neutral-500">
                          {t("detail.champs.tailleEtFormat")}
                        </dt>
                        <dd className="m-0 font-medium text-neutral-900 tabular-nums">
                          {versionActive
                            ? joindreInfosGed(
                                extension,
                                formaterTailleFichier(versionActive.taille),
                              )
                            : ABSENT}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-neutral-500">
                          {t("detail.champs.auteurEtDate")}
                        </dt>
                        <dd className="m-0 text-neutral-800">
                          {joindreInfosGed(
                            versionActive?.auteur?.nomComplet || docEffectif.createur?.nomComplet,
                            formaterDateHeure(docEffectif.modifieLe || docEffectif.creeLe),
                          ) || ABSENT}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-neutral-500">{t("colonnes.origine")}</dt>
                        <dd className="m-0 text-neutral-800">
                          {t(`origines.${docEffectif.origine}`)}
                        </dd>
                      </div>
                      {docEffectif.description && (
                        <div className="sm:col-span-2">
                          <dt className="text-xs text-neutral-500">
                            {t("detail.champs.description")}
                          </dt>
                          <dd className="m-0 whitespace-pre-wrap text-neutral-800">
                            {docEffectif.description}
                          </dd>
                        </div>
                      )}
                      {versionActive?.commentaire && (
                        <div className="sm:col-span-2">
                          <dt className="text-xs text-neutral-500">
                            {t("detail.champs.noteVersionActive")}
                          </dt>
                          <dd className="m-0 whitespace-pre-wrap text-neutral-800">
                            {versionActive.commentaire}
                          </dd>
                        </div>
                      )}
                    </dl>

                    <div className="border-t border-neutral-100 pt-2">
                      <button
                        type="button"
                        onClick={() => setDetailsTechniquesOuverts((o) => !o)}
                        className="inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-xs font-medium text-neutral-500 hover:text-neutral-800"
                      >
                        {detailsTechniquesOuverts ? (
                          <ChevronDown className="size-3.5" aria-hidden="true" />
                        ) : (
                          <ChevronRight className="size-3.5" aria-hidden="true" />
                        )}
                        {t("detail.detailsTechniques")}
                      </button>

                      {detailsTechniquesOuverts && (
                        <dl className="mt-2 mb-0 grid grid-cols-1 gap-2 rounded bg-neutral-50 p-2.5 text-xs sm:grid-cols-2">
                          <div>
                            <dt className="text-neutral-500">{t("detail.champs.mimeType")}</dt>
                            <dd className="m-0 font-mono text-neutral-800">
                              {versionActive?.mimeType || ABSENT}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-neutral-500">
                              {t("detail.champs.empreinteSha256")}
                            </dt>
                            <dd
                              className="m-0 font-mono text-neutral-800"
                              title={versionActive?.hashSha256 || undefined}
                            >
                              {formaterEmpreinteCourte(versionActive?.hashSha256) || ABSENT}
                            </dd>
                          </div>
                        </dl>
                      )}
                    </div>
                  </div>
                )}
              </TabsContent>

              <TabsContent value="versions" className="mt-0 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="m-0 text-xs text-neutral-600">{t("detail.versionsDescription")}</p>
                  {autoriseVersion && onDemanderNouvelleVersion && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => onDemanderNouvelleVersion(docEffectif)}
                    >
                      <Upload aria-hidden="true" />
                      {t("actions.nouvelleVersion")}
                    </Button>
                  )}
                </div>

                {versions.length === 0 ? (
                  <EtatVide titre={t("detail.aucuneVersion")} />
                ) : (
                  <div className="flex flex-col gap-2">
                    {versions.map((ver) => (
                      <div
                        key={ver.id}
                        className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-neutral-200 bg-white p-3"
                      >
                        <div className="flex min-w-0 flex-1 flex-col gap-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variante="secondaire">{ver.numero}</Badge>
                            {ver.estActive && (
                              <Badge variante="succes">{t("detail.badgeActive")}</Badge>
                            )}
                            <span className="truncate text-sm font-medium text-neutral-900">
                              {ver.nomFichier}
                            </span>
                          </div>
                          <p className="m-0 text-xs text-neutral-500 tabular-nums">
                            {joindreInfosGed(
                              formaterTailleFichier(ver.taille),
                              ver.auteur?.nomComplet,
                              formaterDateHeure(ver.creeLe),
                            )}
                          </p>
                          {ver.commentaire && (
                            <p className="m-0 text-xs text-neutral-700">{ver.commentaire}</p>
                          )}
                        </div>

                        {autoriseTelechargement && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={telechargementId === ver.id}
                            onClick={() => void telechargerVersion(ver)}
                          >
                            <Download aria-hidden="true" />
                            {t("detail.telechargerVersion", { version: ver.numero })}
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </TabsContent>

              {autoriseHistorique && (
                <TabsContent value="journal" className="mt-0 flex flex-col gap-3">
                  <p className="m-0 text-xs text-neutral-600">{t("detail.journalDescription")}</p>
                  {requeteHistorique.isPending ? (
                    <EtatChargement />
                  ) : requeteHistorique.isError ? (
                    <Alert variant="information" fermable={false}>
                      <AlertDescription>
                        {estApiGedIndisponible(requeteHistorique.error)
                          ? t("detail.journalIndisponible")
                          : t("erreurs.chargementJournal")}
                      </AlertDescription>
                    </Alert>
                  ) : (requeteHistorique.data?.length ?? 0) === 0 ? (
                    <EtatVide
                      titre={t("detail.journalVideTitre")}
                      description={t("detail.journalVideDescription")}
                    />
                  ) : (
                    <div className="flex flex-col gap-2">
                      {requeteHistorique.data?.map((ev) => (
                        <div
                          key={ev.id}
                          className="flex flex-col gap-1 rounded-lg border border-neutral-200 bg-white p-3 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-neutral-900">
                              {ev.actionLibelle}
                            </span>
                            <span className="text-neutral-500 tabular-nums">
                              {formaterDateHeure(ev.creeLe)}
                            </span>
                          </div>
                          {ev.utilisateur?.nomComplet && (
                            <span className="text-neutral-600">{ev.utilisateur.nomComplet}</span>
                          )}
                          {ev.details && <p className="m-0 text-neutral-700">{ev.details}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                </TabsContent>
              )}
            </div>
          </Tabs>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200 bg-neutral-50/70 px-4 py-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {autoriseTelechargement && (
                <Button
                  type="button"
                  size="sm"
                  disabled={telechargementId === "actif"}
                  onClick={() => void telechargerActif()}
                >
                  <Download aria-hidden="true" />
                  {t("actions.telecharger")}
                </Button>
              )}
              {autoriseReference && onBasculerReference && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={epingleEnCours}
                  title={
                    docEffectif.estReference
                      ? t("actions.retirerReference")
                      : t("actions.epinglerReference")
                  }
                  onClick={() => onBasculerReference(docEffectif)}
                >
                  <Star aria-hidden="true" />
                  {docEffectif.estReference
                    ? t("actions.retirerReferenceCourt")
                    : t("actions.epinglerCourt")}
                </Button>
              )}
              {autoriseVersion && onDemanderNouvelleVersion && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onDemanderNouvelleVersion(docEffectif)}
                >
                  <Upload aria-hidden="true" />
                  {t("actions.nouvelleVersion")}
                </Button>
              )}
              {autorisePartage && onDemanderPartage && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onDemanderPartage(docEffectif)}
                >
                  <Share2 aria-hidden="true" />
                  {t("actions.partager")}
                </Button>
              )}
            </div>

            {autoriseSuppression && onDemanderSuppression && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onDemanderSuppression(docEffectif)}
                className="text-erreur hover:bg-erreur/10 hover:text-erreur"
              >
                <Trash2 aria-hidden="true" />
                {t("actions.supprimer")}
              </Button>
            )}
          </div>
        </SheetContent>
      </Sheet>

      {formatApercu === "pdf" && apercuUrl && pdfPleinEcran && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={docEffectif.nom}
          className="pointer-events-auto fixed inset-0 z-[70] flex flex-col bg-neutral-900/95 p-3 sm:p-5"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-md bg-card px-4 py-2.5 shadow-sm">
            <p className="m-0 min-w-0 truncate text-sm font-semibold text-neutral-900">
              {docEffectif.nom}
            </p>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                asChild
              >
                <a href={apercuUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="size-4" aria-hidden="true" />
                  <span>{t("detail.ouvrirOnglet")}</span>
                </a>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={telechargementId === "actif"}
                onClick={() => void telechargerActif()}
              >
                <Download className="size-4" aria-hidden="true" />
                <span>{t("actions.telecharger")}</span>
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => setPdfPleinEcran(false)}
              >
                {t("detail.fermerPleinEcran")}
              </Button>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-auto rounded-md bg-white shadow-lg">
            <iframe
              src={`${apercuUrl}#toolbar=1&navpanes=1`}
              title={docEffectif.nom}
              className="pointer-events-auto block h-full w-full border-0 bg-white"
            />
          </div>
        </div>
      )}

      {formatApercu === "image" && apercuUrl && (
        <VisionneusePhotos
          photos={[
            {
              id: docEffectif.id,
              url: apercuUrl,
              legende: docEffectif.nom,
              categoriePhoto: docEffectif.categoriePhoto || undefined,
              elementLibelle: docEffectif.elementLibelle || undefined,
            },
          ]}
          indexInitial={0}
          ouverte={visionneuseOuverte}
          onFermer={() => setVisionneuseOuverte(false)}
        />
      )}
    </>
  );
}
