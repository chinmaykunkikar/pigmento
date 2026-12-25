# pigmento

> Do we already have this icon?

Pigmento reads every image in a codebase, so you can check for one before you
add another. Paste an icon and it tells you whether the project already has it,
lays yours over the closest one, and shows where that file is used.

Local-first. Runs on your machine. Nothing is uploaded. The MCP server for coding
agents (`pigmento mcp`) is local stdio only: no network listener, no remote transport.

```
local-first · macos · linux · windows · MIT
```

## What it does

- Scans every image and icon file under one or more local folders.
- Finds exact copies by content, look-alikes by how they are drawn, and images with similar names or meanings.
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

The app opens at `http://localhost:9900`. Add more projects from the menu at the top left, or via the CLI.

## In the app

One page. Every image in the project is on the left.

- **Type a name.** It also finds other words for the same thing: "bin" finds `trash.svg`.
- **Give it a picture.** Paste or drop an icon, a screenshot, or SVG or JSX code. You get a verdict, the closest files, and the two drawings laid over each other. Drag to pull them apart.
- **Click an image** for its exact copies, other sizes and styles, look-alikes, similar names, and the lines of code that mention it. `Enter` copies its path.
- **See the leftovers.** Two buttons show the images saved more than once and the ones no code mentions.
- **Plan a cleanup.** Collect copies to merge and images to review, then copy the plan as a prompt, JSON, CSV or YAML. Pigmento never changes your images itself.

## For coding agents

`pigmento mcp` serves one tool, `find_similar_asset`: given an image file, it returns a verdict (`same`, `near`, `drawn`, `named`, `close` or `none`) and the closest images already in the repo. `pigmento init` adds a short note to `CLAUDE.md` or `AGENTS.md` telling agents to call it before adding an icon.

## Stack

| | |
|---|---|
| Runtime | Node 24, pnpm 10 |
| App | Next 16 App Router, React 19, TypeScript strict |
| Styling | Tailwind CSS v4 (CSS-first config) + Radix Primitives |
| Data | SQLite via better-sqlite3 with WAL, Drizzle ORM |
| Indexing | sharp (one thumbnail and one shape fingerprint per image), xxhash-wasm (content hash) |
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
pnpm pigmento match <file>      # check a file against the project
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

MIT. See [`LICENSE`](./LICENSE). Icon data from other projects is listed in [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md).
