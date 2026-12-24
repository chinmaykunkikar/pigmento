# Pika — project instructions

Local-first developer tool that answers one question about a codebase: do we already have this icon? It indexes image and icon files, finds exact copies and look-alikes, and shows where each one is used.

**Scope (narrowed 2026-12-24).** Images only. Colours, typography, coverage scores, the poster, running agents from the app, renaming files in the user's repo, and CLIP matching were removed. Don't bring them back without asking; `git log` has the code.

**Test repo**: `~/tribe/cohort-live-web` (Nuxt project with many images). Treat it as read-only.

## Design Context

### Users

Developers about to add an icon who want to know whether one like it is already in the repo, and the coding agents that add icons for them. Frontend leads cleaning up an icon folder use the same index to find copies and unused files.

### Brand Personality

Instrument White: minimal, modern, finished. The chrome is quiet and achromatic; the data is the only color on screen. Emotional goal across a long session: **calm, clear, confident**. A surface opens on one important thing; depth is opt-in, never all on screen at once (the Pika cockpit mistake, corrected). Visual language is a refined modern developer tool, not a warm terminal and not a marketing dashboard.

### Aesthetic Direction

- **Theme scope:** light mode only for MVP. A dark palette may land as a later phase; do not design-double tokens now, but don't encode assumptions that would block it later either.
- **Minimalism is a hard constraint.** The default state of every surface is calm and sparse. Show the answer, not the instrument panel. Depth, controls, and dense data are opt-in, revealed on intent, never all on screen at once. If a surface feels busy, that is a bug.
- **Palette** (authoritative in `app/globals.css @theme`): the chrome is achromatic, a pure zinc ramp. Four-level depth stack (`bg #fafafa`, `surface #ffffff`, `sunken #f0f0f1`, `sunken-2 #e4e4e7`) with `hover #f4f4f5` as the universal overlay. Ink in four weights (`text #18181b`, `text-2 #52525b`, `text-3 #71717a`, `text-4 #a1a1aa`). Hairline borders (`border #ececed`, `border-2 #d4d4d8`, `divider #f4f4f5`). R2 pairs hairlines with soft zinc elevation shadows (`shadow-xs/sm/md/lg`); the data's own color is the only chroma.
- **The accent is ink** `#18181b` (with `accent-hover #09090b`, `accent-bg #e4e4e7`, `accent-text #18181b`, `on-accent #ffffff`). Achromatic, no longer a brand hue. Reserved strictly for: currently-selected items, the single primary action on any given screen, the dot in the pika mark, and focus rings. Never decorative, never a hover-only colour, never on an icon unless it signals selection.
- **Semantic families, one colour per state.** These stay chromatic because they are signals, not decoration. Each has `base / bg / text` slots, tuned to WCAG AA:
  - `ok` `#15803d` / `#dcfce7` / `#166534`: success, ready, safe (daemon ready, scan complete, success toast). Never use for selection.
  - `warn` `#b45309` / `#fef3c7` / `#92400e`: pending, needs attention, stale (DROPPED chip, queued items, stale index). Text/icon on `warn-bg`, never a solid fill.
  - `danger` `#dc2626` / `#fee2e2` / `#991b1b`: destructive, unused, irreversible (`0 refs`, delete, CANONICAL marker on duplicate groups, errors).
  - `info` `#2563eb` / `#dbeafe` / `#1e40af`: match / preview / external links / callouts (Match tab highlight, "Preview migration"). Ink = "do this", blue = "look at this".
- **Surfaces:** hairlines plus soft elevation. Borders do close-range separation (rows, cards); `shadow-*` carries elevation (panels, drawers, popovers above the page). No gradients, no warm or colored shadows.
- **Type:** Hanken Grotesk for UI and display, DM Mono for paths, hashes, counts, kbd hints, and anything structural. Loaded via `next/font` in `app/layout.tsx`. Balanced scale (body 14px, hero 60px). Per-size line-height, weight, and tracking are wired into `@theme` modifiers (`--text-<size>--line-height` etc.).
- **Density:** 4px grid everywhere. Calm by default; density is earned inside the data views (grids, reference lists), never forced onto an opening surface.
- **What it is not:** not a cockpit (no wall of controls, no everything-at-once), not SaaS-marketing filler (editorial confidence only on pushed surfaces), not warm or decorative (no paper texture, no brand-hue accent, no gradients, no emoji, no illustrations).

