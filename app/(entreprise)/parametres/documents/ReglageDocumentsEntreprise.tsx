"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Info } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { toast } from "sonner";

import { EnTetePage } from "@/components/layout/EnTetePage";
import { EtatChargement, EtatErreur } from "@/components/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { lireEntreprise } from "@/features/configuration/api";
import type { DonneesEntreprise } from "@/features/configuration/api";
import {
  filtrerMentionsSansNom,
  joindreMentionsPied,
  PERMISSION_GERER_DOCUMENTS,
  reglagesIdentiques,
  resoudreLignes,
  TEXTE_LIBRE_ENTETE_MAX,
  TEXTE_LIBRE_PIED_MAX,
  valeursMentions,
} from "@/features/documents";
import type { DocumentsResolus, ReglageDocuments } from "@/features/documents";
import { lireDocuments, modifierDocuments } from "@/features/documents/adaptateur";
import { CLE_DOCUMENTS, CLE_ENTREPRISE_APERCU } from "@/features/documents/cles";
import { useDroits } from "@/features/habilitations";
import { ErreurApi } from "@/lib/api";

import { ChoixMentions } from "./ChoixMentions";

/**
 * Réglage de l'en-tête et du pied des documents PDF — écran de paramètres.
 *
 * **Tout le monde consulte, seuls les comptes qui ont `administration.documents_gerer`
 * modifient** (DG et AD). Sans ce droit, les contrôles sont désactivés : ce n'est pas une
 * barrière, le serveur refuse (403) à qui n'a pas le code.
 *
 * Le réglage est celui de l'entreprise, relu du serveur à chaque visite.
 */
export function ReglageDocumentsEntreprise({ integre = false }: { integre?: boolean } = {}) {
  const t = useTranslations("reglageDocuments");
  const { peutCode } = useDroits();
  const peutGerer = peutCode(PERMISSION_GERER_DOCUMENTS);

  const documents = useQuery({
    queryKey: CLE_DOCUMENTS,
    queryFn: ({ signal }) => lireDocuments(signal),
  });
  // L'aperçu d'un brouillon a besoin des valeurs de l'entreprise ; sans elles, il se replie sur
  // les lignes du serveur, qui ne valent que pour le réglage enregistré.
  const entreprise = useQuery({
    queryKey: CLE_ENTREPRISE_APERCU,
    queryFn: () => lireEntreprise(),
  });

  return (
    <div className="flex flex-col">
      {!integre && (
        <EnTetePage className="mb-5" titre={t("titre")} description={t("description")} />
      )}

      {!peutGerer && (
        <Alert variant="information" className="mb-5">
          <Info aria-hidden="true" />
          <AlertDescription>{t("lectureSeule")}</AlertDescription>
        </Alert>
      )}

      {documents.isPending && <EtatChargement message={t("chargement")} />}

      {documents.isError && (
        <EtatErreur
          message={documents.error instanceof ErreurApi ? documents.error.message : undefined}
          onReessayer={() => void documents.refetch()}
        />
      )}

      {documents.data && (
        <FormulaireDocuments
          enregistres={documents.data}
          entreprise={entreprise.data ?? null}
          peutGerer={peutGerer}
        />
      )}
    </div>
  );
}

interface PropsFormulaire {
  enregistres: DocumentsResolus;
  entreprise: DonneesEntreprise | null;
  peutGerer: boolean;
}

