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
  joindreMentionsPied,
  placementElement,
  PERMISSION_GERER_DOCUMENTS,
  reglagesIdentiques,
  resoudreElements,
  TEXTE_LIBRE_ENTETE_MAX,
  TEXTE_LIBRE_PIED_MAX,
  valeursMentions,
} from "@/features/documents";
import type {
  AlignementDocument,
  DocumentsResolus,
  ElementDocumentResolu,
  PlacementElementDocument,
  ReglageDocuments,
} from "@/features/documents";

const SEPARATEUR_LIGNE = "·";
const CLASSE_ALIGN_ENTETE: Record<AlignementDocument, string> = {
  GAUCHE: "items-start justify-start text-left",
  CENTRE: "items-center justify-center text-center",
  DROITE: "items-end justify-end text-right",
};

const CLASSE_ALIGN_PIED: Record<AlignementDocument, string> = {
  GAUCHE: "text-left",
  CENTRE: "text-center",
  DROITE: "text-right",
};
import { lireDocuments, modifierDocuments } from "@/features/documents/adaptateur";
import { CLE_DOCUMENTS, CLE_ENTREPRISE_APERCU } from "@/features/documents/cles";
import { useDroits } from "@/features/habilitations";
import { ErreurApi } from "@/lib/api";
import { cn } from "@/lib/utils";

import { ChoixMentions, SelecteurPlacementElement } from "./ChoixMentions";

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

  function changerPlacementEntete(cle: string, placement: PlacementElementDocument) {
    changer({
      entetePlacements: { ...affiche.entetePlacements, [cle]: placement },
    });
  }

  function changerPlacementPied(cle: string, placement: PlacementElementDocument) {
    changer({
      piedPlacements: { ...affiche.piedPlacements, [cle]: placement },
    });
  }

  const lectureSeule = !peutGerer || enregistrement.isPending;
  const placementLogo = placementElement(
    affiche.entetePlacements,
    "logo",
    affiche.enteteAlignement,
    affiche.entetePositionLogo,
  );
  const placementTexteEntete = placementElement(
    affiche.entetePlacements,
    "texte_libre",
    affiche.enteteAlignement,
    "HAUT",
  );
  const placementTextePied = placementElement(
    affiche.piedPlacements,
    "texte_libre",
    affiche.piedAlignement,
    affiche.piedPosition,
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>{t("entete.titre")}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="mb-4 text-sm text-neutral-600">{t("entete.aide")}</p>

            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-md border border-input bg-card px-3 py-2">
              <div className="flex items-start gap-2">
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
              {affiche.afficherLogo && (
                <SelecteurPlacementElement
                  valeur={placementLogo}
                  lectureSeule={lectureSeule}
                  onChange={(p) => changerPlacementEntete("logo", p)}
                />
              )}
            </div>

            <h3 className="mb-2 text-sm font-semibold text-neutral-800">{t("mentions.titre")}</h3>
            <ChoixMentions
              choisies={affiche.mentionsEntete}
              placements={affiche.entetePlacements}
              defautH={affiche.enteteAlignement}
              defautV="HAUT"
              lectureSeule={lectureSeule}
              onChange={(mentionsEntete) => changer({ mentionsEntete })}
              onChangePlacement={changerPlacementEntete}
            />

            <TexteLibre
              id={`${idBase}-texte-entete`}
              valeur={affiche.texteLibreEntete}
              max={TEXTE_LIBRE_ENTETE_MAX}
              aide={t("texteLibre.aideEntete")}
              placement={placementTexteEntete}
              lectureSeule={lectureSeule}
              onChange={(texteLibreEntete) => changer({ texteLibreEntete })}
              onChangePlacement={(p) => changerPlacementEntete("texte_libre", p)}
            />
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>{t("pied.titre")}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="mb-4 text-sm text-neutral-600">{t("pied.aide")}</p>

            <h3 className="mb-2 text-sm font-semibold text-neutral-800">{t("mentions.titre")}</h3>
            <ChoixMentions
              choisies={affiche.mentionsPied}
              placements={affiche.piedPlacements}
              defautH={affiche.piedAlignement}
              defautV={affiche.piedPosition}
              lectureSeule={lectureSeule}
              onChange={(mentionsPied) => changer({ mentionsPied })}
              onChangePlacement={changerPlacementPied}
            />

            <TexteLibre
              id={`${idBase}-texte-pied`}
              valeur={affiche.texteLibrePied}
              max={TEXTE_LIBRE_PIED_MAX}
              aide={t("texteLibre.aidePied")}
              placement={placementTextePied}
              lectureSeule={lectureSeule}
              onChange={(texteLibrePied) => changer({ texteLibrePied })}
              onChangePlacement={(p) => changerPlacementPied("texte_libre", p)}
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
  placement: PlacementElementDocument;
  lectureSeule: boolean;
  onChange: (valeur: string) => void;
  onChangePlacement: (placement: PlacementElementDocument) => void;
}

