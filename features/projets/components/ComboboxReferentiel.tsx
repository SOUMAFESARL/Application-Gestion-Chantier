"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import type { ComponentProps } from "react";
import { toast } from "sonner";

import type { LargeurChamp, TailleChamp } from "@/components/ui/champ-variantes";
import { Combobox, type OptionCombobox } from "@/components/ui/combobox";
import { ErreurApi } from "@/lib/api";

import {
  ajouterAuReferentiel,
  cleReferentiel,
  useDroitsReferentiels,
  useReferentiel,
  type CategorieReferentielLibre,
} from "../referentiels";

const VALEUR_VIDE = "__AUCUN__";

interface Props extends Omit<ComponentProps<"button">, "value" | "onChange" | "children"> {
  categorie: CategorieReferentielLibre;
  /** Le type de projet s'enregistre par son code ; les catégories libres, par leur libellé. */
  valeurPar: "code" | "libelle";
  valeur: string;
  onChange: (valeur: string) => void;
  placeholder?: string;
  /** Libellé permettant de réinitialiser le champ à vide (pour les champs facultatifs). */
  optionVideLibelle?: string;
  longueurMax?: number;
  horsLigne?: boolean;
  taille?: TailleChamp;
  largeur?: LargeurChamp;
}

/**
 * Un choix dans un référentiel dynamique. Un libellé absent de la liste peut s'y
 * ajouter sur place — « Ajouter « … » » — sans fenêtre, et devient aussitôt proposé
 * à toute l'entreprise. Cet ajout n'est offert qu'à qui en a le droit, selon le serveur.
 */
export function ComboboxReferentiel({
  categorie,
  valeurPar,
  valeur,
  onChange,
  placeholder,
  optionVideLibelle,
  longueurMax,
  horsLigne = false,
  ...props
}: Props) {
  const t = useTranslations("projets.referentiels");
  const cache = useQueryClient();
  const { entrees } = useReferentiel(categorie);
  const { droits } = useDroitsReferentiels(categorie);

  const optionsListe: OptionCombobox[] = entrees.map((entree) => ({
    valeur: entree[valeurPar],
    libelle: entree.libelle,
    groupe:
      entree.groupe || (entree.origine === "ENTREPRISE" ? t("groupeEntreprise") : undefined),
  }));

  // Conserve l'affichage d'une ancienne saisie libre si elle ne figure pas au référentiel.
  const optionsAvecHistorique: OptionCombobox[] =
    valeur && !optionsListe.some((o) => o.valeur === valeur)
      ? [{ valeur, libelle: valeur }, ...optionsListe]
      : optionsListe;

  const options: OptionCombobox[] =
    optionVideLibelle && valeur
      ? [{ valeur: VALEUR_VIDE, libelle: optionVideLibelle }, ...optionsAvecHistorique]
      : optionsAvecHistorique;

  const ajout = useMutation({
    mutationFn: (libelle: string) => ajouterAuReferentiel(categorie, libelle),
    onSuccess: (entree) => {
      void cache.invalidateQueries({ queryKey: cleReferentiel(categorie) });
      onChange(entree[valeurPar]);
    },
    onError: (cause) =>
      toast.error(cause instanceof ErreurApi ? cause.message : t("erreurAjout")),
  });

  function choisir(choix: string) {
    if (choix === VALEUR_VIDE) {
      onChange("");
    } else if (optionsListe.some((option) => option.valeur === choix) || choix === valeur) {
      onChange(choix);
    } else if ((droits.peutAjouter || horsLigne) && choix.trim()) {
      const libellePropre = longueurMax ? choix.trim().slice(0, longueurMax) : choix.trim();
      if (horsLigne) {
        onChange(libellePropre);
      } else {
        ajout.mutate(libellePropre);
      }
    }
  }

  const saisieAutorisee = droits.peutAjouter || horsLigne;

  return (
    <Combobox
      options={options}
      valeur={valeur}
      onChange={choisir}
      placeholder={placeholder ?? t("selectionner")}
      placeholderRecherche={saisieAutorisee ? t("rechercher") : t("rechercherSeul")}
      aucunResultat={t("aucun")}
      libelleSaisieLibre={saisieAutorisee ? (saisie) => t("ajouter", { saisie }) : undefined}
      {...props}
      disabled={props.disabled || ajout.isPending}
    />
  );
}
