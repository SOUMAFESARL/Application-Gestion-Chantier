# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## What this is

Frontend (Next.js 16 / React 19 / TypeScript) for a multi-tenant BTP (construction)
site-management SaaS, "CCD Digital". It talks to a separate Django backend
(`../API-Gestion-Chantier/apps/<module>/`, a sibling repo) over a JSON REST API. **The entire
codebase — identifiers, comments, commit-worthy docs — is written in French**;
match that convention in any code you write here.

## Commands

```bash
npm run dev            # start dev server (Turbopack), http://localhost:3000
npm run build          # production build
npm run lint           # ESLint — includes project-specific rules, see below
npm run typecheck      # tsc --noEmit
npm run recette:capture -- --base=http://demo.localhost:3002 --dossier=avant
```

`lint` and `typecheck` also run in CI, *before* the build — a failure stops the
deployment rather than shipping it.

There is no test runner configured yet. `/design-system` is a live catalogue
of every UI component (buttons, fields, badges, tables, alerts) — check it
when touching `components/ui`.

`recette:capture` is the **visual reference**: Playwright walks the product's
real screens at 1440 / 768 / 390 px and writes PNGs to `docs/recette/<dossier>/`.
With no test suite, this is the only thing that can prove a refactor changed
nothing on screen — which is literally the acceptance criterion of lot 1. See
`docs/recette/README.md`.

Local accounts (local dev DB only — `DEBUG=True`, never in production):
- **Real non-demo company (`SOUMAFE BTP`, max `PROMOTEUR` plan active 1 year / 365 days):** `dg@soumafe-btp.local` / `SoumafeLocal2026!` (recreate if needed via `manage.py creer_compte_local_dev` in `../API-Gestion-Chantier`).
- **Seeded demo company (`demo`, sample projects/data):** `admin@demo.ci` / `Demo1234!`.
- **Docker startup:** Run `docker compose up -d` in `../API-Gestion-Chantier` (`db`, `redis`, `mailpit`). If Docker Desktop / daemon is not running, **stop immediately and ask the user to start Docker Desktop**. See skill `environnement-local`.

## Companies: one API host, the company travels in the token

**There is a single API host**, `api-chantier.soumafe.com` in production:
`deploy-cpanel.yml` sets `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_API_PLATEFORME`
to it. **No company has a subdomain, and the frontend never derives anything
from the browser's address**: `baseApi()` (`lib/api/client.ts`) returns
`NEXT_PUBLIC_API_URL`, or `http://127.0.0.1:8000` when it is empty. The
frontend sends no `X-Tenant` header either. At login the server finds the
user's company from the email; afterwards the JWT carries it.

The backend runs on a single schema where each row carries its company
(decision D9, `../API-Gestion-Chantier/docs/multi-tenant/plan-sortie-schemas.md`).
Responses no longer carry `schema` / `schema_name`: the token has an `entreprise`
claim (absent for platform staff), and the `entreprise` object of the profile
gives its `id` and `slug`.

What follows from it:

- **A company route called without a token answers 404, not 401**: the request
  falls on the public URL conf, which does not know `/projets/`.
- **Develop the way production runs**: `NEXT_PUBLIC_API_URL=http://127.0.0.1:8000`
  in `.env.local`, and browse `http://localhost:3000`. `127.0.0.1`, not
  `localhost`: Windows tries `::1` first, where Django's dev server does not listen.
- `apiPlateforme` calls the platform anonymously (signup). Use `api`
  for everything a signed-in user does. Picking the wrong one fails silently
  as a 404, not an auth error.

## There are two spaces, not one

The product has **two distinct spaces**, and the frontend used to know only
the first:

- the **company space**, shared by every client company — everything under
  `app/(entreprise)/`, `(auth)/`, `(public)/`;
- the **platform admin space** (`ccd-digital.ci/admin`), the SaaS editor's
  back-office: clients, subscriptions, billing, support. It lives under
  `app/(admin)/` and `app/(admin-auth)/`, and its domain is
  `features/administration/`.

They never overlap, and the separation is structural rather than conditional:

