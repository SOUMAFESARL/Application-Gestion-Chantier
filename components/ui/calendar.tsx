"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from "lucide-react"
import {
  DayPicker,
  getDefaultClassNames,
  type DayButton,
  type DropdownProps,
} from "react-day-picker"

import { Button, buttonVariants } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { LOCALE_CALENDRIER } from "@/i18n/langue"

/**
 * Primitive `calendar` de shadcn (`npx shadcn@latest add calendar`).
 *
 * Trois écarts au fichier généré :
 *
 * 1. L'import de `cn` pointe vers `@/lib/utils` (voir `popover.tsx`).
 * 2. **La locale est celle de l'application** (`i18n/langue.ts`), passée par
 *    défaut : sans elle, le calendrier s'affiche en anglais et commence la
 *    semaine un dimanche — ce qu'aucun planning de chantier ne fait.
 * 3. Les tailles de texte arbitraires du fichier généré (`text-[0.8rem]`)
 *    reviennent à l'échelle de Tailwind (règle 4 du plan : aucune valeur
 *    en dur).
 *
 * 4. **Les listes mois / année passent par le `Select` de la charte**
 *    (`CalendarDropdown`) au lieu du `<select>` natif : la liste native est
 *    dessinée par le système — surlignage bleu, ascenseur large et foncé
 *    sous Windows — et aucune classe ne l'atteint.
 *
 * `react-day-picker` est en v10, dont l'API de composants et de classes est
 * celle de la v9 que cible shadcn.
 */
function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  captionLayout = "label",
  buttonVariant = "ghost",
  locale = LOCALE_CALENDRIER,
  formatters,
  components,
  ...props
}: React.ComponentProps<typeof DayPicker> & {
  buttonVariant?: React.ComponentProps<typeof Button>["variant"]
}) {
  const defaultClassNames = getDefaultClassNames()

  // Hors du JSX : ce sont des classes, pas du texte, mais la règle i18n ne
  // connaît que l'attribut `className` et lirait `classNames` comme une phrase.
  const classes: React.ComponentProps<typeof DayPicker>["classNames"] = {
    root: cn("w-fit", defaultClassNames.root),
    months: cn(
      "relative flex flex-col gap-4 md:flex-row",
      defaultClassNames.months
    ),
    month: cn("flex w-fit flex-col gap-3", defaultClassNames.month),
    // La barre des flèches couvre toute la largeur de l'en-tête, donc les
    // listes mois / année : seules les flèches doivent recevoir les clics.
    nav: cn(
      "pointer-events-none absolute inset-x-0 top-0 flex w-full items-center justify-between gap-1 [&>button]:pointer-events-auto",
      defaultClassNames.nav
    ),
    button_previous: cn(
      buttonVariants({ variant: buttonVariant }),
      "size-(--cell-size) p-0 select-none aria-disabled:opacity-50",
      defaultClassNames.button_previous
    ),
    button_next: cn(
      buttonVariants({ variant: buttonVariant }),
      "size-(--cell-size) p-0 select-none aria-disabled:opacity-50",
      defaultClassNames.button_next
    ),
    month_caption: cn(
      "flex h-(--cell-size) w-full items-center justify-center px-(--cell-size)",
      defaultClassNames.month_caption
    ),
    dropdowns: cn(
      "flex h-(--cell-size) items-center justify-center gap-1 text-xs font-medium",
      defaultClassNames.dropdowns
    ),
    dropdown_root: cn(
      "relative rounded-md border border-input shadow-xs has-focus:border-ring has-focus:ring-[3px] has-focus:ring-ring/50",
      defaultClassNames.dropdown_root
    ),
    dropdown: cn(
      "absolute inset-0 bg-popover opacity-0",
      defaultClassNames.dropdown
    ),
    caption_label: cn(
      "font-medium select-none first-letter:uppercase",
      captionLayout === "label"
        ? "text-xs"
        : "flex h-7 items-center gap-1 rounded-md pr-1 pl-2 text-xs [&>svg]:size-3 [&>svg]:text-muted-foreground",
      defaultClassNames.caption_label
    ),
    month_grid: "w-fit border-collapse",
    weekdays: cn("flex", defaultClassNames.weekdays),
    weekday: cn(
      "w-(--cell-size) rounded-md text-center text-xs font-normal text-muted-foreground select-none",
      defaultClassNames.weekday
    ),
    week: cn("mt-1 flex w-fit", defaultClassNames.week),
    week_number_header: cn(
      "w-(--cell-size) select-none",
      defaultClassNames.week_number_header
    ),
    week_number: cn(
      "text-xs text-muted-foreground select-none",
      defaultClassNames.week_number
    ),
    day: cn(
      "group/day relative size-(--cell-size) p-0 text-center select-none [&:first-child[data-selected=true]_button]:rounded-l-md [&:last-child[data-selected=true]_button]:rounded-r-md",
      defaultClassNames.day
    ),
    range_start: cn(
      "rounded-l-md bg-accent",
      defaultClassNames.range_start
    ),
    range_middle: cn("rounded-none", defaultClassNames.range_middle),
    range_end: cn("rounded-r-md bg-accent", defaultClassNames.range_end),
    today: cn(
      "rounded-md bg-accent text-accent-foreground data-[selected=true]:rounded-none",
      defaultClassNames.today
    ),
    outside: cn(
      "text-muted-foreground aria-selected:text-muted-foreground",
      defaultClassNames.outside
    ),
    disabled: cn(
      "text-muted-foreground opacity-50",
      defaultClassNames.disabled
    ),
    hidden: cn("invisible", defaultClassNames.hidden),
    ...classNames,
  }

  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      locale={locale}
      className={cn(
        "group/calendar w-fit bg-card p-2.5 [--cell-size:2rem] [[data-slot=card-content]_&]:bg-transparent [[data-slot=popover-content]_&]:bg-transparent",
        className
      )}
      captionLayout={captionLayout}
      formatters={{
        formatMonthDropdown: (date) =>
          date.toLocaleString(locale?.code, { month: "short" }),
        ...formatters,
      }}
      classNames={classes}
      components={{
        Root: ({ className, rootRef, ...props }) => {
          return (
            <div
              data-slot="calendar"
              ref={rootRef}
              className={cn(className)}
              {...props}
            />
          )
        },
        Chevron: ({ className, orientation, ...props }) => {
          if (orientation === "left") {
            return (
              <ChevronLeftIcon className={cn("size-4", className)} {...props} />
            )
          }

          if (orientation === "right") {
            return (
              <ChevronRightIcon
                className={cn("size-4", className)}
                {...props}
              />
            )
          }

          return (
            <ChevronDownIcon className={cn("size-4", className)} {...props} />
          )
        },
        DayButton: CalendarDayButton,
        Dropdown: CalendarDropdown,
        WeekNumber: ({ children, ...props }) => {
          return (
            <td {...props}>
              <div className="flex size-(--cell-size) items-center justify-center text-center">
                {children}
              </div>
            </td>
          )
        },
        ...components,
      }}
      {...props}
    />
  )
}

