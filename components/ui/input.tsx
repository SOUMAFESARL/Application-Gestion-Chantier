"use client"

import * as React from "react"

import { cn } from "@/lib/utils"

import {
  classesChamp,
  type LargeurChamp,
  type TailleChamp,
} from "./champ-variantes"
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip"

function combinerRefs<T>(...refs: Array<React.Ref<T> | undefined>) {
  return (instance: T | null) => {
    for (const ref of refs) {
      if (!ref) continue
      if (typeof ref === "function") {
        ref(instance)
      } else {
        (ref as React.MutableRefObject<T | null>).current = instance
      }
    }
  }
}

export interface InputProps extends React.ComponentProps<"input"> {
  taille?: TailleChamp
  largeur?: LargeurChamp
}

/**
 * Primitive `input` unifiée du design system.
 *
 * Partage la hauteur (`md` par défaut, tactile préservé via `pointer: coarse`),
 * les gabarits de largeur réutilisables, la troncature par points de suspension
 * au repos et l'infobulle au survol uniquement lorsque le texte dépasse la
 * largeur visible du champ.
 */
function Input({
  className,
  type,
  taille = "md",
  largeur = "pleine",
  ref,
  onMouseEnter,
  onMouseLeave,
  onFocus,
  onBlur,
  ...props
}: InputProps) {
  const refInterne = React.useRef<HTMLInputElement>(null)
  const [estFocalise, setEstFocalise] = React.useState(false)
  const [ouvert, setOuvert] = React.useState(false)
  const [texteInfobulle, setTexteInfobulle] = React.useState("")

  return (
    <Tooltip
      open={ouvert}
      onOpenChange={(prochain) => {
        if (!prochain) setOuvert(false)
      }}
    >
      <TooltipTrigger asChild>
        <input
          ref={combinerRefs(refInterne, ref)}
          type={type}
          data-slot="input"
          data-champ=""
          onMouseEnter={(e) => {
            const el = e.currentTarget
            if (!estFocalise && el.scrollWidth > el.clientWidth) {
              const contenu = (el.value || el.placeholder || "").trim()
              if (contenu) {
                setTexteInfobulle(contenu)
                setOuvert(true)
              }
            }
            onMouseEnter?.(e)
          }}
          onMouseLeave={(e) => {
            setOuvert(false)
            onMouseLeave?.(e)
          }}
          onFocus={(e) => {
            setEstFocalise(true)
            setOuvert(false)
            onFocus?.(e)
          }}
          onBlur={(e) => {
            setEstFocalise(false)
            setOuvert(false)
            onBlur?.(e)
          }}
          className={cn(
            classesChamp({ taille, largeur }),
            "min-w-0 max-w-full rounded-md border border-input bg-card px-[var(--input-padding-x)] py-1 text-base text-neutral-900 text-ellipsis transition-[color,box-shadow,border-color] outline-none selection:bg-primary selection:text-primary-foreground file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-60",
            "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
            "aria-invalid:border-destructive aria-invalid:ring-destructive/20",
            className
          )}
          {...props}
        />
      </TooltipTrigger>
      {texteInfobulle && (
        <TooltipContent className="max-w-sm whitespace-normal break-words">
          {texteInfobulle}
        </TooltipContent>
      )}
    </Tooltip>
  )
}

export { Input }
