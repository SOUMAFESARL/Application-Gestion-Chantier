"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownToLine,
  ArrowUpToLine,
  Info,
} from "lucide-react";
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
import type {
  AlignementDocument,
  DocumentsResolus,
  PositionVerticaleDocument,
  ReglageDocuments,
} from "@/features/documents";
import { lireDocuments, modifierDocuments } from "@/features/documents/adaptateur";
import { CLE_DOCUMENTS, CLE_ENTREPRISE_APERCU } from "@/features/documents/cles";
import { useDroits } from "@/features/habilitations";
import { ErreurApi } from "@/lib/api";
import { cn } from "@/lib/utils";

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
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
        <Card className="min-w-0">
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

            <div className="mb-5 grid gap-4 sm:grid-cols-2">
              <SelecteurAlignement
                libelle={t("disposition.alignement")}
                valeur={affiche.enteteAlignement}
                lectureSeule={lectureSeule}
                onChange={(enteteAlignement) => changer({ enteteAlignement })}
              />
              <SelecteurPositionVerticale
                libelle={t("disposition.positionLogo")}
                libelleHaut={t("disposition.logoHaut")}
                libelleBas={t("disposition.logoBas")}
                valeur={affiche.entetePositionLogo}
                lectureSeule={lectureSeule}
                onChange={(entetePositionLogo) => changer({ entetePositionLogo })}
              />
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

        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>{t("pied.titre")}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="mb-4 text-sm text-neutral-600">{t("pied.aide")}</p>

            <div className="mb-5 grid gap-4 sm:grid-cols-2">
              <SelecteurAlignement
                libelle={t("disposition.alignement")}
                valeur={affiche.piedAlignement}
                lectureSeule={lectureSeule}
                onChange={(piedAlignement) => changer({ piedAlignement })}
              />
              <SelecteurPositionVerticale
                libelle={t("disposition.positionPied")}
                libelleHaut={t("disposition.piedHaut")}
                libelleBas={t("disposition.piedBas")}
                valeur={affiche.piedPosition}
                lectureSeule={lectureSeule}
                onChange={(piedPosition) => changer({ piedPosition })}
              />
            </div>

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
      </div>

      <Apercu reglage={affiche} enregistres={enregistres} entreprise={entreprise} />

      {peutGerer && (
        <footer className="flex flex-wrap items-center justify-end gap-2 rounded-cadre border border-primary-100 bg-primary-50 px-5 py-4">
          {modifie && (
            <Button
              type="button"
              variant="ghost"
              disabled={enregistrement.isPending}
              onClick={() => setBrouillon(null)}
            >
              {t("actions.annuler")}
            </Button>
          )}
          <Button
            type="button"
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

function SelecteurAlignement({
  libelle,
  valeur,
  lectureSeule,
  onChange,
}: {
  libelle: string;
  valeur: AlignementDocument;
  lectureSeule: boolean;
  onChange: (valeur: AlignementDocument) => void;
}) {
  const t = useTranslations("reglageDocuments.disposition");
  const options: { code: AlignementDocument; texte: string; icone: typeof AlignLeft }[] = [
    { code: "GAUCHE", texte: t("gauche"), icone: AlignLeft },
    { code: "CENTRE", texte: t("centre"), icone: AlignCenter },
    { code: "DROITE", texte: t("droite"), icone: AlignRight },
  ];

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-neutral-700">{libelle}</span>
      <div
        role="group"
        aria-label={libelle}
        className="inline-flex w-fit rounded-cadre-interne border border-border bg-muted/60 p-0.5"
      >
        {options.map(({ code, texte, icone: Icone }) => (
          <Button
            key={code}
            type="button"
            variant={valeur === code ? "secondary" : "ghost"}
            size="sm"
            disabled={lectureSeule}
            aria-pressed={valeur === code}
            onClick={() => onChange(code)}
          >
            <Icone className="size-3.5" aria-hidden="true" />
            <span>{texte}</span>
          </Button>
        ))}
      </div>
    </div>
  );
}

function SelecteurPositionVerticale({
  libelle,
  libelleHaut,
  libelleBas,
  valeur,
  lectureSeule,
  onChange,
}: {
  libelle: string;
  libelleHaut: string;
  libelleBas: string;
  valeur: PositionVerticaleDocument;
  lectureSeule: boolean;
  onChange: (valeur: PositionVerticaleDocument) => void;
}) {
  const options: { code: PositionVerticaleDocument; texte: string; icone: typeof ArrowUpToLine }[] =
    [
      { code: "HAUT", texte: libelleHaut, icone: ArrowUpToLine },
      { code: "BAS", texte: libelleBas, icone: ArrowDownToLine },
    ];

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-neutral-700">{libelle}</span>
      <div
        role="group"
        aria-label={libelle}
        className="inline-flex w-fit rounded-cadre-interne border border-border bg-muted/60 p-0.5"
      >
        {options.map(({ code, texte, icone: Icone }) => (
          <Button
            key={code}
            type="button"
            variant={valeur === code ? "secondary" : "ghost"}
            size="sm"
            disabled={lectureSeule}
            aria-pressed={valeur === code}
            onClick={() => onChange(code)}
          >
            <Icone className="size-3.5" aria-hidden="true" />
            <span>{texte}</span>
          </Button>
        ))}
      </div>
    </div>
  );
}

