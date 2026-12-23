"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CircleCheck,
  CircleDashed,
  CircleX,
  Info,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import {
  Badge,
  DialogueConfirmation,
  EtatChargement,
  EtatErreur,
  GroupeActionsTableau,
  IconeStatutTableau,
  TexteTronque,
  TiroirFormulaire,
} from "@/components/ui";
import type { ActionMenuTableau } from "@/components/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { aideColonnes } from "@/components/ui/data-table";
import type { ExportTableau } from "@/components/ui/export-tableau";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  BORD_DROIT_TABLEAU,
  FiltreTableau,
  RechercheTableau,
  TableauListe,
} from "@/components/ui/tableau-liste";
import {
  creerCategorieAlerte,
  creerModeleCategorieAlerte,
  listerCategoriesAlertes,
  listerModelesCategoriesAlertes,
  modifierCategorieAlerte,
  modifierModeleCategorieAlerte,
  supprimerCategorieAlerte,
  supprimerModeleCategorieAlerte,
} from "@/features/alertes/adaptateur";
import type {
  CategorieAlerte,
  CouleurCategorieAlerte,
  SaisieCategorieAlerte,
  TypeAlerteConfig,
} from "@/features/alertes/types";
import { ErreurApi } from "@/lib/api";

const TYPES_ALERTE: readonly TypeAlerteConfig[] = ["RETARD", "JALON", "SANTE"];
const COULEURS_ALERTE: readonly CouleurCategorieAlerte[] = [
  "neutre",
  "information",
  "avertissement",
  "erreur",
];
const ROLES_PROPOSES: readonly string[] = ["DG", "AD", "DO", "DF", "CP", "CT", "CC"];

const FORM_ID = "formulaire-categorie-alerte";
const colonne = aideColonnes<CategorieAlerte>();

type FiltreStatut = "" | "ACTIF" | "INACTIF";

interface Props {
  /** `plateforme` : défauts Super Admin ; `entreprise` : règles société ou surcharge projet. */
  portee: "plateforme" | "entreprise";
  /** Renseigné uniquement pour une surcharge propre à un projet. */
  projetId?: string | null;
  /** Désactive création, modification et suppression (lecture seule). */
  lectureSeule?: boolean;
}

