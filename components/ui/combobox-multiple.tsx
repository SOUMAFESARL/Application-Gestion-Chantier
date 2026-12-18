"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { ChevronsUpDownIcon } from "lucide-react"
import { useTranslations } from "next-intl"

import { Button } from "@/components/ui/button"
import {
  afficherRechercheListe,
  classesSelection,
  type LargeurChamp,
  type TailleChamp,
} from "@/components/ui/champ-variantes"
import { Checkbox } from "@/components/ui/checkbox"
import type { OptionCombobox } from "@/components/ui/combobox"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import { useMesureDebordement } from "@/components/ui/infobulle-debordement"
import { filtrerOptionListe } from "@/components/ui/liste-filtrage"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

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
  classeMenu?: string
}

/**
 * Le `Combobox` à sélection multiple avec cases à cocher : applique la même règle
 * de recherche que `Combobox` (`options.length > 7`) et les mêmes troncatures/infobulles.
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
  classeMenu,
  className,
  disabled,
  onBlur,
  ...props
}: Props) {
  const tUi = useTranslations("uiGenerique")
  const [ouvert, setOuvert] = React.useState(false)
  const [recherche, setRecherche] = React.useState("")
  const rechercheVisible = afficherRechercheListe(options.length)

  const selectionnees = options.filter((option) => valeurs.includes(option.valeur))
  const affichage = selectionnees.map((option) => option.libelle).join(", ")

  function basculer(valeur: string) {
    onChange(
      valeurs.includes(valeur)
        ? valeurs.filter((existante) => existante !== valeur)
        : [...valeurs, valeur]
    )
  }

  function changerOuverture(prochain: boolean) {
    setOuvert(prochain)
    if (!prochain) {
      setRecherche("")
    }
  }

  const texteDeclencheur = affichage || placeholder
  const { refTexte, estTronque, infobulleOuverte, surChangementOuverture } =
    useMesureDebordement(texteDeclencheur, ouvert)

  return (
    <Tooltip open={infobulleOuverte} onOpenChange={surChangementOuverture}>
      <Popover open={ouvert} onOpenChange={changerOuverture} modal>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              data-champ=""
              type="button"
              variant="outline"
              role="combobox"
              aria-expanded={ouvert}
              disabled={disabled}
              onBlur={onBlur}
              className={cn(
                classesSelection({ taille, largeur }),
                "justify-between overflow-hidden rounded-md border-input bg-card font-normal shadow-none hover:bg-card",
                taille === "sm"
                  ? "px-3 text-sm"
                  : "px-[var(--input-padding-x)] text-base",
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
              {selectionnees.length > 1 && (
                <span className="shrink-0 rounded-full bg-primary-100 px-1.5 py-0.5 text-[11px] font-semibold text-primary-800 tabular-nums">
                  {selectionnees.length}
                </span>
              )}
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
          className={cn(
            "w-max min-w-(--radix-popover-trigger-width) max-w-[min(calc(100vw-2rem),24rem)] p-0",
            classeMenu
          )}
          align="start"
        >
          <Command
            shouldFilter={rechercheVisible}
            filter={rechercheVisible ? filtrerOptionListe : undefined}
          >
            {rechercheVisible && (
              <CommandInput
                placeholder={placeholderRecherche ?? tUi("rechercherListe")}
                value={recherche}
                onValueChange={setRecherche}
              />
            )}
            <CommandList>
              <CommandEmpty>{aucunResultat ?? tUi("aucunResultatListe")}</CommandEmpty>
              <CommandGroup>
                {options.map((option) => {
                  const estSelectionne = valeurs.includes(option.valeur)
                  return (
                    <CommandItem
                      key={option.valeur}
                      value={`${option.libelle} :: ${option.valeur}`}
                      onSelect={() => basculer(option.valeur)}
                    >
                      <Checkbox
                        checked={estSelectionne}
                        aria-hidden="true"
                        tabIndex={-1}
                        className="pointer-events-none shrink-0"
                      />
                      <span className="min-w-0 flex-1 truncate">{option.libelle}</span>
                    </CommandItem>
                  )
                })}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </Tooltip>
  )
}

export { ComboboxMultiple }