- **Two account tables server-side.** A platform agent is not a role of a
  tenant user. Hence `apiAdministration` (a third client object, next to `api`
  and `apiPlateforme`) which prefixes `/administration`, targets
  `basePlateforme()` and presents the tokens of the `administration` space.
  `apiPlateforme` stays anonymous — it serves signup, which must not carry an
  admin token.
- **Two token sets** (`lib/api/jetons.ts`, keyed by `EspaceSession`). Signing
  into the back-office does not clobber a tenant session open in the next tab,
  and each space has its own refresh endpoint, timer and
  `EVENEMENT_SESSION_*_EXPIREE`. `demarrerRenouvellementAuto(espace)` and
  `effacerJetons(espace)` default to `"entreprise"`.
- **Two shells.** `app/(admin)/admin/layout.tsx` shares nothing with
  `app/(entreprise)/layout.tsx`, which loads subscription, company, weather and the
  client's white-label colour — none of which a platform agent has.
- **Two permission models.** `features/roles` (permissions per BTP module) is
  intra-tenant; `RoleAdministrateur` (`SUPERVISEUR` / `SUPPORT`) is the
  platform's. Do not merge them.

**The back-office API exists server-side, under `/admins/*`** (45 routes as
of 2026-10-13). `features/administration/adaptateur.ts` calls it for real when
`NEXT_PUBLIC_API_SIMULE=0` and replays `lib/api/simulationAdministration.ts`
when it is `1`. That simulation is scheduled for removal — lot 2 of
`docs/plan_alignement_api.md`.

**The route guard is not a security boundary.** There is no `middleware.ts`;
until the `httpOnly` cookie of decision A4 lands, the real barrier is Django
refusing `/admins/*` to any token that is not an administrator's.

## HTTP client (`lib/api/client.ts`)

Thin `fetch` wrapper — no axios (Next instruments `fetch` for caching).
Handles, once, so screens don't reimplement it:
- Bearer token attachment from `lib/api/jetons.ts`.
- **Single in-flight token refresh on 401** (`renouvellementPartage`) —
  concurrent requests share one refresh instead of racing and mutually
  logging each other out. The refresh token **rotates** on every use; keeping
  only `access` from a refresh response would replay a dead refresh token.
- Distinguishing network failure (`reseau_indisponible`) from an application
  error (`ErreurApi`, `lib/api/erreurs.ts`), which carries a stable
  `code` — branch on `code`, never on `message` (message is for humans and
  gets reworded).
- A 401 that survives refresh fires `EVENEMENT_SESSION_EXPIREE` on `window`;
  the HTTP layer never redirects itself (unusable outside a browser) — see
  `SurveillantSession` for the consumer.

`NEXT_PUBLIC_API_SIMULE=1` (dev default) routes onboarding/config/subscription
screens through `lib/api/simulation.ts` instead of real endpoints not yet
written server-side; it replays the same contracts, errors included, so
flipping it to `0` requires no screen changes. Screens under simulation must
show the "simulated data" banner (`BandeauSimulation`).

## Session management — the session is kept alive, not timed out

**There is no client-side expiry any more.** The two clocks (30 min
inactivity with 15/5 min warning modal, plus an 8 h absolute cap), the
`BroadcastChannel` sync, the activity listeners and `ModalSession` are all
gone. They were the reported bug: a clock kept in `localStorage` decided on
its own to send the user back to `/connexion?session=expiree` with perfectly
valid tokens — and being client-side, it enforced nothing a user couldn't
reset by clearing storage. If that policy is wanted, only Django can hold it.

What replaces them, in `lib/api/`:
- **Both tokens persist in `localStorage`** (`jetons.ts`). The access token
  used to live in memory only, so every page reload started with no
  `Authorization` header, four parallel 401s, and a session that survived
  only if that one refresh won the race. Reloading now carries a real token.
- **`demarrerRenouvellementAuto()`** (`client.ts`, started once by
  `SurveillantSession`) renews the access token 60 s *before* its JWT `exp`,
  and catches up on `visibilitychange`/`focus`/`online` — a slept machine has
  suspended timers, which is exactly when the user comes back to a dead token.
- **Only the server ends a session.** `renouvelerJeton` fires
  `EVENEMENT_SESSION_EXPIREE` solely on a 400/401/403 from the refresh
  endpoint; a network failure or a 5xx keeps the tokens and retries. A 401
  from any other endpoint no longer logs anyone out while a refresh token
  remains — the ceiling is now whatever `SIMPLE_JWT` says server-side.

