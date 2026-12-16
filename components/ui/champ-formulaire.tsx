"use client";

import { forwardRef, useId } from "react";
import type { InputHTMLAttributes, ReactNode } from "react";

import type { LargeurChamp, TailleChamp } from "@/components/ui/champ-variantes";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

interface ChampFormulaireProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "id"> {
  libelle: string;
  erreur?: string;
  aide?: string;
  iconeDroite?: ReactNode;
  actionDroite?: ReactNode;
  taille?: TailleChamp;
  largeur?: LargeurChamp;
}

/**
 * Champ de saisie unifié (Label + Input shadcn) avec aide contextuelle,
 * message d'erreur relié par `aria-describedby` et action éventuelle.
 */
export const ChampFormulaire = forwardRef<HTMLInputElement, ChampFormulaireProps>(
  function ChampFormulaire(
    {
      libelle,
      erreur,
      aide,
      iconeDroite,
      actionDroite,
      taille = "md",
      largeur = "pleine",
      required,
      className,
      ...reste
    },
    ref,
  ) {
    const identifiant = useId();
    const idAide = `${identifiant}-aide`;
    const enErreur = Boolean(erreur);

    return (
      <div className={cn("mb-4 flex min-w-0 flex-col gap-1.5", className)}>
        <Label htmlFor={identifiant} className="text-sm font-semibold text-neutral-800">
          {libelle}
          {required && (
            <span className="ml-0.5 text-erreur" aria-hidden="true">
              *
            </span>
          )}
        </Label>

        <div className="relative flex items-center">
          <Input
            ref={ref}
            id={identifiant}
            taille={taille}
            largeur={largeur}
            className={cn((iconeDroite || actionDroite) && "pr-12")}
            aria-invalid={enErreur || undefined}
            aria-describedby={erreur || aide ? idAide : undefined}
            aria-required={required || undefined}
            required={required}
            {...reste}
          />
          {iconeDroite && (
            <span
              className="pointer-events-none absolute right-3 flex items-center text-neutral-500"
              aria-hidden="true"
            >
              {iconeDroite}
            </span>
          )}
          {actionDroite && (
            <span
              className={cn(
                "absolute right-1 flex items-center",
                "[&_button]:flex [&_button]:size-10 [&_button]:cursor-pointer [&_button]:items-center [&_button]:justify-center",
                "[&_button]:rounded-md [&_button]:border-0 [&_button]:bg-transparent [&_button]:text-neutral-500",
                "[&_button:hover]:bg-neutral-100 [&_button:hover]:text-neutral-700",
              )}
            >
              {actionDroite}
            </span>
          )}
        </div>

        {(erreur || aide) && (
          <p
            id={idAide}
            className={cn(
              "text-xs",
              enErreur ? "font-medium text-erreur" : "text-neutral-600",
            )}
            role={enErreur ? "alert" : undefined}
          >
            {erreur ?? aide}
          </p>
        )}
      </div>
    );
  },
);
