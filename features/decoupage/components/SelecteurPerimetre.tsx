"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import { EtatChargement, EtatErreur } from "@/components/ui";
import { afficherRechercheListe } from "@/components/ui/champ-variantes";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

import { lireArbre } from "../adaptateur";
import { cleArbre } from "../cles";
import { aplatirCases } from "../regles";

/**
 * Choisir des cases dans l'arbre d'un projet — le périmètre d'une affectation (§13bis), ou la
 * case où poser une équipe (`unique`).
 *
 * Une liste indentée plutôt qu'un arbre à déplier : on y cherche par intitulé, et la sélection se
 * lit d'un coup d'œil. Cocher une case couvre sa branche ; rien de coché : tout le projet.
 */
export function SelecteurPerimetre({
  projetId,
  valeur,
  onChange,
  unique = false,
  desactive = false,
  feuillesUniquement = false,
  exclureEtudes = false,
  occupationsParElementId,
}: {
  projetId: string;
  valeur: string[];
  onChange: (ids: string[]) => void;
  /** Une seule case (radio) plutôt qu'un ensemble. */
  unique?: boolean;
  desactive?: boolean;
  /** Restreint la sélection aux tâches finales actives (sans sous-tâches). */
  feuillesUniquement?: boolean;
  /** Exclut les tâches de nature étude technique. */
  exclureEtudes?: boolean;
  /** Cases déjà attribuées à un autre titulaire exclusif ({ elementId: nomTitulaire }). */
  occupationsParElementId?: Record<string, string>;
}) {
  const t = useTranslations("decoupage.perimetre");
  const [recherche, setRecherche] = useState("");
  const requete = useQuery({ queryKey: cleArbre(projetId), queryFn: ({ signal }) => lireArbre(projetId, signal) });

  const cases = useMemo(
    () =>
      aplatirCases(requete.data?.cases ?? []).filter((une) => {
        if (une.acces !== "COMPLET" || !une.estActif) return false;
        if (exclureEtudes && une.nature === "ETUDE") return false;
        return true;
      }),
    [requete.data, exclureEtudes],
  );
  const conflitsParId = useMemo(() => {
    const conflits = new Map<string, string>();
    if (!occupationsParElementId || Object.keys(occupationsParElementId).length === 0) {
      return conflits;
    }
    const parId = new Map(cases.map((c) => [c.id, c]));
    const idsOccupes = Object.keys(occupationsParElementId);
    const ancetres = (id: string): string[] => {
      const liste: string[] = [];
      let courant = parId.get(id)?.parentId ?? null;
      while (courant) {
        liste.push(courant);
        courant = parId.get(courant)?.parentId ?? null;
      }
      return liste;
    };
    for (const occId of idsOccupes) {
      const titulaire = occupationsParElementId[occId];
      conflits.set(occId, titulaire);
      for (const ancId of ancetres(occId)) {
        if (!conflits.has(ancId)) conflits.set(ancId, titulaire);
      }
    }
    for (const c of cases) {
      if (conflits.has(c.id)) continue;
      const ancOcc = ancetres(c.id).find((ancId) => occupeDirect(ancId, occupationsParElementId));
      if (ancOcc) {
        conflits.set(c.id, occupationsParElementId[ancOcc]);
      }
    }
    return conflits;
  }, [cases, occupationsParElementId]);
  const rechercheVisible = afficherRechercheListe(cases.length);
  const filtre = rechercheVisible ? recherche.trim().toLowerCase() : "";
  const visibles = filtre ? cases.filter((une) => une.libelle.toLowerCase().includes(filtre)) : cases;

  if (requete.isPending) return <EtatChargement />;
  if (requete.isError) return <EtatErreur onReessayer={() => void requete.refetch()} />;

  function basculer(id: string, coche: boolean) {
    if (unique) {
      onChange(coche ? [id] : []);
      return;
    }
    onChange(coche ? [...valeur, id] : valeur.filter((autre) => autre !== id));
  }

  return (
    <div className="flex flex-col gap-2">
      {rechercheVisible && (
        <Input
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
          placeholder={t("rechercher")}
          aria-label={t("rechercher")}
          disabled={desactive}
        />
      )}
      <p className="m-0 text-xs text-neutral-500">
        {valeur.length === 0
          ? unique
            ? t("aucuneCase")
            : t("toutLeProjet")
          : t("casesChoisies", { nombre: valeur.length })}
      </p>
      <ul className="m-0 flex max-h-72 list-none flex-col gap-0.5 overflow-y-auto rounded-md border border-solid border-neutral-200 p-1">
        {visibles.length === 0 && <li className="p-2 text-sm text-neutral-500">{t("aucunResultat")}</li>}
        {visibles.map((une) => {
          const profondeur = (une.numero ?? "").split(".").length - 1;
          const titulaireConflit = conflitsParId.get(une.id);
          const occupe = Boolean(titulaireConflit) && !valeur.includes(une.id);
          const nonSelectionnable =
            desactive || (feuillesUniquement && !une.estFeuille) || occupe;
          return (
            <li key={une.id}>
              <label
                className={cn(
                  "flex items-center gap-2 rounded px-2 py-1.5 text-sm",
                  nonSelectionnable
                    ? "cursor-not-allowed opacity-60"
                    : "cursor-pointer hover:bg-neutral-50",
                  valeur.includes(une.id) && "bg-primary-50",
                )}
                style={{ paddingLeft: filtre ? undefined : `calc(var(--spacing) * ${2 + profondeur * 4})` }}
              >
                <Checkbox
                  checked={valeur.includes(une.id)}
                  onCheckedChange={(coche) => {
                    if (nonSelectionnable) return;
                    basculer(une.id, coche === true);
                  }}
                  disabled={nonSelectionnable}
                />
                <span className="font-mono text-xs text-neutral-500">{une.numero}</span>
                <span className={une.estFeuille ? "text-neutral-700" : "font-medium text-neutral-900"}>
                  {une.libelle}
                </span>
                <span className="ml-auto flex shrink-0 items-center gap-2">
                  {titulaireConflit && (
                    <span className="text-xs text-avertissement">
                      {t("occupePar", { nom: titulaireConflit })}
                    </span>
                  )}
                  {une.niveau.libelle && (
                    <span className="text-xs text-neutral-400">{une.niveau.libelle}</span>
                  )}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function occupeDirect(id: string, occupations: Record<string, string>): boolean {
  return Object.prototype.hasOwnProperty.call(occupations, id);
}
