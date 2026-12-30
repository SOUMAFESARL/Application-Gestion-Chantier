"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { CheckIcon, ChevronsUpDownIcon, PlusIcon } from "lucide-react"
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
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"

import {
  filtrerOptionListe,
  normaliserPourComparaison,
} from "@/components/ui/liste-filtrage"

export interface OptionCombobox {
  valeur: string
  libelle: string
  /** Détail secondaire discret (code, stock disponible, statut) affiché sous le libellé. */
  detail?: string
  /** Teinte du détail secondaire. */
  tonDetail?: "neutre" | "avertissement" | "erreur"
  /** Le titre du groupe sous lequel l'option se range. Absent : sans groupe. */
  groupe?: string
}

interface Props
  extends Omit<React.ComponentProps<"button">, "value" | "onChange" | "children"> {
  options: OptionCombobox[]
  valeur: string
  onChange: (valeur: string) => void
  placeholder: string
  placeholderRecherche?: string
  aucunResultat?: string
  /**
   * Autorise une valeur hors liste. La fonction reçoit la recherche en cours
   * et rend le libellé de l'entrée qui la valide (« Utiliser « Bingerville » »).
   * Absente, la liste est fermée et la recherche n'apparaît que si `options.length > 7`.
   */
  libelleSaisieLibre?: (recherche: string) => string
  taille?: TailleChamp
  largeur?: LargeurChamp
  classeMenu?: string
}

const REGEX_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Le combobox unifié de la plateforme — un `Popover` contenant `Command`.
 *
 * Conformité stricte sur toute l'application :
 * - Liste fermée (`libelleSaisieLibre` absent) : aucune barre de recherche tant
 *   qu'il y a 7 options ou moins ; barre de recherche automatique dès 8 options.
 * - Liste avec création/saisie libre (`libelleSaisieLibre` défini) : conserve la
 *   barre « Rechercher ou créer… » même sous 8 options.
 */
function Combobox({
  options,
  valeur,
  onChange,
  placeholder,
  placeholderRecherche,
  aucunResultat,
  libelleSaisieLibre,
  taille = "md",
  largeur = "pleine",
  classeMenu,
  className,
  disabled,
  ...props
}: Props) {
  const tUi = useTranslations("uiGenerique")
  const [ouvert, setOuvert] = React.useState(false)
  const [recherche, setRecherche] = React.useState("")

  const rechercheVisible = afficherRechercheListe(
    options.length,
    libelleSaisieLibre !== undefined,
  )
  const selection = options.find((option) => option.valeur === valeur)
  // Une valeur hors liste (saisie libre textuelle) s'affiche telle quelle, jamais un UUID brut en chargement.
  const valeurAffichable =
    libelleSaisieLibre !== undefined && valeur && !REGEX_UUID.test(valeur) ? valeur : ""
  const affichage = selection?.libelle ?? valeurAffichable

  const groupes = React.useMemo(() => {
    const ordre = new Map<string, OptionCombobox[]>()
    for (const option of options) {
      const cle = option.groupe ?? ""
      ordre.set(cle, [...(ordre.get(cle) ?? []), option])
    }
    return [...ordre.entries()]
  }, [options])

  const saisie = recherche.trim()
  const cleSaisie = normaliserPourComparaison(saisie)
  const saisieProposee =
    libelleSaisieLibre !== undefined &&
    saisie !== "" &&
    !options.some(
      (option) => normaliserPourComparaison(option.libelle) === cleSaisie
    )

  function choisir(nouvelleValeur: string) {
    onChange(nouvelleValeur)
    setRecherche("")
    setOuvert(false)
  }

  function changerOuverture(prochain: boolean) {
    setOuvert(prochain)
    if (!prochain) setRecherche("")
  }

  const texteDeclencheur = affichage || placeholder
  const { refTexte, estTronque, infobulleOuverte, surChangementOuverture } =
    useMesureDebordement(texteDeclencheur, ouvert)

  // `modal` : dans un tiroir ou une modale (Dialog Radix), le verrou de
  // défilement du dialogue bloque la molette hors de lui — et la liste, rendue
  // en portail, est hors de lui. Un popover modal pose son propre verrou, qui
  // prend le relais et laisse défiler la liste au pavé tactile.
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
            {!saisieProposee && (
              <CommandEmpty>{aucunResultat ?? tUi("aucunResultatListe")}</CommandEmpty>
            )}

            {groupes.map(([groupe, membres]) => (
              <CommandGroup
                key={groupe}
                heading={groupe || undefined}
                className="[&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-primary"
              >
                {membres.map((option) => (
                  <CommandItem
                    key={option.valeur}
                    value={`${option.libelle} ${option.detail ?? ""} :: ${option.valeur}`}
                    onSelect={() => choisir(option.valeur)}
                    className={option.detail ? "items-start py-2" : undefined}
                  >
                    {option.detail ? (
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="truncate font-medium text-neutral-900">
                          {option.libelle}
                        </span>
                        <span
                          className={cn(
                            "truncate text-xs tabular-nums",
                            option.tonDetail === "erreur"
                              ? "text-erreur"
                              : option.tonDetail === "avertissement"
                                ? "text-avertissement"
                                : "text-neutral-500",
                          )}
                        >
                          {option.detail}
                        </span>
                      </span>
                    ) : (
                      option.libelle
                    )}
                    <CheckIcon
                      className={cn(
                        "ml-auto shrink-0",
                        option.detail && "mt-0.5",
                        valeur === option.valeur ? "opacity-100" : "opacity-0"
                      )}
                    />
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}

            {saisieProposee && (
              <CommandGroup forceMount>
                <CommandItem
                  forceMount
                  value={saisie}
                  onSelect={() => choisir(saisie)}
                >
                  <PlusIcon />
                  {libelleSaisieLibre(saisie)}
                </CommandItem>
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
      </Popover>
    </Tooltip>
  )
}

export { Combobox }