`lib/auth/session.ts` keeps only what never had to do with expiry: the
return route and the debounce-save of open form values to `sessionStorage`
(excluding password fields and anything tagged `data-sans-sauvegarde`).

## Dev-only tooling (`dev/`)

Visible **everywhere except the production build** — the one built with
`NEXT_PUBLIC_ENVIRONNEMENT=production`, which only `deploy-cpanel.yml` sets.
Any machine that pulls the repo gets them, with the versioned `.env` (same
defaults as the reference dev machine; a local `.env.local` still overrides
it, CI variables override both). Deliberately **not** `NODE_ENV` — this app
runs `next start` (i.e. `NODE_ENV=production`) on developer machines too.
None of them bypasses the server: "Voir en tant que…" changes display only
and Django still decides rights. Never ship anything
that reads `dev/*` into a screen a client can reach.

## i18n and the "no hardcoded string" rule

French only today (`i18n/langue.ts`), but the architecture already
supports adding a second language without touching functional code — the
locale is resolved once, in `i18n/request.ts`. Component text goes through
`t("…")` (next-intl); non-component code (e.g. `lib/api`) goes through
`texte()` from `@/i18n/horsReact`.

`eslint.config.mjs` enforces this at two independent layers, and both are
errors, not warnings:
1. `i18next/no-literal-string` (jsx-only) — catches literal JSX text/attributes.
2. A custom `no-restricted-syntax` rule banning **any accented French
   character or French sentence shape in a literal, anywhere in `.ts`/`.tsx`**
   — this is what catches validation messages built in plain JS
   (`"La ville est requise."`), label arrays (`MODULES_CCD`, `MOIS`),
   and static `metadata` exports (must use `generateMetadata()` +
   `getTranslations` instead).

A small, explicit, file-level allowlist exists for files that carry *data*,
not UI copy (referentials, the simulation layer, `/design-system`, `messages/`
itself) — see the comments in `eslint.config.mjs` before adding to it. Every
exemption there must be justifiable in one line; don't add directory-wide
exemptions.

**Each space ships only its own catalogue sections.** Without a `messages`
prop, `NextIntlClientProvider` serialised all 39 sections (260 KB) into the
HTML of every page, login included. `i18n/FournisseurEspace.tsx` now wraps the
root layout (`racine`) and each route group's server `layout.tsx` —
`(entreprise)`, `(admin)`, `(admin-auth)`, `(public)`, `design-system`. That is
why the tenant shell lives in `(entreprise)/CoquilleEntreprise.tsx`: a client
component cannot read the catalogue. A nested provider **replaces** its
parent's messages, it does not merge with them. The sections per space are
**computed** from the import graph into `i18n/espaces.json`: after adding a
`useTranslations("…")`, run `npm run i18n:espaces` and commit the result. CI
runs it with `--verifier` and fails on a stale list. A missing section shows
raw keys on screen, and neither lint nor typecheck catches it.

## Directory layout

- `app/(entreprise)/`, `(auth)/`, `(public)/` — route groups: authenticated app,
  auth flows (login/activation/invitation/password), and public pages
  (signup, share links) respectively.
- `features/<domain>/` — hooks, API calls, types per business domain,
  each one mirroring a Django app (`features/projets` ↔ `apps/projets/`,
  `features/chantier` ↔ `apps/chantier/`, both under
  `../API-Gestion-Chantier/`). Put domain logic here, not in `app/`.
- `components/ui/` — the design system (Bouton, Champ, Badge, Tableau,
  Modale…), generic and reusable.
- `components/metier/` — components that bake in BTP/regional business
  rules that a generic library wouldn't have: e.g. `ChampTelephone` **stores**
  E.164 (`+2250700000000`) but **displays** a local format, because the
  WhatsApp deep link the server builds needs the country code; `SelecteurVille`
  follows the company's country, sourced from the server, not user-editable.
  The city (`features/referentiels/villes.ts`, **generated** from the Python
  referential) and phone (`telephone.ts`, hand-written) lists must stay
  in sync — both are closed to the same nine signup countries.
