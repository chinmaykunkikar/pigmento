# pigmento

> Do we already have this icon? And this colour?

Pigmento reads every image and every colour in a codebase, so you can check for
one before you add another. Paste an icon and it tells you whether the project
already has it, lays yours over the closest one, and shows where that file is
used. Paste a colour and it tells you which name to use.

![A pasted bell icon laid over the closest icon in n8n, with the verdict "n8n may have it, drawn differently"](./docs/screenshots/icon.webp)

Local-first. Runs on your machine. Nothing is uploaded. The MCP server for coding
agents (`pigmento mcp`) is local stdio only: no network listener, no remote transport.

```
local-first · macos · linux · windows · MIT
```

## What it does

- Scans every image and icon file under one or more local folders.
- Finds exact copies by content, look-alikes by how they are drawn, and images with similar names or meanings.
- Shows where each image is referenced in your code and styles, and which ones nothing references.
- Walks you through the copies one set at a time. You choose which file stays, your coding agent makes the change, and Pigmento reads the code again to confirm it.
- Reads the colours in your styles, components and theme files: which have a name, which are typed out by hand, and which are so close to a token that nobody could tell.
- Lets coding agents ask the same questions before they add an icon or type a colour.

Icons written as code (inline SVG components) and icon packages are not indexed yet.

## Quick start

On macOS or Linux, install it with one line. It brings its own copy of Node, so nothing else is needed:

```sh
curl -fsSL https://github.com/chinmaykunkikar/pigmento/releases/latest/download/install.sh | sh
```

Then, inside any project:

```sh
pigmento
```

