# DESIGN.md — Charte & Socle d'Interface

Ce document fixe la source de vérité visuelle de l'espace Entreprise et de l'espace Administration de la plateforme BTP.

## 1. Principes directeurs

- **Lisibilité terrain avant tout** : application destinée aux directions et conducteurs de travaux, consultable sur ordinateur au siège comme sur smartphone (`390 px`) en plein soleil sur chantier.
- **Zéro décoration gratuite** : aucune ombre superflue sur les surfaces inertes, aucun dégradé décoratif sur les cartes de pilotage, aucune animation non fonctionnelle (`prefers-reduced-motion` respecté).
- **Marque blanche entreprise** : l'espace connecté porte exclusivement le logo, le nom commercial et la couleur primaire de l'entreprise cliente (sous garde-fou de contraste WCAG AA).

## 2. Typographie

- **Police principale** : `Inter` auto-hébergée via `next/font/google` (`--font-inter`), injectée dans `--font-family-base`.
- **Monospace** : pile système `--font-family-mono` réservée aux références techniques (`trace_id`, codes, empreintes).
- **Chiffres et montants** : utiliser systématiquement `tabular-nums` sur les KPI, montants FCFA, pourcentages et tableaux.
- **Équilibre des titres et paragraphes** : `text-balance` sur les titres principaux (`EnTetePage`), `text-pretty` sur les descriptions.

## 3. Couleurs & Contraste (WCAG 2.1 AA)

- **Surfaces neutres (Béton)** : fond d'application blanc (`neutral-0` `#FFFFFF`), barre latérale béton clair (`neutral-100` `#F2F1EE`), bordures `neutral-200` (`#E5E3DE`).
- **Texte principal & secondaire** :
  - Titres : `neutral-900` (`#1E1D1B`).
  - Corps de texte : `neutral-700` (`#4F4C47`).
  - Texte secondaire (`--color-muted-foreground`) : `neutral-600` (`#6B6762`, contraste `5,6:1` sur blanc).
- **Couleur primaire dynamique** :
  - Palette par défaut : orange BTP (`#F97316` accent, `#C2410C` pour tout fond/texte soumis à WCAG AA `>= 4,5:1`).
  - Injection dynamique via `appliquerCouleurPrimaire()` dans `styles/couleurs.ts` avec vérification itérative de luminance relative WCAG 2.1 (`ratioContraste >= 4.5` sur `#FFFFFF` pour `--color-primary-accessible`).
- **Sémantique** : succès `#166534`, erreur `#991B1B`, avertissement `#C2410C`, information `#1E40AF` (avec icône systématique en plus de la couleur).

## 4. Ergonomie, Densité & Cibles Tactiles

- **Grille de base** : multiples de `4 px` / `8 px`. Gouttière principale `px-4 py-4 sm:p-6`.
- **Cibles tactiles terrain** : hauteur minimale `48 px` sur pointeur grossier (`pointer: coarse`) pour boutons et déclencheurs (cases à cocher et interrupteurs exclus de l'étirement vertical), `44 px` minimum pour les déclencheurs mobiles (`SidebarTrigger`).
- **Hauteur de page** : `min-h-dvh` pour tenir compte des barres dynamiques mobiles.
- **Transitions GPU uniquement** : jamais `transition-all` sur les boutons ; utiliser `transition-[background-color,border-color,color,opacity,transform] duration-150`.

## 5. Composants Canoniques (shadcn/ui + Radix)

- **Primitives uniques** : `Button`, `Input`, `Textarea`, `Select`, `Form`, `Card`, `Badge`, `Alert`, `Dialog`, `DialogueConfirmation` (`AlertDialog`), `Sheet`, `Combobox`, `DataTable` / `TableauListe`, `Skeleton` (`bg-muted`), `Tooltip`.
- **Actions destructrices** : confirmation obligatoire via `DialogueConfirmation` (`AlertDialog`), jamais `window.confirm()`.
- **Icônes** : `lucide-react` exclusivement (zéro `@phosphor-icons/react`).
- **Composants métier transverses** : `EnTetePage`, `TuileIndicateur`, `BandeauMarqueEntreprise`, `EtatChargement`, `EtatVide`, `EtatErreur`, `SelecteurDate`, `ChampTelephone`, `MenuExport`.
