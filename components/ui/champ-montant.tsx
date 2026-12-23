"use client";

import * as React from "react";

import {
  formaterSaisieMontant,
  formaterSaisieMontantDecimales,
  parserSaisieMontant,
} from "@/lib/format";
import { cn } from "@/lib/utils";

import { Input, type InputProps } from "./input";

export interface ChampMontantProps
  extends Omit<InputProps, "type" | "value" | "onChange" | "defaultValue"> {
  /** Valeur numérique ou chaîne brute (ex. `1000000` ou `"1000000"`). */
  valeur: number | string | null | undefined;
  /** Appelé à chaque frappe avec la valeur numérique (ou `null` si vide) et la chaîne brute sans espaces. */
  onChange: (valeurNumerique: number | null, brut: string) => void;
  /** Autorise jusqu'à 2 décimales (séparées par `,` ou `.`). */
  autoriserDecimales?: boolean;
  /** Suffixe affiché dans le champ (ex. `"FCFA"`). */
  unite?: string;
}

/**
 * Champ de saisie de montant unifié avec séparateurs de milliers en temps réel
 * (`1 000 000` au lieu de `1000000`) à la lecture comme à l'écriture.
 */
export function ChampMontant({
  valeur,
  onChange,
  autoriserDecimales = false,
  unite,
  className,
  disabled,
  ...props
}: ChampMontantProps) {
  const valeurAffichage = React.useMemo(() => {
    if (valeur === null || valeur === undefined || valeur === "") return "";
    const texte = String(valeur);
    return autoriserDecimales
      ? formaterSaisieMontantDecimales(texte.replace(".", ","))
      : formaterSaisieMontant(texte);
  }, [valeur, autoriserDecimales]);

  function gererChangement(e: React.ChangeEvent<HTMLInputElement>) {
    const formatee = autoriserDecimales
      ? formaterSaisieMontantDecimales(e.target.value)
      : formaterSaisieMontant(e.target.value);
    const brut = formatee.replace(/\s|\u00A0|\u202F/g, "").replace(",", ".");
    onChange(parserSaisieMontant(formatee), brut);
  }

  return (
    <div className="relative flex w-full items-center">
      <Input
        type="text"
        inputMode={autoriserDecimales ? "decimal" : "numeric"}
        autoComplete="off"
        disabled={disabled}
        value={valeurAffichage}
        onChange={gererChangement}
        className={cn("tabular-nums", unite && "pr-14", className)}
        {...props}
      />
      {unite && (
        <span className="pointer-events-none absolute right-3 text-xs font-medium text-neutral-500">
          {unite}
        </span>
      )}
    </div>
  );
}
