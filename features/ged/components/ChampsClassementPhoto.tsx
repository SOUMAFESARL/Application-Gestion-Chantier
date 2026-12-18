"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useMemo } from "react";

import { Combobox, type OptionCombobox } from "@/components/ui/combobox";
import { lireArbre } from "@/features/decoupage/adaptateur";
import { cleArbre } from "@/features/decoupage/cles";
import { aplatirCases } from "@/features/decoupage/regles";

import { CLES_CATEGORIES_PHOTOS_SUGGEREES } from "../regles";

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
 * Sélecteur de catégorie photo BTP (saisie libre autorisée en formulaire, ou liste filtrante).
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

    for (const cle of CLES_CATEGORIES_PHOTOS_SUGGEREES) {
      const libelle = t(`categoriesPhotos.${cle}`);
      const norm = libelle.toLowerCase();
      if (!vues.has(norm)) {
        vues.add(norm);
        liste.push({ valeur: libelle, libelle });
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

    return liste;
  }, [categoriesAdditionnelles, modeFiltre, t, valeur]);

  return (
    <Combobox
      id={id}
      options={options}
      valeur={valeur || (modeFiltre ? VALEUR_VIDE : "")}
      onChange={(v) => onChange(v === VALEUR_VIDE ? "" : v)}
      placeholder={
        modeFiltre
          ? t("galerie.toutesCategoriesPhotos")
          : t("depot.placeholderCategoriePhoto")
      }
      libelleSaisieLibre={
        modeFiltre
          ? undefined
          : (recherche) => t("depot.saisieLibreCategorie", { valeur: recherche })
      }
      disabled={disabled}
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
