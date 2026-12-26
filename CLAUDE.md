# Pika — project instructions

Local-first developer tool that answers one question about a codebase: do we already have this icon, picture or colour? It indexes image files, finds exact copies and look-alikes, reads the colours in the code, and shows where each one is used.

**Scope (narrowed 2026-12-24, colours added back 2026-12-26).** Images, and the colours in the code: which have a name, which name to use, and where. Typography, spacing, coverage scores, the poster, running agents from the app, renaming files in the user's repo, and CLIP matching were removed. Don't bring them back without asking; `git log` has the code.

**Test repo**: `~/tribe/cohort-live-web` (Nuxt project with many images). Treat it as read-only.

## Design Context

### Users

Developers about to add an icon who want to know whether one like it is already in the repo, and the coding agents that add icons for them. Frontend leads cleaning up an icon folder use the same index to find copies and unused files.

### The page

One page with three tabs (Icons, Pictures, Colours), approved 2026-12-24: narrow down, pick, compare. `DESIGN.md` is the reference for colour, type, motion, wording and keyboard; read it before changing anything visible. In short:

- White, soft grey and near-black. The project's own icons and colours are the colour. Orange (`yours`) and blue (`theirs`) belong to the overlay only.
- Usable before clever. Nothing may cover, move or delay the icon someone is pointing at.
- Animation runs at 60fps or better, and only when it shows where something came from.
- Precomputed, never lazy: the indexer stores what a query needs, and the page never draws or hashes an indexed image on request.
- WCAG AA contrast, visible focus, everything reachable by keyboard, reduced motion respected.

## Stack (verified 2026-12-26; re-check current before any phase start)

- **Node 24 LTS**, also the minimum for people who install it (`engines`). `@types/node` stays on 24 to match
- **pnpm 10.33.1** (package manager)
- **Next.js 16.5.3** App Router, TypeScript strict
- **TypeScript 7.1** (no `baseUrl` in tsconfig; `paths` resolve relative to the config file)
- **React 19.3.1**
- **Tailwind CSS v4.3.5** (CSS-first config, no JS config file)
- **Radix Primitives** for Dialog, DropdownMenu, ScrollArea
- **`lucide-react`** for UI chrome icons (NOT for the indexed assets, which are user-owned)
- **`drizzle-orm` 0.45** + **`drizzle-kit` 0.31** for SQLite access and migrations
- **`better-sqlite3` 13** + WAL (driver under Drizzle; ships its binaries)
- **`@tanstack/react-query` v5** for all client-side server state
- **`zustand` 5** for UI-only client state (selection, toggles, open/closed), not React Context
- **`sharp` 0.35** (thumbnails and shape fingerprints), **`xxhash-wasm`** (content hash)
- **`zod` 4** (config + API validation)
- **`commander`** (CLI), **`tsx`** (runner), **`jiti`** (TS config loader), **`p-limit`** (bounded concurrency)
- **Biome 2.6** (lint + format, single tool; Markdown, CSS and SVG are left out)
- **Vitest 5** (tests)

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
- **pnpm approves**: pnpm 10 blocks native postinstalls by default. `package.json` declares `pnpm.onlyBuiltDependencies: ["sharp", "esbuild"]`.
- **Security overrides**: `package.json` `pnpm.overrides` forces `esbuild >=0.28.1` for drizzle-kit's legacy `@esbuild-kit/*` loader. Remove it when drizzle-kit drops that loader.

## Styling rules (Tailwind v4)

### Tokens live in `app/globals.css` via `@theme`

`app/globals.css` is the single source of truth for every colour, font, type size, shadow, breakpoint and easing. Read `@theme` before naming any value, and don't copy hex values into docs.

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

### Icons (UI chrome)

- Export the Lucide icons the chrome uses from `components/icons.tsx`.
- Lucide is for OUR chrome. The indexed user assets are rendered via `/api/preview/:id`, never imported.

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
- **Only the indexer scans the source tree.** API handlers may `stat` a path to validate it, serve a single asset via `/api/preview/:id`, and read the code lines the index already points at (`/api/tidy`); none of them walk directories. The exception is finding a project to add (`/api/projects`, `/api/folders`), which reads folder names and dates, never what is in a file.
- **One writer:** the indexer (assets, pictures, usages, palettes, `index_runs`), plus `lib/projects.ts` for adding and removing projects. The user's choices about copies (`decisions`) are the exception: `POST /api/tidy` saves them, and the indexer adds what is left to do. Nothing changes images or code in the user's repo; a merge leaves Pigmento as text for the user's agent. The only thing Pigmento writes into a repo is the block `pigmento init` adds to `CLAUDE.md` / `AGENTS.md`. The page, CLI and MCP server share one index, `~/.pigmento/pigmento.db` (`PIGMENTO_HOME` moves it).
- **Cross-process exclusion lives in SQLite.** The `index_runs` partial unique index is the lock; the in-process `globalThis` registry holds live handles only. Never add a JS-only guard for something a second process can race.
- **Every UI-facing query must hit an index.** Drizzle gives you type-safe query builders; if the compiled SQL has an unindexed scan on a >1k-row table, it's a bug.
- **Never mount hundreds of rows at once.** The wall is a canvas, tiles stop at 160, and long lists add 48 rows at a time as you scroll.

