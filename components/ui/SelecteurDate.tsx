"use client";

import { CalendarIcon, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useRef, useState } from "react";
import type { ComponentProps } from "react";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { LargeurChamp, TailleChamp } from "@/components/ui/champ-variantes";
import { cn } from "@/lib/utils";

/** « YYYY-MM-DD » → Date locale à midi (évite tout glissement UTC/DST). */
function versDateLocale(iso: string): Date | undefined {
  const propre = iso.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(propre)) return undefined;
  const [annee, mois, jour] = propre.split("-").map(Number);
  const d = new Date(annee, mois - 1, jour, 12, 0, 0, 0);
  if (
    d.getFullYear() !== annee ||
    d.getMonth() !== mois - 1 ||
    d.getDate() !== jour
  ) {
    return undefined;
  }
  return d;
}

/** Date → « YYYY-MM-DD ». */
function versIso(date: Date): string {
  const annee = date.getFullYear();
  const mois = String(date.getMonth() + 1).padStart(2, "0");
  const jour = String(date.getDate()).padStart(2, "0");
  return `${annee}-${mois}-${jour}`;
}

/** Date ou ISO → « JJ/MM/AAAA ». */
function isoVersAffichage(iso: string): string {
  const d = versDateLocale(iso);
  if (!d) return "";
  const jour = String(d.getDate()).padStart(2, "0");
  const mois = String(d.getMonth() + 1).padStart(2, "0");
  const annee = d.getFullYear();
  return `${jour}/${mois}/${annee}`;
}

/** Formate progressivement une saisie clavier en « JJ/MM/AAAA ». */
function formaterSaisieDate(brut: string): string {
  if (/^\d\/$/.test(brut)) {
    return `0${brut}`;
  }
  if (/^\d{2}\/\d\/$/.test(brut)) {
    return `${brut.slice(0, 3)}0${brut.slice(3)}`;
  }
  const chiffres = brut.replace(/\D/g, "").slice(0, 8);
  if (chiffres.length <= 2) return chiffres;
  if (chiffres.length <= 4) return `${chiffres.slice(0, 2)}/${chiffres.slice(2)}`;
  return `${chiffres.slice(0, 2)}/${chiffres.slice(2, 4)}/${chiffres.slice(4)}`;
}

/** Parse strict « JJ/MM/AAAA » → « YYYY-MM-DD » ou null. */
function parserAffichageVersIso(texte: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texte.trim());
  if (!match) return null;
  const jour = Number(match[1]);
  const mois = Number(match[2]);
  const annee = Number(match[3]);
  if (mois < 1 || mois > 12 || jour < 1 || jour > 31 || annee < 1900 || annee > 2150) {
    return null;
  }
  const iso = `${String(annee).padStart(4, "0")}-${String(mois).padStart(2, "0")}-${String(jour).padStart(2, "0")}`;
  return versDateLocale(iso) ? iso : null;
}

interface Props
  extends Omit<
    ComponentProps<"input">,
    "value" | "onChange" | "type" | "size" | "children" | "onBlur"
  > {
  /** Chaîne ISO « YYYY-MM-DD » ou vide. */
  valeur: string;
  onChange: (valeur: string) => void;
  placeholder?: string;
  /** Plancher inclusif (« YYYY-MM-DD »). */
  auPlusTot?: string;
  /** Plafond inclusif (« YYYY-MM-DD »). */
  auPlusTard?: string;
  /** Classes ajoutées au panneau du calendrier (ex. superposition). */
  classeCalendrier?: string;
  /** @deprecated Conservé par compatibilité : toutes les dates partagent le gabarit unifié. */
  taille?: TailleChamp;
  /** @deprecated Conservé par compatibilité : toutes les dates ont la même largeur compacte. */
  largeur?: LargeurChamp;
  /** Affiche le bouton « × » intégré pour vider la date quand une valeur est présente. */
  effacable?: boolean;
  onBlur?: () => void;
}

/**
 * Champ de date hybride unifié sur toute l'application :
 * - saisie directe au clavier au format `JJ/MM/AAAA` ;
 * - calendrier déroulant accessible via l'icône ;
 * - effacement en un clic via `×` intégré (sauf champs non effaçables) ;
 * - encombrement compact et hauteur strictement uniformes partout.
 */