function FormulaireDocuments({ enregistres, entreprise, peutGerer }: PropsFormulaire) {
  const t = useTranslations("reglageDocuments");
  const cache = useQueryClient();
  const idBase = useId();

  // Le brouillon n'existe que pendant la modification : sans lui, on lit le réglage du serveur.
  const [brouillon, setBrouillon] = useState<ReglageDocuments | null>(null);
  const affiche = brouillon ?? enregistres.reglage;
  const modifie = brouillon !== null && !reglagesIdentiques(brouillon, enregistres.reglage);

  const enregistrement = useMutation({
    mutationFn: (reglage: ReglageDocuments) => modifierDocuments(reglage),
    onSuccess: (resultat) => {
      setBrouillon(null);
      cache.setQueryData(CLE_DOCUMENTS, resultat);
      void cache.invalidateQueries({ queryKey: CLE_DOCUMENTS });
      void cache.invalidateQueries({ queryKey: ["entreprise-documents-pdf"] });
      toast.success(t("actions.succes"));
    },
    onError: (cause) => {
      toast.error(cause instanceof ErreurApi ? cause.message : t("erreurs.action"));
    },
  });

  function changer(partiel: Partial<ReglageDocuments>) {
    setBrouillon({ ...affiche, ...partiel });
  }

  const lectureSeule = !peutGerer || enregistrement.isPending;

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <CardHeader>
          <CardTitle>{t("entete.titre")}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="mb-4 text-sm text-neutral-600">{t("entete.aide")}</p>

          <div className="mb-5 flex items-start gap-2">
            <Checkbox
              id={`${idBase}-logo`}
              className="mt-0.5 bg-card"
              checked={affiche.afficherLogo}
              disabled={lectureSeule}
              onCheckedChange={(coche) => changer({ afficherLogo: coche === true })}
            />
            <div className="flex flex-col gap-0.5">
              <Label htmlFor={`${idBase}-logo`}>{t("logo.libelle")}</Label>
              <span className="text-xs text-neutral-600">{t("logo.aide")}</span>
            </div>
          </div>

          <h3 className="mb-2 text-sm font-semibold text-neutral-800">{t("mentions.titre")}</h3>
          <ChoixMentions
            choisies={affiche.mentionsEntete}
            lectureSeule={lectureSeule}
            onChange={(mentionsEntete) => changer({ mentionsEntete })}
          />

          <TexteLibre
            id={`${idBase}-texte-entete`}
            valeur={affiche.texteLibreEntete}
            max={TEXTE_LIBRE_ENTETE_MAX}
            aide={t("texteLibre.aideEntete")}
            lectureSeule={lectureSeule}
            onChange={(texteLibreEntete) => changer({ texteLibreEntete })}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("pied.titre")}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="mb-4 text-sm text-neutral-600">{t("pied.aide")}</p>

          <h3 className="mb-2 text-sm font-semibold text-neutral-800">{t("mentions.titre")}</h3>
          <ChoixMentions
            choisies={affiche.mentionsPied}
            lectureSeule={lectureSeule}
            onChange={(mentionsPied) => changer({ mentionsPied })}
          />

          <TexteLibre
            id={`${idBase}-texte-pied`}
            valeur={affiche.texteLibrePied}
            max={TEXTE_LIBRE_PIED_MAX}
            aide={t("texteLibre.aidePied")}
            lectureSeule={lectureSeule}
            onChange={(texteLibrePied) => changer({ texteLibrePied })}
          />
        </CardContent>
      </Card>

      <Apercu reglage={affiche} enregistres={enregistres} entreprise={entreprise} />

      {peutGerer && (
        <footer className="flex flex-wrap items-center justify-end gap-2 rounded-cadre border border-primary-100 bg-primary-50 px-5 py-4">
          {modifie && (
            <Button
              type="button"
              variant="ghost"
              size="lg"
              disabled={enregistrement.isPending}
              onClick={() => setBrouillon(null)}
            >
              {t("actions.annuler")}
            </Button>
          )}
          <Button
            type="button"
            size="lg"
            disabled={!modifie}
            enCours={enregistrement.isPending}
            onClick={() => enregistrement.mutate(affiche)}
          >
            {enregistrement.isPending ? t("actions.enCours") : t("actions.enregistrer")}
          </Button>
        </footer>
      )}
    </div>
  );
}

interface PropsTexteLibre {
  id: string;
  valeur: string;
  max: number;
  aide: string;
  lectureSeule: boolean;
  onChange: (valeur: string) => void;
}