## Data layer (Drizzle)

- Schema lives at `lib/db/schema.ts`. One `pgTable`-style definition per table. Relationships defined via `relations()` for type-inferred joins.
- Migrations generated with `pnpm db:generate`. `getDb()` applies them, so nobody runs a migration by hand.
- Queries live in `lib/db/queries/{domain}.ts`. One exported function per use case. Never compose queries inline inside route handlers.
- Connection singleton at `lib/db/client.ts`: one index per machine, in `~/.pigmento`, WAL mode.
- Prefer Drizzle's query API (`db.query.assets.findMany({...})`) over raw SQL. Drop to raw `sql\`...\`` only for `PRAGMA` and for expressions the builder lacks.
- Transactions: `db.transaction((tx) => { ... })`. Always wrap bulk writes.

## Data fetching (TanStack Query)

- `QueryClientProvider` at `app/providers.tsx`. One client per app.
- Query keys are tuples, hierarchical, typed via a key factory in `lib/queries/keys.ts`:
  ```ts
  export const qk = {
    sources: ["sources"] as const,
    stock: (sourceId: number) => ["stock", sourceId] as const,
    similar: (assetId: number) => ["asset", assetId, "similar"] as const,
    sets: (sourceId: number) => ["sets", sourceId] as const,
  };
  ```
- One `use*()` hook per query, colocated with the component that first consumes it, then promoted to `lib/queries/` if reused.
- Mutations (re-index, add source, match) use `useMutation` with explicit `onSuccess` invalidation of the relevant keys.
- Never call `fetch` directly in components. Always through a `useQuery`/`useMutation` wrapper.
- `staleTime` defaults to `Infinity` for index data (it only changes when the indexer runs); `/api/status` is SSE, not polled.

## UI state

`useExplorerStore` (`lib/store.ts`) keeps what survives a reload: the selected project, in `localStorage` under `pigmento:ui` (and, once, the merges carried over from the cleanup plan of older versions). Choices about copies are in the database. What is on screen (the trail of views, the chosen image, the overlay) lives in `lib/search/useSearch.ts` and is never saved. Every async step there checks `turn`, so an older answer can't replace a newer one. The Colours tab has its own trail in `lib/colour/views.ts`: pure functions, used by `useColours`.

## Adding a project

`ProjectPicker` is the one place to add a project, in a dialog (`AddProject`) and on the first-run screen (`FirstProject`).

- `lib/find-projects.ts` lists folders with a `.git` or a `package.json`: three levels down from the home folder, and beside projects that were already added. It skips Desktop, Documents, Downloads and the like, because looking there makes macOS ask for permission. Git worktrees are left out until someone searches for them.
- A text that starts with `/`, `~` or a drive letter is a path. `/api/folders` completes it.
- `lib/choose-folder.ts` opens the macOS folder window from the server, which knows the real path. Never use a folder input in the page: browsers hide the path and ask to upload every file.
- `requireProject` guards every way in (the page, the terminal, the MCP server). A folder that holds other projects, or has no sign of being one, is refused with a 409; the page asks, and `--anyway` or "Add it anyway" adds it. Folders that were added before are never asked about again.
- Everything ends in `POST /api/sources`, which starts reading the folder. From the terminal: `pigmento [folder]`, or `pigmento source add <path>`.

## Directory layout

