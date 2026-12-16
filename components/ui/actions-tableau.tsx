"use client";

import { MoreHorizontal } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

import { Button } from "./button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip";

export type TonActionTableau = "neutre" | "primaire" | "succes" | "avertissement" | "erreur";

const CLASSES_TON_ACTION: Record<TonActionTableau, string> = {
  neutre: "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900",
  primaire: "text-primary-700 hover:bg-primary-50 hover:text-primary-800",
  succes: "text-succes hover:bg-succes/10 hover:text-succes",
  avertissement: "text-avertissement hover:bg-avertissement/10 hover:text-avertissement",
  erreur: "text-erreur hover:bg-erreur/10 hover:text-erreur",
};

export interface PropsBoutonActionTableau {
  icone: ReactNode;
  libelle: string;
  onClick?: () => void;
  href?: string;
  disabled?: boolean;
  enCours?: boolean;
  ton?: TonActionTableau;
  infobulleDesactivee?: string;
  className?: string;
  /** Déprécié : uniquement interne au groupe d'actions. */
  cle?: string;
}

/**
 * Bouton d'action unique dans les lignes de tableau : icône seule (jamais de
 * texte visible) avec info-bulle unifiée au survol/focus et zéro `title` natif.
 */
export function BoutonActionTableau({
  icone,
  libelle,
  onClick,
  href,
  disabled = false,
  enCours = false,
  ton = "neutre",
  infobulleDesactivee,
  className,
}: PropsBoutonActionTableau) {
  const texteInfobulle = disabled && infobulleDesactivee ? infobulleDesactivee : libelle;
  const classesBouton = cn(CLASSES_TON_ACTION[ton], className);

  const contenuBouton = href && !disabled ? (
    <Button
      variant="ghost"
      size="icon-sm"
      asChild
      className={classesBouton}
    >
      <Link href={href} aria-label={libelle}>
        {icone}
      </Link>
    </Button>
  ) : (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      disabled={disabled || enCours}
      enCours={enCours}
      aria-label={libelle}
      aria-disabled={disabled || undefined}
      onClick={onClick}
      className={classesBouton}
    >
      {icone}
    </Button>
  );

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {disabled ? (
          <span tabIndex={0} className="inline-flex">
            {contenuBouton}
          </span>
        ) : (
          contenuBouton
        )}
      </TooltipTrigger>
      <TooltipContent className="max-w-sm whitespace-normal break-words">
        {texteInfobulle}
      </TooltipContent>
    </Tooltip>
  );
}

export interface ActionMenuTableau extends PropsBoutonActionTableau {
  id: string;
}

/**
 * Affiche jusqu'à `maxDirect` actions en icônes directes côte à côte et
 * regroupe les actions excédentaires (> 4) dans un menu « Plus d'actions ».
 */
export function GroupeActionsTableau({
  actions,
  maxDirect = 4,
  className,
}: {
  actions: ActionMenuTableau[];
  maxDirect?: number;
  className?: string;
}) {
  const tUi = useTranslations("uiGenerique");

  if (actions.length === 0) return null;

  const afficherMenu = actions.length > maxDirect;
  const directes = afficherMenu ? actions.slice(0, maxDirect - 1) : actions;
  const dansMenu = afficherMenu ? actions.slice(maxDirect - 1) : [];

  return (
    <div className={cn("flex items-center justify-end gap-1", className)}>
      {directes.map(({ id, ...action }) => (
        <BoutonActionTableau key={id} {...action} />
      ))}
      {dansMenu.length > 0 && (
        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={tUi("plusActions")}
                  className={CLASSES_TON_ACTION.neutre}
                >
                  <MoreHorizontal aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent>{tUi("plusActions")}</TooltipContent>
          </Tooltip>
          <DropdownMenuContent align="end">
            {dansMenu.map((action) => (
              <DropdownMenuItem
                key={action.id}
                disabled={action.disabled || action.enCours}
                variant={action.ton === "erreur" ? "destructive" : "default"}
                onSelect={() => {
                  if (!action.disabled && !action.enCours) {
                    action.onClick?.();
                  }
                }}
                asChild={Boolean(action.href && !action.disabled)}
              >
                {action.href && !action.disabled ? (
                  <Link href={action.href} className="flex items-center gap-2 no-underline">
                    {action.icone}
                    <span>{action.libelle}</span>
                  </Link>
                ) : (
                  <span className="flex items-center gap-2">
                    {action.icone}
                    <span>{action.libelle}</span>
                  </span>
                )}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}
