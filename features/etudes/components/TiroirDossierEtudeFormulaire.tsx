"use client";

import { useMutation } from "@tanstack/react-query";
import {
  CheckCircle2,
  CircleAlert,
  ClipboardCheck,
  ShieldAlert,
  Target,
  TriangleAlert,
  X,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";

import { TiroirFormulaire } from "@/components/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ZoneDepotFichiers } from "@/components/ui/zone-depot-fichiers";
import { paysEntreprise } from "@/features/configuration/api";
import { SelecteurPerimetre } from "@/features/decoupage/components/SelecteurPerimetre";
import type { CaseArbre } from "@/features/decoupage/types";
import type { Projet } from "@/features/projets/types";
import { PAYS_TELEPHONE_DEFAUT } from "@/features/referentiels/telephone";
import { ComboboxTiers } from "@/features/tiers/components/ComboboxTiers";
import { ErreurApi } from "@/lib/api";
import { cn } from "@/lib/utils";

import { creerDossierEtude, modifierDossierEtude } from "../adaptateur";
import { codeErreurFichierEtude, MAX_FICHIERS_ETUDE } from "../regles";
import type { DossierEtude, PorteeVerrouEtude } from "../types";

const EXTENSIONS_LIVRABLE = [".pdf", ".dwg"] as const;
const EXTENSIONS_JUSTIFICATIF = [".pdf", ".dwg", ".jpg", ".jpeg", ".png", ".webp"] as const;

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

function Ast() {
  return (
    <span className="ml-0.5 text-erreur" aria-hidden="true">
      *
    </span>
  );
}

interface Props {
  ouverte: boolean;
  projet: Projet;
  /** Renseigné en mode modification, `null` en mode création. */
  dossierEdition?: DossierEtude | null;
  /** Éléments de nature `ETUDE` du découpage (parents et feuilles, dans l'ordre de l'arbre). */
  elementsEtudes: CaseArbre[];
  /** Éléments/lots de nature `TRAVAUX` pour ciblage explicite du verrou marché public. */
  elementsTravaux: CaseArbre[];
  onFermer: () => void;
  onEnregistre: (dossier: DossierEtude, mode: "creation" | "edition") => Promise<void>;
}

/**
 * Tiroir unifié de création et modification d'un dossier d'étude technique.
 * Coquille réinitialisée à chaque ouverture/cible via `key`.
 */
export function TiroirDossierEtudeFormulaire(props: Props) {
  if (!props.ouverte) return null;
  const cle = props.dossierEdition ? `edit-${props.dossierEdition.id}` : "create";
  return <ContenuFormulaireDossier key={cle} {...props} />;
}

function ContenuFormulaireDossier({
  ouverte,
  projet,
  dossierEdition = null,
  elementsEtudes,
  elementsTravaux,
  onFermer,
  onEnregistre,
}: Props) {
  const t = useTranslations("etudes.visas");
  const tGenerique = useTranslations("uiGenerique");

  const estEdition = dossierEdition !== null;
  const estPublic = projet.natureProjet === "PUBLIC";

  const [pays, setPays] = useState("");
  useEffect(() => {
    let vivant = true;
    void paysEntreprise()
      .then((p) => {
        if (vivant) setPays(p);
      })
      .catch(() => undefined);
    return () => {
      vivant = false;
    };
  }, []);

  const [reference, setReference] = useState(dossierEdition?.reference ?? "");
  const [titre, setTitre] = useState(dossierEdition?.titre ?? "");
  const [portee, setPortee] = useState<PorteeVerrouEtude>(
    dossierEdition?.porteeVerrou ?? "CIBLEE",
  );
  const [elementsIds, setElementsIds] = useState<string[]>(() =>
    dossierEdition ? [...dossierEdition.elementsIds] : [],
  );
  const [elementsTravauxIds, setElementsTravauxIds] = useState<string[]>(
    () => (dossierEdition ? [...dossierEdition.elementsTravauxVerrouillesIds] : []),
  );
  const [tiersBetId, setTiersBetId] = useState(dossierEdition?.tiersBetId ?? "");
  const [delaiJours, setDelaiJours] = useState(
    String(dossierEdition?.delaiInstructionJours ?? 10),
  );
  const [fournieParMoa, setFournieParMoa] = useState(dossierEdition?.fournieParMoa ?? false);
  const [fichiersLivrable, setFichiersLivrable] = useState<File[]>([]);
  const [fichiersJustifMoa, setFichiersJustifMoa] = useState<File[]>([]);
  const [commentaire, setCommentaire] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);

  const parentsAvecTravaux = useMemo(() => {
    const ensemble = new Set<string>();
    for (const el of elementsTravaux) {
      if (el.parentId) ensemble.add(el.parentId);
    }
    return ensemble;
  }, [elementsTravaux]);

  const aUnFrereTravaux = useMemo(() => {
    if (elementsIds.length === 0) return false;
    const parId = new Map(elementsEtudes.map((el) => [el.id, el]));
    return elementsIds.some((id) => {
      const parentId = parId.get(id)?.parentId;
      return Boolean(parentId && parentsAvecTravaux.has(parentId));
    });
  }, [elementsEtudes, elementsIds, parentsAvecTravaux]);

  const avertissementSansCibleTravaux =
    estPublic &&
    portee === "CIBLEE" &&
    elementsTravauxIds.length === 0 &&
    (elementsIds.length === 0 ||
      Boolean(
        estEdition &&
          dossierEdition?.avertissementVerrouSansCible &&
          [...elementsIds].sort().join(",") === [...dossierEdition.elementsIds].sort().join(","),
      ) ||
      (!estEdition && !aUnFrereTravaux));

  const delaiNumerique = Number.parseInt(delaiJours, 10);
  const delaiValide =
    Number.isFinite(delaiNumerique) && delaiNumerique >= 1 && delaiNumerique <= 365;

  const mutation = useMutation({
    mutationFn: () => {
      const delai = delaiValide ? delaiNumerique : 10;

      if (estEdition && dossierEdition) {
        return modifierDossierEtude(projet.id, dossierEdition.id, {
          titre,
          porteeVerrou: fournieParMoa ? "CIBLEE" : portee,
          elementsIds,
          elementsTravauxVerrouillesIds:
            !fournieParMoa && portee === "CIBLEE" ? elementsTravauxIds : [],
          tiersBetId: fournieParMoa ? null : tiersBetId || null,
          delaiInstructionJours: delai,
        });
      }

      return creerDossierEtude(projet.id, {
        reference,
        titre,
        porteeVerrou: fournieParMoa ? "CIBLEE" : portee,
        elementsIds,
        elementsTravauxVerrouillesIds:
          !fournieParMoa && portee === "CIBLEE" ? elementsTravauxIds : [],
        fournieParMoa,
        justificatifsMoaFichiers: fournieParMoa ? fichiersJustifMoa : [],
        tiersBetId: fournieParMoa ? null : tiersBetId || null,
        delaiInstructionJours: delai,
        fichiers: fichiersLivrable,
        commentaireDepot: commentaire,
      });
    },
    onSuccess: async (dossier) => {
      await onEnregistre(dossier, estEdition ? "edition" : "creation");
    },
    onError: (e) => setErreur(extraireMessageErreur(e, t("erreurs.generique"))),
  });

  function soumettre(evenement: React.FormEvent) {
    evenement.preventDefault();
    setErreur(null);
    if (!titre.trim()) {
      setErreur(t("erreurs.champsRequis"));
      return;
    }
    if (elementsIds.length === 0) {
      setErreur(t("depot.elementsEtudesRequis"));
      return;
    }
    if (!fournieParMoa && !delaiValide) {
      setErreur(t("erreurs.delaiInvalide"));
      return;
    }
    if (
      !estEdition &&
      fournieParMoa &&
      estPublic &&
      fichiersJustifMoa.length === 0 &&
      fichiersLivrable.length === 0
    ) {
      setErreur(t("erreurs.justificatifRequisPublic"));
      return;
    }
    mutation.mutate();
  }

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

  const modifie = estEdition
    ? titre.trim() !== dossierEdition.titre ||
      portee !== dossierEdition.porteeVerrou ||
      tiersBetId !== (dossierEdition.tiersBetId ?? "") ||
      delaiJours !== String(dossierEdition.delaiInstructionJours) ||
      [...elementsIds].sort().join(",") !== [...dossierEdition.elementsIds].sort().join(",") ||
      [...elementsTravauxIds].sort().join(",") !==
        [...dossierEdition.elementsTravauxVerrouillesIds].sort().join(",")
    : Boolean(
        reference ||
          titre ||
          tiersBetId ||
          fichiersLivrable.length > 0 ||
          fichiersJustifMoa.length > 0 ||
          commentaire,
      );

  return (
    <TiroirFormulaire
      ouverte={ouverte}
      onFermer={onFermer}
      taille="lg"
      modifie={modifie}
      enCours={mutation.isPending}
      afficherMentionObligatoire
      titre={
        estEdition
          ? t("edition.titre", { code: dossierEdition.reference })
          : t("depot.titre")
      }
      description={estEdition ? t("edition.description") : t("depot.description")}
      onSubmit={soumettre}
      libelleAnnuler={tGenerique("annuler")}
      libelleValider={estEdition ? t("edition.valider") : t("depot.valider")}
    >
      {/* Choix d'origine dès la 1re ligne (en création) */}
      {!estEdition && (
        <div className="flex flex-col gap-1.5">
          <Label>{t("depot.origineLabel")}</Label>
          <div
            role="radiogroup"
            aria-label={t("depot.origineLabel")}
            className="grid grid-cols-1 gap-2 sm:grid-cols-2"
          >
            <button
              type="button"
              role="radio"
              aria-checked={!fournieParMoa}
              onClick={() => setFournieParMoa(false)}
              className={cn(
                "flex cursor-pointer items-start gap-2.5 rounded-cadre border border-solid p-3 text-left transition-colors",
                !fournieParMoa
                  ? "border-primary-500 bg-primary-50/70"
                  : "border-neutral-200 bg-neutral-0 hover:bg-neutral-50",
              )}
            >
              <ClipboardCheck
                className={cn(
                  "mt-0.5 size-4 shrink-0",
                  !fournieParMoa ? "text-primary-600" : "text-neutral-400",
                )}
                aria-hidden="true"
              />
              <span className="flex flex-col gap-0.5">
                <span className="text-sm font-semibold text-neutral-900">
                  {t("depot.origineCircuitTitre")}
                </span>
                <span className="text-xs text-neutral-600">{t("depot.origineCircuitDesc")}</span>
              </span>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={fournieParMoa}
              onClick={() => setFournieParMoa(true)}
              className={cn(
                "flex cursor-pointer items-start gap-2.5 rounded-cadre border border-solid p-3 text-left transition-colors",
                fournieParMoa
                  ? "border-succes bg-succes-fond"
                  : "border-neutral-200 bg-neutral-0 hover:bg-neutral-50",
              )}
            >
              <CheckCircle2
                className={cn(
                  "mt-0.5 size-4 shrink-0",
                  fournieParMoa ? "text-succes" : "text-neutral-400",
                )}
                aria-hidden="true"
              />
              <span className="flex flex-col gap-0.5">
                <span className="text-sm font-semibold text-neutral-900">
                  {t("depot.origineMoaTitre")}
                </span>
                <span className="text-xs text-neutral-600">{t("depot.origineMoaDesc")}</span>
              </span>
            </button>
          </div>
        </div>
      )}

      {(!estEdition || !fournieParMoa) && (
        <div
          className={cn(
            "grid grid-cols-1 gap-3",
            !estEdition && !fournieParMoa ? "sm:grid-cols-2" : "sm:grid-cols-1",
          )}
        >
          {!estEdition && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="etude-ref">{t("depot.code")}</Label>
              <Input
                id="etude-ref"
                value={reference}
                placeholder={t("depot.codePlaceholder")}
                onChange={(e) => setReference(e.target.value)}
              />
            </div>
          )}
          {!fournieParMoa && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="etude-delai">
                {t("depot.delaiInstruction")}
                <Ast />
              </Label>
              <Input
                id="etude-delai"
                type="number"
                min={1}
                max={365}
                inputMode="numeric"
                className="tabular-nums"
                value={delaiJours}
                onChange={(e) => setDelaiJours(e.target.value)}
              />
            </div>
          )}
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="etude-titre">
          {t("depot.titreChamp")}
          <Ast />
        </Label>
        <Input
          id="etude-titre"
          value={titre}
          placeholder={t("depot.titrePlaceholder")}
          onChange={(e) => setTitre(e.target.value)}
        />
      </div>

      {/* Bureau d'études prestataire (uniquement si l'étude suit le circuit de visas) */}
      {!fournieParMoa && (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label>{t("depot.bureauEtudes")}</Label>
            {tiersBetId && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-auto px-1.5 py-0.5 text-xs text-neutral-500"
                onClick={() => setTiersBetId("")}
              >
                <X className="size-3" aria-hidden="true" />
                {t("depot.retirerBet")}
              </Button>
            )}
          </div>
          <ComboboxTiers
            role="BUREAU_ETUDE"
            mode="id"
            largeur="pleine"
            valeur={tiersBetId}
            onChange={setTiersBetId}
            paysDefaut={pays || PAYS_TELEPHONE_DEFAUT}
            disabled={mutation.isPending}
            aria-label={t("depot.bureauEtudes")}
          />
        </div>
      )}

      {/* Groupes parents ou tâches d'études du découpage (nature = ETUDE, propagation parent -> enfants) */}
      <div className="flex flex-col gap-1.5">
        <Label>
          {t("depot.elementsEtudesLies")}
          <Ast />
        </Label>
        <p className="m-0 text-xs text-neutral-500">{t("depot.elementsEtudesAide")}</p>
        {elementsEtudes.length > 0 ? (
          <SelecteurPerimetre
            projetId={projet.id}
            nature="ETUDE"
            valeur={elementsIds}
            onChange={setElementsIds}
            desactive={mutation.isPending}
            texteVide={t("depot.aucuneSelectionEtude")}
          />
        ) : (
          <Alert variant="information">
            <CircleAlert className="size-4" aria-hidden="true" />
            <AlertDescription>{t("depot.aucuneTacheEtude")}</AlertDescription>
          </Alert>
        )}
      </div>

      {/* Portée du verrou et ciblage des travaux (masqué pour les études déjà validées par le MOA) */}
      {!fournieParMoa && (
        <div className="flex flex-col gap-3 rounded-cadre border border-solid border-neutral-200 bg-neutral-50/60 p-3.5">
          <div className="flex flex-col gap-1.5">
            <Label>
              {t("depot.portee")}
              <Ast />
            </Label>
            <div
              role="radiogroup"
              aria-label={t("depot.portee")}
              className="grid grid-cols-1 gap-2 sm:grid-cols-2"
            >
              <button
                type="button"
                role="radio"
                aria-checked={portee === "CIBLEE"}
                onClick={() => setPortee("CIBLEE")}
                className={cn(
                  "flex cursor-pointer items-start gap-2.5 rounded-cadre border border-solid p-3 text-left transition-colors",
                  portee === "CIBLEE"
                    ? "border-primary-500 bg-primary-50/70"
                    : "border-neutral-200 bg-neutral-0 hover:bg-neutral-50",
                )}
              >
                <Target
                  className={cn(
                    "mt-0.5 size-4 shrink-0",
                    portee === "CIBLEE" ? "text-primary-600" : "text-neutral-400",
                  )}
                  aria-hidden="true"
                />
                <span className="flex flex-col gap-0.5">
                  <span className="text-sm font-semibold text-neutral-900">
                    {t("portees.CIBLEE")}
                  </span>
                  <span className="text-xs text-neutral-600">{t("depot.porteeCibleeDesc")}</span>
                </span>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={portee === "GLOBALE"}
                onClick={() => setPortee("GLOBALE")}
                className={cn(
                  "flex cursor-pointer items-start gap-2.5 rounded-cadre border border-solid p-3 text-left transition-colors",
                  portee === "GLOBALE"
                    ? "border-avertissement bg-avertissement-fond"
                    : "border-neutral-200 bg-neutral-0 hover:bg-neutral-50",
                )}
              >
                <ShieldAlert
                  className={cn(
                    "mt-0.5 size-4 shrink-0",
                    portee === "GLOBALE" ? "text-avertissement" : "text-neutral-400",
                  )}
                  aria-hidden="true"
                />
                <span className="flex flex-col gap-0.5">
                  <span className="text-sm font-semibold text-neutral-900">
                    {t("portees.GLOBALE")}
                  </span>
                  <span className="text-xs text-neutral-600">{t("depot.porteeGlobaleDesc")}</span>
                </span>
              </button>
            </div>
          </div>

          {portee === "CIBLEE" && (
            <div className="flex flex-col gap-1.5">
              <Label>{t("depot.elementsTravauxVerrouilles")}</Label>
              <p className="m-0 text-xs text-neutral-500">
                {t("depot.elementsTravauxVerrouillesAide")}
              </p>
              {elementsTravaux.length > 0 ? (
                <SelecteurPerimetre
                  projetId={projet.id}
                  nature="TRAVAUX"
                  valeur={elementsTravauxIds}
                  onChange={setElementsTravauxIds}
                  desactive={mutation.isPending}
                  texteVide={t("depot.aucuneSelectionTravaux")}
                />
              ) : (
                <p className="m-0 text-xs text-neutral-500">{t("depot.aucuneTacheTravaux")}</p>
              )}
              {avertissementSansCibleTravaux && (
                <Alert variant="avertissement">
                  <TriangleAlert className="size-4" aria-hidden="true" />
                  <AlertDescription>{t("verrou.avertissementSansCibleCreation")}</AlertDescription>
                </Alert>
              )}
            </div>
          )}
        </div>
      )}

      {!estEdition && (
        <>
          <div className="flex flex-col gap-1.5">
            <Label>
              {fournieParMoa ? t("depot.fichierMoa") : t("depot.fichier")}
              {fournieParMoa && estPublic && fichiersJustifMoa.length === 0 && <Ast />}
            </Label>
            <ZoneDepotFichiers
              fichiers={fichiersLivrable}
              onChange={setFichiersLivrable}
              multiple
              maximum={MAX_FICHIERS_ETUDE}
              accept=".pdf,.dwg"
              refuser={refuserLivrable}
              consigne={t("fichiers.consigneLivrable")}
              disabled={mutation.isPending}
            />
          </div>

          {fournieParMoa && (
            <div className="flex flex-col gap-1.5">
              <Label>{t("depot.justificatifMoaOptionnel")}</Label>
              <ZoneDepotFichiers
                fichiers={fichiersJustifMoa}
                onChange={setFichiersJustifMoa}
                multiple
                maximum={MAX_FICHIERS_ETUDE}
                accept=".pdf,.dwg,.jpg,.jpeg,.png,.webp"
                refuser={refuserJustificatif}
                consigne={t("fichiers.consigneJustificatif")}
                disabled={mutation.isPending}
              />
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="etude-commentaire">{t("depot.commentaire")}</Label>
            <Textarea
              id="etude-commentaire"
              rows={3}
              value={commentaire}
              onChange={(e) => setCommentaire(e.target.value)}
            />
          </div>
        </>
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
