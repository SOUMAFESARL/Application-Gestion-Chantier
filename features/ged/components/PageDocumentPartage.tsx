"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Building2,
  Check,
  ChevronDown,
  Clock,
  ClockAlert,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
  FileX2,
  FolderKanban,
  Info,
  ShieldCheck,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Badge, EtatChargement, EtatErreur } from "@/components/ui";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ErreurApi } from "@/lib/api";
import { ABSENT, formaterDateHeure, formaterTailleFichier } from "@/lib/format";
import { appliquerCouleurPrimaire } from "@/styles/couleurs";

import {
  declencherTelechargementBlob,
  lireDocumentPartagePublic,
  telechargerDocumentPartagePublic,
} from "../adaptateur";
import { clePartagePublicGed } from "../cles";
import { extraireExtensionFichier, partageEstExpire } from "../regles";

interface Props {
  jeton: string;
}

interface MarquePartage {
  nom: string;
  logo: string | null;
  couleur: string | null;
}

function chaineOuNull(valeur: unknown): string | null {
  return typeof valeur === "string" && valeur.trim().length > 0 ? valeur.trim() : null;
}

function initialesEntreprise(nom: string): string {
  const mots = nom.trim().split(/\s+/).filter(Boolean);
  if (mots.length === 0) return "EN";
  if (mots.length === 1) return mots[0].slice(0, 2).toUpperCase();
  return `${mots[0][0]}${mots[1][0]}`.toUpperCase();
}

function estApercuSupporte(mimeType: string, nomFichier: string): boolean {
  const mime = mimeType.toLowerCase();
  if (mime === "application/pdf" || mime.startsWith("image/")) return true;
  const ext = extraireExtensionFichier(nomFichier).toLowerCase();
  return ext === "pdf" || ext === "png" || ext === "jpg" || ext === "jpeg" || ext === "webp";
}

