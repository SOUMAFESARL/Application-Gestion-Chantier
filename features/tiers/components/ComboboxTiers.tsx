"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { ComponentProps } from "react";

import { ChampTelephone } from "@/components/metier/ChampTelephone";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { LargeurChamp, TailleChamp } from "@/components/ui/champ-variantes";
import { Combobox, type OptionCombobox } from "@/components/ui/combobox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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

      <Dialog
        open={aCreer !== null}
        onOpenChange={(ouvert) => {
          if (!ouvert && !creation.isPending) fermer();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{titreModale}</DialogTitle>
          </DialogHeader>

          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="tiers-raison-sociale" className="text-sm font-medium text-neutral-800">
                {t("raisonSociale")}
              </label>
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
                <span className="text-sm font-medium text-neutral-800">{t("role")}</span>
                <Select
                  value={roleChoisi}
                  onValueChange={(v) => setRoleChoisi(v as RoleTiers)}
                  disabled={creation.isPending}
                >
                  <SelectTrigger size="champ" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ROLES_TIERS.map((r) => (
                      <SelectItem key={r} value={r}>
                        {tRoles(r)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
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
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={fermer}
              disabled={creation.isPending}
            >
              {t("annuler")}
            </Button>
            <Button
              type="button"
              disabled={!aCreer?.trim() || !numeroValide || creation.isPending}
              onClick={() => creation.mutate()}
            >
              {t("creer")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