### Accessibility

**WCAG AA contrast is the baseline.** Every text/icon/border pair must hit 4.5:1 for text and 3:1 for UI components. When introducing any new colour-on-colour combination (accent on accent-bg, warn on warn-bg, text-3 on sunken, etc.) verify contrast before shipping. Keyboard navigation, reduced-motion, and colour-blind-safe duplicate signalling (icon + text always paired with colour) are not hard requirements for MVP but are aligned with the rest of the design philosophy and should be considered on the way in rather than retrofitted.

### Design Principles

1. **Minimalism is a hard constraint.** The default state of every surface is calm and sparse. Show the answer, not the instrument panel. If a surface feels busy, that is a bug, not density done right.
2. **Progressive disclosure.** A surface opens on the single most important thing. Secondary data, filters, and tools appear on hover, click, or a "go deeper" affordance, never on load.
3. **Tokens first, brackets last.** Before writing any class that names a colour, size, font, or radius, check whether the token already exists in `@theme`. Add it to `@theme` before using it. Bracket-arbitrary values (`text-[10px]`, `max-w-[360px]`) are reserved for genuinely off-scale one-offs and require a reason.
4. **The accent is ink.** `--color-accent` (`#18181b`) appears only on selection, single primary action, the dot in the mark, and focus. If you reach for it for emphasis, you have chosen the wrong component or the wrong hierarchy. The named semantic families (`info`, `ok`, `warn`, `danger`) each cover exactly one state; never reach for a semantic colour for decoration. The chrome is achromatic; the only chroma is the data.
5. **Precomputed, never lazy.** Every UI query reads from indexed DB shape. If a view needs a number that isn't in the schema yet, extend the indexer first, don't compute-at-request-time. This shows up visually as no spinners past initial load.
6. **Weight the pushed surfaces.** Value is received without asking; the browsable app is the "go deeper" destination. Spend visual confidence on first-run, keep the app quiet.

## Stack (verified 2026-04-22; re-check current before any phase start)

- **Node 24 LTS**
- **pnpm 10.33.1** (package manager)
- **Next.js 16.2.11** App Router, TypeScript strict
- **TypeScript 6.0.3** (no `baseUrl` in tsconfig; `paths` resolve relative to the config file)
- **React 19.2.5**
- **Tailwind CSS v4.2.4** (CSS-first config, no JS config file)
- **Radix Primitives** for Dialog, DropdownMenu, ScrollArea, Slider, ToggleGroup
- **`cmdk`** for command palette
- **`lucide-react`** for UI chrome icons (NOT for the indexed assets, which are user-owned)
- **`drizzle-orm` 0.45** + **`drizzle-kit` 0.31** for SQLite access and migrations
- **`better-sqlite3` 12.9.0** + WAL (driver under Drizzle)
- **`@tanstack/react-query` v5** for all client-side server state
- **`zustand` 5** for UI-only client state (selection, toggles, open/closed), not React Context
- **`sharp` 0.35** (dims, SVG raster, phash), **`xxhash-wasm`** (content hash)
- **`@tanstack/react-virtual`** (any list > 200 rows)
- **SQLite FTS5** (search)
- **`zod` 4** (config + API validation)
- **`commander`** (CLI), **`tsx`** (runner), **`jiti`** (TS config loader), **`p-limit`** (bounded concurrency)
- **Biome 2.4** (lint + format, single tool)

**Version policy**: Pins above are what was current at last install. Before a new phase or major dep bump, run `npx npm-check-updates` and check `gh api /repos/:owner/:repo/dependabot/alerts`. If either shows drift, bump first and flag the delta to the user. Don't pin to what a stale plan doc says just because it's written down.

## Keep docs current — use Context7