function TexteLibre({ id, valeur, max, aide, lectureSeule, onChange }: PropsTexteLibre) {
  const t = useTranslations("reglageDocuments");
  return (
    <div className="mt-5 flex flex-col gap-1">
      <Label htmlFor={id}>{t("texteLibre.libelle")}</Label>
      <Input
        id={id}
        value={valeur}
        maxLength={max}
        disabled={lectureSeule}
        onChange={(evenement) => onChange(evenement.target.value)}
      />
      <div className="flex justify-between gap-3 text-xs text-neutral-600">
        <span>{aide}</span>
        <span className="shrink-0">{t("texteLibre.compteur", { n: valeur.length, max })}</span>
      </div>
    </div>
  );
}

interface PropsApercu {
  reglage: ReglageDocuments;
  enregistres: DocumentsResolus;
  entreprise: DonneesEntreprise | null;
}

/**
 * L'aperçu de l'en-tête et du pied avec les valeurs de l'entreprise. Il suit le brouillon dès
 * que l'entreprise est lue ; sinon il montre les lignes que le serveur a résolues.
 */
function Apercu({ reglage, enregistres, entreprise }: PropsApercu) {
  const t = useTranslations("reglageDocuments");

  const valeurs = entreprise
    ? valeursMentions(entreprise, {
        rccm: t("libellesMentions.rccm"),
        nif: t("libellesMentions.nif"),
        telephone: t("libellesMentions.telephone"),
        email: t("libellesMentions.email"),
        siteWeb: t("libellesMentions.siteWeb"),
      })
    : null;

  const lignesEnteteBrutes = valeurs
    ? resoudreLignes(reglage.mentionsEntete, valeurs, reglage.texteLibreEntete)
    : enregistres.entete.lignes;
  const lignesPied = valeurs
    ? resoudreLignes(reglage.mentionsPied, valeurs, reglage.texteLibrePied)
    : enregistres.pied.lignes;

  const urlLogo = entreprise ? (entreprise.logo_original ?? entreprise.logo ?? null) : enregistres.entete.logoUrl;
  const nom = entreprise?.nom_commercial || entreprise?.raison_sociale || "";
  const afficherImageLogo = Boolean(reglage.afficherLogo && urlLogo);
  const lignesEntete = afficherImageLogo
    ? lignesEnteteBrutes
    : filtrerMentionsSansNom(lignesEnteteBrutes, nom);
  const textePied = joindreMentionsPied(lignesPied);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("apercu.titre")}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="mb-4 text-sm text-neutral-600">{t("apercu.aide")}</p>

        <div className="flex flex-col gap-4">
          <section className="rounded-md border border-neutral-200 bg-neutral-0 p-4">
            <h3 className="mb-3 text-xs font-semibold uppercase text-neutral-500">
              {t("apercu.entete")}
            </h3>
            <div className="flex flex-col gap-1.5 border-b-2 border-primary-600 pb-3">
              {afficherImageLogo && urlLogo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={urlLogo} alt={t("apercu.logoAlt")} className="max-h-12 max-w-40 object-contain object-left" />
              ) : (
                nom && (
                  <span className="text-sm font-bold text-neutral-900">
                    {nom}
                  </span>
                )
              )}
              <Lignes lignes={lignesEntete} />
            </div>
          </section>

          <section className="rounded-md border border-neutral-200 bg-neutral-0 p-4">
            <h3 className="mb-3 text-xs font-semibold uppercase text-neutral-500">{t("apercu.pied")}</h3>
            <div className="flex items-start justify-between gap-4 border-t border-neutral-200 pt-2.5 text-xs text-neutral-600">
              <span className="min-w-0 leading-relaxed">
                {textePied || t("apercu.vide")}
              </span>
              <span className="shrink-0 text-neutral-500 tabular-nums">
                {t("apercu.pageExemple")}
              </span>
            </div>
          </section>
        </div>
      </CardContent>
    </Card>
  );
}

function Lignes({ lignes }: { lignes: string[] }) {
  const t = useTranslations("reglageDocuments");
  if (lignes.length === 0) return <p className="m-0 text-xs text-neutral-500">{t("apercu.vide")}</p>;
  return (
    <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
      {lignes.map((ligne, rang) => (
        <li key={`${rang}-${ligne}`} className="text-xs text-neutral-700">
          {ligne}
        </li>
      ))}
    </ul>
  );
}