/**
 * La liste mois ou année de l'en-tête. `react-day-picker` attend l'événement
 * d'un `<select>` et n'en lit que `target.value` : c'est tout ce qu'on lui
 * transmet.
 */
function CalendarDropdown({
  options,
  value,
  onChange,
  disabled,
  "aria-label": libelle,
}: DropdownProps) {
  return (
    <Select
      value={value === undefined ? undefined : String(value)}
      disabled={disabled}
      onValueChange={(choix) =>
        onChange?.({
          target: { value: choix },
        } as React.ChangeEvent<HTMLSelectElement>)
      }
    >
      <SelectTrigger
        size="sm"
        aria-label={libelle}
        className="w-fit min-w-0 sm:w-auto sm:max-w-none gap-1 bg-card px-2 font-medium first-letter:uppercase"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="z-[70] max-h-64 [scrollbar-width:thin] [scrollbar-color:var(--color-neutral-200)_transparent]">
        {options?.map((option) => (
          <SelectItem
            key={option.value}
            value={String(option.value)}
            disabled={option.disabled}
            className="capitalize focus:bg-primary-100 focus:text-primary-800 data-[state=checked]:bg-primary-50 data-[state=checked]:font-medium data-[state=checked]:text-primary-700"
          >
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function CalendarDayButton({
  className,
  day,
  modifiers,
  ...props
}: React.ComponentProps<typeof DayButton>) {
  const defaultClassNames = getDefaultClassNames()

  const ref = React.useRef<HTMLButtonElement>(null)
  React.useEffect(() => {
    if (modifiers.focused) ref.current?.focus()
  }, [modifiers.focused])

  return (
    <Button
      ref={ref}
      variant="ghost"
      size="icon"
      data-day={day.date.toLocaleDateString()}
      data-selected-single={
        modifiers.selected &&
        !modifiers.range_start &&
        !modifiers.range_end &&
        !modifiers.range_middle
      }
      data-range-start={modifiers.range_start}
      data-range-end={modifiers.range_end}
      data-range-middle={modifiers.range_middle}
      className={cn(
        "flex size-(--cell-size) min-w-0 flex-col gap-0.5 p-0 text-xs leading-none font-normal group-data-[focused=true]/day:relative group-data-[focused=true]/day:z-10 group-data-[focused=true]/day:border-ring group-data-[focused=true]/day:ring-[3px] group-data-[focused=true]/day:ring-ring/50 data-[range-end=true]:rounded-md data-[range-end=true]:rounded-r-md data-[range-end=true]:bg-primary data-[range-end=true]:text-primary-foreground data-[range-middle=true]:rounded-none data-[range-middle=true]:bg-accent data-[range-middle=true]:text-accent-foreground data-[range-start=true]:rounded-md data-[range-start=true]:rounded-l-md data-[range-start=true]:bg-primary data-[range-start=true]:text-primary-foreground data-[selected-single=true]:bg-primary data-[selected-single=true]:text-primary-foreground [&>span]:text-xs [&>span]:opacity-70",
        defaultClassNames.day,
        className
      )}
      {...props}
    />
  )
}

export { Calendar, CalendarDayButton }
