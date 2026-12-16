"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { ComponentProps } from "react";

import { ChampTelephone } from "@/components/metier/ChampTelephone";
import { TiroirFormulaire } from "@/components/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { LargeurChamp, TailleChamp } from "@/components/ui/champ-variantes";
import { Combobox, type OptionCombobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErreurApi } from "@/lib/api";

import { cleTiers, creerTiers, listerTiers } from "../adaptateur";
import { CLES_TIERS } from "../cles";
import { erreurTelephoneTiers, telephoneTiersValide } from "../regles";
import { ROLES_TIERS, type RoleTiers } from "../types";

interface Props extends Omit<ComponentProps<"button">, "value" | "onChange" | "children"> {
  /** Role filtre (ex. `CLIENT_MOA`, `FOURNISSEUR`). Omis : tous les tiers actifs. */
  role?: RoleTiers;
  /** Mode d'emission : raison sociale ("nom", defaut) ou identifiant UUID ("id"). */
  mode?: "nom" | "id";
  /** Valeur retenue selon le mode choisi (`raisonSociale` ou `id`). */
  valeur: string;
  onChange: (valeur: string) => void;
  /** Le pays propose pour le telephone d'un tiers ajoute. */
  paysDefaut: string;
  taille?: TailleChamp;
  largeur?: LargeurChamp;
}

/**
 * Selecteur de tiers actif, filtre par role si precise ou sur l'ensemble des
 * tiers actifs de l'entreprise. Un nom absent se cree sur place via une
 * fenetre modale, puis devient immediatement selectionnable.
 */
export function ComboboxTiers({
  role,
  mode = "nom",
  valeur,
  onChange,
  paysDefaut,
  ...props
}: Props) {
  const t = useTranslations("tiersAjoutRapide");
  const tRoles = useTranslations("tiers.roles");
  const cache = useQueryClient();
  const [aCreer, setACreer] = useState<string | null>(null);
  const [roleChoisi, setRoleChoisi] = useState<RoleTiers>(role ?? "SOUS_TRAITANT");
  const [telephone, setTelephone] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);

  const numeroValide = telephoneTiersValide(telephone, paysDefaut);
  const erreurTelephone = erreurTelephoneTiers(telephone, paysDefaut);

  const requete = useQuery({
    queryKey: cleTiers(role),
    queryFn: ({ signal }) => listerTiers(role, signal),
  });

  const options: OptionCombobox[] = (requete.data ?? []).map((tiers) => ({
    valeur: mode === "id" ? tiers.id : tiers.raisonSociale,
    libelle: tiers.raisonSociale,
  }));

  const roleCreation = role ?? roleChoisi;

  const creation = useMutation({
    mutationFn: () =>
      creerTiers({
        raisonSociale: aCreer ?? "",
        telephone,
        role: roleCreation,
      }),
    onSuccess: (tiers) => {
      void cache.invalidateQueries({ queryKey: CLES_TIERS.tous });
      onChange(mode === "id" ? tiers.id : tiers.raisonSociale);
      fermer();
    },
    onError: (cause) =>
      setErreur(cause instanceof ErreurApi ? cause.message : t("erreur")),
  });

  function fermer() {
    setACreer(null);
    setRoleChoisi(role ?? "SOUS_TRAITANT");
    setTelephone("");
    setErreur(null);
  }

  function choisir(choix: string) {
    if (options.some((option) => option.valeur === choix)) {
      onChange(choix);
    } else {
      setErreur(null);
      setRoleChoisi(role ?? "SOUS_TRAITANT");
      setACreer(choix);
    }
  }

  const titreModale = role && t.has(`titre.${role}`) ? t(`titre.${role}`) : t("titreDefaut");

  return (
    <>
      <Combobox
        options={options}
        valeur={valeur}
        onChange={choisir}
        placeholder={t("selectionner")}
        placeholderRecherche={t("rechercher")}
        aucunResultat={t("aucun")}
        libelleSaisieLibre={(saisie) => t("ajouter", { saisie })}
        {...props}
      />

      <TiroirFormulaire
        ouverte={aCreer !== null}
        onFermer={() => {
          if (!creation.isPending) fermer();
        }}
        modifie={Boolean(aCreer?.trim() || telephone)}
        taille="md"
        titre={titreModale}
        enCours={creation.isPending}
        desactiverValidation={!aCreer?.trim() || !numeroValide || creation.isPending}
        libelleAnnuler={t("annuler")}
        libelleValider={t("creer")}
        onValider={() => creation.mutate()}
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="tiers-raison-sociale">{t("raisonSociale")}</Label>
          <Input
            id="tiers-raison-sociale"
            value={aCreer ?? ""}
            maxLength={200}
            disabled={creation.isPending}
            onChange={(e) => setACreer(e.target.value)}
          />
        </div>
        {!role && (
          <div className="flex flex-col gap-1.5">
            <Label>{t("role")}</Label>
            <Combobox
              options={ROLES_TIERS.map((r) => ({ valeur: r, libelle: tRoles(r) }))}
              valeur={roleChoisi}
              onChange={(v) => setRoleChoisi(v as RoleTiers)}
              placeholder={t("role")}
              disabled={creation.isPending}
            />
          </div>
        )}
        <ChampTelephone
          libelle={t("telephone")}
          paysDefaut={paysDefaut}
          international
          required
          valeur={telephone}
          erreur={erreurTelephone}
          disabled={creation.isPending}
          onChange={setTelephone}
        />
        {erreur && (
          <Alert variant="erreur">
            <AlertCircle aria-hidden="true" />
            <AlertDescription>{erreur}</AlertDescription>
          </Alert>
        )}
      </TiroirFormulaire>
    </>
  );
}