export function PageDocumentPartage({ jeton }: Props) {
  const t = useTranslations("ged");
  const [telechargementEnCours, setTelechargementEnCours] = useState(false);
  const [apercuEnCours, setApercuEnCours] = useState(false);
  const [apercuUrl, setApercuUrl] = useState<string | null>(null);
  const [apercuType, setApercuType] = useState<"pdf" | "image" | null>(null);
  const [hashCopie, setHashCopie] = useState(false);

  const requete = useQuery({
    queryKey: clePartagePublicGed(jeton),
    queryFn: ({ signal }) => lireDocumentPartagePublic(jeton, signal),
    retry: false,
  });

  const erreurApi = requete.error instanceof ErreurApi ? requete.error : null;
  const estExpireServeur =
    erreurApi !== null &&
    (erreurApi.statut === 410 ||
      erreurApi.code === "partage_expire" ||
      erreurApi.code === "jeton_expire" ||
      erreurApi.code === "jeton_revoque");
  const estIntrouvable =
    erreurApi !== null && (erreurApi.statut === 404 || erreurApi.code === "introuvable");

  const donnees = requete.data;
  const estExpireClient = donnees
    ? partageEstExpire({ expireLe: donnees.expireLe, revoque: false })
    : false;

  const detailsErreur = (erreurApi?.details ?? {}) as Record<string, unknown>;
  const marque: MarquePartage = donnees
    ? {
        nom: donnees.entrepriseNomCommercial || donnees.entrepriseNom,
        logo: donnees.entrepriseLogo || donnees.entrepriseLogo1x || null,
        couleur: donnees.couleurPrimaire,
      }
    : {
        nom:
          chaineOuNull(detailsErreur.entreprise_nom_commercial) ??
          chaineOuNull(detailsErreur.entreprise_nom) ??
          "",
        logo:
          chaineOuNull(detailsErreur.entreprise_logo) ??
          chaineOuNull(detailsErreur.entreprise_logo_1x),
        couleur: chaineOuNull(detailsErreur.couleur_primaire),
      };

  useEffect(() => {
    appliquerCouleurPrimaire(marque.couleur ?? null);
    return () => {
      appliquerCouleurPrimaire(null);
    };
  }, [marque.couleur]);

  useEffect(() => {
    return () => {
      if (apercuUrl) URL.revokeObjectURL(apercuUrl);
    };
  }, [apercuUrl]);

  async function telecharger() {
    if (!donnees) return;
    setTelechargementEnCours(true);
    try {
      const blob = await telechargerDocumentPartagePublic(jeton);
      const nomFichier = donnees.document.nomFichier || `${donnees.document.nom}.pdf`;
      declencherTelechargementBlob(blob, nomFichier);
      toast.success(t("actions.telechargementLance", { nom: nomFichier }));
    } catch (erreur) {
      if (erreur instanceof ErreurApi && (erreur.statut === 410 || erreur.code === "partage_expire")) {
        toast.error(t("partagePublic.expireTitre"));
        void requete.refetch();
        return;
      }
      toast.error(erreur instanceof ErreurApi ? erreur.message : t("erreurs.telechargementEchoue"));
    } finally {
      setTelechargementEnCours(false);
    }
  }

  async function basculerApercu() {
    if (!donnees) return;
    if (apercuUrl) {
      URL.revokeObjectURL(apercuUrl);
      setApercuUrl(null);
      setApercuType(null);
      return;
    }

    setApercuEnCours(true);
    try {
      const blob = await telechargerDocumentPartagePublic(jeton, undefined, true);
      const url = URL.createObjectURL(blob);
      const mime = (blob.type || donnees.document.mimeType).toLowerCase();
      setApercuType(mime.startsWith("image/") ? "image" : "pdf");
      setApercuUrl(url);
    } catch (erreur) {
      if (erreur instanceof ErreurApi && (erreur.statut === 410 || erreur.code === "partage_expire")) {
        toast.error(t("partagePublic.expireTitre"));
        void requete.refetch();
        return;
      }
      toast.error(erreur instanceof ErreurApi ? erreur.message : t("partagePublic.apercuErreur"));
    } finally {
      setApercuEnCours(false);
    }
  }

  async function copierHash(hash: string) {
    if (!hash) return;
    try {
      await navigator.clipboard.writeText(hash);
      setHashCopie(true);
      toast.success(t("detail.hashCopie"));
      window.setTimeout(() => setHashCopie(false), 2000);
    } catch {
      toast.error(t("partage.erreurCopie"));
    }
  }

  const accent = marque.couleur || "var(--primary)";
  const peutPrevisualiser =
    donnees !== undefined &&
    estApercuSupporte(donnees.document.mimeType, donnees.document.nomFichier);

  return (
    <div className="flex min-h-screen flex-col bg-neutral-50">
      <header className="relative border-b border-border bg-card px-4 py-4 sm:px-8">
        <span
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-1"
          style={{ backgroundColor: accent }}
        />
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            {marque.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={marque.logo}
                alt={marque.nom || t("partagePublic.champs.entreprise")}
                className="size-10 shrink-0 rounded-cadre border border-neutral-200 bg-neutral-0 object-contain p-1"
              />
            ) : marque.nom ? (
              <span
                className="flex size-10 shrink-0 items-center justify-center rounded-cadre text-sm font-bold text-neutral-0"
                style={{ backgroundColor: accent }}
                aria-hidden="true"
              >
                {initialesEntreprise(marque.nom)}
              </span>
            ) : (
              <span
                className="flex size-10 shrink-0 items-center justify-center rounded-cadre bg-neutral-100 text-neutral-600"
                aria-hidden="true"
              >
                <Building2 className="size-5" />
              </span>
            )}
            <div className="min-w-0">
              <p className="m-0 truncate text-base font-bold text-neutral-900">
                {marque.nom || t("partagePublic.espacePartage")}
              </p>
              <p className="m-0 text-xs text-neutral-500">
                {t("partagePublic.sousTitreMarque")}
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-4 py-8 sm:px-8">
        {requete.isPending ? (
          <Card>
            <CardContent>
              <EtatChargement message={t("partagePublic.chargement")} />
            </CardContent>
          </Card>
        ) : estExpireServeur || estExpireClient ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
              <span className="flex size-14 items-center justify-center rounded-full bg-avertissement-fond text-avertissement">
                <ClockAlert className="size-7" aria-hidden="true" />
              </span>
              <h1 className="m-0 text-xl font-bold text-neutral-900">
                {t("partagePublic.expireTitre")}
              </h1>
              <p className="m-0 max-w-[46ch] text-sm text-neutral-600">
                {marque.nom
                  ? t("partagePublic.expireDescriptionEntreprise", { entreprise: marque.nom })
                  : t("partagePublic.expireDescription")}
              </p>
            </CardContent>
          </Card>
        ) : estIntrouvable ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
              <span className="flex size-14 items-center justify-center rounded-full bg-erreur-fond text-erreur">
                <FileX2 className="size-7" aria-hidden="true" />
              </span>
              <h1 className="m-0 text-xl font-bold text-neutral-900">
                {t("partagePublic.introuvableTitre")}
              </h1>
              <p className="m-0 max-w-[46ch] text-sm text-neutral-600">
                {t("partagePublic.introuvableDescription")}
              </p>
            </CardContent>
          </Card>
        ) : requete.isError || !donnees ? (
          <Card>
            <CardContent>
              <EtatErreur
                message={erreurApi?.message ?? t("partagePublic.erreurGenerique")}
                reference={erreurApi?.traceId ?? null}
                onReessayer={() => void requete.refetch()}
              />
            </CardContent>
          </Card>
        ) : (
          <div className="flex flex-col gap-5">
            <Card>
              <CardContent className="flex flex-col gap-5">
                <div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variante="neutre">
                        {t(`categories.${donnees.document.categorie}`)}
                      </Badge>
                      <Badge variante="secondaire">{donnees.document.version}</Badge>
                    </div>
                    <h1 className="m-0 mt-2 text-h3 font-bold text-neutral-900">
                      {donnees.document.nom}
                    </h1>
                    {donnees.projetNom && (
                      <p className="m-0 mt-1.5 inline-flex items-center gap-1.5 text-sm text-neutral-600">
                        <FolderKanban className="size-4 shrink-0 text-neutral-400" aria-hidden="true" />
                        <span>
                          {donnees.projetReference
                            ? `${donnees.projetNom} (${donnees.projetReference})`
                            : donnees.projetNom}
                        </span>
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {peutPrevisualiser && (
                      <Button
                        type="button"
                        variant="outline"
                        enCours={apercuEnCours}
                        onClick={() => void basculerApercu()}
                      >
                        {apercuUrl ? (
                          <EyeOff size={17} aria-hidden="true" />
                        ) : (
                          <Eye size={17} aria-hidden="true" />
                        )}
                        {apercuUrl ? t("partagePublic.masquerApercu") : t("partagePublic.apercevoir")}
                      </Button>
                    )}
                    <Button
                      type="button"
                      enCours={telechargementEnCours}
                      onClick={() => void telecharger()}
                    >
                      <Download size={18} aria-hidden="true" />
                      {t("partagePublic.telecharger")}
                    </Button>
                  </div>
                </div>

                {(donnees.destinataire || donnees.note) && (
                  <Alert variant="information">
                    <Info aria-hidden="true" />
                    <AlertTitle>
                      {donnees.destinataire
                        ? t("partagePublic.destinataireTitre", { destinataire: donnees.destinataire })
                        : t("partagePublic.noteTitre")}
                    </AlertTitle>
                    <AlertDescription>
                      {donnees.note || t("partagePublic.accesTemporaire")}
                    </AlertDescription>
                  </Alert>
                )}

                {apercuUrl && (
                  <div className="overflow-hidden rounded-cadre border border-neutral-200 bg-neutral-100">
                    {apercuType === "image" ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={apercuUrl}
                        alt={donnees.document.nom}
                        className="mx-auto max-h-[65vh] w-auto object-contain p-2"
                      />
                    ) : (
                      <iframe
                        src={apercuUrl}
                        title={donnees.document.nom}
                        className="h-[65vh] w-full bg-neutral-0"
                      />
                    )}
                  </div>
                )}

                {donnees.document.description && (
                  <p className="m-0 text-sm leading-relaxed text-neutral-700">
                    {donnees.document.description}
                  </p>
                )}

                <dl className="m-0 grid grid-cols-1 gap-4 rounded-cadre border border-neutral-200 bg-neutral-50/60 p-4 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs font-medium text-neutral-500">
                      {t("partagePublic.champs.fichier")}
                    </dt>
                    <dd className="m-0 mt-1 flex items-center gap-1.5 break-all text-sm font-medium text-neutral-900">
                      <FileText className="size-4 shrink-0 text-neutral-400" aria-hidden="true" />
                      <span>{donnees.document.nomFichier || ABSENT}</span>
                    </dd>
                  </div>

                  <div>
                    <dt className="text-xs font-medium text-neutral-500">
                      {t("partagePublic.champs.tailleFormat")}
                    </dt>
                    <dd className="m-0 mt-1 text-sm text-neutral-800 tabular-nums">
                      {formaterTailleFichier(donnees.document.taille)}
                      {extraireExtensionFichier(donnees.document.nomFichier)
                        ? ` · ${extraireExtensionFichier(donnees.document.nomFichier)}`
                        : ""}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-xs font-medium text-neutral-500">
                      {t("partagePublic.champs.deposeLe")}
                    </dt>
                    <dd className="m-0 mt-1 text-sm text-neutral-800 tabular-nums">
                      {formaterDateHeure(donnees.document.deposeLe)}
                    </dd>
                  </div>

                  <div>
                    <dt className="flex items-center gap-1 text-xs font-medium text-neutral-500">
                      <Clock className="size-3.5 text-avertissement" aria-hidden="true" />
                      <span>{t("partagePublic.champs.expireLe")}</span>
                    </dt>
                    <dd className="m-0 mt-1 text-sm font-medium text-neutral-900 tabular-nums">
                      {formaterDateHeure(donnees.expireLe)}
                    </dd>
                  </div>
                </dl>

                <details className="rounded-cadre border border-neutral-200 bg-neutral-50/40 px-4 py-3">
                  <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-medium text-neutral-600 select-none">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="size-4 text-succes" aria-hidden="true" />
                      {t("partagePublic.detailsTechniques")}
                    </span>
                    <ChevronDown className="size-4 text-neutral-400" aria-hidden="true" />
                  </summary>
                  <div className="mt-3 flex flex-col gap-3 border-t border-neutral-200 pt-3">
                    <div>
                      <p className="m-0 text-xs font-medium text-neutral-500">
                        {t("partagePublic.champs.mimeType")}
                      </p>
                      <p className="m-0 mt-1 font-mono text-xs text-neutral-700">
                        {donnees.document.mimeType || ABSENT}
                      </p>
                    </div>
                    <div>
                      <p className="m-0 text-xs font-medium text-neutral-500">
                        {t("detail.champs.empreinteSha256")}
                      </p>
                      <div className="mt-1 flex items-center gap-2 rounded border border-neutral-200 bg-card px-2.5 py-1.5">
                        <code className="min-w-0 flex-1 break-all font-mono text-xs text-neutral-700">
                          {donnees.document.hashSha256 || ABSENT}
                        </code>
                        {donnees.document.hashSha256 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-11 shrink-0"
                            aria-label={t("detail.copierHash")}
                            onClick={() => void copierHash(donnees.document.hashSha256)}
                          >
                            {hashCopie ? (
                              <Check className="size-4 text-succes" aria-hidden="true" />
                            ) : (
                              <Copy className="size-4" aria-hidden="true" />
                            )}
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                </details>

                <p className="m-0 border-t border-border pt-3 text-xs text-neutral-500">
                  {t("partagePublic.mentionSecurite")}
                </p>
              </CardContent>
            </Card>
          </div>
        )}
      </main>
    </div>
  );
}
