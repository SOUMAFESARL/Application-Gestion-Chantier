"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Building2,
  Download,
  ExternalLink,
  Eye,
  FileText,
  FolderKanban,
  Mail,
  MapPin,
  PackagePlus,
  Pencil,
  Phone,
  Power,
  PowerOff,
  Receipt,
  Star,
  Trash2,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import {
  VisionneuseDocumentModal,
  type CibleApercuDocument,
} from "@/components/metier/ApercuDocument";
import { Badge, ChampMontant, EtatChargement, TiroirFormulaire } from "@/components/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { PERMISSIONS, peutCode, useDroits } from "@/features/habilitations";
import { afficherTelephone, PAYS_TELEPHONE_DEFAUT } from "@/features/referentiels/telephone";
import { ErreurApi } from "@/lib/api";
import { formaterDate, formaterMontant } from "@/lib/format";
import { cn } from "@/lib/utils";

import {
  basculerStatutTiers,
  creerArticleFournisseur,
  lireTiers,
  listerArticlesFournisseur,
  listerHistoriqueAchatsTiers,
  listerOptionsArticlesTiers,
  retirerContratTiers,
  supprimerArticleFournisseur,
  supprimerTiers,
  telechargerContratTiers,
} from "../adaptateur";
import { CLES_TIERS } from "../cles";
import { formaterNoteEvaluation } from "../regles";
import type { Tiers } from "../types";

const SEPARATEUR_DETAIL = " \u00b7 ";
type OngletDetailTiers = "fiche" | "catalogue" | "historique";

/**
 * Tiroir de detail d'un partenaire/tiers a 3 onglets :
 * 1. Fiche & Contacts (tel:/mailto:, etoiles 0-5, chantiers lies)
 * 2. Catalogue articles (articles fournis, prix indicatifs selon droits)
 * 3. Historique achats (BC et BRV associes)
 */
