"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  ImagePlus,
  LoaderCircle,
  RefreshCw,
  Star,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { Badge, TiroirFormulaire } from "@/components/ui";
import { classesChamp } from "@/components/ui/champ-variantes";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Combobox, type OptionCombobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ZoneDepotFichiers } from "@/components/ui/zone-depot-fichiers";
import { useDroits } from "@/features/habilitations";
import { projetModifiable } from "@/features/projets/regles";
import type { Projet } from "@/features/projets/types";
import { ErreurApi } from "@/lib/api";
import { formaterTailleFichier } from "@/lib/format";

import { deposerDocumentGed } from "../adaptateur";
import {
  CLE_TOUTES_LISTES_DOCUMENTS_GED,
  CLE_TOUTES_STATISTIQUES_GED,
} from "../cles";
import {
  MAX_PHOTOS_LOT_GED,
  acceptFichiersPourCategorie,
  categoriesDeposablesGed,
  nomDocumentDepuisFichier,
  validerFichierGed,
} from "../regles";
import type { CategorieDocumentGed, DocumentGed, StockageGed } from "../types";
import {
  LONGUEUR_MAX_COMMENTAIRE_VERSION,
  LONGUEUR_MAX_DESCRIPTION_DOCUMENT,
  LONGUEUR_MAX_NOM_DOCUMENT,
  schemaDepotDocument,
} from "../validations";
import { BarreProgressionEnvoi } from "./BarreProgressionEnvoi";
import { SelecteurCategoriePhoto, SelecteurTacheProjet } from "./ChampsClassementPhoto";

type StatutItemLot = "attente" | "envoi" | "succes" | "echec" | "annule";

interface ItemPhotoLot {
  id: string;
  fichier: File;
  nom: string;
  apercuUrl: string;
  statut: StatutItemLot;
  pourcentage: number;
  erreur?: string;
}

interface Props {
  ouverte: boolean;
  projets: Array<Pick<Projet, "id" | "nom" | "reference" | "statut">>;
  projetIdParDefaut?: string;
  categorieParDefaut?: CategorieDocumentGed | "";
  stockage?: StockageGed | null;
  onFermer: () => void;
  onSucces?: (document: DocumentGed) => void;
}

const ACCEPT_PHOTOS = ".jpg,.jpeg,.png,.webp";

function estImageLot(fichier: File): boolean {
  const nom = fichier.name.trim().toLowerCase();
  return (
    fichier.type.startsWith("image/") ||
    [".jpg", ".jpeg", ".png", ".webp"].some((ext) => nom.endsWith(ext))
  );
}

/**
 * Tiroir latéral de dépôt documentaire GED (coquille réinitialisée à chaque ouverture).
 */
export function ModaleDepotDocument(props: Props) {
  if (!props.ouverte) return null;
  const cle = `${props.projetIdParDefaut ?? ""}-${props.categorieParDefaut ?? ""}`;
  return <ContenuModaleDepot key={cle} {...props} />;
}