function TexteLibre({
  id,
  valeur,
  max,
  aide,
  placement,
  lectureSeule,
  onChange,
  onChangePlacement,
}: PropsTexteLibre) {
  const t = useTranslations("reglageDocuments");
  return (
    <div className="mt-5 flex max-w-xl flex-col gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label htmlFor={id}>{t("texteLibre.libelle")}</Label>
        <SelecteurPlacementElement
          valeur={placement}
          lectureSeule={lectureSeule}
          onChange={onChangePlacement}
        />
      </div>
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

function grouperParZone(elements: readonly ElementDocumentResolu[]) {
  const zones: Record<"HAUT" | "BAS", Record<"GAUCHE" | "CENTRE" | "DROITE", string[]>> = {
    HAUT: { GAUCHE: [], CENTRE: [], DROITE: [] },
    BAS: { GAUCHE: [], CENTRE: [], DROITE: [] },
  };
  for (const el of elements) {
    if (el.texte.trim()) {
      zones[el.v][el.h].push(el.texte);
    }
  }
  return zones;
}

/**
 * L'aperçu en direct (6 zones : Gauche/Centre/Droite × Haut/Bas) avec les valeurs de l'entreprise.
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

  const elementsEnteteBruts = valeurs
    ? resoudreElements(
        reglage.mentionsEntete,
        valeurs,
        reglage.texteLibreEntete,
        reglage.entetePlacements,
        reglage.enteteAlignement,
        "HAUT",
      )
    : enregistres.entete.elements;

  const elementsPied = valeurs
    ? resoudreElements(
        reglage.mentionsPied,
        valeurs,
        reglage.texteLibrePied,
        reglage.piedPlacements,
        reglage.piedAlignement,
        reglage.piedPosition,
      )
    : enregistres.pied.elements;

  const urlLogo = entreprise
    ? (entreprise.logo_original ?? entreprise.logo ?? null)
    : enregistres.entete.logoUrl;
  const nom = entreprise?.nom_commercial || entreprise?.raison_sociale || "";
  const afficherImageLogo = Boolean(reglage.afficherLogo && urlLogo);

  const elementsEntete = afficherImageLogo
    ? elementsEnteteBruts
    : elementsEnteteBruts.filter((el) => el.texte.trim().toLowerCase() !== nom.trim().toLowerCase());

  const placementLogo = placementElement(
    reglage.entetePlacements,
    "logo",
    reglage.enteteAlignement,
    reglage.entetePositionLogo,
  );
  const zonesEntete = grouperParZone(elementsEntete);
  const zonesPied = grouperParZone(elementsPied);

  const blocLogoApercu =
    afficherImageLogo && urlLogo ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={urlLogo}
        alt={t("apercu.logoAlt")}
        className={cn(
          "max-h-12 max-w-40 object-contain",
          placementLogo.h === "CENTRE"
            ? "mx-auto"
            : placementLogo.h === "DROITE"
              ? "ml-auto"
              : "mr-auto",
        )}
      />
    ) : (
      nom && <span className="text-sm font-bold text-neutral-900">{nom}</span>
    );

  const aRangeeBasEntete =
    placementLogo.v === "BAS" ||
    zonesEntete.BAS.GAUCHE.length > 0 ||
    zonesEntete.BAS.CENTRE.length > 0 ||
    zonesEntete.BAS.DROITE.length > 0;
  const aRangeeHautPied =
    zonesPied.HAUT.GAUCHE.length > 0 ||
    zonesPied.HAUT.CENTRE.length > 0 ||
    zonesPied.HAUT.DROITE.length > 0;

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
            <div className="flex flex-col gap-2 border-b-2 border-primary-600 pb-3">
              {(["HAUT", "BAS"] as const).map((v) => {
                if (v === "BAS" && !aRangeeBasEntete) return null;
                return (
                  <div key={v} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {(["GAUCHE", "CENTRE", "DROITE"] as const).map((h) => {
                      const aLogoIci = placementLogo.v === v && placementLogo.h === h;
                      const lignes = zonesEntete[v][h];
                      return (
                        <div key={h} className={cn("flex min-w-0 flex-col gap-1", CLASSE_ALIGN_ENTETE[h])}>
                          {aLogoIci && blocLogoApercu}
                          {lignes.length > 0 && (
                            <div
                              className={cn(
                                "flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-neutral-700",
                                h === "CENTRE"
                                  ? "justify-center"
                                  : h === "DROITE"
                                    ? "justify-end"
                                    : "justify-start",
                              )}
                            >
                              {lignes.map((ligne, idx) => (
                                <span key={`${idx}-${ligne}`} className="inline-flex items-center gap-x-2">
                                  {idx > 0 && (
                                    <span aria-hidden="true" className="text-neutral-300">
                                      {SEPARATEUR_LIGNE}
                                    </span>
                                  )}
                                  <span>{ligne}</span>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </section>

          <section className="rounded-md border border-neutral-200 bg-neutral-0 p-4">
            <h3 className="mb-3 text-xs font-semibold uppercase text-neutral-500">{t("apercu.pied")}</h3>
            <div className="flex flex-col gap-2">
              {aRangeeHautPied && (
                <div className="grid grid-cols-1 gap-3 text-xs text-neutral-600 sm:grid-cols-3">
                  {(["GAUCHE", "CENTRE", "DROITE"] as const).map((h) => (
                    <div
                      key={h}
                      className={cn("min-w-0 leading-relaxed", CLASSE_ALIGN_PIED[h])}
                    >
                      {joindreMentionsPied(zonesPied.HAUT[h])}
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 items-start gap-3 border-t border-neutral-200 pt-2.5 text-xs text-neutral-600 sm:grid-cols-3">
                <div className="min-w-0 text-left leading-relaxed">
                  {joindreMentionsPied(zonesPied.BAS.GAUCHE) ||
                    (zonesPied.BAS.DROITE.length > 0 ? t("apercu.pageExemple") : "")}
                </div>
                <div className="min-w-0 text-center leading-relaxed">
                  {joindreMentionsPied(zonesPied.BAS.CENTRE)}
                </div>
                <div className="min-w-0 text-right leading-relaxed tabular-nums">
                  {zonesPied.BAS.DROITE.length > 0 ? (
                    <span>{joindreMentionsPied(zonesPied.BAS.DROITE)}</span>
                  ) : (
                    <span className="text-neutral-500">{t("apercu.pageExemple")}</span>
                  )}
                </div>
              </div>
            </div>
          </section>
        </div>
      </CardContent>
    </Card>
  );
}