- `components/layout/` — nav, header, breadcrumb, footer.
- `lib/api/` — HTTP client, token storage, error types, simulation layer.
- `lib/auth/` — session clocks, route guards, `SurveillantSession`.
- `types/` — TypeScript types generated from the backend's OpenAPI
  contract; don't hand-edit generated sections.
- `dev/` — dev-only test harness, double-gated (see above).

## React Query conventions (`app/providers.tsx`)

`staleTime: 30s`, `gcTime: 5min`, `refetchOnWindowFocus: false`. Queries never
retry a 4xx (`ErreurApi.estTemporaire` gates retry — permission/business-rule
errors won't resolve by repeating them, and repeating them wastes seconds on
a slow site connection). Mutations never auto-retry — a duplicated write costs
more than a visible failure the user can retry themselves. The `QueryClient`
is created in `useState`, not module scope, so SSR doesn't leak one user's
cache into another's request.

## Path alias

`@/*` → `./*` (see `tsconfig.json`).

## Refonte in progress — read this before writing anything

The codebase is migrating towards `docs/ARCHITECTURE_REUTILISABLE.md`, in
numbered lots (`docs/plan_refont.md`), against the findings of
`docs/DIAGNOSTIC_ARCHITECTURE.md`. **Lot 0 is done, and lot 7 — the removal of
every CSS Module — has landed.** One styling system now, Tailwind; two icon
sets still coexist on purpose (A2 below), and the rules that follow are what
keeps the rest from drifting.

### Decisions already taken — do not "fix" them back

- **A1 — `features/<domaine>/` stays**, against the reference doc's
  `lib/<domaine>/`. This is a **deliberate divergence**: what the doc mandates
  is the *stratification*, not the folder name, and `features/projets` ↔
  `apps/projets/` is an invariant worth more than a rename of 116
  files. The five layers go *inside* each domain folder:
  `types.ts` (domain types, no HTTP shape) · `regles.ts` (pure business rules,
  zero React) · `validations.ts` (zod schemas for writes) · `adaptateur.ts`
  (API ↔ domain mapping, ex-`api.ts`) · `actions.ts` (`"use server"`) ·
  `components/`.
  **`projets`, `tableauDeBord` and `tiers` are migrated** (lot 4, partial);
  the other domains still expose a flat `api.ts` and will follow. Two ESLint
  rules now hold the line: `app/**` and `components/**` cannot import `api`
  / `apiPlateforme` / `appeler` from `@/lib/api` (go through the domain's
  `adaptateur.ts`), nor import a lowercase `snake_case` identifier (that is a
  server payload that escaped the domain layer). A screen's business
  calculations belong in `regles.ts` — the seuil de retard was proof of why:
  it existed twice, with two different values.
- **A2 — lucide-react, by strangulation.** No *new* `@phosphor-icons/react`
  import; the 26 existing files migrate when another lot touches them anyway.
  An ESLint `no-restricted-imports` rule enforces this from lot 2 on.
- **A3 — no dark mode.** An unreachable dark theme is CSS that rots, not a
  feature on hold. This was briefly revised (dark mode scoped to the Tailwind
  screens, toggled by a `.dark` class) and then **reverted at the product
  owner's request** — the result was judged ugly, and half the product could
  not follow it anyway while the CSS Modules screens remain. Everything is
  gone, not disabled: `lib/theme/`, `ToggleTheme`, the blocking theme
  script in the root layout, the `.dark` alias block of `tokens.css` §13, and
  the `@custom-variant dark` declaration in `globals.css`. **That last removal
  is the guard**: with the variant undeclared, a stray `dark:…` fails to
  compile instead of quietly producing a rule no screen can reach. Don't
  reintroduce one without reintroducing the other.
- **A4 — target is the `httpOnly` cookie session** (option B of the plan):
  Django posts the session cookie at login, which turns the route guard into a
  real guard and unlocks server actions and server rendering. Until the backend
  delivers it, `jetons.ts` keeps **both** tokens in `localStorage` (the access
  token stopped living in memory only — see the session section above), and
  lot 5 stays on its fallback variant. Lots 0-4 and 6 are written to pay off
  either way.

### Rules