function ContenuModaleDepot({
  ouverte,
  projets,
  projetIdParDefaut,
  categorieParDefaut,
  stockage,
  onFermer,
  onSucces,
}: Props) {
  const t = useTranslations("ged");
  const clientRequetes = useQueryClient();
  const { droits } = useDroits();

  const projetsOuverts = useMemo(
    () => projets.filter((p) => projetModifiable({ statut: p.statut })),
    [projets],
  );
  const projetFixeObjet = useMemo(
    () => projets.find((p) => p.id === projetIdParDefaut) ?? null,
    [projetIdParDefaut, projets],
  );
  const projetFixeClos = Boolean(
    projetFixeObjet && !projetModifiable({ statut: projetFixeObjet.statut }),
  );

  const categoriesAutorisees = useMemo(() => categoriesDeposablesGed(droits), [droits]);
  const categorieInitiale: CategorieDocumentGed | "" =
    categorieParDefaut && categoriesAutorisees.includes(categorieParDefaut)
      ? categorieParDefaut
      : (categoriesAutorisees[0] ?? "");

  const [projetId, setProjetId] = useState(
    projetIdParDefaut || (projetsOuverts.length === 1 ? projetsOuverts[0].id : ""),
  );
  const [categorie, setCategorie] = useState<CategorieDocumentGed | "">(categorieInitiale);
  const [nom, setNom] = useState("");
  const [nomSaisiManuellement, setNomSaisiManuellement] = useState(false);
  const [description, setDescription] = useState("");
  const [commentaire, setCommentaire] = useState("");
  const [estReference, setEstReference] = useState(false);
  const [fichiers, setFichiers] = useState<File[]>([]);
  const [lotPhotos, setLotPhotos] = useState<ItemPhotoLot[]>([]);
  const [categoriePhoto, setCategoriePhoto] = useState("");
  const [elementId, setElementId] = useState("");
  const [erreursChamps, setErreursChamps] = useState<Record<string, string>>({});
  const [erreurGlobale, setErreurGlobale] = useState<string | null>(null);
  const [quotaBloque, setQuotaBloque] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [progression, setProgression] = useState<{
    octetsEnvoyes: number;
    octetsTotaux: number;
    pourcentage: number;
    debutMs: number;
  } | null>(null);

  const controleurRef = useRef<AbortController | null>(null);
  const lotPhotosRef = useRef<ItemPhotoLot[]>([]);

  useEffect(() => {
    lotPhotosRef.current = lotPhotos;
  }, [lotPhotos]);

  useEffect(() => {
    return () => {
      for (const item of lotPhotosRef.current) {
        if (item.apercuUrl) URL.revokeObjectURL(item.apercuUrl);
      }
    };
  }, []);

  const modeLotPhotos = categorie === "PHOTOS";
  const quotaSature = quotaBloque || stockage?.niveauAlerteStockage === "CRITIQUE";
  const modePv = categorie === "PV";
  const idFormulaire = "formulaire-depot-document-ged";

  const optionsProjets = useMemo<OptionCombobox[]>(
    () =>
      projetsOuverts.map((p) => ({
        valeur: p.id,
        libelle: p.reference ? `${p.reference} — ${p.nom}` : p.nom,
      })),
    [projetsOuverts],
  );

  const optionsCategories = useMemo<OptionCombobox[]>(
    () =>
      categoriesAutorisees.map((cat) => ({
        valeur: cat,
        libelle: t(`categories.${cat}`),
      })),
    [categoriesAutorisees, t],
  );

  function reinitialiserEtFermer() {
    if (enCours) {
      controleurRef.current?.abort();
    }
    for (const item of lotPhotosRef.current) {
      if (item.apercuUrl) URL.revokeObjectURL(item.apercuUrl);
    }
    setLotPhotos([]);
    setFichiers([]);
    setNom("");
    setNomSaisiManuellement(false);
    setDescription("");
    setCommentaire("");
    setCategoriePhoto("");
    setElementId("");
    setEstReference(false);
    setErreursChamps({});
    setErreurGlobale(null);
    setQuotaBloque(false);
    setProgression(null);
    setEnCours(false);
    onFermer();
  }

  function refuserFichier(fichier: File): string | null {
    const code = validerFichierGed(fichier, categorie);
    if (!code) return null;
    return t(`validation.fichier.${code}`);
  }

  function surChangementFichiers(suivants: File[]) {
    setFichiers(suivants);
    if (erreursChamps.fichier) {
      setErreursChamps((p) => ({ ...p, fichier: "" }));
    }
    const premier = suivants[0];
    if (premier && (!nomSaisiManuellement || !nom.trim())) {
      setNom(nomDocumentDepuisFichier(premier.name));
    }
  }

  function ajouterPhotosAuLot(fichiersChoisis: FileList | File[]) {
    const liste = Array.from(fichiersChoisis);
    if (liste.length === 0) return;

    const existantes = new Set(
      lotPhotos.map((i) => `${i.fichier.name}:${i.fichier.size}:${i.fichier.lastModified}`),
    );
    const nouveaux: ItemPhotoLot[] = [];
    let tropNombreux = false;

    for (const fichier of liste) {
      if (lotPhotos.length + nouveaux.length >= MAX_PHOTOS_LOT_GED) {
        tropNombreux = true;
        break;
      }
      if (!estImageLot(fichier)) {
        toast.error(t("validation.fichier.extension"));
        continue;
      }
      const err = validerFichierGed(fichier, "PHOTOS");
      if (err) {
        toast.error(t(`validation.fichier.${err}`));
        continue;
      }
      const cle = `${fichier.name}:${fichier.size}:${fichier.lastModified}`;
      if (existantes.has(cle)) continue;
      existantes.add(cle);
      nouveaux.push({
        id: `${cle}-${Math.random().toString(36).slice(2, 8)}`,
        fichier,
        nom: nomDocumentDepuisFichier(fichier.name) || fichier.name,
        apercuUrl: URL.createObjectURL(fichier),
        statut: "attente",
        pourcentage: 0,
      });
    }

    if (tropNombreux) {
      toast.warning(t("depot.maxPhotosDepasse", { max: MAX_PHOTOS_LOT_GED }));
    }
    if (nouveaux.length > 0) {
      setLotPhotos((prev) => [...prev, ...nouveaux]);
      setErreursChamps((p) => ({ ...p, fichier: "" }));
    }
  }

  function retirerPhotoLot(idItem: string) {
    setLotPhotos((prev) => {
      const cible = prev.find((i) => i.id === idItem);
      if (cible?.apercuUrl) URL.revokeObjectURL(cible.apercuUrl);
      return prev.filter((i) => i.id !== idItem);
    });
  }

  function annulerEnvoiEnCours() {
    controleurRef.current?.abort();
  }

  async function executerLotPhotos(uniquementEchecs: boolean) {
    setErreurGlobale(null);
    if (!projetId) {
      setErreursChamps({ projetId: t("validation.projetRequis") });
      return;
    }
    const cibles = lotPhotos.filter((item) =>
      uniquementEchecs
        ? item.statut === "echec" || item.statut === "annule"
        : item.statut !== "succes",
    );
    if (cibles.length === 0) {
      setErreursChamps({ fichier: t("validation.fichierRequis") });
      return;
    }

    const controleur = new AbortController();
    controleurRef.current = controleur;
    setEnCours(true);

    let nbSucces = 0;
    let nbEchecs = 0;
    let dernierDocument: DocumentGed | null = null;
    let annuleParUtilisateur = false;

    for (let index = 0; index < cibles.length; index += 1) {
      const item = cibles[index];
      if (controleur.signal.aborted) {
        annuleParUtilisateur = true;
        break;
      }

      const debutMs = Date.now();
      setLotPhotos((prev) =>
        prev.map((p) =>
          p.id === item.id ? { ...p, statut: "envoi", pourcentage: 0, erreur: undefined } : p,
        ),
      );
      setProgression({
        octetsEnvoyes: 0,
        octetsTotaux: item.fichier.size,
        pourcentage: 0,
        debutMs,
      });

      const prefixe = nom.trim();
      const titrePhoto = (
        item.nom.trim() ||
        (prefixe ? `${prefixe} — ${index + 1}` : nomDocumentDepuisFichier(item.fichier.name))
      ).slice(0, LONGUEUR_MAX_NOM_DOCUMENT);

      try {
        const doc = await deposerDocumentGed(
          {
            projetId,
            categorie: "PHOTOS",
            nom: titrePhoto,
            description,
            commentaire,
            estReference,
            categoriePhoto,
            elementId: elementId || null,
            fichier: item.fichier,
          },
          {
            signal: controleur.signal,
            onProgression: (p) => {
              setProgression({
                octetsEnvoyes: p.octetsEnvoyes,
                octetsTotaux: p.octetsTotaux || item.fichier.size,
                pourcentage: p.pourcentage,
                debutMs,
              });
              setLotPhotos((prev) =>
                prev.map((x) =>
                  x.id === item.id ? { ...x, pourcentage: p.pourcentage } : x,
                ),
              );
            },
          },
        );
        nbSucces += 1;
        dernierDocument = doc;
        setLotPhotos((prev) =>
          prev.map((p) =>
            p.id === item.id ? { ...p, statut: "succes", pourcentage: 100 } : p,
          ),
        );
      } catch (erreur) {
        if (erreur instanceof DOMException && erreur.name === "AbortError") {
          annuleParUtilisateur = true;
          setLotPhotos((prev) =>
            prev.map((p) =>
              p.id === item.id || p.statut === "envoi" ? { ...p, statut: "annule" } : p,
            ),
          );
          break;
        }
        nbEchecs += 1;
        const msg =
          erreur instanceof ErreurApi ? erreur.message : t("erreurs.depotEchoue");
        setLotPhotos((prev) =>
          prev.map((p) => (p.id === item.id ? { ...p, statut: "echec", erreur: msg } : p)),
        );
        if (erreur instanceof ErreurApi && erreur.code === "quota_stockage_atteint") {
          setQuotaBloque(true);
          setErreurGlobale(t("erreurs.quotaStockageAtteint"));
          break;
        }
        if (erreur instanceof ErreurApi && erreur.code === "projet_clos_lecture_seule") {
          setErreurGlobale(t("erreurs.projetClosLectureSeule"));
          break;
        }
      }
    }

    controleurRef.current = null;
    setProgression(null);
    setEnCours(false);

    if (nbSucces > 0) {
      void clientRequetes.invalidateQueries({ queryKey: CLE_TOUTES_LISTES_DOCUMENTS_GED });
      void clientRequetes.invalidateQueries({ queryKey: CLE_TOUTES_STATISTIQUES_GED });
      if (dernierDocument) onSucces?.(dernierDocument);
    }

    if (annuleParUtilisateur) {
      toast.info(t("depot.envoiAnnule"));
      return;
    }

    if (nbEchecs === 0 && nbSucces > 0) {
      toast.success(t("depot.succesLotPhotos", { count: nbSucces }));
      reinitialiserEtFermer();
      return;
    }

    if (nbSucces > 0 || nbEchecs > 0) {
      toast.warning(t("depot.resumeLot", { succes: nbSucces, echecs: nbEchecs }));
    }
  }

  async function soumettreSimple() {
    setErreurGlobale(null);
    const schema = schemaDepotDocument({
      projetRequis: t("validation.projetRequis"),
      categorieRequise: t("validation.categorieRequise"),
      nomRequis: t("validation.nomRequis"),
      nomTropLong: t("validation.champTropLong", { max: LONGUEUR_MAX_NOM_DOCUMENT }),
      descriptionTropLongue: t("validation.champTropLong", {
        max: LONGUEUR_MAX_DESCRIPTION_DOCUMENT,
      }),
      commentaireTropLong: t("validation.champTropLong", {
        max: LONGUEUR_MAX_COMMENTAIRE_VERSION,
      }),
    });

    const analyse = schema.safeParse({
      projetId,
      categorie,
      nom,
      description,
      commentaire,
      estReference,
    });

    const nouvellesErreurs: Record<string, string> = {};
    if (!analyse.success) {
      for (const issue of analyse.error.issues) {
        const cle = String(issue.path[0] ?? "");
        if (cle && !nouvellesErreurs[cle]) nouvellesErreurs[cle] = issue.message;
      }
    }

    const fichier = fichiers[0];
    if (!fichier) {
      nouvellesErreurs.fichier = t("validation.fichierRequis");
    } else {
      const erreurFichier = validerFichierGed(
        fichier,
        categorie as CategorieDocumentGed | "",
      );
      if (erreurFichier) {
        nouvellesErreurs.fichier = t(`validation.fichier.${erreurFichier}`);
      }
    }

    if (Object.keys(nouvellesErreurs).length > 0 || !analyse.success || !fichier) {
      setErreursChamps(nouvellesErreurs);
      return;
    }

    setErreursChamps({});
    const controleur = new AbortController();
    controleurRef.current = controleur;
    const debutMs = Date.now();
    setEnCours(true);
    setProgression({
      octetsEnvoyes: 0,
      octetsTotaux: fichier.size,
      pourcentage: 0,
      debutMs,
    });

    try {
      const doc = await deposerDocumentGed(
        {
          projetId: analyse.data.projetId,
          categorie: analyse.data.categorie,
          nom: analyse.data.nom,
          description: analyse.data.description,
          commentaire: analyse.data.commentaire,
          estReference: analyse.data.estReference,
          fichier,
        },
        {
          signal: controleur.signal,
          onProgression: (p) =>
            setProgression({
              octetsEnvoyes: p.octetsEnvoyes,
              octetsTotaux: p.octetsTotaux || fichier.size,
              pourcentage: p.pourcentage,
              debutMs,
            }),
        },
      );
      void clientRequetes.invalidateQueries({ queryKey: CLE_TOUTES_LISTES_DOCUMENTS_GED });
      void clientRequetes.invalidateQueries({ queryKey: CLE_TOUTES_STATISTIQUES_GED });
      toast.success(t("depot.succes", { nom: doc.nom }));
      onSucces?.(doc);
      reinitialiserEtFermer();
    } catch (erreur) {
      if (erreur instanceof DOMException && erreur.name === "AbortError") {
        toast.info(t("depot.envoiAnnule"));
      } else if (erreur instanceof ErreurApi) {
        if (erreur.code === "quota_stockage_atteint") {
          setQuotaBloque(true);
          setErreurGlobale(t("erreurs.quotaStockageAtteint"));
        } else if (erreur.code === "projet_clos_lecture_seule") {
          setErreurGlobale(t("erreurs.projetClosLectureSeule"));
        } else {
          if (Object.keys(erreur.erreursParChamp).length > 0) {
            setErreursChamps(erreur.erreursParChamp);
          }
          setErreurGlobale(erreur.message);
        }
      } else {
        setErreurGlobale(t("erreurs.depotEchoue"));
      }
    } finally {
      controleurRef.current = null;
      setProgression(null);
      setEnCours(false);
    }
  }

  function soumettre(evenement: React.FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    if (quotaSature || projetFixeClos) return;
    if (modeLotPhotos) {
      void executerLotPhotos(false);
    } else {
      void soumettreSimple();
    }
  }

  const photosEnAttenteOuEchec = lotPhotos.filter((i) => i.statut !== "succes");
  const photosEnEchec = lotPhotos.filter(
    (i) => i.statut === "echec" || i.statut === "annule",
  );
  const modifie = Boolean(
    fichiers.length > 0 ||
      lotPhotos.length > 0 ||
      nom.trim() ||
      description.trim() ||
      commentaire.trim() ||
      categoriePhoto.trim() ||
      elementId ||
      estReference,
  );

  const titreTiroir = modeLotPhotos
    ? t("depot.titreLotPhotos")
    : modePv
      ? t("depot.titrePv")
      : t("depot.titre");

  const libelleValider = modeLotPhotos
    ? t("depot.soumettreLotPhotos", { count: Math.max(1, photosEnAttenteOuEchec.length) })
    : modePv
      ? t("depot.soumettrePv")
      : t("depot.soumettre");

  return (
    <TiroirFormulaire
      ouverte={ouverte}
      onFermer={reinitialiserEtFermer}
      modifie={modifie && !enCours}
      taille="lg"
      titre={titreTiroir}
      formId={idFormulaire}
      onSubmit={soumettre}
      enCours={enCours}
      desactiverValidation={
        quotaSature ||
        projetFixeClos ||
        projetsOuverts.length === 0 ||
        (modeLotPhotos && photosEnAttenteOuEchec.length === 0)
      }
      libelleAnnuler={t("actions.annuler")}
      libelleValider={libelleValider}
      piedSupplementaire={
        modeLotPhotos && photosEnEchec.length > 0 && !enCours ? (
          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={() => void executerLotPhotos(true)}
          >
            <RefreshCw aria-hidden="true" />
            {t("depot.relancerEchecs", { count: photosEnEchec.length })}
          </Button>
        ) : undefined
      }
    >
      {projetFixeClos ? (
        <Alert variant="avertissement" fermable={false}>
          <AlertDescription>{t("depot.projetClosAlerte")}</AlertDescription>
        </Alert>
      ) : projetsOuverts.length === 0 ? (
        <Alert variant="avertissement" fermable={false}>
          <AlertDescription>{t("depot.aucunProjetModifiable")}</AlertDescription>
        </Alert>
      ) : null}

      {quotaSature && (
        <Alert variant="erreur" fermable={false}>
          <AlertCircle aria-hidden="true" />
          <AlertTitle>{t("depot.quotaBloqueTitre")}</AlertTitle>
          <AlertDescription className="flex flex-col gap-2">
            <span>{t("depot.quotaBloqueDescription")}</span>
            <Link
              href="/abonnement?onglet=changer"
              className="w-fit font-semibold underline underline-offset-2"
            >
              {t("stockage.augmenterOffre")}
            </Link>
          </AlertDescription>
        </Alert>
      )}

      {erreurGlobale && (
        <Alert variant="erreur" fermable={false}>
          <AlertCircle aria-hidden="true" />
          <AlertDescription>{erreurGlobale}</AlertDescription>
        </Alert>
      )}

      {progression && (
        <BarreProgressionEnvoi
          octetsEnvoyes={progression.octetsEnvoyes}
          octetsTotaux={progression.octetsTotaux}
          pourcentage={progression.pourcentage}
          debutMs={progression.debutMs}
          libelleAnnuler={t("depot.annulerEnvoi")}
          onAnnuler={annulerEnvoiEnCours}
        />
      )}

      {!projetIdParDefaut && projetsOuverts.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ged-depot-projet">
            {t("depot.champProjet")}
            <span className="ml-0.5 text-erreur" aria-hidden="true">
              *
            </span>
          </Label>
          <Combobox
            id="ged-depot-projet"
            options={optionsProjets}
            valeur={projetId}
            onChange={(valeur) => {
              setProjetId(valeur);
              setElementId("");
              if (erreursChamps.projetId) {
                setErreursChamps((p) => ({ ...p, projetId: "" }));
              }
            }}
            placeholder={t("depot.placeholderProjet")}
            disabled={enCours}
            largeur="pleine"
            aria-invalid={Boolean(erreursChamps.projetId)}
          />
          {erreursChamps.projetId && (
            <p className="m-0 text-xs font-medium text-erreur">{erreursChamps.projetId}</p>
          )}
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="ged-depot-categorie">
          {t("depot.champCategorie")}
          <span className="ml-0.5 text-erreur" aria-hidden="true">
            *
          </span>
        </Label>
        <Combobox
          id="ged-depot-categorie"
          options={optionsCategories}
          valeur={categorie}
          onChange={(valeur) => {
            setCategorie(valeur as CategorieDocumentGed);
            setErreursChamps((p) => ({ ...p, categorie: "", fichier: "" }));
          }}
          placeholder={t("depot.placeholderCategorie")}
          disabled={enCours}
          largeur="moyenne"
          aria-invalid={Boolean(erreursChamps.categorie)}
        />
        {erreursChamps.categorie && (
          <p className="m-0 text-xs font-medium text-erreur">{erreursChamps.categorie}</p>
        )}
      </div>

      {modeLotPhotos ? (
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="ged-lot-categorie-photo">
                {t("depot.champCategoriePhoto")}
              </Label>
              <SelecteurCategoriePhoto
                id="ged-lot-categorie-photo"
                valeur={categoriePhoto}
                onChange={setCategoriePhoto}
                disabled={enCours}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="ged-lot-tache">{t("depot.champTache")}</Label>
              <SelecteurTacheProjet
                id="ged-lot-tache"
                projetId={projetId}
                valeur={elementId}
                onChange={setElementId}
                disabled={enCours}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ged-depot-photos-lot">
              {t("depot.champPhotosLot")}
              <span className="ml-0.5 text-erreur" aria-hidden="true">
                *
              </span>
            </Label>
            <label
              htmlFor="ged-depot-photos-lot"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (!enCours && e.dataTransfer.files?.length) {
                  ajouterPhotosAuLot(e.dataTransfer.files);
                }
              }}
              className="flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-cadre border border-dashed border-neutral-300 bg-neutral-50/70 px-4 py-4 text-center transition-colors hover:border-primary-400 hover:bg-primary-50/40"
            >
              <ImagePlus className="size-6 text-primary-600" aria-hidden="true" />
              <span className="text-sm font-medium text-neutral-800">
                {t("depot.zonePhotosLot")}
              </span>
              <span className="text-xs text-neutral-500">{t("depot.consignePhotosLot")}</span>
              <input
                id="ged-depot-photos-lot"
                type="file"
                accept={ACCEPT_PHOTOS}
                multiple
                disabled={enCours || lotPhotos.length >= MAX_PHOTOS_LOT_GED}
                onChange={(e) => {
                  if (e.target.files) ajouterPhotosAuLot(e.target.files);
                  e.target.value = "";
                }}
                className="sr-only"
              />
            </label>
            {erreursChamps.fichier && (
              <p className="m-0 text-xs font-medium text-erreur">{erreursChamps.fichier}</p>
            )}
          </div>

          {lotPhotos.length > 0 && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {lotPhotos.map((item) => (
                <div
                  key={item.id}
                  className="flex items-start gap-2.5 rounded-md border border-neutral-200 bg-white p-2.5"
                >
                  <img
                    src={item.apercuUrl}
                    alt={item.nom}
                    className="size-16 shrink-0 rounded border border-neutral-200 object-cover"
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <Input
                      value={item.nom}
                      onChange={(e) => {
                        const v = e.target.value;
                        setLotPhotos((prev) =>
                          prev.map((x) => (x.id === item.id ? { ...x, nom: v } : x)),
                        );
                      }}
                      placeholder={t("depot.placeholderTitrePhotoIndividuel")}
                      disabled={enCours || item.statut === "succes"}
                      className="h-8 text-xs"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                      <span className="text-neutral-500 tabular-nums">
                        {formaterTailleFichier(item.fichier.size)}
                      </span>
                      {item.statut === "attente" && (
                        <Badge variante="neutre">{t("depot.statutAttente")}</Badge>
                      )}
                      {item.statut === "envoi" && (
                        <Badge variante="information">
                          <LoaderCircle className="size-3 animate-spin" aria-hidden="true" />
                          {t("depot.statutEnCours", { pourcentage: item.pourcentage })}
                        </Badge>
                      )}
                      {item.statut === "succes" && (
                        <Badge variante="succes">
                          <CheckCircle2 className="size-3" aria-hidden="true" />
                          {t("depot.statutSucces")}
                        </Badge>
                      )}
                      {item.statut === "echec" && (
                        <Badge variante="erreur">{t("depot.statutEchec")}</Badge>
                      )}
                      {item.statut === "annule" && (
                        <Badge variante="avertissement">
                          <Ban className="size-3" aria-hidden="true" />
                          {t("depot.statutAnnule")}
                        </Badge>
                      )}
                    </div>
                    {item.erreur && (
                      <p className="m-0 text-xs text-erreur">{item.erreur}</p>
                    )}
                  </div>
                  {!enCours && item.statut !== "succes" && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => retirerPhotoLot(item.id)}
                      aria-label={t("depot.retirerPhoto")}
                    >
                      <Trash2 className="size-4 text-neutral-500" aria-hidden="true" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ged-depot-nom-lot">{t("depot.titreBaseOptionnel")}</Label>
            <Input
              id="ged-depot-nom-lot"
              value={nom}
              onChange={(e) => setNom(e.target.value)}
              placeholder={t("depot.placeholderTitreLot")}
              disabled={enCours}
              className={classesChamp({ largeur: "pleine" })}
            />
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ged-depot-fichier">
              {t("depot.champFichier")}
              <span className="ml-0.5 text-erreur" aria-hidden="true">
                *
              </span>
            </Label>
            <ZoneDepotFichiers
              id="ged-depot-fichier"
              fichiers={fichiers}
              onChange={surChangementFichiers}
              multiple={false}
              accept={acceptFichiersPourCategorie(categorie)}
              refuser={refuserFichier}
              consigne={
                categorie === "PLANS"
                  ? t("depot.consigneFichierPlans")
                  : categorie === "ETUDES_VISAS"
                    ? t("depot.consigneFichierEtudes")
                    : t("depot.consigneFichier")
              }
              disabled={enCours}
              aria-invalid={Boolean(erreursChamps.fichier)}
            />
            {erreursChamps.fichier && (
              <p className="m-0 text-xs font-medium text-erreur">{erreursChamps.fichier}</p>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ged-depot-nom">
              {t("depot.champNom")}
              <span className="ml-0.5 text-erreur" aria-hidden="true">
                *
              </span>
            </Label>
            <Input
              id="ged-depot-nom"
              required
              value={nom}
              onChange={(e) => {
                setNom(e.target.value);
                setNomSaisiManuellement(true);
                if (erreursChamps.nom) {
                  setErreursChamps((p) => ({ ...p, nom: "" }));
                }
              }}
              placeholder={modePv ? t("depot.placeholderNomPv") : t("depot.placeholderNom")}
              disabled={enCours}
              aria-invalid={Boolean(erreursChamps.nom)}
              className={classesChamp({ largeur: "pleine" })}
            />
            {erreursChamps.nom && (
              <p className="m-0 text-xs font-medium text-erreur">{erreursChamps.nom}</p>
            )}
          </div>
        </>
      )}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="ged-depot-description">{t("depot.champDescription")}</Label>
        <Textarea
          id="ged-depot-description"
          value={description}
          onChange={(e) => {
            setDescription(e.target.value);
            if (erreursChamps.description) {
              setErreursChamps((p) => ({ ...p, description: "" }));
            }
          }}
          placeholder={
            modePv ? t("depot.placeholderDescriptionPv") : t("depot.placeholderDescription")
          }
          disabled={enCours}
          aria-invalid={Boolean(erreursChamps.description)}
        />
        {erreursChamps.description && (
          <p className="m-0 text-xs font-medium text-erreur">{erreursChamps.description}</p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="ged-depot-commentaire">{t("depot.champCommentaire")}</Label>
        <Input
          id="ged-depot-commentaire"
          value={commentaire}
          onChange={(e) => {
            setCommentaire(e.target.value);
            if (erreursChamps.commentaire) {
              setErreursChamps((p) => ({ ...p, commentaire: "" }));
            }
          }}
          placeholder={
            modePv ? t("depot.placeholderCommentairePv") : t("depot.placeholderCommentaire")
          }
          disabled={enCours}
          aria-invalid={Boolean(erreursChamps.commentaire)}
          className={classesChamp({ largeur: "pleine" })}
        />
        {erreursChamps.commentaire && (
          <p className="m-0 text-xs font-medium text-erreur">{erreursChamps.commentaire}</p>
        )}
      </div>

      <label
        htmlFor="ged-depot-reference"
        className="flex cursor-pointer items-start gap-2.5 rounded-md border border-neutral-200 bg-neutral-50 px-3 py-2.5 select-none"
      >
        <Checkbox
          id="ged-depot-reference"
          checked={estReference}
          onCheckedChange={(coche) => setEstReference(coche === true)}
          disabled={enCours}
          className="mt-0.5"
        />
        <span className="flex flex-col gap-0.5">
          <span className="inline-flex items-center gap-1.5 text-sm font-medium text-neutral-900">
            <Star className="size-4 text-avertissement" aria-hidden="true" />
            {t("depot.champReference")}
          </span>
          <span className="text-xs text-neutral-500">{t("depot.aideReference")}</span>
        </span>
      </label>
    </TiroirFormulaire>
  );
}