export function SelecteurDate({
  valeur,
  onChange,
  placeholder,
  auPlusTot,
  auPlusTard,
  classeCalendrier,
  effacable = true,
  className,
  disabled,
  onBlur,
  ...props
}: Props) {
  const t = useTranslations("uiGenerique.champDate");
  const [ouvert, setOuvert] = useState(false);
  const [enEdition, setEnEdition] = useState(false);
  const [brouillon, setBrouillon] = useState("");
  const [erreurLocale, setErreurLocale] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectionnee = useMemo(() => versDateLocale(valeur), [valeur]);
  const plancher = useMemo(() => (auPlusTot ? versDateLocale(auPlusTot) : undefined), [auPlusTot]);
  const plafond = useMemo(() => (auPlusTard ? versDateLocale(auPlusTard) : undefined), [auPlusTard]);

  const valeurFormatee = useMemo(() => isoVersAffichage(valeur), [valeur]);
  const texteAffiche = enEdition ? brouillon : valeurFormatee;

  const { moisDebut, moisFin } = useMemo(() => {
    const anneeCourante = new Date().getFullYear();
    const anneeValeur = selectionnee ? selectionnee.getFullYear() : anneeCourante;
    const anneeMin = Math.min(
      anneeCourante - 10,
      anneeValeur - 2,
      plancher ? plancher.getFullYear() : anneeCourante - 10,
    );
    const anneeMax = Math.max(
      anneeCourante + 15,
      anneeValeur + 2,
      plafond ? plafond.getFullYear() : anneeCourante + 15,
    );
    return {
      moisDebut: new Date(anneeMin, 0, 1),
      moisFin: new Date(anneeMax, 11, 31),
    };
  }, [plafond, plancher, selectionnee]);

  const dateEstAutorisee = (date: Date): boolean => {
    const iso = versIso(date);
    if (auPlusTot && iso < auPlusTot) return false;
    if (auPlusTard && iso > auPlusTard) return false;
    return true;
  };

  const aujourdhuiAutorise = useMemo(() => {
    const maintenant = new Date();
    const auj = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate(), 12);
    const iso = versIso(auj);
    if (auPlusTot && iso < auPlusTot) return false;
    if (auPlusTard && iso > auPlusTard) return false;
    return true;
  }, [auPlusTard, auPlusTot]);

  function surFocus() {
    setEnEdition(true);
    setBrouillon(valeurFormatee);
    setErreurLocale(null);
  }

  function surChangementSaisie(brut: string) {
    const masque = formaterSaisieDate(brut);
    setBrouillon(masque);
    setErreurLocale(null);

    if (masque.trim() === "") {
      if (effacable && valeur !== "") {
        onChange("");
      }
      return;
    }

    if (masque.length === 10) {
      const iso = parserAffichageVersIso(masque);
      if (!iso) {
        setErreurLocale(t("formatInvalide"));
        return;
      }
      if ((auPlusTot && iso < auPlusTot) || (auPlusTard && iso > auPlusTard)) {
        setErreurLocale(t("horsLimites"));
        return;
      }
      setErreurLocale(null);
      if (iso !== valeur) {
        onChange(iso);
      }
    }
  }

  function validerSurSortie() {
    setEnEdition(false);
    const propre = brouillon.trim();

    if (propre === "") {
      setErreurLocale(null);
      if (effacable) {
        if (valeur !== "") onChange("");
      } else {
        setBrouillon(valeurFormatee);
      }
      onBlur?.();
      return;
    }

    const iso = parserAffichageVersIso(propre);
    if (!iso || (auPlusTot && iso < auPlusTot) || (auPlusTard && iso > auPlusTard)) {
      // Rétablit la dernière date valide pour ne jamais conserver une valeur corrompue.
      setBrouillon(valeurFormatee);
      setErreurLocale(null);
      onBlur?.();
      return;
    }

    setErreurLocale(null);
    if (iso !== valeur) {
      onChange(iso);
    }
    onBlur?.();
  }

  function effacer() {
    if (disabled || !effacable) return;
    setErreurLocale(null);
    setBrouillon("");
    if (valeur !== "") {
      onChange("");
    }
    setOuvert(false);
    onBlur?.();
    inputRef.current?.focus();
  }

  function choisirDateCalendrier(date: Date | undefined) {
    if (!date) return;
    const iso = versIso(date);
    setErreurLocale(null);
    setEnEdition(false);
    setBrouillon(isoVersAffichage(iso));
    onChange(iso);
    setOuvert(false);
    onBlur?.();
  }

  function choisirAujourdhui() {
    if (!aujourdhuiAutorise) return;
    const maintenant = new Date();
    choisirDateCalendrier(
      new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate(), 12),
    );
  }

  void placeholder;
  const erreurAffichee = Boolean(erreurLocale) || Boolean(props["aria-invalid"]);

  return (
    <Popover
      open={ouvert}
      onOpenChange={(prochain) => {
        if (disabled) return;
        setOuvert(prochain);
        if (!prochain && !enEdition) onBlur?.();
      }}
    >
      <Tooltip open={Boolean(erreurLocale)}>
        <TooltipTrigger asChild>
          <div
            data-slot="selecteur-date"
            aria-disabled={disabled || undefined}
            className={cn(
              "relative flex h-[var(--input-height-md)] w-full max-w-full items-center rounded-md border border-input bg-card shadow-xs transition-[color,box-shadow] sm:w-[196px]",
              "pointer-coarse:min-h-11",
              "focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50",
              erreurAffichee &&
                "border-erreur focus-within:border-erreur focus-within:ring-erreur/25",
              disabled && "pointer-events-none bg-neutral-50 opacity-50",
              className,
            )}
          >
            <input
              ref={inputRef}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              maxLength={10}
              disabled={disabled}
              value={texteAffiche}
              onFocus={surFocus}
              onChange={(e) => surChangementSaisie(e.target.value)}
              onBlur={validerSurSortie}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown" && !disabled) {
                  e.preventDefault();
                  setOuvert(true);
                } else if (e.key === "Escape" && enEdition) {
                  setEnEdition(false);
                  setBrouillon(valeurFormatee);
                  setErreurLocale(null);
                }
              }}
              placeholder={t("placeholderFormat")}
              aria-invalid={erreurAffichee || undefined}
              className="h-full min-w-0 flex-1 border-0 bg-transparent pr-1 pl-3 text-sm tabular-nums text-neutral-900 placeholder:text-neutral-400 focus:outline-none disabled:cursor-not-allowed"
              {...props}
            />

            <div className="flex shrink-0 items-center gap-0.5 pr-1.5">
              {effacable && Boolean(texteAffiche) && !disabled && (
                <button
                  type="button"
                  onClick={effacer}
                  aria-label={t("effacer")}
                  title={t("effacer")}
                  className="flex size-6 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              )}

              <PopoverTrigger asChild>
                <button
                  type="button"
                  disabled={disabled}
                  aria-label={t("ouvrirCalendrier")}
                  title={t("ouvrirCalendrier")}
                  className="flex size-7 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none"
                >
                  <CalendarIcon className="size-4" aria-hidden="true" />
                </button>
              </PopoverTrigger>
            </div>
          </div>
        </TooltipTrigger>
        {erreurLocale && (
          <TooltipContent side="bottom" className="bg-erreur text-white">
            {erreurLocale}
          </TooltipContent>
        )}
      </Tooltip>

      <PopoverContent className={cn("w-auto p-0", classeCalendrier)} align="start">
        <Calendar
          mode="single"
          selected={selectionnee}
          onSelect={choisirDateCalendrier}
          captionLayout="dropdown"
          defaultMonth={selectionnee ?? plancher ?? plafond}
          startMonth={moisDebut}
          endMonth={moisFin}
          disabled={(date) => !dateEstAutorisee(date)}
        />
        <div className="flex items-center justify-between border-t border-neutral-200 px-3 py-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={!aujourdhuiAutorise || disabled}
            onClick={choisirAujourdhui}
          >
            {t("aujourdHui")}
          </Button>
          {effacable && Boolean(valeur) && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled}
              onClick={effacer}
              className="text-neutral-500 hover:text-neutral-800"
            >
              {t("effacer")}
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