```
app/
  layout.tsx        Root HTML + fonts; wraps every route in <Shell> chrome
  providers.tsx     "use client" — QueryClientProvider
  globals.css       Tailwind @import + @theme tokens
  page.tsx          Loads the project's images, renders SearchScreen
  api/**            Route handlers, zod-validated
components/
  Shell.tsx         Decides between first run, indexing and the page
  search/           The page: bar, tabs, wall, matches, overlay, panel
  colours/          The Colours tab: wall, answers, lists, the merge
  tidy/             Tidying up copies: the round, the hand-over, the ending
  projects/         Choosing a project: the picker, its dialog, the first-run screen
  indexing/ brand/ primitives/
lib/
  search/           Names, groups, views, wording, keyboard, picture input
  colour/           Reading colours from code, sorting, answers, wording, plans, the trail
  wall/             Canvas walls: the icon grid, the colour treemap, saving a picture
  git/              What a branch adds and removes
  picker/           The rows of the project picker and its keyboard
  hooks/            useSelectedSource, useBatches, useCopying
  config/           zod schema + jiti loader
  db/
    schema.ts       Drizzle table definitions
    client.ts       Singleton + WAL
    queries/        Per-domain query functions
    migrations/     Generated by drizzle-kit
  indexer/          scan, hash, pictures, arrange, usage, written-path, pin, merges, colours
  match/            draw, kind, shape, compare, scene, known icons, verdict, find
  mcp/              stdio server, find_similar_asset, find_colour, init block
  tidy/             sets of copies, line changes, status, text for the agent, the round
  queries/          TanStack query key factory + shared hooks
  store.ts          zustand store
scripts/pigmento.ts     CLI entry (commander), binary name `pigmento`
drizzle.config.ts
biome.json
```

**Usage.** A line that names an image counts as a use only when it can be tied to one exact file: `written-path.ts` decides what kind of path the line holds, and `pin.ts` follows it from the code file, from the nearest `package.json` folder, or accepts it because nothing else has that name. Otherwise every image with the name gets it as "might be used" (`usages.sure` is false). A wrong use is worse than an open one, so when a line can be read two ways, leave it open. Never add the two counts together on screen, and never call an image unreferenced while it has either.

**Paths to copy.** The scan stores each sure path as the code has it (`usages.written`). `learnWays` in `lib/match/ways.ts` learns from those lines how this project turns a file's path into a written one, and gives null where the code uses relative paths or has no example. Each code file counts once per way, so one page full of links can't decide for the project. `suggestPlace` in `lib/match/place.ts` picks a folder and a name for a picture with no sure match, and gives null unless at least 60% of its nearest files (3 to 10 of them, the same type, all with or all without colour) share a folder. No suggestion is better than a wrong one. Tests and JSON files never count as an example.

**Copies.** `lib/tidy/sets.ts` rebuilds the sets of identical files from every reading; only the choice is stored (`decisions`, keyed by content hash). `statusOf` in `lib/tidy/status.ts` is the one place that says how far a set is. A merge is done when the copies are gone and no sure line leads to a deleted one, which `lib/indexer/merges.ts` checks on every index. The page and `pigmento plan` build the agent's text with the same `mergeBrief`. It must not mention a command that is not published yet.

**Matching.** `lib/match` is the only matcher; the page, `pigmento match` and the MCP tool all go through `matchPicture`. Every image is drawn at 96px and sorted into icon or picture (`kind.ts`), and the two are never compared with each other. Icons are ranked by shape fingerprint (`shape.ts`, `compare.ts`) and named with the help of `known.json` (Lucide and Phosphor drawings and tags, rebuilt with `node scripts/build-known.mjs`). Pictures are ranked by sliding one small grey copy over the other at several sizes (`scene.ts`). The limits are at the top of `verdict.ts`. If you change how a fingerprint is made or what counts as an icon, the stored ones no longer match: add a migration that clears `pictures` and `last_indexed_at`.

**Colours.** `lib/indexer/colours.ts` finds the code files (what git keeps, submodules too) and stores one finished `Palette` per project as JSON in `palettes`; the page sorts and searches it without asking again. The steps in `lib/colour`:

1. `read.ts` turns a file into a `Reading`: names defined, values typed, names used. `styles.ts` reads CSS, Sass, Less and Stylus, `classes.ts` Tailwind classes, `code.ts` everything else. Values in drawings, emails, data lists and rainbows are set `aside`.
2. `resolve.ts` and `tokens.ts` follow each name to its value in light and dark mode. The `:root` or `@theme` value wins over one theme's. A name only counts as usable in light mode if it is defined at the root, in a light or default theme, or by one selector that defines a whole palette (20 names). Otherwise it belongs to one component or theme, and is never offered.
3. `sort.ts` gives every colour one kind: `token` (has a shared name), `drift` (closer than `SAME`, ΔE2000 2, to a token that could replace it), `loose` (typed in several places) or `once`.
4. `swap.ts` decides whether a name may replace a typed value, `missing.ts` which names nothing defines and which tokens have no reference.

