"use client";

import { useMutation } from "@tanstack/react-query";
import { CircleAlert, Plus, TriangleAlert, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";

import { TiroirFormulaire } from "@/components/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ComboboxMultiple } from "@/components/ui/combobox-multiple";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ZoneDepotFichiers } from "@/components/ui/zone-depot-fichiers";
import { paysEntreprise } from "@/features/configuration/api";
import type { CaseArbre } from "@/features/decoupage/types";
import { useDroits } from "@/features/habilitations";
import type { Projet } from "@/features/projets/types";
import { PAYS_TELEPHONE_DEFAUT } from "@/features/referentiels/telephone";
import { ComboboxTiers } from "@/features/tiers/components/ComboboxTiers";
import { ErreurApi } from "@/lib/api";
import {
  centimesEnFrancs,
  formaterSaisieMontant,
  saisieEnCentimes,
} from "@/lib/format";

import { creerDossierEtude, modifierDossierEtude } from "../adaptateur";
import { codeErreurFichierEtude } from "../regles";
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
  /** Tâche d'étude pré-sélectionnée à la création (ex. clic depuis une ligne du découpage). */
  elementInitialId?: string | null;
  /** Uniquement les éléments de nature `ETUDE` du découpage. */
  elementsEtudes: CaseArbre[];
  /** Éléments/lots de nature `TRAVAUX` pour ciblage explicite du verrou marché public. */
  elementsTravaux: CaseArbre[];
  onCreerEtudeDecoupage?: () => void;
  onFermer: () => void;
  onEnregistre: (dossier: DossierEtude, mode: "creation" | "edition") => Promise<void>;
}

/**
 * Tiroir unifié de création et modification d'un dossier d'étude technique.
 * Coquille réinitialisée à chaque ouverture/cible via `key`.
 */
export function TiroirDossierEtudeFormulaire(props: Props) {
  if (!props.ouverte) return null;
  const cle = props.dossierEdition
    ? `edit-${props.dossierEdition.id}`
    : `create-${props.elementInitialId ?? "vide"}`;
  return <ContenuFormulaireDossier key={cle} {...props} />;
}