function TexteLibre({ id, valeur, max, aide, lectureSeule, onChange }: PropsTexteLibre) {
  const t = useTranslations("reglageDocuments");
  return (
    <div className="mt-5 flex max-w-xl flex-col gap-1">
      <Label htmlFor={id}>{t("texteLibre.libelle")}</Label>
      <Input
        id={id}
        value={valeur}
        maxLength={max}
        disabled={lectureSeule}
        className="h-[var(--input-height-md)] text-sm"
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

  const alignEnteteClasse =
    reglage.enteteAlignement === "CENTRE"
      ? "items-center text-center"
      : reglage.enteteAlignement === "DROITE"
        ? "items-end text-right"
        : "items-start text-left";

  const alignPiedClasse =
    reglage.piedAlignement === "CENTRE"
      ? "text-center"
      : reglage.piedAlignement === "DROITE"
        ? "text-right"
        : "text-left";

  const blocLogoApercu =
    afficherImageLogo && urlLogo ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={urlLogo}
        alt={t("apercu.logoAlt")}
        className={cn(
          "max-h-12 max-w-40 object-contain",
          reglage.enteteAlignement === "CENTRE"
            ? "object-center"
            : reglage.enteteAlignement === "DROITE"
              ? "object-right"
              : "object-left",
        )}
      />
    ) : (
      nom && <span className="text-sm font-bold text-neutral-900">{nom}</span>
    );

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
            <div
              className={cn(
                "flex flex-col gap-1.5 border-b-2 border-primary-600 pb-3",
                alignEnteteClasse,
              )}
            >
              {reglage.entetePositionLogo === "BAS" ? (
                <>
                  <Lignes lignes={lignesEntete} alignement={reglage.enteteAlignement} />
                  {blocLogoApercu}
                </>
              ) : (
                <>
                  {blocLogoApercu}
                  <Lignes lignes={lignesEntete} alignement={reglage.enteteAlignement} />
                </>
              )}
            </div>
          </section>

          <section className="rounded-md border border-neutral-200 bg-neutral-0 p-4">
            <h3 className="mb-3 text-xs font-semibold uppercase text-neutral-500">{t("apercu.pied")}</h3>
            {reglage.piedPosition === "HAUT" ? (
              <div className="flex flex-col gap-2">
                <span className={cn("min-w-0 text-xs leading-relaxed text-neutral-600", alignPiedClasse)}>
                  {textePied || t("apercu.vide")}
                </span>
                <div className="flex justify-end border-t border-neutral-200 pt-2 text-xs text-neutral-500 tabular-nums">
                  <span>{t("apercu.pageExemple")}</span>
                </div>
              </div>
            ) : (
              <div
                className={cn(
                  "flex items-start justify-between gap-4 border-t border-neutral-200 pt-2.5 text-xs text-neutral-600",
                  reglage.piedAlignement === "DROITE" && "flex-row-reverse",
                )}
              >
                <span className={cn("min-w-0 flex-1 leading-relaxed", alignPiedClasse)}>
                  {textePied || t("apercu.vide")}
                </span>
                <span className="shrink-0 text-neutral-500 tabular-nums">
                  {t("apercu.pageExemple")}
                </span>
              </div>
            )}
          </section>
        </div>
      </CardContent>
    </Card>
  );
}

function Lignes({
  lignes,
  alignement,
}: {
  lignes: string[];
  alignement: AlignementDocument;
}) {
  const t = useTranslations("reglageDocuments");
  if (lignes.length === 0) return <p className="m-0 text-xs text-neutral-500">{t("apercu.vide")}</p>;
  return (
    <ul
      className={cn(
        "m-0 flex list-none flex-col gap-0.5 p-0",
        alignement === "CENTRE"
          ? "text-center"
          : alignement === "DROITE"
            ? "text-right"
            : "text-left",
      )}
    >
      {lignes.map((ligne, rang) => (
        <li key={`${rang}-${ligne}`} className="text-xs text-neutral-700">
          {ligne}
        </li>
      ))}
    </ul>
  );
}
