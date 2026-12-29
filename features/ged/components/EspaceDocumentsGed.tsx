"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowUpDown,
  Download,
  ExternalLink,
  Eye,
  FileCheck2,
  Filter,
  FolderTree,
  HardDrive,
  LayoutGrid,
  LayoutList,
  Link2,
  Lock,
  Plus,
  RotateCcw,
  Search,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Star,
  Tag,
  Trash2,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import {
  Badge,
  EtatChargement,
  EtatErreur,
  EtatVide,
  GroupeActionsTableau,
  IconeStatutTableau,
  TexteTronque,
} from "@/components/ui";
import type { ActionMenuTableau } from "@/components/ui";
import { DataTable, aideColonnes } from "@/components/ui/data-table";
import { MenuExport, type ExportTableau } from "@/components/ui/export-tableau";
import { telechargerExportListeServeur } from "@/lib/export/serveur";
import { SelecteurDate } from "@/components/ui/SelecteurDate";
import { BORD_DROIT_TABLEAU, BORD_GAUCHE_TABLEAU } from "@/components/ui/tableau-liste";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Combobox, type OptionCombobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Pagination } from "@/components/ui/pagination";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useDroits } from "@/features/habilitations";
import { lireProjet, listerProjets } from "@/features/projets/adaptateur";
import { CLE_LISTE_PROJETS, cleProjet } from "@/features/projets/cles";
import { projetModifiable } from "@/features/projets/regles";
import { ErreurApi } from "@/lib/api";
import { ABSENT, formaterDate, formaterDateHeure, formaterTailleFichier } from "@/lib/format";
import { cn } from "@/lib/utils";

import {
  declencherTelechargementBlob,
  lireDocumentGed,
  lireStatistiquesGed,
  listerDocumentsGed,
  listerTousDocumentsGed,
  modifierDocumentGed,
  telechargerDocumentGed,
} from "../adaptateur";
import {
  CLE_TOUTES_LISTES_DOCUMENTS_GED,
  CLE_TOUTES_STATISTIQUES_GED,
  cleDetailDocumentGed,
  cleListeDocumentsGed,
  cleStatistiquesGed,
} from "../cles";
import {
  CATEGORIES_GED,
  CRITERES_DOCUMENTS_GED_VIDES,
  ORIGINES_GED,
  TRIS_GED,
  categoriesDeposablesGed,
  categoriesVisiblesGed,
  criteresGedActifs,
  estApiGedIndisponible,
  extraireExtensionFichier,
  joindreInfosGed,
  motifRefusSuppressionDocument,
  peutConsulterGed,
  peutEpinglerDocument,
  peutPartagerDocument,
  peutSupprimerDocument,
  peutTelechargerGed,
} from "../regles";
import type {
  CategorieDocumentGed,
  CriteresDocumentsGed,
  DocumentGed,
  OrigineDocumentGed,
  TriDocumentsGed,
} from "../types";
import { SelecteurCategoriePhoto, SelecteurTacheProjet } from "./ChampsClassementPhoto";
import { GaleriePhotosGed } from "./GaleriePhotosGed";
import { ModaleDepotDocument } from "./ModaleDepotDocument";
import { ModaleNouvelleVersion } from "./ModaleNouvelleVersion";
import { ModalePartageExterne } from "./ModalePartageExterne";
import { ModaleSuppressionDocument } from "./ModaleSuppressionDocument";
import { PanneauPartagesGlobauxGed } from "./PanneauPartagesGlobauxGed";
import { TiroirDetailDocument, type OngletDetailGed } from "./TiroirDetailDocument";

const TOUS = "__tous__";
const colonne = aideColonnes<DocumentGed>();

type ModeVuePrincipal = "liste" | "galerie" | "partages";

/**
 * Espace unifié Gestion Documentaire (GED / F6) :
 * - Jauge de stockage multi-niveaux (80 % / 95 % / 100 % bloquant) ;
 * - 9 catégories documentaires avec compteurs serveur + vue supervision des partages actifs ;
 * - Onglet Photos en vue galerie avec zoom plein écran ;
 * - Pagination & tri serveur, filtres avancés, tiroir filtres mobile et synchronisation d'URL.
 */