function ContenuFormulaireDossier({
  ouverte,
  projet,
  dossierEdition = null,
  elementInitialId = null,
  elementsEtudes,
  elementsTravaux,
  onCreerEtudeDecoupage,
  onFermer,
  onEnregistre,
}: Props) {
  const t = useTranslations("etudes.visas");
  const tGenerique = useTranslations("uiGenerique");
  const { voitMontants } = useDroits();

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
  const [elementsIds, setElementsIds] = useState<string[]>(() => {
    if (dossierEdition) return [...dossierEdition.elementsIds];
    return elementInitialId ? [elementInitialId] : [];
  });
  const [elementsTravauxIds, setElementsTravauxIds] = useState<string[]>(
    () => (dossierEdition ? [...dossierEdition.elementsTravauxVerrouillesIds] : []),
  );
  const [tiersBetId, setTiersBetId] = useState(dossierEdition?.tiersBetId ?? "");
  const [delaiJours, setDelaiJours] = useState(
    String(dossierEdition?.delaiInstructionJours ?? 10),
  );
  const [fournieParMoa, setFournieParMoa] = useState(dossierEdition?.fournieParMoa ?? false);
  const [honoraires, setHonoraires] = useState(() => {
    const c = dossierEdition?.coutPrestataireCentimes;
    if (c === null || c === undefined) return "";
    return formaterSaisieMontant(String(centimesEnFrancs(c)));
  });
  const [fichiersLivrable, setFichiersLivrable] = useState<File[]>([]);
  const [fichiersJustifMoa, setFichiersJustifMoa] = useState<File[]>([]);
  const [commentaire, setCommentaire] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);

  const optionsEtudes = useMemo(
    () =>
      elementsEtudes.map((el) => ({
        valeur: el.id,
        libelle: `${el.numero ? `${el.numero} ` : ""}${el.libelle}`,
      })),
    [elementsEtudes],
  );

  const optionsTravaux = useMemo(
    () =>
      elementsTravaux.map((el) => ({
        valeur: el.id,
        libelle: `${el.numero ? `${el.numero} ` : ""}${el.libelle}`,
      })),
    [elementsTravaux],
  );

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
      const centimes =
        voitMontants && honoraires.trim() !== "" ? saisieEnCentimes(honoraires) : null;
      const delai = delaiValide ? delaiNumerique : 10;

      if (estEdition && dossierEdition) {
        return modifierDossierEtude(projet.id, dossierEdition.id, {
          titre,
          porteeVerrou: portee,
          elementsIds,
          elementsTravauxVerrouillesIds: portee === "CIBLEE" ? elementsTravauxIds : [],
          tiersBetId: tiersBetId || null,
          ...(voitMontants ? { coutPrestataireCentimes: centimes } : {}),
          delaiInstructionJours: delai,
        });
      }

      return creerDossierEtude(projet.id, {
        reference,
        titre,
        porteeVerrou: portee,
        elementsIds,
        elementsTravauxVerrouillesIds: portee === "CIBLEE" ? elementsTravauxIds : [],
        fournieParMoa,
        justificatifMoaFichier: fichiersJustifMoa[0] ?? null,
        tiersBetId: tiersBetId || null,
        coutPrestataireCentimes: centimes,
        delaiInstructionJours: delai,
        fichier: fichiersLivrable[0] ?? null,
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
    if (!delaiValide) {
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

  const honorairesInitial =
    dossierEdition?.coutPrestataireCentimes !== null &&
    dossierEdition?.coutPrestataireCentimes !== undefined
      ? formaterSaisieMontant(String(centimesEnFrancs(dossierEdition.coutPrestataireCentimes)))
      : "";

  const modifie = estEdition
    ? titre.trim() !== dossierEdition.titre ||
      portee !== dossierEdition.porteeVerrou ||
      tiersBetId !== (dossierEdition.tiersBetId ?? "") ||
      delaiJours !== String(dossierEdition.delaiInstructionJours) ||
      (voitMontants && honoraires !== honorairesInitial) ||
      [...elementsIds].sort().join(",") !== [...dossierEdition.elementsIds].sort().join(",") ||
      [...elementsTravauxIds].sort().join(",") !==
        [...dossierEdition.elementsTravauxVerrouillesIds].sort().join(",")
    : Boolean(
        reference ||
          titre ||
          tiersBetId ||
          fichiersLivrable.length > 0 ||
          fichiersJustifMoa.length > 0 ||
          commentaire ||
          honoraires,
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
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="etude-portee">
            {t("depot.portee")}
            <Ast />
          </Label>
          <Select value={portee} onValueChange={(v) => setPortee(v as PorteeVerrouEtude)}>
            <SelectTrigger id="etude-portee" size="champ" largeur="pleine" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="CIBLEE">{t("portees.CIBLEE")}</SelectItem>
              <SelectItem value="GLOBALE">{t("portees.GLOBALE")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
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
      </div>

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

      {/* Bureau d'études prestataire (Tiers) */}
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

      {/* Tâches d'études du découpage (strictement filtrées sur nature = ETUDE, multi-sélection) */}
      <div className="flex flex-col gap-1.5">
        <Label>{t("depot.elementsEtudesLies")}</Label>
        {optionsEtudes.length > 0 ? (
          <ComboboxMultiple
            largeur="pleine"
            options={optionsEtudes}
            valeurs={elementsIds}
            onChange={setElementsIds}
            placeholder={t("depot.elementsEtudesPlaceholder")}
            aria-label={t("depot.elementsEtudesLies")}
          />
        ) : (
          <Alert variant="information">
            <CircleAlert className="size-4" aria-hidden="true" />
            <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
              <span>{t("depot.aucuneTacheEtude")}</span>
              {onCreerEtudeDecoupage && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    onFermer();
                    onCreerEtudeDecoupage();
                  }}
                >
                  <Plus className="size-3.5" aria-hidden="true" />
                  {t("depot.creerTacheEtudeLien")}
                </Button>
              )}
            </AlertDescription>
          </Alert>
        )}
      </div>

      {/* Ciblage explicite des lots/tâches travaux verrouillés en portée CIBLEE */}
      {portee === "CIBLEE" && (
        <div className="flex flex-col gap-1.5">
          <Label>{t("depot.elementsTravauxVerrouilles")}</Label>
          <p className="m-0 text-xs text-neutral-500">
            {t("depot.elementsTravauxVerrouillesAide")}
          </p>
          {optionsTravaux.length > 0 ? (
            <ComboboxMultiple
              largeur="pleine"
              options={optionsTravaux}
              valeurs={elementsTravauxIds}
              onChange={setElementsTravauxIds}
              placeholder={t("depot.elementsTravauxPlaceholder")}
              aria-label={t("depot.elementsTravauxVerrouilles")}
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

      {voitMontants && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="etude-honoraires">{t("depot.honoraires")}</Label>
          <Input
            id="etude-honoraires"
            value={honoraires}
            inputMode="numeric"
            className="tabular-nums"
            placeholder={t("depot.honorairesPlaceholder")}
            onChange={(e) => setHonoraires(formaterSaisieMontant(e.target.value))}
          />
        </div>
      )}

      {!estEdition && (
        <>
          <label className="flex cursor-pointer items-center gap-2 text-sm text-neutral-800">
            <Checkbox
              checked={fournieParMoa}
              onCheckedChange={(c) => setFournieParMoa(c === true)}
            />
            <span>{t("depot.fournieParMoa")}</span>
          </label>

          {fournieParMoa && (
            <div className="flex flex-col gap-1.5">
              <Label>
                {t("depot.justificatifMoa")}
                {estPublic && <Ast />}
              </Label>
              <ZoneDepotFichiers
                fichiers={fichiersJustifMoa}
                onChange={setFichiersJustifMoa}
                accept=".pdf,.dwg,.jpg,.jpeg,.png,.webp"
                refuser={refuserJustificatif}
                consigne={t("fichiers.consigneJustificatif")}
                disabled={mutation.isPending}
              />
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <Label>{t("depot.fichier")}</Label>
            <ZoneDepotFichiers
              fichiers={fichiersLivrable}
              onChange={setFichiersLivrable}
              accept=".pdf,.dwg"
              refuser={refuserLivrable}
              consigne={t("fichiers.consigneLivrable")}
              disabled={mutation.isPending}
            />
          </div>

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