function normaliserRecherche(valeur: string): string {
  return valeur
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

function versCode(libelle: string): string {
  return libelle
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
}

function saisieInitiale(
  categorie: CategorieAlerte | null,
  projetId: string | null,
  typeParDefaut: TypeAlerteConfig,
): {
  typeAlerte: TypeAlerteConfig;
  code: string;
  libelle: string;
  couleur: CouleurCategorieAlerte;
  seuilMin: string;
  seuilMax: string;
  ordre: string;
  estActif: boolean;
  rolesDestinataires: string[];
  projetId: string | null;
} {
  if (!categorie) {
    return {
      typeAlerte: typeParDefaut,
      code: "",
      libelle: "",
      couleur: "avertissement",
      seuilMin: "0",
      seuilMax: "",
      ordre: "1",
      estActif: true,
      rolesDestinataires: ["CP", "CT"],
      projetId,
    };
  }
  return {
    typeAlerte: categorie.typeAlerte,
    code: categorie.code,
    libelle: categorie.libelle,
    couleur: categorie.couleur,
    seuilMin: String(categorie.seuilMin),
    seuilMax: categorie.seuilMax === null ? "" : String(categorie.seuilMax),
    ordre: String(categorie.ordre),
    estActif: categorie.estActif,
    rolesDestinataires: [...categorie.rolesDestinataires],
    projetId: categorie.projetId,
  };
}

/**
 * Tableau unifié (`TableauListe` + `IconeStatutTableau` + `GroupeActionsTableau`)
 * et tiroir (`TiroirFormulaire`) réutilisables pour configurer les catégories et
 * seuils d'alertes sur les 3 niveaux (Super Admin, Entreprise, Projet).
 */
export function GestionCategoriesAlertes({
  portee,
  projetId = null,
  lectureSeule = false,
}: Props) {
  const t = useTranslations("alertes.categories");
  const clientRequetes = useQueryClient();
  const [filtreType, setFiltreType] = useState<TypeAlerteConfig>("RETARD");
  const [recherche, setRecherche] = useState("");
  const [filtreStatut, setFiltreStatut] = useState<FiltreStatut>("");
  const [tiroirOuvert, setTiroirOuvert] = useState(false);
  const [enEdition, setEnEdition] = useState<CategorieAlerte | null>(null);
  const [aSupprimer, setASupprimer] = useState<CategorieAlerte | null>(null);
  const [etat, setEtat] = useState(() => saisieInitiale(null, projetId, "RETARD"));
  const [erreurForm, setErreurForm] = useState<string | null>(null);

  const cleQuery = useMemo(
    () =>
      portee === "plateforme"
        ? (["admin", "alertes", "categories-defaut"] as const)
        : (["alertes", "categories", projetId ?? "entreprise"] as const),
    [portee, projetId],
  );

  const requete = useQuery({
    queryKey: cleQuery,
    queryFn: ({ signal }) =>
      portee === "plateforme"
        ? listerModelesCategoriesAlertes(signal)
        : listerCategoriesAlertes(projetId, signal),
  });

  const categoriesDuType = useMemo(
    () => (requete.data ?? []).filter((c) => c.typeAlerte === filtreType),
    [requete.data, filtreType],
  );

  const categories = useMemo(() => {
    const terme = normaliserRecherche(recherche);
    return categoriesDuType.filter((cat) => {
      if (filtreStatut === "ACTIF" && !cat.estActif) return false;
      if (filtreStatut === "INACTIF" && cat.estActif) return false;
      if (!terme) return true;
      return [cat.libelle, cat.code, cat.rolesDestinataires.join(" ")].some((champ) =>
        normaliserRecherche(champ).includes(terme),
      );
    });
  }, [categoriesDuType, recherche, filtreStatut]);

  const mutationSauver = useMutation({
    mutationFn: (payload: { id: string | null; saisie: SaisieCategorieAlerte }) => {
      if (portee === "plateforme") {
        return payload.id
          ? modifierModeleCategorieAlerte(payload.id, payload.saisie)
          : creerModeleCategorieAlerte(payload.saisie);
      }
      return payload.id
        ? modifierCategorieAlerte(payload.id, payload.saisie)
        : creerCategorieAlerte(payload.saisie);
    },
    onSuccess: () => {
      toast.success(enEdition ? t("succesModification") : t("succesCreation"));
      setTiroirOuvert(false);
      setEnEdition(null);
      setErreurForm(null);
      void clientRequetes.invalidateQueries({ queryKey: cleQuery });
    },
    onError: (err: unknown) => {
      const message =
        err instanceof ErreurApi ? err.message : err instanceof Error ? err.message : t("erreur");
      setErreurForm(message);
    },
  });

  const mutationSupprimer = useMutation({
    mutationFn: (id: string) =>
      portee === "plateforme"
        ? supprimerModeleCategorieAlerte(id)
        : supprimerCategorieAlerte(id),
    onSuccess: () => {
      toast.success(t("succesSuppression"));
      setASupprimer(null);
      void clientRequetes.invalidateQueries({ queryKey: cleQuery });
    },
    onError: (err: unknown) => {
      const message =
        err instanceof ErreurApi ? err.message : err instanceof Error ? err.message : t("erreur");
      toast.error(message);
    },
  });

  const formaterIntervalle = useMemo(
    () => (cat: CategorieAlerte) =>
      cat.seuilMax === null
        ? t("intervalleOuvert", { min: cat.seuilMin })
        : t("intervalleFerme", { min: cat.seuilMin, max: cat.seuilMax }),
    [t],
  );

  const colonnes = useMemo(
    () =>
      colonne.columns([
        colonne.accessor("libelle", {
          id: "categorie",
          header: t("colonnes.categorie"),
          meta: { largeur: "principale" },
          cell: ({ row }) => (
            <div className="flex w-full min-w-0 items-center gap-2">
              <Badge variante={row.original.couleur} className="shrink-0">
                {row.original.libelle}
              </Badge>
              <TexteTronque
                texte={row.original.code}
                variante="colonne"
                className="text-xs text-neutral-500"
              />
            </div>
          ),
        }),
        colonne.display({
          id: "intervalle",
          header: t("colonnes.intervalle"),
          meta: { largeur: "courte", classe: "font-medium tabular-nums text-neutral-900" },
          cell: ({ row }) => (
            <TexteTronque texte={formaterIntervalle(row.original)} variante="colonne" />
          ),
        }),
        colonne.display({
          id: "destinataires",
          header: t("colonnes.destinataires"),
          meta: { largeur: "secondaire", classe: "text-neutral-700" },
          cell: ({ row }) => (
            <TexteTronque
              texte={
                row.original.rolesDestinataires.length > 0
                  ? row.original.rolesDestinataires.join(", ")
                  : t("destinatairesDefaut")
              }
              variante="colonne"
            />
          ),
        }),
        colonne.accessor("estActif", {
          id: "statut",
          header: t("colonnes.statut"),
          meta: { largeur: "icone", classe: "text-center" },
          cell: ({ getValue }) => {
            const actif = getValue();
            return (
              <IconeStatutTableau
                icone={actif ? CircleCheck : CircleDashed}
                ton={actif ? "succes" : "neutre"}
                libelle={actif ? t("actif") : t("inactif")}
              />
            );
          },
        }),
        colonne.display({
          id: "actions",
          header: () => <span className="sr-only">{t("colonnes.actions")}</span>,
          meta: { largeur: "actionsCompactes", classe: BORD_DROIT_TABLEAU },
          cell: ({ row }) => {
            if (lectureSeule) return null;
            const actionsLigne: ActionMenuTableau[] = [
              {
                id: "modifier",
                icone: <Pencil />,
                libelle: t("modifierAria", { nom: row.original.libelle }),
                onClick: () => {
                  setEnEdition(row.original);
                  setEtat(saisieInitiale(row.original, projetId, row.original.typeAlerte));
                  setErreurForm(null);
                  setTiroirOuvert(true);
                },
              },
              {
                id: "supprimer",
                icone: <Trash2 />,
                libelle: t("supprimerAria", { nom: row.original.libelle }),
                ton: "erreur",
                onClick: () => setASupprimer(row.original),
              },
            ];
            return <GroupeActionsTableau actions={actionsLigne} />;
          },
        }),
      ]),
    [t, formaterIntervalle, lectureSeule, projetId],
  );

  const exporter = useMemo<ExportTableau<CategorieAlerte>>(
    () => ({
      titre: t("exportTitre"),
      nomFichier: t("exportNomFichier"),
      colonnes: [
        { entete: t("champs.type"), valeur: (c) => t(`types.${c.typeAlerte}`) },
        { entete: t("colonnes.categorie"), valeur: (c) => c.libelle },
        { entete: t("champs.code"), valeur: (c) => c.code },
        { entete: t("colonnes.intervalle"), valeur: (c) => formaterIntervalle(c) },
        {
          entete: t("colonnes.destinataires"),
          valeur: (c) =>
            c.rolesDestinataires.length > 0
              ? c.rolesDestinataires.join(", ")
              : t("destinatairesDefaut"),
        },
        { entete: t("colonnes.statut"), valeur: (c) => (c.estActif ? t("actif") : t("inactif")) },
      ],
    }),
    [t, formaterIntervalle],
  );

  function ouvrirCreation() {
    setEnEdition(null);
    setEtat(saisieInitiale(null, projetId, filtreType));
    setErreurForm(null);
    setTiroirOuvert(true);
  }

  function basculerRole(code: string) {
    setEtat((prev) => ({
      ...prev,
      rolesDestinataires: prev.rolesDestinataires.includes(code)
        ? prev.rolesDestinataires.filter((r) => r !== code)
        : [...prev.rolesDestinataires, code],
    }));
  }

  function soumettre(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const libelle = etat.libelle.trim();
    const code = (etat.code.trim() || versCode(libelle)).toUpperCase();
    const seuilMin = Number(etat.seuilMin);
    const seuilMax = etat.seuilMax.trim() === "" ? null : Number(etat.seuilMax);
    const ordre = Number(etat.ordre || "0");

    if (!libelle || !code) {
      setErreurForm(t("erreurLibelleRequis"));
      return;
    }
    if (
      !Number.isFinite(seuilMin) ||
      (seuilMax !== null && (!Number.isFinite(seuilMax) || seuilMax <= seuilMin))
    ) {
      setErreurForm(t("erreurSeuilInvalide"));
      return;
    }
    setErreurForm(null);
    mutationSauver.mutate({
      id: enEdition?.id ?? null,
      saisie: {
        projetId,
        typeAlerte: etat.typeAlerte,
        code,
        libelle,
        couleur: etat.couleur,
        seuilMin,
        seuilMax,
        ordre: Number.isFinite(ordre) && ordre >= 0 ? Math.trunc(ordre) : 0,
        estActif: etat.estActif,
        rolesDestinataires: etat.rolesDestinataires,
      },
    });
  }

  if (requete.isPending) return <EtatChargement />;
  if (requete.isError) {
    return <EtatErreur message={t("erreurChargement")} onReessayer={() => void requete.refetch()} />;
  }

  const filtresActifs = recherche.trim() !== "" || filtreStatut !== "";

  return (
    <div className="flex flex-col gap-4">
      <div role="tablist" aria-label={t("typesAria")} className="flex flex-wrap gap-2">
        {TYPES_ALERTE.map((type) => {
          const actif = filtreType === type;
          return (
            <Button
              key={type}
              type="button"
              role="tab"
              aria-selected={actif}
              variant={actif ? "default" : "outline"}
              size="sm"
              onClick={() => setFiltreType(type)}
            >
              {t(`types.${type}`)}
            </Button>
          );
        })}
      </div>

      <Alert variant="information">
        <Info aria-hidden="true" />
        <AlertDescription>{t("aideTrous")}</AlertDescription>
      </Alert>

      <TableauListe
        colonnes={colonnes}
        donnees={categories}
        cleLigne={(cat) => cat.id}
        messageVide={
          filtresActifs
            ? t("aucunResultat")
            : portee === "entreprise" && projetId
              ? t("videProjet")
              : t("videDescription")
        }
        filtresActifs={filtresActifs}
        onReinitialiser={() => {
          setRecherche("");
          setFiltreStatut("");
        }}
        cleCriteres={`${filtreType}|${recherche}|${filtreStatut}`}
        exporter={exporter}
        outils={
          <>
            <RechercheTableau
              valeur={recherche}
              onChangement={setRecherche}
              libelle={t("rechercheLibelle")}
              placeholder={t("recherche")}
            />
            <FiltreTableau
              valeur={filtreStatut}
              onChangement={(valeur) => setFiltreStatut(valeur as FiltreStatut)}
              libelle={t("filtreStatut")}
              libelleTous={t("filtreStatutTous")}
              options={[
                { valeur: "ACTIF", libelle: t("actif") },
                { valeur: "INACTIF", libelle: t("inactif") },
              ]}
            />
          </>
        }
        actions={
          !lectureSeule && (
            <Button type="button" size="sm" onClick={ouvrirCreation}>
              <Plus className="size-4" aria-hidden="true" />
              {t("nouvelle")}
            </Button>
          )
        }
        renduCarteMobile={(cat) => (
          <article className="flex flex-col gap-2.5 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <Badge variante={cat.couleur}>{cat.libelle}</Badge>
                <span className="truncate text-xs text-neutral-500">{cat.code}</span>
              </div>
              <IconeStatutTableau
                icone={cat.estActif ? CircleCheck : CircleDashed}
                ton={cat.estActif ? "succes" : "neutre"}
                libelle={cat.estActif ? t("actif") : t("inactif")}
              />
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-neutral-100 pt-2 text-xs">
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="font-medium tabular-nums text-neutral-900">
                  {formaterIntervalle(cat)}
                </span>
                <span className="truncate text-neutral-600">
                  {cat.rolesDestinataires.length > 0
                    ? cat.rolesDestinataires.join(", ")
                    : t("destinatairesDefaut")}
                </span>
              </div>
              {!lectureSeule && (
                <GroupeActionsTableau
                  actions={[
                    {
                      id: "modifier",
                      icone: <Pencil />,
                      libelle: t("modifierAria", { nom: cat.libelle }),
                      onClick: () => {
                        setEnEdition(cat);
                        setEtat(saisieInitiale(cat, projetId, cat.typeAlerte));
                        setErreurForm(null);
                        setTiroirOuvert(true);
                      },
                    },
                    {
                      id: "supprimer",
                      icone: <Trash2 />,
                      libelle: t("supprimerAria", { nom: cat.libelle }),
                      ton: "erreur",
                      onClick: () => setASupprimer(cat),
                    },
                  ]}
                />
              )}
            </div>
          </article>
        )}
      />

      <TiroirFormulaire
        ouverte={tiroirOuvert}
        onFermer={() => setTiroirOuvert(false)}
        taille="md"
        titre={enEdition ? t("titreModification") : t("titreCreation")}
        description={t("descriptionTiroir")}
        formId={FORM_ID}
        libelleValider={t("enregistrer")}
        enCours={mutationSauver.isPending}
      >
        <form id={FORM_ID} onSubmit={soumettre} className="flex flex-col gap-4">
          {erreurForm && (
            <Alert variant="erreur">
              <CircleX aria-hidden="true" />
              <AlertDescription>{erreurForm}</AlertDescription>
            </Alert>
          )}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="cat-type">{t("champs.type")}</Label>
            <Select
              value={etat.typeAlerte}
              onValueChange={(v) => setEtat((p) => ({ ...p, typeAlerte: v as TypeAlerteConfig }))}
              disabled={Boolean(enEdition)}
            >
              <SelectTrigger id="cat-type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TYPES_ALERTE.map((type) => (
                  <SelectItem key={type} value={type}>
                    {t(`types.${type}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="cat-libelle">{`${t("champs.libelle")} *`}</Label>
              <Input
                id="cat-libelle"
                value={etat.libelle}
                onChange={(e) => {
                  const libelle = e.target.value;
                  setEtat((p) => ({
                    ...p,
                    libelle,
                    code: enEdition ? p.code : versCode(libelle),
                  }));
                }}
                required
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="cat-code">{`${t("champs.code")} *`}</Label>
              <Input
                id="cat-code"
                value={etat.code}
                onChange={(e) => setEtat((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
                required
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="cat-min">{`${t("champs.seuilMin")} *`}</Label>
              <Input
                id="cat-min"
                type="number"
                step="0.01"
                value={etat.seuilMin}
                onChange={(e) => setEtat((p) => ({ ...p, seuilMin: e.target.value }))}
                required
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="cat-max">{t("champs.seuilMax")}</Label>
              <Input
                id="cat-max"
                type="number"
                step="0.01"
                value={etat.seuilMax}
                placeholder={t("sansLimite")}
                onChange={(e) => setEtat((p) => ({ ...p, seuilMax: e.target.value }))}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="cat-ordre">{t("champs.ordre")}</Label>
              <Input
                id="cat-ordre"
                type="number"
                min="0"
                step="1"
                value={etat.ordre}
                onChange={(e) => setEtat((p) => ({ ...p, ordre: e.target.value }))}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="cat-couleur">{t("champs.couleur")}</Label>
            <Select
              value={etat.couleur}
              onValueChange={(v) =>
                setEtat((p) => ({ ...p, couleur: v as CouleurCategorieAlerte }))
              }
            >
              <SelectTrigger id="cat-couleur">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {COULEURS_ALERTE.map((c) => (
                  <SelectItem key={c} value={c}>
                    <Badge variante={c}>{t(`couleurs.${c}`)}</Badge>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-2">
            <Label>{t("champs.destinataires")}</Label>
            <div className="flex flex-wrap gap-2">
              {ROLES_PROPOSES.map((code) => {
                const selectionne = etat.rolesDestinataires.includes(code);
                return (
                  <Button
                    key={code}
                    type="button"
                    size="sm"
                    variant={selectionne ? "default" : "outline"}
                    onClick={() => basculerRole(code)}
                  >
                    {code}
                  </Button>
                );
              })}
            </div>
            <p className="m-0 text-xs text-neutral-500">{t("aideDestinataires")}</p>
          </div>

          <div className="flex items-center justify-between rounded-cadre border border-neutral-200 px-3 py-2.5">
            <Label htmlFor="cat-actif" className="cursor-pointer">
              {t("champs.estActif")}
            </Label>
            <Switch
              id="cat-actif"
              checked={etat.estActif}
              onCheckedChange={(checked) => setEtat((p) => ({ ...p, estActif: checked }))}
            />
          </div>
        </form>
      </TiroirFormulaire>

      <DialogueConfirmation
        ouvert={Boolean(aSupprimer)}
        onFermer={() => setASupprimer(null)}
        titre={t("titreSuppression")}
        description={t("confirmationSuppression", { nom: aSupprimer?.libelle ?? "" })}
        libelleConfirmer={t("supprimer")}
        libelleAnnuler={t("annuler")}
        variante="destructive"
        enCours={mutationSupprimer.isPending}
        onConfirmer={() => {
          if (aSupprimer) mutationSupprimer.mutate(aSupprimer.id);
        }}
      />
    </div>
  );
}