Before writing code against any library, framework, or SDK, query Context7 (`resolve-library-id` then `query-docs`) for current docs. Training data lags. Use Context7 for:
- New syntax or API surface (Tailwind v4 changed arbitrary-value syntax; Next.js 16 changed a few conventions; Drizzle's query API evolves)
- Version-specific behavior (`/vercel/next.js/v16.2.2`, `/wiselibs/better-sqlite3/v12.6.2`)
- Anything you'd otherwise Google ("how to X in Y")

Only skip Context7 for pure language features (plain TypeScript, vanilla JS, SQL) or for things you've just confirmed in the same session.

Do NOT add: Base Web, styled-components, emotion, styletron, CSS Modules, Vanilla Extract, ESLint, Prettier, Prisma, raw SQL helpers that bypass Drizzle.

## Install notes

- **sharp on Node 24**: If libvips is installed globally via Homebrew (`brew install vips`), sharp builds from source and fails. Set `SHARP_IGNORE_GLOBAL_LIBVIPS=1 pnpm install`.
- **pnpm approves**: pnpm 10 blocks native postinstalls by default. `package.json` declares `pnpm.onlyBuiltDependencies: ["better-sqlite3", "sharp", "esbuild"]`.
- **Security overrides**: `package.json` `pnpm.overrides` forces patched transitives: `esbuild >=0.28.1` (drizzle-kit's legacy `@esbuild-kit/*` loader), `postcss >=8.5.12` and `sharp >=0.35.0` (both pinned inside next). Revisit each when its parent updates.

## Styling rules (Tailwind v4)

### Tokens live in `app/globals.css` via `@theme`

`app/globals.css` is the single source of truth for every color, font, type-size, radius, shadow, and easing token. Do not duplicate hex values in this doc (it used to mirror them and they drifted). Read `@theme` before naming any value. The R2 system is Instrument White: achromatic zinc chrome, ink accent (`#18181b`), Hanken Grotesk + DM Mono, Balanced type scale (body 14px), soft zinc elevation shadows. Full rationale in `DESIGN.md` § 0 and § 3.

Token families in `@theme`: surfaces (`bg` `surface` `sunken` `sunken-2` `hover`), text (`text` through `text-4`), borders (`border` `border-2` `divider`), ink accent (`accent` `accent-hover` `accent-bg` `accent-text` `on-accent`), semantic (`ok` `warn` `danger` `info`, each with `base` / `-bg` / `-text`), preview (`checker-a/-b` `preview-dark`), fonts (`font-sans` = Hanken Grotesk, `font-mono` = DM Mono, both via `next/font`), type scale (`text-3xs` through `text-hero`), radius (`rounded-xs/sm/md/lg`, plus built-in `rounded-full`), shadows (`shadow-xs/sm/md/lg` plus the functional `shadow-drawer/-floating/-tile-selected`), easing (`ease-out-quart/-quint/-expo`).

Tokens auto-generate utilities: `bg-surface`, `text-accent`, `border-border`, `font-mono`, `text-base`, `rounded-sm`.

### Spacing scale is dynamic — use plain numbers, not brackets

v4 generates `h-N`/`w-N`/`p-N`/`m-N`/`gap-N` for any integer N off the `--spacing: 0.25rem` base (4px). Multiply your px value by 0.25 to get N.

| px | utility |
|---|---|
| 4 | `h-1` |
| 8 | `h-2` |
| 24 | `h-6` |
| 36 | `h-9` |
| 44 | `h-11` |
| 100 | `h-25` |
| 200 | `h-50` |
| 260 | `w-65` |
| 400 | `w-100` |

Only reach for `h-[37px]` when the value is genuinely off the 4px grid (almost never; if a design has one, push back on the design).

### Arbitrary values — v4 syntax

```html
<!-- CSS variable reference: parentheses (auto-wrapped in var()) -->
<div class="bg-(--color-accent)">

<!-- Literal arbitrary value that isn't on-scale: square brackets -->
<div class="grid-cols-[1fr_2fr_1fr]">

<!-- Setting a custom property inline: square brackets -->
<div class="[--local-gap:1rem] p-(--local-gap)">
```

Old `bg-[--x]` syntax is gone. Parens for CSS var references, brackets for literals + inline prop-setting.

### Hairlines + soft elevation

- `border-b border-border` between regions (rows, cards) for close-range separation
- `shadow-xs/sm/md/lg` for elevation (panels, drawers, popovers sitting above the page); neutral zinc shadows only, never warm or colored
- No gradients

### Fixed chrome dimensions

| Surface | px | utility |
|---|---|---|
| Toolbar | 44 | `h-11` |
| StatusBar | 24 | `h-6` |
| Sidebar | 260 | `w-65` |
| DetailDrawer | 400 | `w-100` |
| PlanDrawer | 380 | `w-95` |
| MatchFinder left | 440 | `w-110` |
| AssetPreview panel | 200 | `h-50` |
| Tile min | 100 | `h-25` |

Never override. If a design looks cramped, the design is wrong and we escalate, not pad.

### The accent rule

`--color-accent` (`#18181b`, ink) appears ONLY on:
1. Currently selected items (tile outline, tree row left bar, tab underline)
2. Primary action buttons (one per screen), fill with `bg-accent` + `text-on-accent` (white)
3. Focus rings
4. The dot in the pika mark and source-indicator dots

Never as decoration. Never as a hover color (use `accent-hover` for hover/pressed of accent-filled elements). Never on an icon unless it's indicating selection.

For selected rows/tiles where a full ink fill is too heavy, use `bg-accent-bg` + `text-accent-text` for a tinted selection state plus an ink edge.

The accent is ink, so it never competes with the data. It is the only "do this / you are here" signal. Other named families cover other meanings, never overlap:
- `info` (blue): observe/preview/links: Match tab, "Preview migration", external link icons. Ink = "do this", blue = "look at this".
- `ok`: success/ready (daemon ready, scan done). Never for selection.
- `warn`: pending/stale (DROPPED chip, stale index). Text/icon on `warn-bg`, never solid fill.
- `danger`: destructive/unused (`0 refs` chip, delete actions, CANONICAL marker).

### Typography

- UI and display: `font-sans` (Hanken Grotesk)
- Paths, hashes, counts, code, kbd hints: `font-mono` (DM Mono)
- Both loaded via `next/font` in `app/layout.tsx`; `@theme` references `--font-hanken` / `--font-dm-mono`
- Numeric columns: add `tabular-nums` for alignment
- Balanced size scale from `@theme` (body `text-base` 14px, up to `text-3xl` 40px and `text-hero` 60px for pushed surfaces). Always use these tokens, never arbitrary brackets.

### Icons (UI chrome)

- Import from `lucide-react` per-icon for tree-shaking: `import { Search, Folder } from "lucide-react"`
- Default size on Lucide icons: `<Search size={14} strokeWidth={1.5} />`
- Lucide is for OUR chrome (toolbar, tree, actions). The indexed user assets are rendered via `/api/preview/:id`, never imported.

## Architecture boundaries (do not cross)

```
UI (app/, components/)
    │ fetch via TanStack Query / SSE
API (app/api/**)
    │ Drizzle queries
Storage (lib/db/)
    │ drizzle-kit migrations
Indexer (lib/indexer/, scripts/pigmento.ts)
```

- **UI imports from `lib/db/` and `lib/indexer/` are type-only** (`import type`). Runtime data flows exclusively via TanStack Query → `app/api/**`.
- **Only the indexer scans the source tree.** API handlers may `stat` a path to validate it, and serve a single asset via `/api/preview/:id`; none of them walk directories.
- **One writer:** the indexer (assets, usages, clusters, fts, `index_runs`), plus `POST /api/sources` for the source row. Nothing changes images in the user's repo; cleanup plans live in the browser and leave it as text. Pigmento writes only two things into a repo: `pigmento init` adds its own block to `CLAUDE.md` / `AGENTS.md`, and the CLI and MCP server keep their index in `data/`.
- **Cross-process exclusion lives in SQLite.** The `index_runs` partial unique index is the lock; the in-process `globalThis` registry holds live handles only. Never add a JS-only guard for something a second process can race.
- **Every UI-facing query must hit an index.** Drizzle gives you type-safe query builders; if the compiled SQL has an unindexed scan on a >1k-row table, it's a bug.
- **Any list > 200 rows is virtualized** with `@tanstack/react-virtual`.

## Data layer (Drizzle)

- Schema lives at `lib/db/schema.ts`. One `pgTable`-style definition per table. Relationships defined via `relations()` for type-inferred joins.
- Migrations generated with `pnpm db:generate`, applied with `pnpm db:migrate`.
- Queries live in `lib/db/queries/{domain}.ts`. One exported function per use case. Never compose queries inline inside route handlers.
- Connection singleton at `lib/db/client.ts`: `drizzle(new Database(dbPath), { schema })` + `PRAGMA journal_mode = WAL`.
- Prefer Drizzle's query API (`db.query.assets.findMany({...})`) over raw SQL. Drop to raw `sql\`...\`` only for FTS5 (not supported natively by Drizzle) and for `PRAGMA`.
- Transactions: `db.transaction((tx) => { ... })`. Always wrap bulk writes.

## Data fetching (TanStack Query)

- `QueryClientProvider` at `app/providers.tsx`. One client per app.
- Query keys are tuples, hierarchical, typed via a key factory in `lib/queries/keys.ts`:
  ```ts
  export const qk = {
    sources: ["sources"] as const,
    tree: (sourceId: number) => ["tree", sourceId] as const,
    folder: (path: string) => ["folder", path] as const,
    asset: (id: number) => ["asset", id] as const,
    usages: (id: number) => ["asset", id, "usages"] as const,
  };
  ```
- One `use*()` hook per query, colocated with the component that first consumes it, then promoted to `lib/queries/` if reused.
- Mutations (re-index, add source, match) use `useMutation` with explicit `onSuccess` invalidation of the relevant keys.
- Never call `fetch` directly in components. Always through a `useQuery`/`useMutation` wrapper.
- `staleTime` defaults to `Infinity` for index data (it only changes when the indexer runs); `/api/status` is SSE, not polled.

## UI state (zustand)

Client-only state (selected view, drawer open, bounding-boxes toggle, filters, search string) lives in `useExplorerStore` (`lib/store.ts`). Persist via zustand's `persist` middleware to `localStorage` under key `pigmento:ui`. Exclude transient state (current hover, active keystroke) from persistence.

## "Add source" UX

Three entry points, all supported:
1. **Drag a folder onto the EmptyState** (webkitdirectory input via a hidden `<input type="file" webkitdirectory>`)
2. **Paste an absolute path** into a text input, validated server-side
3. **CLI**: `pigmento source add <path> [--label <name>]`

All three funnel into `POST /api/sources` which resolves + validates + kicks off an index.

## Directory layout

```
app/
  layout.tsx        Root HTML + fonts; wraps every route in <Shell> chrome
  providers.tsx     "use client" — QueryClientProvider
  globals.css       Tailwind @import + @theme tokens
  page.tsx          The whole app: grid or match
  api/**            Route handlers, zod-validated
components/
  Shell.tsx (shared chrome + gating), Toolbar.tsx, CommandPalette.tsx, ShortcutLayer.tsx
  actions/ brand/ tree/ grid/ detail/ match/ plan/ empty/ indexing/ primitives/
lib/
  hooks/            useSelectedSource, useDebounce, useHotkeys, useMediaQuery
  config/           zod schema + jiti loader
  db/
    schema.ts       Drizzle table definitions
    client.ts       Singleton + WAL
    queries/        Per-domain query functions
    migrations/     Generated by drizzle-kit
  indexer/          scan, hash, phash, meta, svg, color, usage, cluster-hash, fts
  match/            signature, find
  mcp/              stdio server, find_similar_asset, init block
  plan/             schema, build, prompt, export
  queries/          TanStack query key factory + shared hooks
  store.ts          zustand store
scripts/pigmento.ts     CLI entry (commander), binary name `pigmento`
drizzle.config.ts
biome.json
data/               sqlite + uploads (gitignored)
pigmento.config.ts
```

**Navigation model.** One route, `/`. `store.imagesView` switches between grid and match. `layout.tsx` mounts `<Shell>` once (sidebar, toolbar, drawers, source and index gating).

## Commands

- `pnpm dev` — Next dev (Turbopack)
- `pnpm build && pnpm start`
- `pnpm index` — `tsx scripts/pigmento.ts index`
- `pnpm index:full` — drop caches, re-scan everything
- `pnpm pigmento <cmd>` — general CLI (`status`, `source add <path>`, `match <file>`, `mcp`, `init`)
- `pnpm db:generate` — drizzle-kit generate (new migration from schema diff)
- `pnpm db:migrate` — drizzle-kit migrate (apply pending migrations)
- `pnpm db:studio` — drizzle-kit studio (web UI for inspecting DB)
- `pnpm typecheck` — `tsc --noEmit`
- `pnpm lint` — `biome check .`
- `pnpm fmt` — `biome format --write .`

## Coding rules (in addition to `~/.claude/rules/*`)

- No em-dashes (use commas, colons, semicolons, or restructure)
- **Cross-module imports go through the `@/` alias**, not relative `../` walks. `@/*` is mapped to the project root in `tsconfig.json`. Short in-directory imports (`./Sibling`, `../parent`) are fine — but any path climbing out of the current feature (e.g. from `components/detail/` into `lib/` or `app/`) MUST use `@/lib/...`, `@/components/...`, `@/app/...`. Never write `"../../../lib/..."`.
- No comments unless the WHY is non-obvious. Never explain WHAT the code does.
- Immutable data. No mutation of objects; spread and return new.
- Files < 400 lines. Functions < 50 lines. Prefer many small files.
- No nested ternaries. Use `if/else` or early returns.
- No `console.log` in committed code.
- API responses follow `ApiResponse<T>` from `~/.claude/rules/patterns.md`.
- All user input validated with zod at the API boundary.
- No mocking the DB in tests (when we add tests). Integration tests hit a real `data/test.db` seeded by a fixture.

## When adding a new UI primitive

1. Is there a Radix primitive? Use it (unstyled, then style with Tailwind).
2. Is the design custom enough that a raw `<button>`/`<div>` with Tailwind is clearer? Use that.
3. Do NOT install a new component library to solve one button.

## When adding a new indexer stage

1. Write the pure function in `lib/indexer/<stage>.ts` with a typed input and output.
2. Add the stage to `lib/indexer/run.ts` as a sequenced step, writing inside a `db.transaction()`.
3. If new columns are needed: add to `lib/db/schema.ts`, then `pnpm db:generate && pnpm db:migrate`.
4. Update `lib/db/queries/*.ts` with any new query that reads the field.
5. Run `pnpm pigmento index --full` against a real repo to verify end-to-end.

## When adding a new API route

1. Define zod input schema at the top of the route file.
2. Import the query function from `lib/db/queries/*.ts`; never compose Drizzle calls inline.
3. Wrap response in `ApiResponse<T>`: `{ success: true, data: ... }` or `{ success: false, error: ... }`.
4. Add a matching `useQuery` hook in the caller component or `lib/queries/`.

## Verification before calling a change done

1. `pnpm typecheck && pnpm lint && pnpm test` clean
2. `pnpm dev` renders; manually walk the affected screens
3. For DB changes: `pnpm db:studio` and verify counts/indexes, or `sqlite3 data/pika.db`
4. For indexer changes: `pnpm pigmento index --full` against a real repo
5. Pixel check: chrome heights match tokens; accent only on selection/primary/focus

## Git workflow (PRs, not direct pushes)

- **Never push directly to `master`.** Branch from up-to-date `origin/master`
  (`git fetch origin && git switch -c <kebab-name> origin/master`), push the
  branch, and open a PR with `gh pr create`. Master lands only via merged PRs.
- Plain descriptive branch names, no username prefix (`~/.claude/rules/workflow-guardrails.md`).
- Rebase on current `origin/master` before opening/updating the PR.
- (Adopted 2026-07-23, replacing the earlier per-phase commit-and-push-to-master flow.)

## Never do

- Push directly to `master` — open a PR instead (see Git workflow above)
- Start a dev server unprompted (from `~/.claude/rules/workflow-guardrails.md`)
- Install a component library other than Radix Primitives + cmdk + lucide-react
- Add CSS-in-JS runtime libraries
- Add ESLint or Prettier (we use Biome)
- Write `style={{}}` inline except in test/sandbox files
- Bypass the API layer from UI code
- Bypass Drizzle by hand-writing SQL strings (except for FTS5 / `PRAGMA`)
- Hash or rasterize indexed images at request time; the indexer stores what a query needs
- Add a `tailwind.config.js` — v4 config lives in CSS via `@theme`
- Use em-dashes
