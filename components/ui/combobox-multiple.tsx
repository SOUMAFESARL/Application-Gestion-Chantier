"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { CheckIcon, ChevronsUpDownIcon } from "lucide-react"
import { useTranslations } from "next-intl"

import { Button } from "@/components/ui/button"
import {
  afficherRechercheListe,
  classesSelection,
  type LargeurChamp,
  type TailleChamp,
} from "@/components/ui/champ-variantes"
import { useMesureDebordement } from "@/components/ui/infobulle-debordement"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import type { OptionCombobox } from "@/components/ui/combobox"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"

interface Props
  extends Omit<React.ComponentProps<"button">, "value" | "onChange" | "children"> {
  options: OptionCombobox[]
  valeurs: string[]
  onChange: (valeurs: string[]) => void
  placeholder: string
  placeholderRecherche?: string
  aucunResultat?: string
  taille?: TailleChamp
  largeur?: LargeurChamp
}

/**
 * Le `Combobox` à sélection multiple : applique la même règle de recherche
 * que `Combobox` (`options.length > 7`).
 */
function ComboboxMultiple({
  options,
  valeurs,
  onChange,
  placeholder,
  placeholderRecherche,
  aucunResultat,
  taille = "md",
  largeur = "pleine",
  className,
  disabled,
  ...props
}: Props) {
  const tUi = useTranslations("uiGenerique")
  const [ouvert, setOuvert] = React.useState(false)
  const rechercheVisible = afficherRechercheListe(options.length)

  const affichage = options
    .filter((option) => valeurs.includes(option.valeur))
    .map((option) => option.libelle)
    .join(", ")

  function basculer(valeur: string) {
    onChange(
      valeurs.includes(valeur)
        ? valeurs.filter((existante) => existante !== valeur)
        : [...valeurs, valeur]
    )
  }

  const texteDeclencheur = affichage || placeholder
  const { refTexte, estTronque, infobulleOuverte, surChangementOuverture } =
    useMesureDebordement(texteDeclencheur, ouvert)

  return (
    <Tooltip open={infobulleOuverte} onOpenChange={surChangementOuverture}>
      <Popover open={ouvert} onOpenChange={setOuvert} modal>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              data-champ=""
              type="button"
              variant="outline"
              role="combobox"
              aria-expanded={ouvert}
              disabled={disabled}
              className={cn(
                classesSelection({ taille, largeur }),
                "justify-between overflow-hidden rounded-md border-input bg-card px-[var(--input-padding-x)] text-base font-normal shadow-none hover:bg-card",
                "aria-invalid:border-destructive",
                className
              )}
              {...props}
            >
              <span
                ref={refTexte}
                className={cn(
                  "min-w-0 flex-1 truncate text-left",
                  !affichage && "text-muted-foreground"
                )}
              >
                {texteDeclencheur}
              </span>
              <ChevronsUpDownIcon className="shrink-0 text-neutral-500" />
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        {estTronque && !ouvert && (
          <TooltipContent className="max-w-sm whitespace-normal break-words">
            {texteDeclencheur}
          </TooltipContent>
        )}

        <PopoverContent
          className="w-max min-w-(--radix-popover-trigger-width) max-w-[min(calc(100vw-2rem),24rem)] p-0"
          align="start"
        >
        <Command shouldFilter={rechercheVisible}>
          {rechercheVisible && (
            <CommandInput placeholder={placeholderRecherche ?? tUi("rechercherListe")} />
          )}
          <CommandList>
            <CommandEmpty>{aucunResultat ?? tUi("aucunResultatListe")}</CommandEmpty>
            <CommandGroup>
              {options.map((option) => (
                <CommandItem
                  key={option.valeur}
                  value={`${option.libelle} ${option.valeur}`}
                  onSelect={() => basculer(option.valeur)}
                >
                  {option.libelle}
                  <CheckIcon
                    className={cn(
                      "ml-auto",
                      valeurs.includes(option.valeur) ? "opacity-100" : "opacity-0"
                    )}
                  />
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
      </Popover>
    </Tooltip>
  )
}

export { ComboboxMultiple }
