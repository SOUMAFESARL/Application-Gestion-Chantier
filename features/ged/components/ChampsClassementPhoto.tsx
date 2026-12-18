"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { toast } from "sonner";

import { Combobox, type OptionCombobox } from "@/components/ui/combobox";
import { lireArbre } from "@/features/decoupage/adaptateur";
import { cleArbre } from "@/features/decoupage/cles";
import { aplatirCases } from "@/features/decoupage/regles";
import {
  ajouterAuReferentiel,
  cleReferentiel,
  REFERENTIEL_CATEGORIES_PHOTOS,
  useDroitsReferentiels,
  useReferentiel,
} from "@/features/projets/referentiels";
import { ErreurApi } from "@/lib/api";

const VALEUR_VIDE = "__AUCUN__";

interface SelecteurCategoriePhotoProps {
  id?: string;
  valeur: string;
  onChange: (valeur: string) => void;
  disabled?: boolean;
  modeFiltre?: boolean;
  categoriesAdditionnelles?: readonly string[];
  className?: string;
}

/**
 * Sélecteur de catégorie photo BTP branché sur le référentiel partagé de
 * l'entreprise (avec création directe sans fenêtre en saisie).
 */
export function SelecteurCategoriePhoto({
  id,
  valeur,
  onChange,
  disabled = false,
  modeFiltre = false,
  categoriesAdditionnelles = [],
  className,
}: SelecteurCategoriePhotoProps) {
  const t = useTranslations("ged");
  const tRef = useTranslations("projets.referentiels");
  const cache = useQueryClient();
  const { entrees } = useReferentiel(REFERENTIEL_CATEGORIES_PHOTOS);
  const { droits } = useDroitsReferentiels(REFERENTIEL_CATEGORIES_PHOTOS);

  const ajout = useMutation({
    mutationFn: (libelle: string) =>
      ajouterAuReferentiel(REFERENTIEL_CATEGORIES_PHOTOS, libelle),
    onSuccess: (entree) => {
      void cache.invalidateQueries({
        queryKey: cleReferentiel(REFERENTIEL_CATEGORIES_PHOTOS),
      });
      onChange(entree.libelle);
    },
    onError: (cause) =>
      toast.error(cause instanceof ErreurApi ? cause.message : tRef("erreurAjout")),
  });

  const options = useMemo<OptionCombobox[]>(() => {
    const vues = new Set<string>();
    const liste: OptionCombobox[] = [];

    if (modeFiltre || valeur) {
      liste.push({
        valeur: VALEUR_VIDE,
        libelle: modeFiltre
          ? t("galerie.toutesCategoriesPhotos")
          : t("depot.aucuneCategoriePhoto"),
      });
    }

    for (const entree of entrees) {
      const norm = entree.libelle.toLowerCase();
      if (!vues.has(norm)) {
        vues.add(norm);
        liste.push({
          valeur: entree.libelle,
          libelle: entree.libelle,
          groupe:
            entree.groupe ||
            (entree.origine === "ENTREPRISE" ? tRef("groupeEntreprise") : undefined),
        });
      }
    }

    for (const extra of categoriesAdditionnelles) {
      const propre = extra.trim();
      const norm = propre.toLowerCase();
      if (propre && !vues.has(norm)) {
        vues.add(norm);
        liste.push({ valeur: propre, libelle: propre });
      }
    }

    if (valeur && !vues.has(valeur.trim().toLowerCase())) {
      liste.push({ valeur, libelle: valeur });
    }

    return liste;
  }, [categoriesAdditionnelles, entrees, modeFiltre, t, tRef, valeur]);

  function choisir(choix: string) {
    if (choix === VALEUR_VIDE) {
      onChange("");
      return;
    }
    const existe = options.some((opt) => opt.valeur === choix);
    if (existe || modeFiltre) {
      onChange(choix);
      return;
    }
    if (droits.peutAjouter && choix.trim()) {
      ajout.mutate(choix.trim());
    }
  }

  return (
    <Combobox
      id={id}
      options={options}
      valeur={valeur || (modeFiltre ? VALEUR_VIDE : "")}
      onChange={choisir}
      placeholder={
        modeFiltre
          ? t("galerie.toutesCategoriesPhotos")
          : t("depot.placeholderCategoriePhoto")
      }
      placeholderRecherche={
        !modeFiltre && droits.peutAjouter ? tRef("rechercher") : tRef("rechercherSeul")
      }
      aucunResultat={tRef("aucun")}
      libelleSaisieLibre={
        modeFiltre || !droits.peutAjouter
          ? undefined
          : (recherche) => tRef("ajouter", { saisie: recherche })
      }
      disabled={disabled || ajout.isPending}
      largeur="pleine"
      className={className}
    />
  );
}

interface SelecteurTacheProjetProps {
  id?: string;
  projetId: string;
  valeur: string;
  onChange: (valeur: string) => void;
  disabled?: boolean;
  modeFiltre?: boolean;
  className?: string;
}

/**
 * Sélecteur de tâche du découpage projet pour lier une photo ou filtrer la galerie.
 */
export function SelecteurTacheProjet({
  id,
  projetId,
  valeur,
  onChange,
  disabled = false,
  modeFiltre = false,
  className,
}: SelecteurTacheProjetProps) {
  const t = useTranslations("ged");

  const requete = useQuery({
    queryKey: cleArbre(projetId),
    queryFn: ({ signal }) => lireArbre(projetId, signal),
    enabled: Boolean(projetId),
  });

  const options = useMemo<OptionCombobox[]>(() => {
    const base: OptionCombobox[] = [
      {
        valeur: VALEUR_VIDE,
        libelle: modeFiltre ? t("galerie.toutesTaches") : t("depot.aucuneTache"),
      },
    ];
    if (!requete.data?.cases) return base;
    const cases = aplatirCases(requete.data.cases).filter((c) => c.estActif);
    for (const element of cases) {
      const prefixe = [element.numero, element.code].filter(Boolean).join(" · ");
      base.push({
        valeur: element.id,
        libelle: prefixe ? `${prefixe} — ${element.libelle}` : element.libelle,
      });
    }
    return base;
  }, [modeFiltre, requete.data, t]);

  return (
    <Combobox
      id={id}
      options={options}
      valeur={valeur || VALEUR_VIDE}
      onChange={(v) => onChange(v === VALEUR_VIDE ? "" : v)}
      placeholder={modeFiltre ? t("galerie.toutesTaches") : t("depot.placeholderTache")}
      disabled={disabled || !projetId || requete.isPending}
      largeur="pleine"
      className={className}
    />
  );
}
