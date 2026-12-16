"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { CheckIcon, ChevronDownIcon, ChevronUpIcon } from "lucide-react"
import { Select as SelectPrimitive } from "radix-ui"
import {
  CLASSE_HAUTEUR_CHAMP,
  CLASSE_LARGEUR_SELECTION,
  type LargeurChamp,
} from "./champ-variantes"
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip"

const SELECTEUR_VALEUR = '[data-slot="select-value"]'

/**
 * Primitive `select` de shadcn, posée par `npx shadcn@latest add select`.
 *
 * Trois écarts au fichier généré, les mêmes que les autres primitives du
 * dossier :
 *
 * 1. L'import de `cn` pointe vers `@/lib/utils` (voir `popover.tsx`).
 * 2. **`appearance-none bg-transparent` sur le déclencheur** — `globals.css`
 *    n'importe pas le preflight de Tailwind, donc un `button` garde le fond
 *    et le chrome du navigateur tant qu'on ne les dit pas (règle 2 du plan).
 * 3. **Les hauteurs viennent des jetons de la charte** (`--button-height-*`)
 *    et non de l'échelle de shadcn : un filtre de barre d'outils doit faire
 *    exactement la hauteur des boutons `sm` posés à côté de lui.
 *
 * Il remplace les `<select>` natifs des barres de filtres : la liste native
 * est rendue par le système, donc ni la charte ni la largeur du champ ne
 * s'y appliquent — sur Android elle s'ouvre en boîte de dialogue plein
 * écran, sur Windows en liste 11 px qu'aucun jeton n'atteint.
 */
function Select({
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Root>) {
  return <SelectPrimitive.Root data-slot="select" {...props} />
}

function SelectGroup({
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Group>) {
  return <SelectPrimitive.Group data-slot="select-group" {...props} />
}

function SelectValue({
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Value>) {
  return <SelectPrimitive.Value data-slot="select-value" {...props} />
}

function SelectTrigger({
  className,
  size = "default",
  largeur,
  children,
  onMouseEnter,
  onMouseLeave,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Trigger> & {
  size?: "sm" | "default" | "champ"
  largeur?: LargeurChamp
}) {
  const [texteInfobulle, setTexteInfobulle] = React.useState("")
  const [ouvert, setOuvert] = React.useState(false)
  const largeurEffective: LargeurChamp = largeur ?? (size === "champ" ? "pleine" : "filtre")

  return (
    <Tooltip
      open={ouvert}
      onOpenChange={(prochain) => {
        if (!prochain) setOuvert(false)
      }}
    >
      <TooltipTrigger asChild>
        <SelectPrimitive.Trigger
          data-slot="select-trigger"
          data-champ=""
          data-size={size}
          onMouseEnter={(e) => {
            const val = e.currentTarget.querySelector<HTMLElement>(SELECTEUR_VALEUR)
            if (val && val.scrollWidth > val.clientWidth) {
              setTexteInfobulle(val.textContent?.trim() ?? "")
              setOuvert(true)
            } else {
              setOuvert(false)
            }
            onMouseEnter?.(e)
          }}
          onMouseLeave={(e) => {
            setOuvert(false)
            onMouseLeave?.(e)
          }}
          className={cn(
            "flex cursor-pointer appearance-none items-center justify-between gap-2 overflow-hidden rounded-md border border-input bg-transparent px-3 py-2 text-sm whitespace-nowrap shadow-xs transition-[color,box-shadow] outline-none",
            "data-[size=default]:h-[var(--button-height-md)] data-[size=sm]:h-[var(--button-height-sm)]",
            size === "champ" && [
              CLASSE_HAUTEUR_CHAMP.md,
              "bg-card px-[var(--input-padding-x)] text-base shadow-none",
            ],
            CLASSE_LARGEUR_SELECTION[largeurEffective],
            "data-placeholder:text-muted-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-muted-foreground",
            "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
            "disabled:cursor-not-allowed disabled:opacity-50",
            "aria-invalid:border-destructive aria-invalid:ring-destructive/20",
            "*:data-[slot=select-value]:block *:data-[slot=select-value]:min-w-0 *:data-[slot=select-value]:truncate",
            className
          )}
          {...props}
        >
          {children}
          <SelectPrimitive.Icon asChild>
            <ChevronDownIcon className="size-4 text-primary" />
          </SelectPrimitive.Icon>
        </SelectPrimitive.Trigger>
      </TooltipTrigger>
      {texteInfobulle && (
        <TooltipContent className="max-w-sm whitespace-normal break-words">
          {texteInfobulle}
        </TooltipContent>
      )}
    </Tooltip>
  )
}

function SelectContent({
  className,
  children,
  position = "popper",
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Content>) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        data-slot="select-content"
        className={cn(
          "relative z-50 max-h-(--radix-select-content-available-height) min-w-32 max-w-[min(calc(100vw-2rem),24rem)] origin-(--radix-select-content-transform-origin) overflow-x-hidden overflow-y-auto rounded-md border bg-popover text-popover-foreground shadow-md data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2",
          position === "popper" &&
            "data-[side=bottom]:translate-y-1 data-[side=left]:-translate-x-1 data-[side=right]:translate-x-1 data-[side=top]:-translate-y-1",
          className
        )}
        position={position}
        {...props}
      >
        <SelectScrollUpButton />
        <SelectPrimitive.Viewport
          className={cn(
            "p-1",
            position === "popper" &&
              "h-[var(--radix-select-trigger-height)] w-full min-w-[var(--radix-select-trigger-width)] scroll-my-1"
          )}
        >
          {children}
        </SelectPrimitive.Viewport>
        <SelectScrollDownButton />
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  )
}

function SelectLabel({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Label>) {
  return (
    <SelectPrimitive.Label
      data-slot="select-label"
      className={cn("px-2 py-1.5 text-xs text-muted-foreground", className)}
      {...props}
    />
  )
}

function SelectItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Item>) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className={cn(
        "relative flex w-full cursor-pointer items-center gap-2 rounded-sm py-1.5 pr-8 pl-2 text-sm outline-hidden select-none focus:bg-accent focus:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-muted-foreground *:[span]:last:flex *:[span]:last:items-center *:[span]:last:gap-2",
        className
      )}
      {...props}
    >
      <span className="absolute right-2 flex size-3.5 items-center justify-center">
        <SelectPrimitive.ItemIndicator>
          <CheckIcon className="size-4" />
        </SelectPrimitive.ItemIndicator>
      </span>
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
    </SelectPrimitive.Item>
  )
}

function SelectSeparator({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Separator>) {
  return (
    <SelectPrimitive.Separator
      data-slot="select-separator"
      className={cn("pointer-events-none -mx-1 my-1 h-px bg-border", className)}
      {...props}
    />
  )
}

function SelectScrollUpButton({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.ScrollUpButton>) {
  return (
    <SelectPrimitive.ScrollUpButton
      data-slot="select-scroll-up-button"
      className={cn(
        "flex cursor-default items-center justify-center py-1",
        className
      )}
      {...props}
    >
      <ChevronUpIcon className="size-4" />
    </SelectPrimitive.ScrollUpButton>
  )
}

function SelectScrollDownButton({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.ScrollDownButton>) {
  return (
    <SelectPrimitive.ScrollDownButton
      data-slot="select-scroll-down-button"
      className={cn(
        "flex cursor-default items-center justify-center py-1",
        className
      )}
      {...props}
    >
      <ChevronDownIcon className="size-4" />
    </SelectPrimitive.ScrollDownButton>
  )
}

export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
}
