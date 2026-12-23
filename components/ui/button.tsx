import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { LoaderCircle } from "lucide-react"
import { cn } from "@/lib/utils"
import { Slot } from "radix-ui"

/**
 * Primitive `button` de shadcn, posée par `npx shadcn@latest add button`.
 *
 * Trois écarts voulus au fichier généré :
 * 1. Aucune couleur en dur — chaque variante s'appuie sur les alias CSS de `globals.css`.
 * 2. `bg-transparent border-0` tant que Tailwind v4 tourne sans preflight.
 * 3. Hauteurs alignées sur les jetons terrain (`--button-height-*`, >= 48px sur
 *    pointeur grossier) et prop `enCours` posant `disabled` + `aria-busy`.
 */
const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer appearance-none items-center justify-center gap-2 rounded-md border-0 bg-transparent text-sm font-medium whitespace-nowrap transition-[background-color,border-color,color,opacity,transform] duration-150 outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground no-underline hover:bg-primary/90 hover:no-underline",
        destructive:
          "bg-destructive text-white no-underline hover:bg-destructive/90 hover:no-underline focus-visible:ring-destructive/20",
        outline:
          "border border-solid border-border bg-background text-foreground shadow-xs no-underline hover:bg-accent hover:text-accent-foreground hover:no-underline",
        secondary:
          "bg-secondary text-secondary-foreground no-underline hover:bg-secondary/80 hover:no-underline",
        ghost:
          "text-foreground no-underline hover:bg-accent hover:text-accent-foreground hover:no-underline",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-[var(--button-height-md)] px-4 py-2 pointer-coarse:min-h-[var(--button-height-lg)] has-[>svg]:px-3",
        xs: "h-6 gap-1 rounded-md px-2 text-xs has-[>svg]:px-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-[var(--button-height-sm)] gap-1.5 rounded-md px-3 pointer-coarse:min-h-[var(--button-height-lg)] has-[>svg]:px-2.5",
        lg: "h-[var(--button-height-lg)] rounded-md px-[var(--button-padding-x)] text-base has-[>svg]:px-4",
        icon: "size-[var(--button-height-md)]",
        "icon-xs": "size-6 rounded-md [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-[var(--button-height-sm)]",
        "icon-lg": "size-[var(--button-height-lg)]",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  enCours = false,
  disabled,
  children,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
    enCours?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      aria-busy={enCours || undefined}
      disabled={asChild ? disabled : Boolean(disabled || enCours)}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    >
      {asChild ? (
        children
      ) : (
        <>
          {enCours && <LoaderCircle className="animate-spin" aria-hidden="true" />}
          {children}
        </>
      )}
    </Comp>
  )
}

export { Button, buttonVariants }
