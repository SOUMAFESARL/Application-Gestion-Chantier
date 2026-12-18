"use client"

import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { X } from "lucide-react"
import { useTranslations } from "next-intl"
import { cn } from "@/lib/utils"

/**
 * Primitive `alert` de shadcn, posée par `npx shadcn@latest add alert`.
 *
 * Les deux variantes livrées (`default`, `destructive`) sont remplacées par
 * les **quatre tons sémantiques de la charte** — ce sont ceux que le produit
 * emploie déjà, et les seuls dont le couple fond/texte a été mesuré.
 *
 * La couleur ne porte jamais l'information seule (charte §8.4) : chaque
 * alerte écrit son titre en toutes lettres et le double d'une icône.
 * Toutes les alertes offrent un bouton de fermeture pour ne jamais bloquer
 * durablement la lecture de l'écran, et se réaffichent automatiquement si
 * le message ou la variante change.
 */
const alertVariants = cva(
  "relative grid w-full grid-cols-[0_1fr] items-start gap-y-0.5 rounded-cadre border px-4 py-3 text-sm has-[>svg]:grid-cols-[calc(var(--spacing)*4)_1fr] has-[>svg]:gap-x-3 [&>svg]:size-4 [&>svg]:translate-y-0.5 [&>svg]:text-current",
  {
    variants: {
      variant: {
        information:
          "border-information/20 bg-information-fond text-information *:data-[slot=alert-description]:text-information/90",
        succes:
          "border-succes/20 bg-succes-fond text-succes *:data-[slot=alert-description]:text-succes/90",
        avertissement:
          "border-avertissement/20 bg-avertissement-fond text-avertissement *:data-[slot=alert-description]:text-avertissement/90",
        erreur:
          "border-erreur/20 bg-erreur-fond text-erreur *:data-[slot=alert-description]:text-erreur/90",
      },
    },
    defaultVariants: {
      variant: "information",
    },
  }
)

function extraireResumeReactNode(noeud: React.ReactNode): string {
  if (noeud === null || noeud === undefined || typeof noeud === "boolean") {
    return ""
  }
  if (typeof noeud === "string" || typeof noeud === "number") {
    return String(noeud)
  }
  if (Array.isArray(noeud)) {
    return noeud.map(extraireResumeReactNode).join("|")
  }
  if (React.isValidElement<{ children?: React.ReactNode }>(noeud)) {
    return extraireResumeReactNode(noeud.props.children)
  }
  return ""
}

function Alert({
  className,
  variant,
  fermable = true,
  onFermer,
  children,
  ...props
}: React.ComponentProps<"div"> &
  VariantProps<typeof alertVariants> & {
    fermable?: boolean
    onFermer?: () => void
  }) {
  const t = useTranslations("uiGenerique")
  const signature = `${variant ?? "information"}::${extraireResumeReactNode(children)}`
  const [masquePour, setMasquePour] = React.useState<string | null>(null)

  if (fermable && masquePour === signature) {
    return null
  }

  return (
    <div
      data-slot="alert"
      role="alert"
      className={cn(alertVariants({ variant }), fermable && "pr-11", className)}
      {...props}
    >
      {children}
      {fermable && (
        <button
          type="button"
          onClick={() => {
            setMasquePour(signature)
            onFermer?.()
          }}
          aria-label={t("fermer")}
          title={t("fermer")}
          className="absolute top-2 right-2 flex size-7 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent text-current/70 transition-colors before:absolute before:-inset-1.5 hover:bg-black/5 hover:text-current focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current/35"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

function AlertTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-title"
      className={cn(
        "col-start-2 line-clamp-1 min-h-4 min-w-0 font-medium tracking-tight",
        className
      )}
      {...props}
    />
  )
}

function AlertDescription({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-description"
      className={cn(
        "col-start-2 grid min-w-0 justify-items-start gap-1 text-sm text-muted-foreground [&_p]:leading-relaxed",
        className
      )}
      {...props}
    />
  )
}

export { Alert, AlertTitle, AlertDescription }
