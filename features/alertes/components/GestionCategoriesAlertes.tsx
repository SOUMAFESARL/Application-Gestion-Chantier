"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import {
  Badge,
  DialogueConfirmation,
  EtatChargement,
  EtatErreur,
  EtatVide,
  TiroirFormulaire,
} from "@/components/ui";
import { Button } from "@/components/ui/button";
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
  "avertissement",
  "erreur",
  "information",
  "primaire",
];
const ROLES_PROPOSES: readonly string[] = ["DG", "AD", "DO", "DF", "CP", "CT", "CC"];

const FORM_ID = "formulaire-categorie-alerte";

interface Props {
  /** `plateforme` : défauts Super Admin ; `entreprise` : règles société ou surcharge projet. */
  portee: "plateforme" | "entreprise";
  /** Renseigné uniquement pour une surcharge propre à un projet. */
  projetId?: string | null;
  /** Désactive création, modification et suppression (lecture seule). */
  lectureSeule?: boolean;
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
 * Tableau et tiroir réutilisables pour configurer les catégories et seuils
 * d'alertes sur les 3 niveaux (Super Admin, Entreprise, Projet).
 */
export function GestionCategoriesAlertes({
  portee,
  projetId = null,
  lectureSeule = false,
}: Props) {
  const t = useTranslations("alertes.categories");
  const clientRequetes = useQueryClient();
  const [filtreType, setFiltreType] = useState<TypeAlerteConfig>("RETARD");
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

  const categories = useMemo(
    () => (requete.data ?? []).filter((c) => c.typeAlerte === filtreType),
    [requete.data, filtreType],
  );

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

  function ouvrirCreation() {
    setEnEdition(null);
    setEtat(saisieInitiale(null, projetId, filtreType));
    setErreurForm(null);
    setTiroirOuvert(true);
  }

  function ouvrirEdition(cat: CategorieAlerte) {
    setEnEdition(cat);
    setEtat(saisieInitiale(cat, projetId, cat.typeAlerte));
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
    if (!Number.isFinite(seuilMin) || (seuilMax !== null && (!Number.isFinite(seuilMax) || seuilMax <= seuilMin))) {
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

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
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

        {!lectureSeule && (
          <Button type="button" onClick={ouvrirCreation}>
            <Plus className="size-4" aria-hidden="true" />
            {t("nouvelle")}
          </Button>
        )}
      </div>

      <p className="m-0 text-sm text-neutral-600">{t("aideTrous")}</p>

      {categories.length === 0 ? (
        <EtatVide
          titre={t("videTitre")}
          description={portee === "entreprise" && projetId ? t("videProjet") : t("videDescription")}
        />
      ) : (
        <div className="overflow-x-auto rounded-cadre border border-neutral-200 bg-neutral-0">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-neutral-200 bg-neutral-50 text-xs font-semibold text-neutral-600 uppercase">
                <th className="px-4 py-3">{t("colonnes.categorie")}</th>
                <th className="px-4 py-3">{t("colonnes.intervalle")}</th>
                <th className="px-4 py-3">{t("colonnes.destinataires")}</th>
                <th className="px-4 py-3">{t("colonnes.statut")}</th>
                {!lectureSeule && <th className="px-4 py-3 text-right">{t("colonnes.actions")}</th>}
              </tr>
            </thead>
            <tbody>
              {categories.map((cat) => {
                const intervalle =
                  cat.seuilMax === null
                    ? t("intervalleOuvert", { min: cat.seuilMin })
                    : t("intervalleFerme", { min: cat.seuilMin, max: cat.seuilMax });
                return (
                  <tr key={cat.id} className="border-b border-neutral-100 last:border-b-0">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Badge variante={cat.couleur}>{cat.libelle}</Badge>
                        <span className="text-xs text-neutral-500">{cat.code}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-medium tabular-nums text-neutral-900">
                      {intervalle}
                    </td>
                    <td className="px-4 py-3 text-neutral-700">
                      {cat.rolesDestinataires.length > 0
                        ? cat.rolesDestinataires.join(", ")
                        : t("destinatairesDefaut")}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variante={cat.estActif ? "succes" : "neutre"}>
                        {cat.estActif ? t("actif") : t("inactif")}
                      </Badge>
                    </td>
                    {!lectureSeule && (
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={t("modifierAria", { nom: cat.libelle })}
                            onClick={() => ouvrirEdition(cat)}
                          >
                            <Pencil className="size-4" aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={t("supprimerAria", { nom: cat.libelle })}
                            onClick={() => setASupprimer(cat)}
                          >
                            <Trash2 className="size-4 text-erreur" aria-hidden="true" />
                          </Button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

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
            <p role="alert" className="m-0 rounded-cadre border border-erreur/30 bg-erreur/5 px-3 py-2 text-sm text-erreur">
              {erreurForm}
            </p>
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
                    {t(`couleurs.${c}`)}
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