**Tailwind is the only styling system.** The last `*.module.css` is gone —
all 37 of them, ~3 200 lines, folded into the components they dressed. What
was shared through a stylesheet is now shared through a module of class
constants (`app/(entreprise)/tableau-de-bord/classes.ts` is the one real case: nine
components depended on a single CSS file for their consistency, and that role
had to go somewhere explicit).

Two things that migration surfaced, worth knowing before reading old code:
- **Several `--*` tokens never existed.** `--font-size-*`, `--color-danger-*`,
  `--color-warning-*`, `--color-success-*`, `--transition-rapide`,
  `--color-semantic-*-text` / `-border`: every one of them was read somewhere
  and declared nowhere. With a fallback they silently used an off-palette
  value; without one the whole declaration dropped — two access levels in
  `SelecteurNiveau` rendered with no tone at all. They now go through the
  charte's real tokens, which shifts a few reds and greens by a shade.
- **`styles/tokens.css` §4 still carries the typography scale** as plain
  global classes (`text-h1` … `text-caption`). They are the way to size a
  heading without inventing a value: the charte's sizes are 32/28/24 px, which
  Tailwind's default scale does not carry.

1. **No new `*.module.css`.** Tailwind + shadcn, always.
2. **Preflight is still off** (`app/globals.css` says why, and what the last
   step is). A `<button>` or `<input>` therefore keeps the browser's default
   chrome — say `bg-transparent border-0` explicitly.
3. **No new colour in `style={{}}`** — it goes through a status tone
   (`components/statut/tons.ts`) or a charte utility.
4. **No hardcoded value**: not a colour, not a spacing, not a radius.
   `styles/tokens.css` is the single source; add the token there or don't
   use the value.
5. **No new `fetch` outside `features/<domaine>/adaptateur.ts`.**
6. **No new business rule inside a component** — it belongs in `regles.ts`.
7. **No new `@phosphor-icons/react` import** (A2).
8. The i18n rules do not relax: any exemption added to `eslint.config.mjs` is
   **one file**, never a directory, and justifies itself in one line.
9. **Every list table goes through `components/ui/tableau-liste.tsx`**
   (`TableauListe` + `RechercheTableau` + `FiltreTableau`), in both spaces:
   same toolbar, same `Select` filters, 10-row pagination. No row
   checkboxes unless a bulk action uses the selection (`selectionnable`,
   off by default — decision of 19/10/2026). The projects list is the visual reference. The filtering
   itself lives in the domain's `regles.ts` (`filtrerProjets`,
   `filtrerClients`). Only dashboard blocks keep `Tableau` or a bare
   `DataTable`.
10. **Every data table can be exported (CSV + PDF)** — a product requirement.
    `TableauListe` makes `exporter` a *required* prop, so a new list cannot
    compile without one; a table that doesn't go through it (the lots tree,
    the payment history) puts `MenuExport` (`components/ui/export-tableau.tsx`)
    in its own toolbar. The export takes the *filtered* rows, all pages, and
    raw values (francs as integers, full dates, empty cell rather than `—`).
    **The export button sits immediately left of the table's add button**:
    in `TableauListe`, pass that button as `actions`, never in the page
    header. Dashboard summary blocks and form grids are not data tables.
11. **Agents may edit this repo and use Git on it** — files, `git fetch`,
    `git pull`, `git commit`, `git push`. The earlier ban on agent edits and
    pushes was lifted on 2026-10-13. Three limits remain: push when the
    developer asks; never `--force` on `develop` or `main`; and commit only the
    files you changed yourself (`git add <files>`, never `git add .`) — this
    tree often carries someone else's uncommitted work. **A push to `develop`
    deploys to production** (`.github/workflows/deploy-cpanel.yml`, since
    2026-10-14): lint, typecheck and build run first, and a failure stops the
    deployment. A push to `main` deploys nothing. Say so before pushing, and
    verify the screen first.
12. **A new API wiring copies the method and style of the existing ones** —
    `features/projets/adaptateur.ts` is the reference: private `Charge*`
    transport types, `vers*` / `versCharge*` mappers, French infinitive
    function names, query keys in `cles.ts`. Do not introduce another way of
    doing it. The wiring work is sequenced in lots, one open at a time:
    read `docs/plan_alignement_api.md` before starting any of it.