export function TiroirDetailTiers({
  tiersInitial,
  pays,
  peutEcrire,
  onModifier,
  onFermer,
}: {
  tiersInitial: Tiers;
  pays: string;
  peutEcrire: boolean;
  onModifier: (tiers: Tiers) => void;
  onFermer: () => void;
}) {
  const t = useTranslations("tiers.detail");
  const tApercu = useTranslations("uiGenerique.apercuDocument");
  const tTypes = useTranslations("tiers.types");
  const tRoles = useTranslations("tiers.roles");
  const tStatuts = useTranslations("tiers.statuts");
  const cache = useQueryClient();
  const { droits } = useDroits();
  const peutVoirMontants = peutCode(droits, PERMISSIONS.VOIR_MONTANTS);

  const [onglet, setOnglet] = useState<OngletDetailTiers>("fiche");
  const [confirmationSuppression, setConfirmationSuppression] = useState(false);
  const [erreurAction, setErreurAction] = useState<string | null>(null);
  const [telechargementContrat, setTelechargementContrat] = useState(false);
  const [apercuContrat, setApercuContrat] = useState<CibleApercuDocument | null>(null);

  async function gererTelechargementContrat(tiersId: string, nom: string) {
    setTelechargementContrat(true);
    try {
      const blob = await telechargerContratTiers(tiersId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = nom || "contrat";
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error(t("erreurContrat"));
    } finally {
      setTelechargementContrat(false);
    }
  }

  const mutationRetirerContrat = useMutation({
    mutationFn: () => retirerContratTiers(tiersInitial.id),
    onSuccess: () => {
      toast.success(t("contratRetire"));
      void cache.invalidateQueries({ queryKey: CLES_TIERS.detail(tiersInitial.id) });
      void cache.invalidateQueries({ queryKey: CLES_TIERS.tous });
    },
    onError: () => {
      toast.error(t("erreurContrat"));
    },
  });

  // Formulaire inline ajout article fournisseur
  const [ajoutOuvert, setAjoutOuvert] = useState(false);
  const [articleChoisi, setArticleChoisi] = useState("");
  const [referenceFournisseur, setReferenceFournisseur] = useState("");
  const [delaiJours, setDelaiJours] = useState("");
  const [prixFcfa, setPrixFcfa] = useState("");
  const [estPrefere, setEstPrefere] = useState(false);

  const requeteDetail = useQuery({
    queryKey: CLES_TIERS.detail(tiersInitial.id),
    queryFn: ({ signal }) => lireTiers(tiersInitial.id, signal),
    initialData: tiersInitial,
  });

  const requeteArticles = useQuery({
    queryKey: CLES_TIERS.articles(tiersInitial.id),
    queryFn: ({ signal }) => listerArticlesFournisseur(tiersInitial.id, signal),
    enabled: onglet === "catalogue",
  });

  const requeteOptionsArticles = useQuery({
    queryKey: CLES_TIERS.optionsArticles,
    queryFn: ({ signal }) => listerOptionsArticlesTiers(signal),
    enabled: onglet === "catalogue" && ajoutOuvert,
  });

  const requeteHistorique = useQuery({
    queryKey: CLES_TIERS.historiqueAchats(tiersInitial.id),
    queryFn: ({ signal }) => listerHistoriqueAchatsTiers(tiersInitial.id, signal),
    enabled: onglet === "historique",
  });

  const tiers = requeteDetail.data ?? tiersInitial;
  const IconeType = tiers.typeTiers === "ENTREPRISE" ? Building2 : UserRound;

  function messageErreur(cause: unknown): string {
    return cause instanceof ErreurApi && cause.message ? cause.message : t("erreur");
  }

  const basculeStatut = useMutation({
    mutationFn: () => basculerStatutTiers(tiers.id, !tiers.estActif),
    onSuccess: (misAJour) => {
      setErreurAction(null);
      setConfirmationSuppression(false);
      toast.success(
        misAJour.estActif
          ? t("succesActivation", { nom: misAJour.raisonSociale })
          : t("succesDesactivation", { nom: misAJour.raisonSociale }),
      );
      void cache.invalidateQueries({ queryKey: CLES_TIERS.tous });
    },
    onError: (cause) => setErreurAction(messageErreur(cause)),
  });

  const suppression = useMutation({
    mutationFn: () => supprimerTiers(tiers.id),
    onSuccess: () => {
      setConfirmationSuppression(false);
      toast.success(t("succesSuppression", { nom: tiers.raisonSociale }));
      void cache.invalidateQueries({ queryKey: CLES_TIERS.tous });
      onFermer();
    },
    onError: (cause) => setErreurAction(messageErreur(cause)),
  });

  const ajoutArticle = useMutation({
    mutationFn: () => {
      const prixNombre = Number(prixFcfa.replace(/\s+/g, ""));
      const delaiNombre = delaiJours.trim() ? Number(delaiJours) : null;
      return creerArticleFournisseur(tiers.id, {
        articleId: articleChoisi,
        referenceFournisseur,
        delaiLivraisonJours:
          delaiNombre !== null && !Number.isNaN(delaiNombre) && delaiNombre >= 0
            ? Math.round(delaiNombre)
            : null,
        prixIndicatifCentimes:
          peutVoirMontants && prixFcfa.trim() !== "" && !Number.isNaN(prixNombre) && prixNombre >= 0
            ? Math.round(prixNombre * 100)
            : undefined,
        estPrefere,
      });
    },
    onSuccess: () => {
      toast.success(t("catalogue.succesAjout"));
      setArticleChoisi("");
      setReferenceFournisseur("");
      setDelaiJours("");
      setPrixFcfa("");
      setEstPrefere(false);
      setAjoutOuvert(false);
      void cache.invalidateQueries({ queryKey: CLES_TIERS.articles(tiers.id) });
    },
    onError: (cause) => toast.error(messageErreur(cause)),
  });

  const retraitArticle = useMutation({
    mutationFn: (articleFournisseurId: string) =>
      supprimerArticleFournisseur(tiers.id, articleFournisseurId),
    onSuccess: () => {
      toast.success(t("catalogue.succesRetrait"));
      void cache.invalidateQueries({ queryKey: CLES_TIERS.articles(tiers.id) });
    },
    onError: (cause) => toast.error(messageErreur(cause)),
  });

  const noteFormatee = formaterNoteEvaluation(tiers.noteEvaluation);
  const etoilesActives =
    tiers.noteEvaluation !== null && !Number.isNaN(tiers.noteEvaluation)
      ? Math.round(tiers.noteEvaluation)
      : 0;
  const telephoneAffiche = afficherTelephone(tiers.telephone, pays || PAYS_TELEPHONE_DEFAUT);
  const telHref = tiers.telephone ? `tel:${tiers.telephone.replace(/\s+/g, "")}` : "";
  const suppressionBloquee = tiers.estReference || tiers.projetsLies.length > 0;

  const articlesLies = requeteArticles.data ?? [];
  const idsLies = new Set(articlesLies.map((a) => a.articleId));
  const optionsCatalogue = (requeteOptionsArticles.data ?? [])
    .filter((o) => !idsLies.has(o.id))
    .map((o) => ({ valeur: o.id, libelle: `${o.code} - ${o.designation}` }));

  return (
    <>
      <TiroirFormulaire
        ouverte={!apercuContrat}
        onFermer={onFermer}
        taille="lg"
        titre={
          <span className="flex items-center gap-2">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-cadre bg-primary-50 text-primary-700">
              <IconeType className="size-4" aria-hidden="true" />
            </span>
            <span className="truncate">{tiers.raisonSociale}</span>
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span>{tTypes(tiers.typeTiers)}</span>
            <Badge variante={tiers.estActif ? "succes" : "neutre"}>
              {tStatuts(tiers.estActif ? "ACTIF" : "INACTIF")}
            </Badge>
          </span>
        }
        afficherValidation={false}
        classeCorps="gap-5"
        sousEnTete={
          <div className="border-b border-neutral-200 px-6 pb-4 pt-3">
            {peutEcrire && (
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => onModifier(tiers)}
                >
                  <Pencil aria-hidden="true" />
                  <span>{t("modifier")}</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={basculeStatut.isPending}
                  onClick={() => basculeStatut.mutate()}
                >
                  {tiers.estActif ? (
                    <PowerOff aria-hidden="true" />
                  ) : (
                    <Power aria-hidden="true" />
                  )}
                  <span>{tiers.estActif ? t("desactiver") : t("activer")}</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="text-erreur"
                  onClick={() => {
                    setErreurAction(null);
                    setConfirmationSuppression(true);
                  }}
                >
                  <Trash2 aria-hidden="true" />
                  <span>{t("supprimer")}</span>
                </Button>
              </div>
            )}

            <div
              role="tablist"
              aria-label={t("ongletsAria")}
              className="grid grid-cols-3 gap-1 rounded-cadre border border-neutral-200 bg-neutral-100 p-1"
            >
              {(["fiche", "catalogue", "historique"] as const).map((cle) => (
                <button
                  key={cle}
                  type="button"
                  role="tab"
                  aria-selected={onglet === cle}
                  onClick={() => setOnglet(cle)}
                  className={cn(
                    "min-h-[44px] cursor-pointer rounded-md border-0 px-2 py-1.5 text-xs font-medium transition-colors sm:text-sm",
                    onglet === cle
                      ? "bg-card text-neutral-900 shadow-xs"
                      : "bg-transparent text-neutral-600 hover:text-neutral-900",
                  )}
                >
                  {t(`onglets.${cle}`)}
                </button>
              ))}
            </div>
          </div>
        }
      >
            {erreurAction && !confirmationSuppression && (
              <Alert variant="erreur">
                <AlertCircle aria-hidden="true" />
                <AlertDescription>{erreurAction}</AlertDescription>
              </Alert>
            )}

            {onglet === "fiche" && (
              <>
                <section className="flex flex-col gap-2">
                  <h3 className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">
                    {t("sectionRoles")}
                  </h3>
                  {tiers.roles.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {tiers.roles.map((role) => (
                        <Badge key={role} variante="information">
                          {tRoles(role)}
                        </Badge>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-neutral-500">{t("aucunRole")}</p>
                  )}
                </section>

                <section className="flex flex-col gap-2.5 rounded-cadre border border-neutral-200 bg-neutral-50/50 p-4">
                  <h3 className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">
                    {t("sectionCoordonnees")}
                  </h3>
                  <dl className="grid gap-3 text-sm sm:grid-cols-2">
                    <div className="flex items-start gap-2">
                      <Phone className="mt-0.5 size-4 shrink-0 text-neutral-400" aria-hidden="true" />
                      <div className="min-w-0">
                        <dt className="text-xs text-neutral-500">{t("telephone")}</dt>
                        <dd className="font-medium text-neutral-900 tabular-nums">
                          {telephoneAffiche && telHref ? (
                            <a href={telHref} className="text-primary-700 hover:underline">
                              {telephoneAffiche}
                            </a>
                          ) : (
                            t("nonRenseigne")
                          )}
                        </dd>
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      <Mail className="mt-0.5 size-4 shrink-0 text-neutral-400" aria-hidden="true" />
                      <div className="min-w-0">
                        <dt className="text-xs text-neutral-500">{t("email")}</dt>
                        <dd className="truncate font-medium text-neutral-900">
                          {tiers.email ? (
                            <a
                              href={`mailto:${tiers.email}`}
                              className="text-primary-700 hover:underline"
                            >
                              {tiers.email}
                            </a>
                          ) : (
                            t("nonRenseigne")
                          )}
                        </dd>
                      </div>
                    </div>
                    <div className="flex items-start gap-2 sm:col-span-2">
                      <MapPin className="mt-0.5 size-4 shrink-0 text-neutral-400" aria-hidden="true" />
                      <div className="min-w-0">
                        <dt className="text-xs text-neutral-500">{t("localisation")}</dt>
                        <dd className="font-medium text-neutral-900">
                          {[tiers.adresse, tiers.ville].filter(Boolean).join(SEPARATEUR_DETAIL) ||
                            t("nonRenseigne")}
                        </dd>
                      </div>
                    </div>
                  </dl>
                </section>

                <section className="flex flex-col gap-2.5 rounded-cadre border border-neutral-200 bg-neutral-0 p-4">
                  <h3 className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">
                    {t("sectionAdministratif")}
                  </h3>
                  <dl className="grid gap-3 text-sm sm:grid-cols-3">
                    <div>
                      <dt className="text-xs text-neutral-500">{t("rccm")}</dt>
                      <dd className="font-medium text-neutral-900">
                        {tiers.rccm || t("nonRenseigne")}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-neutral-500">{t("nif")}</dt>
                      <dd className="font-medium text-neutral-900">
                        {tiers.nif || t("nonRenseigne")}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-neutral-500">{t("noteEvaluation")}</dt>
                      <dd className="flex items-center gap-1.5 font-medium text-neutral-900 tabular-nums">
                        {noteFormatee ? (
                          <>
                            <span className="inline-flex items-center gap-0.5" aria-hidden="true">
                              {[1, 2, 3, 4, 5].map((rang) => (
                                <Star
                                  key={rang}
                                  className={cn(
                                    "size-3.5",
                                    rang <= etoilesActives
                                      ? "fill-avertissement text-avertissement"
                                      : "text-neutral-300",
                                  )}
                                />
                              ))}
                            </span>
                            <span>{noteFormatee}</span>
                          </>
                        ) : (
                          t("nonRenseigne")
                        )}
                      </dd>
                    </div>
                  </dl>
                </section>

                {tiers.contratUrl && (
                  <section className="flex flex-col gap-2.5">
                    <h3 className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">
                      {t("sectionContrat")}
                    </h3>
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-cadre border border-neutral-200 bg-neutral-0 px-4 py-3">
                      <div className="flex min-w-0 items-center gap-2">
                        <FileText className="size-4 shrink-0 text-primary-600" aria-hidden="true" />
                        <span className="truncate text-sm font-medium text-neutral-900">
                          {tiers.contratNom || t("contratSansNom")}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setApercuContrat({
                              id: `tiers-contrat:${tiers.id}`,
                              nom: tiers.contratNom || t("contratSansNom"),
                              nomFichier: tiers.contratNom || "contrat",
                              chargerApercu: () => telechargerContratTiers(tiers.id),
                              onTelecharger: () =>
                                void gererTelechargementContrat(tiers.id, tiers.contratNom),
                            })
                          }
                        >
                          <Eye aria-hidden="true" />
                          <span>{tApercu("apercu")}</span>
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={telechargementContrat}
                          onClick={() =>
                            void gererTelechargementContrat(tiers.id, tiers.contratNom)
                          }
                        >
                          <Download aria-hidden="true" />
                          <span>{t("telechargerContrat")}</span>
                        </Button>
                        {peutEcrire && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={mutationRetirerContrat.isPending}
                            onClick={() => mutationRetirerContrat.mutate()}
                            className="text-erreur hover:bg-erreur/10 hover:text-erreur"
                          >
                            <Trash2 aria-hidden="true" />
                            <span>{t("retirerContrat")}</span>
                          </Button>
                        )}
                      </div>
                    </div>
                  </section>
                )}

                <section className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">
                      {t("sectionProjetsLies", { n: tiers.projetsLies.length })}
                    </h3>
                  </div>
                  {requeteDetail.isFetching && tiers.projetsLies.length === 0 ? (
                    <EtatChargement />
                  ) : tiers.projetsLies.length === 0 ? (
                    <p className="rounded-cadre border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-500">
                      {t("aucunProjetLie")}
                    </p>
                  ) : (
                    <ul className="flex flex-col divide-y divide-neutral-200 rounded-cadre border border-neutral-200 bg-neutral-0">
                      {tiers.projetsLies.map((projet) => (
                        <li
                          key={projet.id}
                          className="flex items-center justify-between gap-3 px-4 py-3"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <FolderKanban
                              className="size-4 shrink-0 text-primary-600"
                              aria-hidden="true"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-neutral-900">
                                {projet.nom}
                              </p>
                              <p className="truncate text-xs text-neutral-500">
                                {[projet.reference, projet.ville, ...projet.relations]
                                  .filter(Boolean)
                                  .join(SEPARATEUR_DETAIL)}
                              </p>
                            </div>
                          </div>
                          <Link
                            href={`/projets/${projet.id}`}
                            className="inline-flex min-h-[44px] shrink-0 items-center gap-1 px-2 text-xs font-medium text-primary-600 hover:underline"
                          >
                            <span>{t("ouvrirProjet")}</span>
                            <ExternalLink className="size-3.5" aria-hidden="true" />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </>
            )}

            {onglet === "catalogue" && (
              <section className="flex flex-col gap-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">
                    {t("catalogue.titre")}
                  </h3>
                  {peutEcrire && (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => setAjoutOuvert((v) => !v)}
                    >
                      <PackagePlus aria-hidden="true" />
                      <span>{ajoutOuvert ? t("annuler") : t("catalogue.ajouter")}</span>
                    </Button>
                  )}
                </div>

                {ajoutOuvert && peutEcrire && (
                  <div className="flex flex-col gap-3 rounded-cadre border border-neutral-200 bg-neutral-50 p-4">
                    <div className="flex flex-col gap-1.5">
                      <Label>{t("catalogue.articleLabel")}</Label>
                      <Combobox
                        options={optionsCatalogue}
                        valeur={articleChoisi}
                        onChange={setArticleChoisi}
                        placeholder={t("catalogue.articlePlaceholder")}
                        placeholderRecherche={t("catalogue.articleRecherche")}
                        aucunResultat={t("catalogue.articleAucun")}
                      />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="flex flex-col gap-1.5">
                        <Label htmlFor="ref-fournisseur">
                          {t("catalogue.referenceLabel")}
                        </Label>
                        <Input
                          id="ref-fournisseur"
                          value={referenceFournisseur}
                          onChange={(e) => setReferenceFournisseur(e.target.value)}
                          placeholder={t("catalogue.referencePlaceholder")}
                        />
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <Label htmlFor="delai-fournisseur">
                          {t("catalogue.delaiLabel")}
                        </Label>
                        <Input
                          id="delai-fournisseur"
                          type="number"
                          min={0}
                          value={delaiJours}
                          onChange={(e) => setDelaiJours(e.target.value)}
                        />
                      </div>
                    </div>
                    {peutVoirMontants && (
                      <div className="flex flex-col gap-1.5">
                        <Label htmlFor="prix-fournisseur">
                          {t("catalogue.prixLabel")}
                        </Label>
                        <ChampMontant
                          id="prix-fournisseur"
                          valeur={prixFcfa}
                          onChange={(_num, brut) => setPrixFcfa(brut)}
                          unite="FCFA"
                        />
                      </div>
                    )}
                    <label className="flex min-h-[var(--input-height)] cursor-pointer items-center justify-between gap-3 rounded-md border border-input bg-card px-3 text-sm font-medium text-neutral-800">
                      <span>{t("catalogue.prefereLabel")}</span>
                      <Switch checked={estPrefere} onCheckedChange={setEstPrefere} />
                    </label>
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        disabled={!articleChoisi || ajoutArticle.isPending}
                        onClick={() => ajoutArticle.mutate()}
                      >
                        {t("catalogue.enregistrer")}
                      </Button>
                    </div>
                  </div>
                )}

                {requeteArticles.isPending ? (
                  <EtatChargement />
                ) : articlesLies.length === 0 ? (
                  <p className="rounded-cadre border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-500">
                    {t("catalogue.vide")}
                  </p>
                ) : (
                  <ul className="flex flex-col divide-y divide-neutral-200 rounded-cadre border border-neutral-200 bg-neutral-0">
                    {articlesLies.map((art) => (
                      <li
                        key={art.id}
                        className="flex items-start justify-between gap-3 px-4 py-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-medium text-neutral-900">
                              {art.articleCode} - {art.articleLibelle}
                            </span>
                            {art.estPrefere && (
                              <Badge variante="succes">{t("catalogue.prefereBadge")}</Badge>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-neutral-500 tabular-nums">
                            {[
                              art.referenceFournisseur
                                ? t("catalogue.refPrefixe", { ref: art.referenceFournisseur })
                                : "",
                              art.delaiLivraisonJours !== null
                                ? t("catalogue.delaiValeur", { j: art.delaiLivraisonJours })
                                : "",
                              peutVoirMontants &&
                              art.prixIndicatifCentimes !== undefined &&
                              art.prixIndicatifCentimes !== null
                                ? formaterMontant(art.prixIndicatifCentimes)
                                : "",
                            ]
                              .filter(Boolean)
                              .join(SEPARATEUR_DETAIL) || art.unite}
                          </p>
                        </div>
                        {peutEcrire && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={t("catalogue.retirerAria", { nom: art.articleLibelle })}
                            disabled={retraitArticle.isPending}
                            onClick={() => retraitArticle.mutate(art.id)}
                          >
                            <Trash2 className="text-erreur" />
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {onglet === "historique" && (
              <section className="flex flex-col gap-3">
                <h3 className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">
                  {t("historique.titre")}
                </h3>
                {requeteHistorique.isPending ? (
                  <EtatChargement />
                ) : (requeteHistorique.data ?? []).length === 0 ? (
                  <p className="rounded-cadre border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-500">
                    {t("historique.vide")}
                  </p>
                ) : (
                  <ul className="flex flex-col gap-3">
                    {(requeteHistorique.data ?? []).map((achat) => (
                      <li
                        key={achat.bcId}
                        className="flex flex-col gap-2 rounded-cadre border border-neutral-200 bg-neutral-0 p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <Receipt className="size-4 shrink-0 text-primary-600" aria-hidden="true" />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-neutral-900 tabular-nums">
                                {achat.bcNumero}
                              </p>
                              <p className="truncate text-xs text-neutral-500">
                                {[achat.projetNom, achat.dateBc ? formaterDate(achat.dateBc) : ""]
                                  .filter(Boolean)
                                  .join(SEPARATEUR_DETAIL)}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            {peutVoirMontants &&
                              achat.montantTotalCentimes !== undefined &&
                              achat.montantTotalCentimes !== null && (
                                <span className="text-sm font-semibold text-neutral-900 tabular-nums">
                                  {formaterMontant(achat.montantTotalCentimes)}
                                </span>
                              )}
                            <Badge variante="neutre">{achat.statutBc}</Badge>
                          </div>
                        </div>
                        {achat.receptions.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 border-t border-neutral-100 pt-2">
                            {achat.receptions.map((rec) => (
                              <Badge key={rec.id} variante="information">
                                {[
                                  rec.brvNumero || rec.statut,
                                  rec.dateReception ? formaterDate(rec.dateReception) : "",
                                ]
                                  .filter(Boolean)
                                  .join(SEPARATEUR_DETAIL)}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
      </TiroirFormulaire>

      <AlertDialog
        open={confirmationSuppression}
        onOpenChange={(ouvert) => {
          if (!ouvert && !suppression.isPending && !basculeStatut.isPending) {
            setConfirmationSuppression(false);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("titreSuppression")}</AlertDialogTitle>
            <AlertDialogDescription>
              {suppressionBloquee
                ? t("messageSuppressionBloquee", { nom: tiers.raisonSociale })
                : t("messageSuppression", { nom: tiers.raisonSociale })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {erreurAction && (
            <Alert variant="erreur">
              <AlertCircle aria-hidden="true" />
              <AlertDescription>{erreurAction}</AlertDescription>
            </Alert>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={suppression.isPending || basculeStatut.isPending}>
              {t("annuler")}
            </AlertDialogCancel>
            {tiers.estActif && (suppressionBloquee || erreurAction !== null) && (
              <Button
                type="button"
                variant="secondary"
                disabled={basculeStatut.isPending || suppression.isPending}
                onClick={() => basculeStatut.mutate()}
              >
                <PowerOff aria-hidden="true" />
                <span>{t("desactiverPlutot")}</span>
              </Button>
            )}
            {!suppressionBloquee && (
              <AlertDialogAction
                className="bg-destructive text-white hover:bg-destructive/90"
                disabled={suppression.isPending || basculeStatut.isPending}
                onClick={(e) => {
                  e.preventDefault();
                  suppression.mutate();
                }}
              >
                {t("confirmerSuppression")}
              </AlertDialogAction>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <VisionneuseDocumentModal
        cible={apercuContrat}
        onFermer={() => setApercuContrat(null)}
      />
    </>
  );
}
