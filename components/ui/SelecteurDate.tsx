"use client";

import { format, isValid, parseISO } from "date-fns";
import { CalendarIcon } from "lucide-react";
import { useState } from "react";
import type { ComponentProps } from "react";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  classesSelection,
  type LargeurChamp,
  type TailleChamp,
} from "@/components/ui/champ-variantes";
import { useMesureDebordement } from "@/components/ui/infobulle-debordement";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { LOCALE_CALENDRIER } from "@/i18n/langue";
import { cn } from "@/lib/utils";

/** Le format d'échange : ISO court, celui des `<input type="date">` et du serveur. */
const FORMAT_ISO = "yyyy-MM-dd";

/** Le format lu à l'écran : « 23 septembre 2026 », selon la locale. */
const FORMAT_AFFICHAGE = "PPP";

/**
 * L'étendue de la liste des années, de part et d'autre de l'année en cours.
 * `react-day-picker` exige des bornes pour construire la liste ; elles sont
 * assez larges pour ne jamais gêner une saisie. Les bornes **métier**
 * (`auPlusTot`, `auPlusTard`) ne restreignent pas la liste : elles grisent
 * seulement les jours interdits.
 */
const ETENDUE_ANNEES = 100;

function versDate(valeur: string | undefined): Date | undefined {
  if (!valeur) return undefined;
  const date = parseISO(valeur);
  return isValid(date) ? date : undefined;
}

interface Props extends Omit<ComponentProps<"button">, "value" | "onChange" | "onBlur" | "children"> {
  /** La date au format ISO court (`2026-09-23`). Chaîne vide : aucune date. */
  valeur: string;
  onChange: (valeur: string) => void;
  placeholder: string;
  /** Les jours antérieurs à cette date (ISO court) ne sont pas proposés. */
  auPlusTot?: string;
  /** Les jours postérieurs à cette date (ISO court) ne sont pas proposés. */
  auPlusTard?: string;
  /**
   * Classes du calendrier ouvert. Il s'ouvre dans un portail en `z-50` :
   * dans une `Modale` (`z-100`), passer `z-110` pour qu'il passe devant.
   */
  classeCalendrier?: string;
  /**
   * Appelé quand le champ est **quitté**, c'est-à-dire quand le calendrier se referme (date
   * choisie, Échap, clic à côté) ou que le bouton perd le focus calendrier fermé. Jamais à
   * l'ouverture : le focus passe alors au calendrier, et un `onBlur` immédiat ferait afficher
   * « date requise » avant même le premier choix — l'erreur décale le formulaire et déplace
   * le calendrier sous le clic.
   */
  onBlur?: () => void;
  taille?: TailleChamp;
  largeur?: LargeurChamp;
}

/**
 * Le sélecteur de date de shadcn : un bouton qui ouvre un `Calendar` dans un
 * `Popover`.
 *
 * Il remplace `<input type="date">`, dont le rendu appartient au navigateur :
 * format « mm/dd/yyyy » sur un Chrome anglais, calendrier système sur mobile,
 * et aucune prise pour la charte. **La valeur échangée reste la chaîne ISO**
 * du champ natif, pour que le schéma zod et le serveur n'aient rien à savoir
 * du changement de composant.
 *
 * Le mois et l'année se choisissent dans deux listes déroulantes en tête du
 * calendrier : une date de fin à trois ans ne se cherche pas à coups de flèche
 * mois par mois.
 */
export function SelecteurDate({
  valeur,
  onChange,
  placeholder,
  auPlusTot,
  auPlusTard,
  classeCalendrier,
  taille = "md",
  largeur = "pleine",
  className,
  disabled,
  onBlur,
  ...props
}: Props) {
  const [ouvert, setOuvert] = useState(false);

  /** Ouvrir ou fermer le calendrier ; le fermer, c'est quitter le champ. */
  function changerOuverture(suivant: boolean) {
    setOuvert(suivant);
    if (!suivant) onBlur?.();
  }
  const date = versDate(valeur);
  const debutBorne = versDate(auPlusTot);
  const finBorne = versDate(auPlusTard);
  const anneeCourante = new Date().getFullYear();
  const premierMois = new Date(anneeCourante - ETENDUE_ANNEES, 0);
  const dernierMois = new Date(anneeCourante + ETENDUE_ANNEES, 11);
  const joursInterdits = [
    ...(debutBorne ? [{ before: debutBorne }] : []),
    ...(finBorne ? [{ after: finBorne }] : []),
  ];

  const texteAffiche = date
    ? format(date, FORMAT_AFFICHAGE, { locale: LOCALE_CALENDRIER })
    : placeholder;
  const { refTexte, estTronque, infobulleOuverte, surChangementOuverture } =
    useMesureDebordement(texteAffiche, ouvert);

  return (
    <Tooltip open={infobulleOuverte} onOpenChange={surChangementOuverture}>
      <Popover open={ouvert} onOpenChange={changerOuverture}>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              data-champ=""
              type="button"
              variant="outline"
              disabled={disabled}
              onBlur={() => {
                if (!ouvert) onBlur?.();
              }}
              className={cn(
                classesSelection({ taille, largeur }),
                "justify-start gap-2 overflow-hidden rounded-md border-input bg-card px-[var(--input-padding-x)] text-base font-normal shadow-none hover:bg-card",
                "aria-invalid:border-destructive",
                !date && "text-muted-foreground",
                className,
              )}
              {...props}
            >
              <CalendarIcon className="shrink-0 text-neutral-500" />
              <span ref={refTexte} className="min-w-0 flex-1 truncate text-left">
                {texteAffiche}
              </span>
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        {estTronque && !ouvert && (
          <TooltipContent className="max-w-sm whitespace-normal break-words">
            {texteAffiche}
          </TooltipContent>
        )}

      <PopoverContent className={cn("w-auto p-0", classeCalendrier)} align="start">
        <Calendar
          mode="single"
          captionLayout="dropdown"
          startMonth={premierMois}
          endMonth={dernierMois}
          selected={date}
          defaultMonth={date ?? debutBorne ?? finBorne}
          disabled={joursInterdits}
          onSelect={(jour) => {
            onChange(jour ? format(jour, FORMAT_ISO) : "");
            changerOuverture(false);
          }}
        />
      </PopoverContent>
    </Popover>
    </Tooltip>
  );
}
