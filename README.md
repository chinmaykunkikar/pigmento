# pigmento

> Do we already have this icon?

Pigmento indexes every image in a codebase, so you can check for one before you
add another. Drop in a picture and it shows the closest images you already have,
where each one lives, and how many places use it.

Local-first. Runs on your machine. Nothing is uploaded. The MCP server for coding
agents (`pigmento mcp`) is local stdio only: no network listener, no remote transport.

```
local-first · macos · linux · windows · MIT
```

## What it does

- Scans every image and icon file under one or more local folders.
- Finds exact copies by content, look-alikes by how they are drawn, and images with similar names.
- Shows where each image is referenced in your code and styles, and which ones nothing references.
- Collects copies to merge and images to review into a cleanup plan you can paste into any coding agent.
- Lets coding agents run the same search before they add an icon.

Icons written as code (inline SVG components) and icon packages are not indexed yet.

## Quick start

Prerequisites: Node 24, [pnpm 10](https://pnpm.io). On macOS, if you have libvips installed via Homebrew, prefix `pnpm install` with `SHARP_IGNORE_GLOBAL_LIBVIPS=1`.

```sh
git clone https://github.com/chinmaykunkikar/pigmento.git
cd pigmento
pnpm install
pnpm pigmento source add /path/to/your/repo
pnpm pigmento index
pnpm dev
```

The app opens at `http://localhost:9900`. Add more sources from the sidebar at any time, or via the CLI.

## In the app

**Grid.** Every image in the repo. Filter by folder, file type, unused, or search. Click one to see its exact copies, look-alikes, and references.

**Match.** Drop or paste an image and see whether the repo already has it.

**Plan.** Queue exact copies to merge, or select images to flag for review, then copy the plan as a prompt, JSON, CSV, or YAML. Pigmento never changes your images itself.

## For coding agents

`pigmento mcp` serves one tool, `find_similar_asset`: given an image file, it returns the closest images already in the repo. `pigmento init` adds a short note to `CLAUDE.md` or `AGENTS.md` telling agents to call it before adding an icon.

## Stack

| | |
|---|---|
| Runtime | Node 24, pnpm 10 |
| App | Next 16 App Router, React 19, TypeScript strict |
| Styling | Tailwind CSS v4 (CSS-first config) + Radix Primitives + cmdk |
| Data | SQLite via better-sqlite3 with WAL, Drizzle ORM |
| Indexing | sharp (dimensions, raster, perceptual hash), xxhash-wasm (content hash) |
| Search | SQLite FTS5 |
| Lint/format | Biome (one tool) |

UI never imports from `lib/db/` or `lib/indexer/`; everything goes through `app/api/**` via TanStack Query. The indexer is the only writer. See [`CLAUDE.md`](./CLAUDE.md) for the engineering rules and [`DESIGN.md`](./DESIGN.md) for the design system.

## Configuration

`pigmento.config.ts` at the repo root:

```ts
import type { Config } from "./lib/config/schema";

const config: Config = {
  codeRoots: ["./src", "./app", "./pages", "./layouts"],
  extensions: ["svg", "png", "jpg", "jpeg", "webp", "gif"],
  ignore: ["**/node_modules/**", "**/.next/**", "**/.nuxt/**", "**/dist/**"],
  usage: { maxHitsPerAsset: 50 },
};

export default config;
```

## Commands

```sh
pnpm dev                        # next dev on :9900
pnpm build && pnpm start        # production build
pnpm pigmento source add <path>
pnpm pigmento source list
pnpm pigmento index [--full]
pnpm pigmento status
pnpm pigmento match <file>      # find near-matches for a file
pnpm pigmento mcp               # MCP server for coding agents
pnpm pigmento init              # add the agent note to CLAUDE.md / AGENTS.md
pnpm db:generate                # drizzle-kit generate from schema diff
pnpm db:migrate                 # apply pending migrations
pnpm db:studio                  # web UI for the SQLite store
pnpm typecheck
pnpm lint
pnpm test
pnpm fmt
```

## Contributing

See [`CONTRIBUTING.md`](./CONTRIBUTING.md). The short version: TypeScript strict, Biome clean, no em-dashes, immutable data. Open issues and PRs against `master`.

## License

MIT. See [`LICENSE`](./LICENSE).
