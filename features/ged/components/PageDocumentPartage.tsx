"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Clock,
  Download,
  Eye,
  EyeOff,
  FileText,
  Lock,
  Maximize2,
  ShieldCheck,
} from "lucide-react";
import { useTranslations } from "next-intl";
import type { CSSProperties } from "react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { VisionneusePhotos } from "@/components/metier/VisionneusePhotos";
import { Badge, EtatChargement } from "@/components/ui";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ErreurApi } from "@/lib/api";
import { ABSENT, formaterDateHeure, formaterTailleFichier } from "@/lib/format";
import { calculerVariablesPrimaire } from "@/styles/couleurs";

import {
  declencherTelechargementBlob,
  lireDocumentPartagePublic,
  telechargerDocumentPartagePublic,
} from "../adaptateur";
import { clePartagePublicGed } from "../cles";
import {
  extraireExtensionFichier,
  formaterEmpreinteCourte,
  joindreInfosGed,
  joindreTitreProjetGed,
  typeApercuDocument,
} from "../regles";

interface Props {
  jeton: string;
}

/**
 * Page publique de consultation d'un document partagé temporairement (sans compte).
 * Charge automatiquement l'aperçu PDF/image via `?inline=1` sans compter de téléchargement.
 */
export function PageDocumentPartage({ jeton }: Props) {
  const t = useTranslations("ged");

  const [telechargement, setTelechargement] = useState(false);
  const [apercuVisible, setApercuVisible] = useState(true);
  const [etatApercu, setEtatApercu] = useState<{
    cle: string;
    url: string | null;
    erreur: boolean;
  } | null>(null);
  const [visionneuseOuverte, setVisionneuseOuverte] = useState(false);

  const requete = useQuery({
    queryKey: clePartagePublicGed(jeton),
    queryFn: ({ signal }) => lireDocumentPartagePublic(jeton, signal),
    enabled: Boolean(jeton),
    retry: false,
  });

  const partage = requete.data;
  const formatApercu = partage
    ? typeApercuDocument(partage.document.mimeType, partage.document.nomFichier)
    : null;
  const cleApercu = partage ? `${jeton}:${partage.document.version}` : "";

  useEffect(() => {
    if (!partage || !formatApercu || !apercuVisible) return;

    const controleur = new AbortController();
    let urlObjet: string | null = null;

    void telechargerDocumentPartagePublic(jeton, controleur.signal, true)
      .then((blob) => {
        if (controleur.signal.aborted) return;
        urlObjet = URL.createObjectURL(blob);
        setEtatApercu({ cle: cleApercu, url: urlObjet, erreur: false });
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setEtatApercu({ cle: cleApercu, url: null, erreur: true });
      });

    return () => {
      controleur.abort();
      if (urlObjet) URL.revokeObjectURL(urlObjet);
    };
  }, [apercuVisible, cleApercu, formatApercu, jeton, partage]);

  const apercuUrl =
    apercuVisible && etatApercu?.cle === cleApercu ? etatApercu.url : null;
  const apercuErreur =
    apercuVisible && etatApercu?.cle === cleApercu ? etatApercu.erreur : false;
  const apercuChargement = Boolean(
    partage && formatApercu && apercuVisible && etatApercu?.cle !== cleApercu,
  );

  async function telecharger() {
    if (!partage) return;
    setTelechargement(true);
    try {
      const blob = await telechargerDocumentPartagePublic(jeton, undefined, false);
      const ext = extraireExtensionFichier(partage.document.nomFichier).toLowerCase();
      const nomFichier =
        partage.document.nomFichier || `${partage.document.nom}.${ext || "bin"}`;
      declencherTelechargementBlob(blob, nomFichier);
      toast.success(t("actions.telechargementLance", { nom: nomFichier }));
    } catch (err) {
      toast.error(err instanceof ErreurApi ? err.message : t("erreurs.telechargementEchoue"));
    } finally {
      setTelechargement(false);
    }
  }

  if (requete.isPending) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-4xl items-center justify-center p-6">
        <EtatChargement message={t("partagePublic.chargement")} />
      </div>
    );
  }

  if (requete.isError || !partage) {
    const err = requete.error;
    const estExpire =
      err instanceof ErreurApi && (err.statut === 410 || err.statut === 403);
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-2xl items-center justify-center p-6">
        <Alert variant={estExpire ? "avertissement" : "erreur"} fermable={false}>
          <Lock aria-hidden="true" />
          <AlertTitle>
            {estExpire ? t("partagePublic.expireTitre") : t("partagePublic.introuvableTitre")}
          </AlertTitle>
          <AlertDescription>
            {estExpire
              ? t("partagePublic.expireDescription")
              : t("partagePublic.introuvableDescription")}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const variablesTheme = partage.couleurPrimaire
    ? (calculerVariablesPrimaire(partage.couleurPrimaire) as CSSProperties)
    : undefined;
  const nomEntreprise = partage.entrepriseNomCommercial || partage.entrepriseNom;
  const logoSrc = partage.entrepriseLogo1x || partage.entrepriseLogo;
  const extension = extraireExtensionFichier(partage.document.nomFichier);
  const libelleProjet =
    joindreTitreProjetGed(partage.projetReference, partage.projetNom) || ABSENT;
  const metaTailleFormat = joindreInfosGed(
    extension,
    formaterTailleFichier(partage.document.taille),
  );
  const metaTechnique = joindreInfosGed(
    partage.document.mimeType || ABSENT,
    partage.document.hashSha256
      ? formaterEmpreinteCourte(partage.document.hashSha256)
      : "",
  );

  return (
    <div style={variablesTheme} className="min-h-screen bg-neutral-50 px-4 py-8">
      <div className="mx-auto flex max-w-4xl flex-col gap-5">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-neutral-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-3.5">
            {logoSrc ? (
              <img
                src={logoSrc}
                alt={nomEntreprise}
                className="h-11 max-w-28 object-contain"
              />
            ) : (
              <span className="flex size-11 items-center justify-center rounded-lg bg-primary-50 text-primary-700">
                <FileText className="size-5" aria-hidden="true" />
              </span>
            )}
            <div>
              <p className="m-0 text-xs font-semibold uppercase tracking-wide text-primary-700">
                {t("partagePublic.espacePartage")}
              </p>
              <h1 className="m-0 text-base font-bold text-neutral-900">
                {nomEntreprise || t("partagePublic.sousTitreMarque")}
              </h1>
            </div>
          </div>

          <Badge variante="succes" icone={<ShieldCheck aria-hidden="true" />}>
            {t("partagePublic.accesTemporaire")}
          </Badge>
        </header>

        <section className="flex flex-col gap-4 rounded-xl border border-neutral-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variante="neutre">
                  {t(`categories.${partage.document.categorie}`)}
                </Badge>
                <Badge variante="secondaire">{partage.document.version}</Badge>
              </div>
              <h2 className="mt-2 mb-0 text-lg font-bold text-neutral-900">
                {partage.document.nom}
              </h2>
              <p className="mt-1 mb-0 text-sm text-neutral-600">{libelleProjet}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {formatApercu && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setApercuVisible((v) => !v)}
                >
                  {apercuVisible ? (
                    <EyeOff aria-hidden="true" />
                  ) : (
                    <Eye aria-hidden="true" />
                  )}
                  {apercuVisible
                    ? t("partagePublic.masquerApercu")
                    : t("partagePublic.apercevoir")}
                </Button>
              )}
              <Button
                type="button"
                disabled={telechargement}
                onClick={() => void telecharger()}
              >
                <Download aria-hidden="true" />
                {t("partagePublic.telecharger")}
              </Button>
            </div>
          </div>

          {(partage.destinataire || partage.note) && (
            <Alert variant="information" fermable={false}>
              <AlertDescription className="flex flex-col gap-1">
                {partage.destinataire && (
                  <strong className="text-neutral-900">
                    {t("partagePublic.destinataireTitre", {
                      destinataire: partage.destinataire,
                    })}
                  </strong>
                )}
                {partage.note && <span>{partage.note}</span>}
              </AlertDescription>
            </Alert>
          )}

          {formatApercu ? (
            apercuVisible && (
              <div className="flex flex-col gap-2 rounded-lg border border-neutral-200 bg-neutral-50 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-neutral-600">
                    {t("partagePublic.apercuTitre")}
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

                {apercuChargement ? (
                  <div className="flex h-64 items-center justify-center rounded-md bg-white text-xs text-neutral-500">
                    {t("partagePublic.apercuChargement")}
                  </div>
                ) : apercuErreur || !apercuUrl ? (
                  <div className="flex h-40 items-center justify-center rounded-md bg-white text-xs text-erreur">
                    {t("partagePublic.apercuErreur")}
                  </div>
                ) : formatApercu === "image" ? (
                  <button
                    type="button"
                    onClick={() => setVisionneuseOuverte(true)}
                    aria-label={t("detail.ouvrirPleinEcran")}
                    className="flex max-h-[540px] cursor-zoom-in items-center justify-center overflow-hidden rounded-md bg-white p-2"
                  >
                    <img
                      src={apercuUrl}
                      alt={partage.document.nom}
                      className="max-h-[520px] w-auto rounded object-contain"
                    />
                  </button>
                ) : (
                  <iframe
                    src={apercuUrl}
                    title={partage.document.nom}
                    className="h-[580px] w-full rounded-md border border-neutral-200 bg-white"
                  />
                )}
              </div>
            )
          ) : (
            <div className="rounded-lg border border-dashed border-neutral-300 bg-neutral-50 p-4 text-sm text-neutral-700">
              {t("partagePublic.apercuNonSupporte", { extension: extension || "BIN" })}
            </div>
          )}

          <dl className="m-0 grid grid-cols-1 gap-3 border-t border-neutral-100 pt-4 text-sm sm:grid-cols-2 md:grid-cols-3">
            <div>
              <dt className="text-xs text-neutral-500">{t("partagePublic.champs.fichier")}</dt>
              <dd className="m-0 font-medium break-all text-neutral-900">
                {partage.document.nomFichier || ABSENT}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-neutral-500">
                {t("partagePublic.champs.tailleFormat")}
              </dt>
              <dd className="m-0 font-medium text-neutral-900 tabular-nums">
                {metaTailleFormat || ABSENT}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-neutral-500">{t("partagePublic.champs.expireLe")}</dt>
              <dd className="m-0 inline-flex items-center gap-1 font-medium text-neutral-900 tabular-nums">
                <Clock className="size-3.5 text-neutral-400" aria-hidden="true" />
                {formaterDateHeure(partage.expireLe)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-neutral-500">{t("partagePublic.champs.deposeLe")}</dt>
              <dd className="m-0 text-neutral-800 tabular-nums">
                {formaterDateHeure(partage.document.deposeLe) || ABSENT}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-neutral-500">{t("partagePublic.detailsTechniques")}</dt>
              <dd className="m-0 font-mono text-xs text-neutral-600">{metaTechnique}</dd>
            </div>
          </dl>

          <p className="m-0 border-t border-neutral-100 pt-3 text-xs text-neutral-500">
            {t("partagePublic.mentionSecurite")}
          </p>
        </section>
      </div>

      {formatApercu === "image" && apercuUrl && (
        <VisionneusePhotos
          photos={[
            {
              id: partage.jeton,
              url: apercuUrl,
              legende: partage.document.nom,
            },
          ]}
          indexInitial={0}
          ouverte={visionneuseOuverte}
          onFermer={() => setVisionneuseOuverte(false)}
        />
      )}
    </div>
  );
}