13. **Source de Vérité Unique (SSOT) pour rôles, référentiels et unités métier :**
    le frontend ne redéfinit jamais en dur un nom de rôle, un libellé de
    référentiel ou une unité déjà portée par le backend. Tout pourcentage
    d'avancement et tout écart/retard d'avancement passe par `formaterPourcentage`
    et `formaterEcartAvancement` (`lib/format/index.ts`, `UNITE_AVANCEMENT = "%"`) —
    jamais par une clé i18n locale `pts` / `points`.
14. **Seuil unique de barre de recherche dans les listes (`SEUIL_RECHERCHE_LISTE = 7`) :**
    toute liste de sélection (fermée, multiple, filtre de tableau ou liste dynamique)
    passe par `afficherRechercheListe(options.length, saisieLibre)` dans
    `components/ui/champ-variantes.ts` (`<= 7` options : aucune barre de recherche ;
    `> 7` options : barre de recherche affichée automatiquement). Seuls `<Select>`
    les énumérations strictement bornées en code à `<= 7` valeurs et les sélecteurs à
    saisie/création libre (`libelleSaisieLibre` avec libellé explicite *« Rechercher ou
    créer… »*) y échappent — zéro exception arbitraire.
15. **Tiroirs latéraux et largeurs fixes des tableaux de listes :**
    tout formulaire d'ajout/édition (et tout panneau latéral) passe par
    `TiroirFormulaire` (`components/ui/tiroir-formulaire.tsx`), la fenêtre centrée
    restant strictement réservée aux confirmations simples. Dans tout `DataTable` /
    tableau multi-colonnes, chaque colonne déclare sa largeur fixe (`meta.largeur`),
    et tout texte ou badge dépassant cette largeur se coupe sur une ligne avec `…`
    et infobulle au survol (`TexteTronque` variante `"colonne"`).
16. **Visionneuse unique d'aperçu de documents (avec plein écran) :**
    tout aperçu de document de la plateforme (PDF, image, pièce jointe, contrat,
    avenant, ordre de service, livrable d'étude, facture, justificatif, export PDF
    de tableau ou de planning) passe exclusivement par les primitives de
    `components/metier/ApercuDocument.tsx` (`ApercuDocumentIntegre`,
    `VisionneuseDocumentModal`, `VisionneusePdfPleinEcran`) et les règles pures
    de `lib/format/apercuDocument.ts` (modèle *Documents → Détail et versions*).
    Aucun `<iframe>` d'aperçu isolé ni aucune modale plein écran dupliquée ne sont
    tolérés ailleurs. Toute extension non prévisualisable dans le navigateur
    (`.dwg` — même avec MIME `image/vnd.dwg` —, `.docx`, `.xlsx`, etc.) affiche
    explicitement le message d'aperçu indisponible accompagné du bouton de
    téléchargement. Les galeries multi-photos utilisent la visionneuse photo
    partagée `components/metier/VisionneusePhotos.tsx`.

### Skills

| Skill | Use it for |
|---|---|
| `sprint-task-lifecycle` | Running a sprint task, from framing to the merge into `develop` |
| `brancher-api` | Wiring a screen to a real backend endpoint, or taking a domain out of simulation |
| `revue-frontend` | Reviewing a change before it is merged |
| `environnement-local` | Starting local Docker services and logging in with the real 1-year `PROMOTEUR` local account (`dg@soumafe-btp.local`) |

The source is `.agents/skills/`; `.claude/skills/` is the copy Claude Code
reads and is never edited by hand. After changing a skill, run
`.\.agents\sync_skills.ps1`. They mirror the backend's skills
(`../API-Gestion-Chantier/.agents/skills/`).

### What lot 0 established

- `package.json` pins `packageManager` and now **declares the whole dependency
  set**. The Tailwind/shadcn/lucide/date-fns stack had been installed without
  being saved: present in `node_modules`, absent from `package.json` *and* the
  lockfile, so `npm ci` in CI produced a different tree than any dev machine.
  Nothing imports them yet — wiring Tailwind up is lot 1.
- CI runs `lint` and `typecheck` before the build.
- `docs/recette/avant/` holds the visual reference, and `docs/` is versioned
  (it carries the refonte's tracking documents).