export function EspaceDocumentsGed({
  projetIdFixe,
  onOuvrirFicheClient,
  suspendreDetailExterne = false,
}: {
  projetIdFixe?: string;
  onOuvrirFicheClient?: () => void;
  suspendreDetailExterne?: boolean;
}) {
  const t = useTranslations("ged");
  const tTableau = useTranslations("dataTable");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const clientRequetes = useQueryClient();
  const { droits } = useDroits();

  const categoriesVisibles = useMemo(() => categoriesVisiblesGed(droits), [droits]);
  const categoriesDeposables = useMemo(() => categoriesDeposablesGed(droits), [droits]);
  const autoriseConsulter = peutConsulterGed(droits);
  const autoriseTelecharger = peutTelechargerGed(droits);
  const autoriseSupervisionPartages = Boolean(droits?.estDirection);

  const categorieInitialeUrl = (searchParams.get("categorie") || "").toUpperCase();
  const categorieInitialeValide: CategorieDocumentGed | "" = (
    CATEGORIES_GED as readonly string[]
  ).includes(categorieInitialeUrl)
    ? (categorieInitialeUrl as CategorieDocumentGed)
    : "";
  const vueInitialeUrl = searchParams.get("vue") || "";

  const [criteres, setCriteres] = useState<CriteresDocumentsGed>(() => ({
    ...CRITERES_DOCUMENTS_GED_VIDES,
    projetId: projetIdFixe ?? (searchParams.get("projet") || ""),
    categorie: categorieInitialeValide,
    recherche: searchParams.get("q") || "",
  }));
  const [page, setPage] = useState(1);
  const [vuePhotos, setVuePhotos] = useState<"galerie" | "liste">(
    vueInitialeUrl === "liste" ? "liste" : "galerie",
  );
  const [ongletPartagesActif, setOngletPartagesActif] = useState(
    vueInitialeUrl === "partages" && autoriseSupervisionPartages,
  );
  const [tiroirFiltresMobile, setTiroirFiltresMobile] = useState(false);

  const [depotOuvert, setDepotOuvert] = useState(false);
  const [docDetail, setDocDetail] = useState<DocumentGed | null>(null);
  const [ongletDetail, setOngletDetail] = useState<OngletDetailGed>("metadonnees");
  const [docNouvelleVersion, setDocNouvelleVersion] = useState<DocumentGed | null>(null);
  const [docPartage, setDocPartage] = useState<DocumentGed | null>(null);
  const [docSuppression, setDocSuppression] = useState<DocumentGed | null>(null);
  const [telechargementDocId, setTelechargementDocId] = useState<string | null>(null);
  const [epingleDocId, setEpingleDocId] = useState<string | null>(null);

  const docDeepLinkId = searchParams.get("doc");
  useEffect(() => {
    if (!docDeepLinkId || !autoriseConsulter) return;
    let actif = true;
    void lireDocumentGed(docDeepLinkId)
      .then((doc) => {
        if (!actif) return;
        setOngletDetail("metadonnees");
        setDocDetail(doc);
      })
      .catch(() => {
        // Lien expiré ou sans accès
      });
    return () => {
      actif = false;
    };
  }, [autoriseConsulter, docDeepLinkId]);

  const synchroniserUrl = useCallback(
    (
      suivant: CriteresDocumentsGed,
      vuePartages: boolean,
      modePhotos: "galerie" | "liste",
    ) => {
      const params = new URLSearchParams(searchParams.toString());
      if (suivant.categorie) params.set("categorie", suivant.categorie);
      else params.delete("categorie");

      if (!projetIdFixe && suivant.projetId) params.set("projet", suivant.projetId);
      else if (!projetIdFixe) params.delete("projet");

      if (suivant.recherche.trim()) params.set("q", suivant.recherche.trim());
      else params.delete("q");

      if (vuePartages) {
        params.set("vue", "partages");
      } else if (suivant.categorie === "PHOTOS") {
        params.set("vue", modePhotos);
      } else {
        params.delete("vue");
      }

      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, projetIdFixe, router, searchParams],
  );

  const requeteProjets = useQuery({
    queryKey: CLE_LISTE_PROJETS,
    queryFn: ({ signal }) => listerProjets(signal),
    enabled: autoriseConsulter && !projetIdFixe,
  });

  const requeteProjetFixe = useQuery({
    queryKey: cleProjet(projetIdFixe ?? ""),
    queryFn: () => lireProjet(projetIdFixe ?? ""),
    enabled: autoriseConsulter && Boolean(projetIdFixe),
  });

  const parametresDocuments = useMemo(
    () => ({
      projetId: projetIdFixe ?? (criteres.projetId || undefined),
      elementId: criteres.elementId || undefined,
      categorie: criteres.categorie || undefined,
      categoriePhoto: criteres.categoriePhoto || undefined,
      origine: criteres.origine || undefined,
      estReference: criteres.referencesUniquement || undefined,
      q: criteres.recherche.trim() || undefined,
      dateDebut: criteres.dateDebut || undefined,
      dateFin: criteres.dateFin || undefined,
      tri: criteres.tri,
      page,
      taillePage: 25,
    }),
    [criteres, page, projetIdFixe],
  );

  const requeteDocuments = useQuery({
    queryKey: [...cleListeDocumentsGed(projetIdFixe), parametresDocuments],
    queryFn: ({ signal }) => listerDocumentsGed(parametresDocuments, signal),
    enabled: autoriseConsulter && !ongletPartagesActif,
    retry: false,
  });

  const parametresStats = useMemo(
    () => ({
      projetId: projetIdFixe ?? (criteres.projetId || undefined),
      elementId: criteres.elementId || undefined,
      categoriePhoto: criteres.categoriePhoto || undefined,
      origine: criteres.origine || undefined,
      q: criteres.recherche.trim() || undefined,
      dateDebut: criteres.dateDebut || undefined,
      dateFin: criteres.dateFin || undefined,
    }),
    [
      criteres.categoriePhoto,
      criteres.dateDebut,
      criteres.dateFin,
      criteres.elementId,
      criteres.origine,
      criteres.projetId,
      criteres.recherche,
      projetIdFixe,
    ],
  );

  const requeteStatistiques = useQuery({
    queryKey: cleStatistiquesGed(parametresStats),
    queryFn: ({ signal }) => lireStatistiquesGed(parametresStats, signal),
    enabled: autoriseConsulter,
    retry: false,
  });

  const documents = useMemo(
    () => requeteDocuments.data?.documents ?? [],
    [requeteDocuments.data?.documents],
  );
  const nombrePages = requeteDocuments.data?.nombrePages ?? 1;
  const stats = requeteStatistiques.data;
  const stockage = stats?.stockage ?? null;

  const projetsPourModale = useMemo(() => {
    if (projetIdFixe && requeteProjetFixe.data) {
      return [requeteProjetFixe.data];
    }
    return requeteProjets.data ?? [];
  }, [projetIdFixe, requeteProjetFixe.data, requeteProjets.data]);

  const projetFixeClos = Boolean(
    projetIdFixe &&
      requeteProjetFixe.data &&
      !projetModifiable({ statut: requeteProjetFixe.data.statut }),
  );
  const quotaCritique = stockage?.niveauAlerteStockage === "CRITIQUE";

  const mutationReference = useMutation({
    mutationFn: ({ doc, estReference }: { doc: DocumentGed; estReference: boolean }) =>
      modifierDocumentGed(doc.id, { estReference }),
    onSuccess: (maj) => {
      void clientRequetes.invalidateQueries({ queryKey: CLE_TOUTES_LISTES_DOCUMENTS_GED });
      void clientRequetes.invalidateQueries({ queryKey: CLE_TOUTES_STATISTIQUES_GED });
      void clientRequetes.invalidateQueries({ queryKey: cleDetailDocumentGed(maj.id) });
      setDocDetail((courant) => (courant?.id === maj.id ? { ...courant, ...maj } : courant));
      toast.success(
        maj.estReference
          ? t("actions.referenceEpinglee", { nom: maj.nom })
          : t("actions.referenceRetiree", { nom: maj.nom }),
      );
    },
    onError: (erreur) => {
      toast.error(erreur instanceof ErreurApi ? erreur.message : t("erreurs.referenceEchouee"));
    },
    onSettled: () => setEpingleDocId(null),
  });

  const basculerReference = useCallback(
    (doc: DocumentGed) => {
      setEpingleDocId(doc.id);
      mutationReference.mutate({ doc, estReference: !doc.estReference });
    },
    [mutationReference],
  );

  const telechargerDirect = useCallback(
    async (doc: DocumentGed) => {
      setTelechargementDocId(doc.id);
      try {
        const blob = await telechargerDocumentGed(doc.id);
        const ext = extraireExtensionFichier(doc.versionActive?.nomFichier).toLowerCase();
        const nomFichier = doc.versionActive?.nomFichier || `${doc.nom}.${ext || "bin"}`;
        declencherTelechargementBlob(blob, nomFichier);
        toast.success(t("actions.telechargementLance", { nom: nomFichier }));
      } catch (erreur) {
        toast.error(
          erreur instanceof ErreurApi ? erreur.message : t("erreurs.telechargementEchoue"),
        );
      } finally {
        setTelechargementDocId(null);
      }
    },
    [t],
  );

  const ouvrirDetail = useCallback((doc: DocumentGed, onglet: OngletDetailGed = "metadonnees") => {
    setOngletDetail(onglet);
    setDocDetail(doc);
  }, []);

  const ouvrirDocumentParId = useCallback(
    async (docId: string) => {
      const local = documents.find((d) => d.id === docId);
      if (local) {
        ouvrirDetail(local, "metadonnees");
        return;
      }
      try {
        const charge = await lireDocumentGed(docId);
        ouvrirDetail(charge, "metadonnees");
      } catch (err) {
        toast.error(err instanceof ErreurApi ? err.message : t("erreurs.chargementListe"));
      }
    },
    [documents, ouvrirDetail, t],
  );

  function mettreAJourCriteres(maj: Partial<CriteresDocumentsGed>) {
    const suivant = { ...criteres, ...maj };
    setCriteres(suivant);
    setPage(1);
    synchroniserUrl(suivant, ongletPartagesActif, vuePhotos);
  }

  function selectionnerOngletCategorie(categorie: CategorieDocumentGed | "") {
    const suivant: CriteresDocumentsGed = {
      ...criteres,
      categorie,
      categoriePhoto: categorie === "PHOTOS" ? criteres.categoriePhoto : "",
    };
    setOngletPartagesActif(false);
    setCriteres(suivant);
    setPage(1);
    synchroniserUrl(suivant, false, vuePhotos);
  }

  function selectionnerOngletPartages() {
    setOngletPartagesActif(true);
    synchroniserUrl(criteres, true, vuePhotos);
  }

  function reinitialiserFiltres() {
    const vierge: CriteresDocumentsGed = {
      ...CRITERES_DOCUMENTS_GED_VIDES,
      projetId: projetIdFixe ?? "",
      categorie: criteres.categorie,
      tri: criteres.tri,
    };
    setCriteres(vierge);
    setPage(1);
    synchroniserUrl(vierge, ongletPartagesActif, vuePhotos);
  }

  const filtresActifs = criteresGedActifs(criteres, projetIdFixe);
  const nbFiltresActifs = [
    Boolean(criteres.recherche.trim()),
    !projetIdFixe && Boolean(criteres.projetId),
    Boolean(criteres.origine),
    Boolean(criteres.categoriePhoto.trim()),
    Boolean(criteres.elementId),
    Boolean(criteres.referencesUniquement),
    Boolean(criteres.dateDebut || criteres.dateFin),
  ].filter(Boolean).length;

  const projetCourantId = projetIdFixe ?? (criteres.projetId || "");
  const estOngletPhotos = criteres.categorie === "PHOTOS";
  const modeVueEffectif: ModeVuePrincipal = ongletPartagesActif
    ? "partages"
    : estOngletPhotos
      ? vuePhotos
      : "liste";

  const optionsProjets = useMemo<OptionCombobox[]>(() => {
    const base: OptionCombobox[] = [{ valeur: TOUS, libelle: t("filtres.tousProjets") }];
    for (const p of requeteProjets.data ?? []) {
      base.push({
        valeur: p.id,
        libelle: p.reference ? `${p.reference} — ${p.nom}` : p.nom,
      });
    }
    return base;
  }, [requeteProjets.data, t]);

  const colonnes = useMemo(() => {
    const liste = [
      colonne.display({
        id: "document",
        header: () => t("colonnes.document"),
        meta: { largeur: "principale", classe: BORD_GAUCHE_TABLEAU },
        cell: ({ row }) => {
          const doc = row.original;
          const peutEpingler = peutEpinglerDocument(droits, doc);
          return (
            <div className="flex w-full min-w-0 items-start gap-2">
              {peutEpingler ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      disabled={epingleDocId === doc.id}
                      onClick={() => basculerReference(doc)}
                      aria-label={
                        doc.estReference
                          ? t("actions.retirerReference")
                          : t("actions.epinglerReference")
                      }
                      className="mt-0.5 shrink-0 cursor-pointer border-0 bg-transparent p-0 text-neutral-400 hover:text-avertissement"
                    >
                      <Star
                        className={cn(
                          "size-4",
                          doc.estReference && "fill-avertissement text-avertissement",
                        )}
                        aria-hidden="true"
                      />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>
                    {doc.estReference
                      ? t("actions.retirerReference")
                      : t("actions.epinglerReference")}
                  </TooltipContent>
                </Tooltip>
              ) : (
                doc.estReference && (
                  <Star
                    className="mt-0.5 size-4 shrink-0 fill-avertissement text-avertissement"
                    aria-hidden="true"
                  />
                )
              )}

              <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
                <button
                  type="button"
                  onClick={() => ouvrirDetail(doc, "metadonnees")}
                  className="max-w-full cursor-pointer border-0 bg-transparent p-0 text-left font-medium text-neutral-900 hover:text-primary-700"
                >
                  <TexteTronque texte={doc.nom} variante="colonne" />
                </button>

                <div className="flex flex-wrap items-center gap-1">
                  {doc.estValideBpe && (
                    <Badge variante="succes" icone={<ShieldCheck aria-hidden="true" />}>
                      {t("badges.valideBpe")}
                    </Badge>
                  )}
                  {doc.categoriePhoto && (
                    <Badge variante="neutre" icone={<Tag aria-hidden="true" />}>
                      {doc.categoriePhoto}
                    </Badge>
                  )}
                  {doc.elementLibelle && (
                    <Badge variante="information" icone={<FolderTree aria-hidden="true" />}>
                      {doc.elementCode || doc.elementLibelle}
                    </Badge>
                  )}
                  {(doc.nbPartagesActifs ?? 0) > 0 && (
                    <Badge variante="information" icone={<Link2 aria-hidden="true" />}>
                      {t("badges.partagesActifs", { count: doc.nbPartagesActifs ?? 0 })}
                    </Badge>
                  )}
                </div>
              </div>
            </div>
          );
        },
      }),
      colonne.display({
        id: "categorie",
        header: () => t("colonnes.categorie"),
        meta: { largeur: "moyenne" },
        cell: ({ row }) => (
          <Badge variante="neutre">{t(`categories.${row.original.categorie}`)}</Badge>
        ),
      }),
    ];

    if (!projetIdFixe) {
      liste.push(
        colonne.display({
          id: "projet",
          header: () => t("colonnes.projet"),
          meta: { largeur: "secondaire" },
          cell: ({ row }) => (
            <div className="flex w-full min-w-0 flex-col items-start">
              <TexteTronque
                texte={row.original.projetNom || ABSENT}
                variante="colonne"
                className="text-sm font-medium text-neutral-800"
              />
              {row.original.projetReference && (
                <TexteTronque
                  texte={row.original.projetReference}
                  variante="colonne"
                  className="text-xs text-neutral-500"
                />
              )}
            </div>
          ),
        }),
      );
    }

    liste.push(
      colonne.display({
        id: "origine",
        header: () => t("colonnes.origine"),
        meta: { largeur: "statut" },
        cell: ({ row }) => {
          const doc = row.original;
          return (
            <IconeStatutTableau
              icone={doc.estAutomatique ? Lock : Upload}
              libelle={t(`origines.${doc.origine}`)}
              ton={doc.estAutomatique ? "information" : "neutre"}
            />
          );
        },
      }),
      colonne.display({
        id: "version",
        header: () => t("colonnes.version"),
        meta: { largeur: "moyenne" },
        cell: ({ row }) => {
          const doc = row.original;
          const ver = doc.versionActive;
          const ext = extraireExtensionFichier(ver?.nomFichier);
          const metaTaille = ver
            ? ext
              ? `${ext} · ${formaterTailleFichier(ver.taille)}`
              : formaterTailleFichier(ver.taille)
            : ABSENT;

          return (
            <div className="flex w-full min-w-0 flex-col items-start gap-1">
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => ouvrirDetail(doc, "versions")}
                    className="max-w-full cursor-pointer border-0 bg-transparent p-0"
                  >
                    <Badge variante="secondaire" dansElementInteractif>
                      {ver?.numero ?? `v${doc.nombreVersions || 1}`}
                    </Badge>
                  </button>
                </TooltipTrigger>
                <TooltipContent>{t("actions.voirVersions")}</TooltipContent>
              </Tooltip>
              <TexteTronque
                texte={metaTaille}
                variante="colonne"
                className="text-xs text-neutral-500 tabular-nums"
              />
            </div>
          );
        },
      }),
      colonne.display({
        id: "dateAuteur",
        header: () => t("colonnes.dateAuteur"),
        meta: { largeur: "secondaire" },
        cell: ({ row }) => {
          const doc = row.original;
          const date = doc.versionActive?.creeLe || doc.modifieLe || doc.creeLe;
          const auteur =
            doc.versionActive?.auteur?.nomComplet || doc.createur?.nomComplet || ABSENT;
          return (
            <div className="flex w-full min-w-0 flex-col items-start">
              <span className="text-sm text-neutral-800 tabular-nums whitespace-nowrap">
                {formaterDate(date)}
              </span>
              <TexteTronque texte={auteur} variante="colonne" className="text-xs text-neutral-500" />
            </div>
          );
        },
      }),
      colonne.display({
        id: "actions",
        header: () => t("colonnes.actions"),
        meta: { largeur: "actions", classe: BORD_DROIT_TABLEAU },
        cell: ({ row }) => {
          const doc = row.original;
          const autoriseSuppr = peutSupprimerDocument(droits, doc);
          const motifRefus = motifRefusSuppressionDocument(droits, doc);
          const autorisePartage = peutPartagerDocument(droits, doc);

          const actionsLigne: ActionMenuTableau[] = [
            {
              id: "detail",
              icone: <Eye />,
              libelle: t("actions.detailEtVersions"),
              onClick: () => ouvrirDetail(doc, "metadonnees"),
            },
          ];

          if (autoriseTelecharger) {
            actionsLigne.push({
              id: "telecharger",
              icone: <Download />,
              libelle: t("actions.telecharger"),
              disabled: telechargementDocId === doc.id,
              onClick: () => void telechargerDirect(doc),
            });
          }

          if (autorisePartage) {
            actionsLigne.push({
              id: "partager",
              icone: <Share2 />,
              libelle: t("actions.partager"),
              onClick: () => setDocPartage(doc),
            });
          }

          if (autoriseSuppr) {
            actionsLigne.push({
              id: "supprimer",
              icone: <Trash2 />,
              libelle: t("actions.supprimer"),
              ton: "erreur",
              onClick: () => setDocSuppression(doc),
            });
          } else {
            actionsLigne.push({
              id: "supprimer-verrouille",
              icone:
                motifRefus === "automatique" ? (
                  <Lock className="text-neutral-400" />
                ) : (
                  <Trash2 className="text-neutral-300" />
                ),
              libelle:
                motifRefus === "automatique"
                  ? t("suppression.verrouAutoInfobulle")
                  : t("suppression.verrouRoleInfobulle"),
              disabled: true,
              infobulleDesactivee:
                motifRefus === "automatique"
                  ? t("suppression.verrouAutoInfobulle")
                  : t("suppression.verrouRoleInfobulle"),
            });
          }

          return <GroupeActionsTableau actions={actionsLigne} />;
        },
      }),
    );

    return liste;
  }, [
    autoriseTelecharger,
    basculerReference,
    droits,
    epingleDocId,
    ouvrirDetail,
    projetIdFixe,
    t,
    telechargementDocId,
    telechargerDirect,
  ]);

  const configurationExport = useMemo<ExportTableau<DocumentGed>>(
    () => ({
      titre: t("export.titre"),
      nomFichier: "documents-ged",
      colonnes: [
        { entete: t("export.nom"), valeur: (d) => d.nom },
        { entete: t("export.categorie"), valeur: (d) => t(`categories.${d.categorie}`) },
        { entete: t("export.projet"), valeur: (d) => d.projetNom },
        { entete: t("export.referenceProjet"), valeur: (d) => d.projetReference },
        { entete: t("export.origine"), valeur: (d) => t(`origines.${d.origine}`) },
        { entete: t("export.version"), valeur: (d) => d.versionActive?.numero ?? "" },
        { entete: t("export.fichier"), valeur: (d) => d.versionActive?.nomFichier ?? "" },
        {
          entete: t("export.taille"),
          valeur: (d) =>
            d.versionActive ? formaterTailleFichier(d.versionActive.taille) : "",
        },
        {
          entete: t("export.reference"),
          valeur: (d) => (d.estReference ? t("export.oui") : t("export.non")),
        },
        {
          entete: t("export.misAJourLe"),
          valeur: (d) => formaterDateHeure(d.versionActive?.creeLe || d.modifieLe || d.creeLe),
        },
        {
          entete: t("export.auteur"),
          valeur: (d) => d.versionActive?.auteur?.nomComplet || d.createur?.nomComplet || "",
        },
        { entete: t("export.sha256"), valeur: (d) => d.versionActive?.hashSha256 ?? "" },
      ],
      chargerToutesLignes: () =>
        listerTousDocumentsGed({
          projetId: projetIdFixe ?? (criteres.projetId || undefined),
          elementId: criteres.elementId || undefined,
          categorie: criteres.categorie || undefined,
          categoriePhoto: criteres.categoriePhoto || undefined,
          origine: criteres.origine || undefined,
          estReference: criteres.referencesUniquement || undefined,
          q: criteres.recherche.trim() || undefined,
          dateDebut: criteres.dateDebut || undefined,
          dateFin: criteres.dateFin || undefined,
          tri: criteres.tri,
        }),
    }),
    [t, criteres, projetIdFixe],
  );

  if (!autoriseConsulter || categoriesVisibles.length === 0) {
    return (
      <Alert variant="avertissement" fermable={false}>
        <ShieldAlert aria-hidden="true" />
        <AlertTitle>{t("accesRefuse.titre")}</AlertTitle>
        <AlertDescription>{t("accesRefuse.description")}</AlertDescription>
      </Alert>
    );
  }

  const totalDocuments = stats?.total ?? requeteDocuments.data?.total ?? documents.length;
  const pctStockage = Math.min(100, Math.max(0, stockage?.pourcentageStockage ?? 0));

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="m-0 text-xl font-bold text-neutral-900">{t("titre")}</h1>
          <p className="mt-1 mb-0 text-sm text-neutral-600">
            {t("resume", {
              total: totalDocuments,
              references: stats?.nbReferences ?? 0,
              automatiques: stats?.nbAutomatiques ?? 0,
            })}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {categoriesDeposables.length > 0 && (
            <Button
              type="button"
              disabled={projetFixeClos || quotaCritique}
              onClick={() => setDepotOuvert(true)}
            >
              <Plus aria-hidden="true" />
              {criteres.categorie === "PV"
                ? t("actions.importerPv")
                : t("actions.deposer")}
            </Button>
          )}
        </div>
      </div>

      {projetFixeClos && (
        <Alert variant="avertissement" fermable={false}>
          <Lock aria-hidden="true" />
          <AlertDescription>{t("erreurs.projetClosLectureSeule")}</AlertDescription>
        </Alert>
      )}

      {stockage && (
        <div className="flex flex-col gap-2 rounded-cadre border border-neutral-200 bg-white p-3.5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-2 font-medium text-neutral-800">
              <HardDrive className="size-4 text-neutral-500" aria-hidden="true" />
              {t("stockage.titre")}
            </span>
            <span className="font-semibold text-neutral-900 tabular-nums">
              {stockage.estIllimite
                ? t("stockage.utiliseIllimite", {
                    utilise: formaterTailleFichier(stockage.stockageUtiliseOctets),
                  })
                : t("stockage.utiliseSur", {
                    utilise: formaterTailleFichier(stockage.stockageUtiliseOctets),
                    limite:
                      stockage.limiteStockageOctets !== null
                        ? formaterTailleFichier(stockage.limiteStockageOctets)
                        : "",
                  })}
            </span>
          </div>

          {!stockage.estIllimite && (
            <div
              className="h-2 w-full overflow-hidden rounded-full bg-neutral-200"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={pctStockage}
            >
              <div
                className={cn(
                  "h-full w-full origin-left rounded-full transition-transform duration-300",
                  stockage.niveauAlerteStockage === "CRITIQUE" ||
                    stockage.niveauAlerteStockage === "DANGER"
                    ? "bg-erreur"
                    : stockage.niveauAlerteStockage === "AVERTISSEMENT"
                      ? "bg-avertissement"
                      : "bg-primary-600",
                )}
                style={{ transform: `scaleX(${pctStockage / 100})` }}
              />
            </div>
          )}

          {stockage.niveauAlerteStockage === "AVERTISSEMENT" && (
            <Alert variant="avertissement">
              <AlertTriangle aria-hidden="true" />
              <AlertDescription>
                {t("stockage.avertissement80", {
                  pourcentage: Math.round(stockage.pourcentageStockage ?? 80),
                })}
              </AlertDescription>
            </Alert>
          )}
          {stockage.niveauAlerteStockage === "DANGER" && (
            <Alert variant="erreur">
              <AlertTriangle aria-hidden="true" />
              <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {t("stockage.danger95", {
                    pourcentage: Math.round(stockage.pourcentageStockage ?? 95),
                  })}
                </span>
                <Link
                  href="/abonnement?onglet=changer"
                  className="font-semibold underline underline-offset-2"
                >
                  {t("stockage.augmenterOffre")}
                </Link>
              </AlertDescription>
            </Alert>
          )}
          {stockage.niveauAlerteStockage === "CRITIQUE" && (
            <Alert variant="erreur" fermable={false}>
              <AlertTriangle aria-hidden="true" />
              <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                <span>{t("stockage.bloque100")}</span>
                <Link
                  href="/abonnement?onglet=changer"
                  className="font-semibold underline underline-offset-2"
                >
                  {t("stockage.augmenterOffre")}
                </Link>
              </AlertDescription>
            </Alert>
          )}
        </div>
      )}

      <div className="md:hidden">
        <Select
          value={ongletPartagesActif ? "PARTAGES" : criteres.categorie || TOUS}
          onValueChange={(v) => {
            if (v === "PARTAGES") {
              selectionnerOngletPartages();
            } else {
              selectionnerOngletCategorie(v === TOUS ? "" : (v as CategorieDocumentGed));
            }
          }}
        >
          <SelectTrigger aria-label={t("navigationCategories")} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TOUS}>
              {t("onglets.toutes")} ({totalDocuments})
            </SelectItem>
            {categoriesVisibles.map((cat) => (
              <SelectItem key={cat} value={cat}>
                {t(`categories.${cat}`)} ({stats?.parCategorie[cat] ?? 0})
              </SelectItem>
            ))}
            {autoriseSupervisionPartages && (
              <SelectItem value="PARTAGES">
                {t("vues.partages", { count: stats?.nbPartagesActifs ?? 0 })}
              </SelectItem>
            )}
          </SelectContent>
        </Select>
      </div>

      <nav
        aria-label={t("navigationCategories")}
        className="hidden flex-wrap items-center gap-1.5 border-b border-neutral-200 pb-2 md:flex"
      >
        <button
          type="button"
          onClick={() => selectionnerOngletCategorie("")}
          className={cn(
            "shrink-0 cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
            !ongletPartagesActif && criteres.categorie === ""
              ? "border-primary-600 bg-primary-600 text-white"
              : "border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50",
          )}
        >
          {t("onglets.toutes")} ({totalDocuments})
        </button>

        {categoriesVisibles.map((cat) => {
          const active = !ongletPartagesActif && criteres.categorie === cat;
          const nb = stats?.parCategorie[cat] ?? 0;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => selectionnerOngletCategorie(cat)}
              className={cn(
                "shrink-0 cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                active
                  ? "border-primary-600 bg-primary-600 text-white"
                  : "border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50",
              )}
            >
              {t(`categories.${cat}`)} ({nb})
            </button>
          );
        })}

        {autoriseSupervisionPartages && (
          <button
            type="button"
            onClick={selectionnerOngletPartages}
            className={cn(
              "ml-auto inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
              ongletPartagesActif
                ? "border-primary-600 bg-primary-600 text-white"
                : "border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50",
            )}
          >
            <Link2 className="size-3.5" aria-hidden="true" />
            {t("vues.partages", { count: stats?.nbPartagesActifs ?? 0 })}
          </button>
        )}
      </nav>

      {modeVueEffectif === "partages" ? (
        <PanneauPartagesGlobauxGed
          projetIdFixe={projetIdFixe}
          onOuvrirDocument={(id) => void ouvrirDocumentParId(id)}
        />
      ) : (
        <>
          {criteres.categorie === "PV" && (
            <Alert variant="information">
              <FileCheck2 aria-hidden="true" />
              <AlertTitle>{t("pv.titre")}</AlertTitle>
              <AlertDescription>{t("pv.description")}</AlertDescription>
            </Alert>
          )}

          {criteres.categorie === "CONTRATS" && (
            <Alert variant="information">
              <AlertTitle>{t("raccourcis.sectionContratsTitre")}</AlertTitle>
              <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                <span>{t("raccourcis.sectionContratsDescription")}</span>
                {projetCourantId && (
                  <span className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" size="sm" asChild>
                      <Link href={`/projets/${projetCourantId}/avenants`}>
                        <ExternalLink aria-hidden="true" />
                        {t("raccourcis.ouvrirContrats")}
                      </Link>
                    </Button>
                    {onOuvrirFicheClient ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={onOuvrirFicheClient}
                      >
                        <Eye aria-hidden="true" />
                        {t("raccourcis.ouvrirFicheMoa")}
                      </Button>
                    ) : (
                      <Button type="button" variant="outline" size="sm" asChild>
                        <Link href={`/projets/${projetCourantId}/fiche`}>
                          <ExternalLink aria-hidden="true" />
                          {t("raccourcis.ouvrirFicheMoa")}
                        </Link>
                      </Button>
                    )}
                  </span>
                )}
              </AlertDescription>
            </Alert>
          )}

          <Card className="overflow-hidden border-neutral-200">
            <div className="flex flex-col gap-3 border-b border-neutral-200 bg-neutral-50/50 p-3.5 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="relative min-w-52 flex-1 sm:max-w-xs">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-neutral-400"
                    aria-hidden="true"
                  />
                  <Input
                    value={criteres.recherche}
                    onChange={(e) => mettreAJourCriteres({ recherche: e.target.value })}
                    placeholder={t("filtres.recherchePlaceholder")}
                    aria-label={t("filtres.rechercheLibelle")}
                    className="pl-9"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {estOngletPhotos && (
                    <div className="inline-flex rounded-md border border-neutral-200 bg-white p-0.5">
                      <Button
                        type="button"
                        size="sm"
                        variant={vuePhotos === "galerie" ? "default" : "ghost"}
                        onClick={() => {
                          setVuePhotos("galerie");
                          synchroniserUrl(criteres, false, "galerie");
                        }}
                      >
                        <LayoutGrid aria-hidden="true" />
                        {t("vues.galerie")}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={vuePhotos === "liste" ? "default" : "ghost"}
                        onClick={() => {
                          setVuePhotos("liste");
                          synchroniserUrl(criteres, false, "liste");
                        }}
                      >
                        <LayoutList aria-hidden="true" />
                        {t("vues.liste")}
                      </Button>
                    </div>
                  )}

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-10 md:hidden"
                    onClick={() => setTiroirFiltresMobile(true)}
                  >
                    <Filter aria-hidden="true" />
                    {nbFiltresActifs > 0
                      ? t("vues.filtresActifs", { count: nbFiltresActifs })
                      : t("vues.filtres")}
                  </Button>

                  <Select
                    value={criteres.tri}
                    onValueChange={(v) => mettreAJourCriteres({ tri: v as TriDocumentsGed })}
                  >
                    <SelectTrigger aria-label={t("tri.label")} className="w-44 bg-white">
                      <ArrowUpDown className="size-3.5 text-neutral-400" aria-hidden="true" />
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TRIS_GED.map((tri) => (
                        <SelectItem key={tri} value={tri}>
                          {t(`tri.${tri}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <MenuExport
                    exporter={configurationExport}
                    lignes={documents}
                    compact
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      void telechargerExportListeServeur("documents", "xlsx", {
                        projet: projetIdFixe ?? (criteres.projetId || undefined),
                        categorie: criteres.categorie || undefined,
                        q: criteres.recherche.trim() || undefined,
                      }).catch(() => toast.error(t("export.erreurServeur")));
                    }}
                  >
                    <Download className="size-4" aria-hidden="true" />
                    {t("export.serveurXlsx")}
                  </Button>
                </div>
              </div>

              <div className="hidden flex-wrap items-center gap-2.5 md:flex">
                {!projetIdFixe && (
                  <div className="w-56">
                    <Combobox
                      options={optionsProjets}
                      valeur={criteres.projetId || TOUS}
                      onChange={(v) =>
                        mettreAJourCriteres({
                          projetId: v === TOUS ? "" : v,
                          elementId: "",
                        })
                      }
                      placeholder={t("filtres.tousProjets")}
                      aria-label={t("filtres.projetLibelle")}
                      largeur="pleine"
                    />
                  </div>
                )}

                {estOngletPhotos && (
                  <div className="w-52">
                    <SelecteurCategoriePhoto
                      valeur={criteres.categoriePhoto}
                      onChange={(v) => mettreAJourCriteres({ categoriePhoto: v })}
                      modeFiltre
                    />
                  </div>
                )}

                {estOngletPhotos && projetCourantId && (
                  <div className="w-60">
                    <SelecteurTacheProjet
                      projetId={projetCourantId}
                      valeur={criteres.elementId}
                      onChange={(v) => mettreAJourCriteres({ elementId: v })}
                      modeFiltre
                    />
                  </div>
                )}

                <Select
                  value={criteres.origine || TOUS}
                  onValueChange={(v) =>
                    mettreAJourCriteres({
                      origine: v === TOUS ? "" : (v as OrigineDocumentGed),
                    })
                  }
                >
                  <SelectTrigger aria-label={t("filtres.origineLibelle")} className="w-44 bg-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={TOUS}>{t("filtres.toutesOrigines")}</SelectItem>
                    {ORIGINES_GED.map((orig) => (
                      <SelectItem key={orig} value={orig}>
                        {t(`origines.${orig}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <SelecteurDate
                  valeur={criteres.dateDebut}
                  onChange={(d) => mettreAJourCriteres({ dateDebut: d })}
                  placeholder={t("filtres.dateDebut")}
                  effacable
                />

                <SelecteurDate
                  valeur={criteres.dateFin}
                  onChange={(d) => mettreAJourCriteres({ dateFin: d })}
                  placeholder={t("filtres.dateFin")}
                  effacable
                />

                <label
                  htmlFor="ged-filtre-references"
                  className="inline-flex h-[var(--input-height-md)] cursor-pointer items-center gap-2 rounded-md border border-neutral-200 bg-white px-3 text-sm text-neutral-700 select-none"
                >
                  <Checkbox
                    id="ged-filtre-references"
                    checked={criteres.referencesUniquement}
                    onCheckedChange={(c) =>
                      mettreAJourCriteres({ referencesUniquement: c === true })
                    }
                  />
                  <span>{t("filtres.referencesUniquement")}</span>
                </label>

                {filtresActifs && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={reinitialiserFiltres}
                  >
                    <RotateCcw aria-hidden="true" />
                    {tTableau("reinitialiserFiltres")}
                  </Button>
                )}
              </div>
            </div>

            <div className="p-0">
              {requeteDocuments.isPending ? (
                <div className="p-6">
                  <EtatChargement message={t("chargement")} />
                </div>
              ) : requeteDocuments.isError ? (
                <div className="p-6">
                  {estApiGedIndisponible(requeteDocuments.error) ? (
                    <Alert variant="information" fermable={false}>
                      <AlertTitle>{t("apiIndisponible.titre")}</AlertTitle>
                      <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                        <span>{t("apiIndisponible.description")}</span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void requeteDocuments.refetch()}
                        >
                          {t("actions.reessayer")}
                        </Button>
                      </AlertDescription>
                    </Alert>
                  ) : (
                    <EtatErreur
                      message={
                        requeteDocuments.error instanceof ErreurApi
                          ? requeteDocuments.error.message
                          : t("erreurs.chargementListe")
                      }
                      onReessayer={() => void requeteDocuments.refetch()}
                    />
                  )}
                </div>
              ) : modeVueEffectif === "galerie" ? (
                <div className="p-4">
                  <GaleriePhotosGed
                    photos={documents}
                    autoriseTelecharger={autoriseTelecharger}
                    onOuvrirDetail={(doc) => ouvrirDetail(doc, "metadonnees")}
                  />
                </div>
              ) : documents.length === 0 ? (
                <div className="p-6">
                  <EtatVide
                    titre={
                      filtresActifs
                        ? t("vide.aucunResultat")
                        : criteres.categorie === "PV"
                          ? t("pv.vide")
                          : t("vide.aucunDocument")
                    }
                  />
                </div>
              ) : (
                <>
                  <div className="hidden md:block">
                    <DataTable
                      donnees={documents}
                      colonnes={colonnes}
                      cleLigne={(doc) => doc.id}
                      messageVide={t("vide.aucunDocument")}
                    />
                  </div>

                  <div className="flex flex-col divide-y divide-neutral-200 md:hidden">
                    {documents.map((doc) => {
                      const autoriseSuppr = peutSupprimerDocument(droits, doc);
                      const autorisePartage = peutPartagerDocument(droits, doc);
                      const ver = doc.versionActive;
                      const ext = extraireExtensionFichier(ver?.nomFichier);
                      return (
                        <div key={doc.id} className="flex flex-col gap-2.5 p-3.5">
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => ouvrirDetail(doc, "metadonnees")}
                              className="min-w-0 flex-1 cursor-pointer border-0 bg-transparent p-0 text-left"
                            >
                              <p className="m-0 font-semibold text-neutral-900">{doc.nom}</p>
                            </button>
                            <Badge variante="secondaire">{ver?.numero ?? "v1"}</Badge>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variante="neutre">
                              {t(`categories.${doc.categorie}`)}
                            </Badge>
                            {doc.estValideBpe && (
                              <Badge variante="succes">{t("badges.valideBpe")}</Badge>
                            )}
                            {doc.estReference && (
                              <Badge variante="avertissement" icone={<Star aria-hidden="true" />}>
                                {t("detail.badgeReference")}
                              </Badge>
                            )}
                            {doc.categoriePhoto && (
                              <Badge variante="neutre">{doc.categoriePhoto}</Badge>
                            )}
                          </div>

                          <p className="m-0 text-xs text-neutral-600 tabular-nums">
                            {joindreInfosGed(
                              !projetIdFixe ? doc.projetNom : "",
                              ext && ver ? `${ext} · ${formaterTailleFichier(ver.taille)}` : "",
                              formaterDate(ver?.creeLe || doc.creeLe),
                            )}
                          </p>

                          <div className="flex flex-wrap gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="min-h-11"
                              onClick={() => ouvrirDetail(doc, "metadonnees")}
                            >
                              <Eye aria-hidden="true" />
                              {t("actions.detailEtVersions")}
                            </Button>
                            {autoriseTelecharger && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="min-h-11"
                                disabled={telechargementDocId === doc.id}
                                onClick={() => void telechargerDirect(doc)}
                              >
                                <Download aria-hidden="true" />
                                {t("actions.telecharger")}
                              </Button>
                            )}
                            {autorisePartage && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="min-h-11"
                                onClick={() => setDocPartage(doc)}
                              >
                                <Share2 aria-hidden="true" />
                                {t("actions.partager")}
                              </Button>
                            )}
                            {autoriseSuppr && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="min-h-11 text-erreur hover:bg-erreur/10 hover:text-erreur"
                                onClick={() => setDocSuppression(doc)}
                              >
                                <Trash2 aria-hidden="true" />
                                {t("actions.supprimer")}
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </Card>

          <Pagination
            pageIndex={page - 1}
            nombrePages={nombrePages}
            peutPagePrecedente={page > 1}
            peutPageSuivante={page < nombrePages}
            allerPremierePage={() => setPage(1)}
            allerPagePrecedente={() => setPage((p) => Math.max(1, p - 1))}
            allerPageSuivante={() => setPage((p) => Math.min(nombrePages, p + 1))}
            allerDernierePage={() => setPage(nombrePages)}
          />
        </>
      )}

      <Sheet open={tiroirFiltresMobile} onOpenChange={setTiroirFiltresMobile}>
        <SheetContent side="right" className="flex w-full flex-col gap-4 sm:max-w-md">
          <SheetHeader className="text-left">
            <SheetTitle>{t("vues.filtres")}</SheetTitle>
          </SheetHeader>

          <div className="flex flex-1 flex-col gap-3 overflow-y-auto">
            {!projetIdFixe && (
              <div className="flex flex-col gap-1.5">
                <Label>{t("filtres.projetLibelle")}</Label>
                <Combobox
                  options={optionsProjets}
                  valeur={criteres.projetId || TOUS}
                  onChange={(v) =>
                    mettreAJourCriteres({
                      projetId: v === TOUS ? "" : v,
                      elementId: "",
                    })
                  }
                  placeholder={t("filtres.tousProjets")}
                  largeur="pleine"
                />
              </div>
            )}

            {estOngletPhotos && (
              <div className="flex flex-col gap-1.5">
                <Label>{t("galerie.filtreCategoriePhoto")}</Label>
                <SelecteurCategoriePhoto
                  valeur={criteres.categoriePhoto}
                  onChange={(v) => mettreAJourCriteres({ categoriePhoto: v })}
                  modeFiltre
                />
              </div>
            )}

            {estOngletPhotos && projetCourantId && (
              <div className="flex flex-col gap-1.5">
                <Label>{t("galerie.filtreTache")}</Label>
                <SelecteurTacheProjet
                  projetId={projetCourantId}
                  valeur={criteres.elementId}
                  onChange={(v) => mettreAJourCriteres({ elementId: v })}
                  modeFiltre
                />
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <Label>{t("filtres.origineLibelle")}</Label>
              <Select
                value={criteres.origine || TOUS}
                onValueChange={(v) =>
                  mettreAJourCriteres({
                    origine: v === TOUS ? "" : (v as OrigineDocumentGed),
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={TOUS}>{t("filtres.toutesOrigines")}</SelectItem>
                  {ORIGINES_GED.map((orig) => (
                    <SelectItem key={orig} value={orig}>
                      {t(`origines.${orig}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label>{t("filtres.dateDebut")}</Label>
              <SelecteurDate
                valeur={criteres.dateDebut}
                onChange={(d) => mettreAJourCriteres({ dateDebut: d })}
                placeholder={t("filtres.dateDebut")}
                effacable
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label>{t("filtres.dateFin")}</Label>
              <SelecteurDate
                valeur={criteres.dateFin}
                onChange={(d) => mettreAJourCriteres({ dateFin: d })}
                placeholder={t("filtres.dateFin")}
                effacable
              />
            </div>

            <label
              htmlFor="ged-mobile-references"
              className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-neutral-200 px-3 text-sm"
            >
              <Checkbox
                id="ged-mobile-references"
                checked={criteres.referencesUniquement}
                onCheckedChange={(c) =>
                  mettreAJourCriteres({ referencesUniquement: c === true })
                }
              />
              <span>{t("filtres.referencesUniquement")}</span>
            </label>
          </div>

          <SheetFooter className="flex flex-col gap-2">
            {filtresActifs && (
              <Button
                type="button"
                variant="outline"
                className="min-h-11 w-full"
                onClick={() => {
                  reinitialiserFiltres();
                  setTiroirFiltresMobile(false);
                }}
              >
                <RotateCcw aria-hidden="true" />
                {tTableau("reinitialiserFiltres")}
              </Button>
            )}
            <Button
              type="button"
              className="min-h-11 w-full"
              onClick={() => setTiroirFiltresMobile(false)}
            >
              {t("vues.appliquer")}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <ModaleDepotDocument
        ouverte={depotOuvert}
        projets={projetsPourModale}
        projetIdParDefaut={projetIdFixe ?? (criteres.projetId || undefined)}
        categorieParDefaut={criteres.categorie}
        stockage={stockage}
        onFermer={() => setDepotOuvert(false)}
        onSucces={() => {
          void clientRequetes.invalidateQueries({ queryKey: CLE_TOUTES_LISTES_DOCUMENTS_GED });
          void clientRequetes.invalidateQueries({ queryKey: CLE_TOUTES_STATISTIQUES_GED });
        }}
      />

      <TiroirDetailDocument
        ouverte={Boolean(docDetail)}
        document={docDetail}
        ongletInitial={ongletDetail}
        suspendreApercu={Boolean(docNouvelleVersion || docPartage || docSuppression)}
        suspendreExterne={suspendreDetailExterne}
        onOuvrirFicheClient={onOuvrirFicheClient}
        onFermer={() => setDocDetail(null)}
        onDemanderNouvelleVersion={(doc) => setDocNouvelleVersion(doc)}
        onDemanderPartage={(doc) => setDocPartage(doc)}
        onDemanderSuppression={(doc) => setDocSuppression(doc)}
        onBasculerReference={basculerReference}
        epingleEnCours={Boolean(docDetail && epingleDocId === docDetail.id)}
      />

      <ModaleNouvelleVersion
        ouverte={Boolean(docNouvelleVersion)}
        document={docNouvelleVersion}
        onFermer={() => setDocNouvelleVersion(null)}
      />

      <ModalePartageExterne
        ouverte={Boolean(docPartage)}
        document={docPartage}
        onFermer={() => setDocPartage(null)}
      />

      <ModaleSuppressionDocument
        ouverte={Boolean(docSuppression)}
        document={docSuppression}
        onFermer={() => setDocSuppression(null)}
        onSupprime={(idSupprime) => {
          setDocDetail((courant) => (courant?.id === idSupprime ? null : courant));
        }}
      />
    </div>
  );
}