A false claim costs more than a missed one. `canSwap` only says yes when the name does the same job, is used in at least two files, works in the same package and mode, and can be read in that file (a Sass name never goes into a template or a `--name`, and a CSS name never into a Sass function). A name counts as missing only after its fallback, the imported stylesheets (`lib/indexer/imported-styles.ts`), names that code sets piece by piece and Tailwind's own list were checked. Where an imported stylesheet can't be found, nothing in that package is called missing, and the page and `check` say so. Values that can't read a CSS name (canvas, web manifests, `<link>`, link-preview images) are never offered one. When you change a rule, compare before and after on a few real projects, and look at every difference.

`repeats.ts` finds one shade defined twice. Most tokens that look alike are meant to: a hover shade next to its default, or `--text-default` next to the grey it uses. So it compares only plain shades (`-600`, `-n500`, `-grey-73`, white, black) from different scales in the same package, with typed values that match in light and dark mode. The plan points the repeat at the shade used most and changes nothing else.

The page and `find_colour` both answer through `answerFor`. The name for each job is the one used most for it, unless its own name says another job; a Sass name needs twice the uses of a CSS one, because it works only in files that load it. An agent acts on `writeAs` without looking, so leave it null whenever the name is a guess: nothing uses it yet, or it is not used for that job. If you change what a palette stores, add a migration that clears `last_indexed_at`.

`pigmento check` (`lib/colour/branch.ts`) reads the project fresh, without the index, and keeps what sits on lines the branch added. A value counts only if the branch types it more often than it removes it, so moving or editing a line never blames anyone for an old colour. It reports and exits 0; only `--strict` fails, because some hits are deliberate and there is no way to mark them.

Known gaps: Tailwind's default palette classes (`bg-red-500`), and uses of colours that a JS theme file exports.

## The npm package and the downloads

`npx pigmento` is `dist/cli.js` plus `dist/app`, a standalone Next build that `scripts/page.ts` starts on 127.0.0.1. `npm pack` builds both (`scripts/build-cli.mjs`).

The page runs in the background, one per `PIGMENTO_HOME`. `page.json` there holds its port and process id, and `page.log` what it printed. A process is stopped only when the page on that port reports the same id, so an old `page.json` can never end something else. A page left over from another version is replaced on the next `pigmento`. API routes load a project's config with `loadOwnConfig`, never `loadConfig`: any account on the computer can call them, and a config file is code.

`install.sh` is for people without Node, on macOS and Linux. `scripts/bundle.mjs` builds what it downloads: the npm package, its dependencies and a Node binary for each system, plus `SHA256SUMS`. It installs to `~/.pigmento/app` and links `~/.local/bin/pigmento`. It never edits shell settings. To release, run it on a Mac and attach everything in `bundles/` to the GitHub release; `install.sh` always takes the latest published one. Raise `NODE` in `bundle.mjs` with each release.

- `dependencies` is what a user's machine installs. Anything only the page needs goes in `devDependencies`, because the page ships prebuilt.
- `sharp` and `better-sqlite3` are never copied into `dist/app`; npm installs them for the user's machine.
- No dependency may need an install script: npm 12 blocks them, and `npx pigmento` would not start.
- `proxy.ts` refuses API requests from other websites and other hosts. Keep it: the API can read any project folder.
- Nothing runs on GitHub for a PR or on `master`. Before publishing, run `node scripts/smoke.mjs <package.tgz>` and `node scripts/smoke.mjs --bundles bundles` by hand. Publish only when Chinmay says so.

## Commands

- `pnpm dev` — Next dev (Turbopack)
- `pnpm build && pnpm start`
- `pnpm index` — `tsx scripts/pigmento.ts index`
- `pnpm index:full` — drop caches, re-scan everything
- `pnpm pigmento <cmd>` — general CLI (`stop`, `status`, `source add <path>`, `source remove <id>`, `match <file>`, `plan`, `check`, `mcp`, `init`)
- `pnpm db:generate` — drizzle-kit generate (new migration from schema diff)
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
3. If new columns are needed: add to `lib/db/schema.ts`, then `pnpm db:generate`.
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
3. For DB changes: `pnpm db:studio` and verify counts/indexes, or `sqlite3 ~/.pigmento/pigmento.db`
4. For indexer changes: `pnpm pigmento index --full` against a real repo
5. Visual check against `DESIGN.md`, including a phone width and keyboard only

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
- Install a component library other than Radix Primitives + lucide-react
- Add CSS-in-JS runtime libraries
- Add ESLint or Prettier (we use Biome)
- Write `style={{}}` inline except in test/sandbox files
- Bypass the API layer from UI code
- Bypass Drizzle by hand-writing SQL strings (except for `PRAGMA`)
- Hash or rasterize indexed images at request time; the indexer stores what a query needs
- Add a `tailwind.config.js` — v4 config lives in CSS via `@theme`
- Use em-dashes