With [Node](https://nodejs.org) 24 or newer, on Windows too, `npx pigmento` does the same without installing anything.

It reads the project's images and opens the page in your browser. Run it in another project to add that one too. The page keeps running in the background; `pigmento stop` ends it, or `npx pigmento stop` if you didn't install it. Only this computer can open it, but that includes other accounts on it.

Everything is kept in `~/.pigmento`, and Pigmento doesn't write anything into your project. To update, run the install line again. To remove it, run `pigmento stop`, then delete `~/.pigmento` and `~/.local/bin/pigmento`.

## In the app

One page. Every image in the project is on the left, in two tabs: **Icons**, and **Pictures** for illustrations, photos, screenshots and backgrounds. A third tab, **Colours**, does the same for the colours in your code.

- **Type a name.** It also finds other words for the same thing: "bin" finds `trash.svg`.
- **Give it a picture.** Paste or drop an icon, a screenshot, or SVG or JSX code. You get a verdict and the closest files. Icons are laid over each other; drag to pull them apart. Pictures are found even after they were resized, cropped or recoloured, and shown side by side.
- **Click an image** for its exact copies, other sizes and styles, look-alikes, similar names, and the lines of code that mention it. `Enter` copies its path the way your code writes it, such as `~assets/icons/bell.svg`, or the file's own path where the code uses relative ones.
- **No match?** When most of the nearest files are in one folder, Pigmento suggests saving yours there, named like the files around it.
- **Tidy up copies.** Open the duplicates and go through them with the keyboard: `Enter` keeps the suggested file, `S` leaves a set separate. **Pick the best** settles every likely set at once, and you can still change any of them. Every line that has to change is shown before you decide. Then copy the text for your coding agent, and press **Check the code** when it is done. Whatever doesn't match yet is listed.
- **Check what nothing references.** Copy the list and ask your agent to look into each file before anything is deleted.

![Every colour in n8n on one wall, with counts of tokens, drifting, hard-coded and one-off colours](./docs/screenshots/colours.webp)

In **Colours**:

- **Paste a colour** in any CSS form, on any tab. You see whether the project has it or one you couldn't tell apart, and the name to use for text, backgrounds and borders. **See where it's used** adds the lines of code and what the name turns into in dark mode.
- **See what drifted.** Colours typed by hand that are almost a token are listed with the token beside them. Untick any you want to keep, press **Merge them**, and paste the plan to your coding agent.
- **Worth fixing** lists names the code asks for that nothing defines, places that type out a value that has a name, tokens that repeat another one, and tokens with no reference.
- **Save as a picture** keeps the whole wall as an image.

**Before you merge**, run `pigmento check`. It compares your branch, including work you haven't committed, with the main one, and lists only what you added: values that already have a name, names nothing defines, and colours that are new to the project. Older ones are left alone. It reads the code directly, so it also works in CI:

```yaml
- uses: actions/checkout@v4
  with:
    fetch-depth: 0
- run: npm ci
- run: npx -y pigmento check --strict
```

`--strict` fails the job when a colour has a name or a name isn't defined. New colours are only listed.

It reads CSS, Sass, Less, Stylus, Tailwind, JS, TS, JSX, Vue, Svelte, Astro and HTML. Tailwind's default palette (`bg-red-500`) and colours used through a JS theme file aren't counted yet.

Pigmento never changes your images or your code itself.

## For coding agents

Connect Pigmento to your agent as an MCP server. For Claude Code:

```sh
claude mcp add pigmento -- pigmento mcp
```

Without installing it, use `npx -y pigmento mcp` after the `--`.

It has two tools.

`find_similar_asset` takes an image file. It returns a verdict (`same`, `near`, `drawn`, `named`, `close` or `none`) and the closest images already in the project, each with the path your code would use. When nothing matches for sure, it can also say where to save a new file and what to call it.

`find_colour` takes a colour value and what it is for: text, a background, a border or an icon. It returns the name to write, where that name is defined, what it turns into in dark mode, and a real line that uses it, so the agent writes it the way your code does. When no name fits for sure it says so and gives none.

`pigmento init` adds a short note to `CLAUDE.md` or `AGENTS.md` telling agents to call them before they add an icon or type a colour, and to run `pigmento check` when they are done.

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

None is needed. To change what Pigmento reads, add a `pigmento.config.ts` to the root of your project. These are the defaults:

```ts
export default {
  extensions: ["svg", "png", "jpg", "jpeg", "webp", "gif"],
  ignore: ["**/node_modules/**", "**/.next/**", "**/.nuxt/**", "**/dist/**"],
};
```

Add `codeRoots: ["../other-package"]` to look for references outside the project folder as well. Set `PIGMENTO_HOME` to keep the index somewhere other than `~/.pigmento`.

## Commands

```sh
pigmento [folder]               # read a project and open the page (--anyway for a plain folder)
pigmento stop                   # stop the page that runs in the background
pigmento match <file>           # check a file against the project you are in
pigmento plan                   # print the merges you chose, as text for a coding agent
pigmento check [branch]         # list the colours your branch adds that need a look
pigmento index [--full]         # read new and changed files in every project
pigmento status                 # list projects
pigmento source add <folder>    # add a project without opening the page
pigmento source remove <id>     # forget a project; its files are not touched
pigmento mcp                    # MCP server for coding agents
pigmento init                   # add the agent note to CLAUDE.md / AGENTS.md
```

## Working on Pigmento

Needs Node 24 and [pnpm 10](https://pnpm.io). On macOS, if you have libvips installed via Homebrew, prefix `pnpm install` with `SHARP_IGNORE_GLOBAL_LIBVIPS=1`.

```sh
git clone https://github.com/chinmaykunkikar/pigmento.git
cd pigmento
pnpm install
pnpm dev                        # http://localhost:9900
pnpm pigmento <command>         # the commands above, from source
pnpm typecheck && pnpm lint && pnpm test
pnpm db:generate                # new migration from a schema change
npm pack                        # build the package that npx installs
node scripts/bundle.mjs *.tgz   # build the downloads for install.sh (on a Mac)
```

## Contributing

See [`CONTRIBUTING.md`](./CONTRIBUTING.md). The short version: TypeScript strict, Biome clean, no em-dashes, immutable data. Open issues and PRs against `master`.

## License

MIT. See [`LICENSE`](./LICENSE). Icon data from other projects is listed in [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md).
