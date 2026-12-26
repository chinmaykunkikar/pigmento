import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { answerFor } from "@/lib/colour/answer";
import { ask, holdsColour, searchColours } from "@/lib/colour/ask";
import { type Book, openBook } from "@/lib/colour/book";
import { colourBrief } from "@/lib/colour/brief";
import type { Palette } from "@/lib/colour/palette";
import { readValue } from "@/lib/colour/value";
import { back, go, litBy, mergesIn, pick, topOf, type } from "@/lib/colour/views";
import { answerText, colourText } from "@/lib/colour/wording";
import { FailureLog } from "@/lib/indexer/attempt";
import { readColours } from "@/lib/indexer/colours";
import { layOutColours } from "@/lib/wall/treemap";

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "pika-colours-"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function write(files: Record<string, string>): void {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
}

async function read(files: Record<string, string>): Promise<Palette> {
  write(files);
  const failures = new FailureLog();
  const palette = await readColours({ root, ignore: [], failures });
  if (!palette || failures.size > 0) throw new Error(failures.summary());
  return palette;
}

const book = async (files: Record<string, string>): Promise<Book> => openBook(await read(files));

function kindsIn({ colours }: Palette): Record<string, string> {
  return Object.fromEntries(colours.map(({ hex, kind }) => [hex, kind]));
}

const TOKENS = `
:root { --color-line: #e6e6e6; --color-text: #1e2023; --color-brand: #1f5ae6; --color-page: #ffffff; }
.dark { --color-line: #333333; }
`;
const USES = `
.a { border-color: var(--color-line); color: var(--color-text); }
.b { background: var(--color-page); fill: var(--color-brand); }
`;
const THEME = { "tokens.css": TOKENS + USES, "page.css": ".p { border-color: var(--color-line) }" };

describe("reading a colour value", () => {
  it.each([
    ["#fff", { hex: "#ffffff", alpha: 1 }],
    ["#1e202380", { hex: "#1e2023", alpha: 0.5 }],
    ["rgb(230 230 230 / 50%)", { hex: "#e6e6e6", alpha: 0.5 }],
    ["hsl(0, 100%, 50%)", { hex: "#ff0000", alpha: 1 }],
    ["rgb(", null],
    ["#12", null],
    ["123456", null],
    ["currentColor", null],
  ])("reads %s", (text, value) => {
    expect(readValue(text)).toEqual(value);
  });
});

describe("sorting the colours of a project", () => {
  it("tells tokens, drifting, hard-coded and one-off colours apart", async () => {
    const palette = await read({
      ...THEME,
      "card.css":
        ".c { border-color: #e7e7e7 }\n.d { color: #b00020 }\n.e { color: #b00020 }\n.f { background: #00c2a8 }\n",
    });
    expect(kindsIn(palette)).toMatchObject({
      "#e6e6e6": "token",
      "#e7e7e7": "drift",
      "#b00020": "loose",
      "#00c2a8": "once",
    });
    const drifting = palette.colours.find(({ hex }) => hex === "#e7e7e7");
    expect(drifting?.near?.name).toBe("--color-line");
    expect(drifting?.typed[0]).toMatchObject({
      file: "card.css",
      line: 1,
      fix: "--color-line",
      turns: "#333333",
    });
  });

  it("ignores comments, tests, packages and files git leaves out", async () => {
    write({
      ".gitignore": "generated\n",
      "generated/theme.css": ".x { color: #111111 }",
      "node_modules/kit/kit.css": ".x { color: #222222 }",
      "tests/card.css": ".x { color: #333333 }",
      "app.css": "/* .x { color: #444444 } */ .y { color: #555555 }",
      "app.ts": "// '#666666'\nconst url = 'https://a.b/#777777';\nexport const x = 1;",
    });
    execFileSync("git", ["init", "-q"], { cwd: root });
    const palette = await readColours({ root, ignore: [], failures: new FailureLog() });
    expect(palette?.colours.map(({ hex }) => hex)).toEqual(["#555555"]);
  });

  it("finds colours in Tailwind classes, inline styles and Vue files", async () => {
    const palette = await read({
      "card.tsx":
        'export const Card = () => <p className="bg-[#0a7f5a]" style={{ color: "#7a1fa2" }} />;',
      "row.vue": "<template><p /></template>\n<style>\n.r { color: #c2410c }\n</style>\n",
    });
    expect(Object.keys(kindsIn(palette)).sort()).toEqual(["#0a7f5a", "#7a1fa2", "#c2410c"]);
    const inVue = palette.colours.find(({ hex }) => hex === "#c2410c");
    expect(inVue?.typed[0]?.line).toBe(3);
  });

  it("offers a name only where the value and the name do the same job", async () => {
    const { fixes } = await book({
      ...THEME,
      "card.css": ".c { border-color: #e6e6e6 }\n.d { border-color: rgb(230 230 230 / 50%) }\n",
    });
    expect(fixes.map(({ line, fix }) => [line, fix])).toEqual([[1, "--color-line"]]);
  });

  it("offers no name that only one file uses", async () => {
    const { fixes } = await book({
      "tokens.css": TOKENS,
      "card.css": ".c { border-color: var(--color-line) }\n.d { border-color: #e6e6e6 }\n",
    });
    expect(fixes).toEqual([]);
  });

  it("lists names nothing defines and nothing backs up, with the closest one that exists", async () => {
    const { missing } = await read({
      ...THEME,
      "card.css":
        ".c { color: var(--color-text-base) }\n.d { color: var(--color-gone, #b00020) }\n",
    });
    expect(missing.map(({ name, closest }) => [name, closest])).toEqual([
      ["--color-text-base", "--color-text"],
    ]);
  });

  it("lists tokens with no reference, but not ones built from pieces", async () => {
    const { idle } = await read({
      "tokens.css": `${TOKENS}${USES} :root { --color-spare: #ffcc00; --tag-red: #ff2200; }`,
      // biome-ignore lint/suspicious/noTemplateCurlyInString: this is the code being read
      "tag.ts": "export const tag = (name: string) => `var(--tag-${name})`;",
    });
    expect(idle.map(({ name }) => name)).toEqual(["--color-spare"]);
  });
});

describe("not saying something false about the code", () => {
  const verdictOn = async (files: Record<string, string>, hex: string) => {
    const found = answerFor(await book(files), hex);
    if (!found) throw new Error("expected an answer");
    return [found.verdict, answerText(found, hex, 1, "shop")];
  };
  const idleIn = async (files: Record<string, string>) =>
    (await read(files)).idle.map(({ name }) => name);

  it("puts Sass names only where the file can read them", async () => {
    const { fixes } = await book({
      "vars.scss": "$ink: #1e2023;\n$soft: $ink;\n$copy: #1e2023;\n",
      "a.scss": ".a { color: $ink }\n.b { color: #1e2023 }\n",
      "b.scss": ".a { color: $ink }\n:root { --x: #1e2023 }\n",
      "c.scss": ".c { color: #1e2023 }\n",
      "d.vue":
        '<template><p style="color: #1e2023" /></template>\n<style lang="scss">\n.d { color: $ink }\n</style>',
    });
    expect(fixes.map(({ file, line, fix }) => `${file}:${line} ${fix}`)).toEqual([
      "a.scss:2 $ink",
      "vars.scss:3 $ink",
    ]);
  });

  it("never puts a CSS name in a Sass one, or in a Sass function", async () => {
    const { fixes } = await book({
      ...THEME,
      "old.scss": "$old: #e6e6e6;\n.a { border-color: lighten(#e6e6e6, 5%) }\n",
    });
    expect(fixes).toEqual([]);
  });

  it("knows a name's values in other themes", async () => {
    const files = { ...THEME, "sea.css": '[data-theme="sea"] { --color-page: #00aaff }' };
    expect(await verdictOn(files, "#00aaff")).toEqual([
      "elsewhere",
      "--color-page is this colour, but only in some places, such as another theme or one component.",
    ]);
  });

  it("leaves out the copies made for wide-gamut screens", async () => {
    const palette = await read({
      ...THEME,
      "wide.css": "@media (color-gamut: p3) { :root { --color-brand: #0040ff } }",
    });
    expect(kindsIn(palette)).not.toHaveProperty("#0040ff");
  });

  it("offers no name that only dark mode or a see-through value gives", async () => {
    const files = {
      ...THEME,
      "more.css":
        ":root { --veil: rgb(0 0 0 / 50%) }\n.a { color: #343434 }\n.b { color: #343434 }\n",
    };
    expect(await verdictOn(files, "#343434")).toEqual([
      "have",
      "It has no name yet, but 2 places type it out.",
    ]);
    expect(await verdictOn(files, "#000000")).toEqual([
      "see-through",
      "--veil is this colour, but only at 50% opacity.",
    ]);
  });

  it("counts Tailwind classes in @apply, in every namespace and in dark variants", async () => {
    const theme =
      "@theme { --color-a: #110000; --text-color-b: #220000; --color-c: #330000; --color-d: #440000; }";
    const files = {
      "app.css": `${theme}\n.x { @apply bg-a; }`,
      "a.tsx": 'export const A = () => <p className="text-b hover:inset-ring-c" />;',
    };
    expect(await idleIn(files)).toEqual(["--color-d"]);
    const { fixes } = await book({
      ...THEME,
      "a.tsx": 'export const A = () => <hr className="dark:border-[#e6e6e6]" />;',
    });
    expect(fixes).toEqual([]);
  });

  it("reads on after a file field that takes any image", async () => {
    const palette = await read({
      "a.vue":
        '<template>\n<input accept="image/*" />\n<img src="//cdn.test/a.png" /><p class="text-[#b00020]" />\n<!-- #ffcc00 --></template>',
    });
    expect(Object.keys(kindsIn(palette))).toEqual(["#b00020"]);
  });

  it("reads bare numbers as the kind of colour the code makes of them", async () => {
    const palette = await read({
      "app.css":
        ":root { --a: 37 99 235; --b: 0 100% 50%; --grid: 1 1 0; }\n.a { color: rgb(var(--a) / 1); background: hsl(var(--b)); flex: var(--grid) }",
    });
    expect(palette.colours.map(({ hex, best }) => [hex, best])).toEqual([
      ["#2563eb", "--a"],
      ["#ff0000", "--b"],
    ]);
  });

  it("finds names in imported packages and in Tailwind's own list", async () => {
    write({
      "node_modules/kit/package.json":
        '{ "name": "kit", "exports": { "./kit.css": "./dist/k.css" } }',
      "node_modules/kit/dist/k.css":
        ":root { --color-kit: #111 } .k { color: var(--color-for-kit) }",
    });
    const { missing, idle } = await read({
      ...THEME,
      "a.css":
        '@import "kit/kit.css";\n:root { --color-for-kit: #ff00aa }\n.a { color: var(--color-kit); background: var(--color-white); border-color: var(--color-nope) }',
    });
    expect(missing.map(({ name }) => name)).toEqual(["--color-nope"]);
    expect(idle).toEqual([]);
  });

  it("offers no name that only one component, theme or mode defines", async () => {
    const files = {
      "tokens.css": `${TOKENS}
.dark { --color-glow: #3366ff }
[data-theme="sea"] { --color-sea: #00aaff }
.button { --button-back: #008236 }
[data-theme="light"] { --color-both: #7a1fa2 }
:root:not(.dark) { --color-not: #c2410c }
`,
      "a.css":
        ".a { color: var(--color-glow); background: var(--button-back); fill: var(--color-sea) }\n.b { color: var(--color-both); fill: var(--color-not) }",
      "b.css": ".c { color: #3366ff }\n.d { background: #00aaff }\n",
    };
    const verdictFor = async (hex: string) => (await verdictOn(files, hex))[0];
    expect(await verdictFor("#7a1fa2")).toBe("have");
    expect(await verdictFor("#c2410c")).toBe("have");
    expect((await book(files)).fixes).toEqual([]);
    const { "b.css": _, ...untyped } = files;
    rmSync(join(root, "b.css"));
    expect((await verdictOn(untyped, "#3366ff"))[0]).toBe("dark-only");
    expect((await verdictOn(untyped, "#00aaff"))[0]).toBe("elsewhere");
  });

  it("takes one selector with a whole palette for the root of the app", async () => {
    const shades = Array.from(
      { length: 24 },
      (_, i) => `--shade-${i}: #0000${(i + 16).toString(16)};`,
    );
    const palette = await book({
      "theme.scss": `.app-shell { ${shades.join(" ")} }`,
      "a.css": ".a { color: var(--shade-3) }",
    });
    expect(answerFor(palette, "#000013")).toMatchObject({ verdict: "have", name: "--shade-3" });
  });

  it("offers no name where a CSS variable can't be read", async () => {
    const { fixes } = await book({
      ...THEME,
      "draw.ts": 'ctx.fillStyle = "#e6e6e6";\nctx.strokeStyle = "#e6e6e6";\n',
      "manifest.ts": 'export default { background_color: "#ffffff", theme_color: "#ffffff" };',
      "index.html": '<link rel="mask-icon" href="/i.svg" color="#1e2023">',
      "og.tsx":
        'import { ImageResponse } from "next/og";\nexport const og = <p style={{ borderColor: "#e6e6e6" }} />;',
    });
    expect(fixes).toEqual([]);
  });

  it("knows names that code sets piece by piece, but not ones it only reads that way", async () => {
    const used = {
      ...THEME,
      "a.css": ".a { color: var(--color-ok) }",
      // biome-ignore lint/suspicious/noTemplateCurlyInString: this is the code being read
      "b.ts": "export const colour = (n: string) => `var(--color-${n})`;",
    };
    const missingIn = async (files: Record<string, string>) =>
      (await read(files)).missing.map(({ name }) => name);
    expect(await missingIn(used)).toEqual(["--color-ok"]);
    const each = "@each $n, $v in $all { :root { --color-#{$n}: #{$v}; } }";
    expect(await missingIn({ ...used, "each.scss": each })).toEqual([]);
  });

  it("claims no missing name where an imported stylesheet can't be found", async () => {
    const files = {
      ...THEME,
      "a.css": '@import "@acme/tokens/tokens.css";\n.a { color: var(--color-acme) }',
    };
    const without = await read(files);
    expect(without).toMatchObject({ missing: [], unread: ["@acme/tokens/tokens.css"] });
    write({
      "node_modules/@acme/tokens/package.json":
        '{ "exports": { "./tokens.css": { "style": "./t.css" } } }',
      "node_modules/@acme/tokens/t.css": ":root { --color-other: #111 }",
    });
    const installed = await read({
      ...files,
      "b.css":
        '/* @import "./gone.css"; */\n@import "node_modules/@acme/tokens/t.css";\n@import "tailwindcss";',
    });
    expect(installed.unread).toEqual([]);
    expect(installed.missing.map(({ name }) => name)).toEqual(["--color-acme"]);
    const own = await read({
      ...files,
      "a.css": '@import "./vendor/theme.css";\n.a { color: var(--color-acme) }',
      "vendor/theme.css": ":root { --color-acme: #111 }",
    });
    expect(own).toMatchObject({ missing: [], unread: [] });
  });

  it("reads indented Sass and Stylus", async () => {
    const palette = await read({
      "a.sass": "$brand: #1f5ae6\n.a\n  color: #b00020\n",
      "b.sass": ".b\n  color: $brand\n",
      "c.sass": ".c\n  color: $brand\n",
      "d.styl": ".d\n  color #00c2a8\n",
    });
    expect(kindsIn(palette)).toEqual({
      "#1f5ae6": "token",
      "#b00020": "once",
      "#00c2a8": "once",
    });
  });

  it("takes a very long list of colours for data, and stays quick", async () => {
    const hexOf = (i: number) => `#${((i * 2654435761) >>> 8).toString(16).padStart(6, "0")}`;
    const names = Array.from({ length: 20000 }, (_, i) => `  "name-${i}": "${hexOf(i)}",`);
    const from = performance.now();
    const palette = await read({ "colors.ts": `export const colors = {\n${names.join("\n")}\n};` });
    expect(performance.now() - from).toBeLessThan(3000);
    expect(palette.colours).toEqual([]);
    expect(palette.asideCount).toBe(20000);
  });
});

describe("tokens that repeat another", () => {
  const files = {
    "tokens.css": `:root {
  --neutral-600: #737373;
  --neutral-650: #747474;
  --ink-n6: #727272;
  --white: #ffffff;
  --neutral-50: #fafafa;
  --text-muted: #737373;
  --grey-link: var(--neutral-600);
  --warm-grey-73: #737373;
  --night-600: #737373;
  --sl-color-6: #737373;
}
.dark { --warm-grey-73: #747474; --night-600: #111111; }
`,
    "a.css":
      ".a { color: var(--neutral-600) }\n.b { color: var(--neutral-600) }\n.c { color: var(--ink-n6) }\n",
  };

  it("lists shades from other scales that look the same in both modes, and nothing else", async () => {
    const { repeats } = await read(files);
    expect(repeats).toMatchObject([
      {
        name: "--neutral-600",
        uses: 3,
        line: 2,
        others: [
          { name: "--warm-grey-73", places: [{ line: 9 }, { line: 13 }] },
          { name: "--ink-n6", hex: "#727272", places: [{ line: 4 }] },
        ],
      },
    ]);
  });

  it("leaves tokens in another package alone", async () => {
    const { repeats } = await read({
      ...files,
      "docs/package.json": "{}",
      "docs/theme.css": ":root { --docs-600: #737373 }\n.d { color: var(--docs-600) }",
    });
    expect(repeats.flatMap(({ others }) => others.map((o) => o.name))).not.toContain("--docs-600");
  });

  it("never points at a name that is missing, set or different somewhere", async () => {
    const uses = ".a { color: var(--sea-600); fill: var(--sea-600); stroke: var(--blue-600) }";
    const repeatsWith = async (tokens: string, extra: Record<string, string> = {}) =>
      (await read({ "tokens.css": tokens, "a.css": uses, "b.ts": "export {};", ...extra })).repeats;
    const blue = ":root { --blue-600: #737373 }";
    expect(await repeatsWith(`${blue} [data-theme="ocean"] { --sea-600: #737373 }`)).toEqual([]);
    expect(await repeatsWith(`${blue} .dark { --sea-600: #737373 }`)).toEqual([]);
    expect(
      await repeatsWith(`${blue} :root { --sea-600: #737373 }`, {
        "b.ts": 'root.style.setProperty("--sea-600", tenant.colour);',
      }),
    ).toEqual([]);
    expect(
      await repeatsWith(
        ":root { --blue-600: #737373; --sea-600: #737373 } .dark { --sea-600: #111 } @media (prefers-color-scheme: dark) { :root { --blue-600: #111 } }",
      ),
    ).toEqual([]);
    expect(await repeatsWith(`${blue} :root { --sea-600: #737373 }`)).toHaveLength(1);
  });

  it("writes a plan that changes only the definitions", async () => {
    const palette = await book(files);
    const plan = colourBrief("repeats", "shop", palette, new Set());
    expect(plan).toContain(
      "## Point these at var(--neutral-600) (#737373, defined at tokens.css:2)\n\n- `--warm-grey-73` at `tokens.css:9`: `--warm-grey-73: #737373;`",
    );
    expect(plan).not.toContain("a.css");
    expect(colourBrief("repeats", "shop", palette, new Set(["repeats --neutral-600"]))).toBeNull();
    expect([...(litBy(go([], { type: "list", of: "repeats" }), palette) ?? [])]).toEqual([
      "#737373",
      "#727272",
    ]);
  });
});

describe("asking for a colour", () => {
  const files = {
    ...THEME,
    "card.css": ".c { border-color: #e7e7e7 }\n.d { color: #b00020 }\n.e { color: #b00020 }\n",
  };

  it.each([
    ["#e6e6e6", "have", "--color-line"],
    ["#e7e7e7", "use-token", "--color-line"],
    ["#e5e5e5", "near", "--color-line"],
    ["#333333", "dark-only", null],
    ["#b00020", "have", null],
    ["#00ff88", "new", null],
  ])("answers %s with %s", async (hex, verdict, name) => {
    const found = answerFor(await book(files), hex);
    expect(found?.verdict).toBe(verdict);
    if (name) expect(found?.name).toBe(name);
  });

  it("reads what people paste", async () => {
    const palette = await book({
      ...files,
      "x.css": ".x { color: var(--color-txt) }",
    });
    const askFor = (text: string) => ask(text, palette);
    expect(askFor("  color: #e6e6e6;")).toMatchObject({ type: "answer", hex: "#e6e6e6" });
    expect(askFor("e6e6e6")).toMatchObject({ type: "answer", hex: "#e6e6e6" });
    expect(askFor("bg-[#13f0a0]")).toMatchObject({ type: "answer", hex: "#13f0a0" });
    expect(askFor("var(--color-txt)")).toEqual({ type: "missing", name: "--color-txt" });
    expect(askFor("var(--color-line, #eee)")).toEqual({ type: "words", text: "--color-line" });
    expect(askFor("grays")).toEqual({ type: "words", text: "grays" });
    expect(askFor(" # ")).toBeNull();
  });

  it("knows which pasted text holds a colour", () => {
    expect(["#fff", "var(--color-line)", "rgba(0, 0, 0, 0.5)"].every(holdsColour)).toBe(true);
    expect(["bell.svg", "issue #12", "colour"].some(holdsColour)).toBe(false);
  });

  it("finds colours by name and by family", async () => {
    const palette = await book(files);
    const found = (text: string) => searchColours(text, palette).map(({ colour }) => colour.hex);
    expect(found("brand")).toEqual(["#1f5ae6"]);
    expect(found("blue")).toEqual(["#1f5ae6"]);
    expect(found("b000")).toEqual(["#b00020"]);
    expect(found("nothing like it")).toEqual([]);
  });

  it("says how close a near match is, in words", async () => {
    const palette = await book(files);
    const found = answerFor(palette, "#e5e5e5");
    if (!found) throw new Error("expected an answer");
    expect(answerText(found, "#e5e5e5", 0.5, "shop")).toBe(
      "It’s --color-line, used in 2 places. Side by side you can’t see where one ends. Yours is 50% opaque; this compares the solid colour.",
    );
  });
});

describe("the Colours screen", () => {
  const files = {
    ...THEME,
    "card.css": ".c { border-color: #e7e7e7 }\n.d { color: #b00020 }\n.e { color: #b00020 }\n",
  };
  const list = { type: "list", of: "drift" } as const;

  it("remembers the way back, with the search text", async () => {
    const palette = await book(files);
    const typed = type(type([], "br", palette), "brand", palette);
    expect(typed).toHaveLength(2);
    const opened = pick(typed, "#1f5ae6", { scroll: 40, button: 2 });
    const moved = pick(opened, "#b00020");
    expect(moved).toHaveLength(3);
    expect([...(litBy(moved, palette) ?? [])]).toEqual(["#1f5ae6"]);
    const returned = topOf(back(moved));
    expect(returned).toMatchObject({ text: "brand", left: { scroll: 40, button: 2 } });
    expect(topOf(type(moved, "", palette)).view).toEqual({ type: "home" });
  });

  it("merges the ticked drifting colours, and starts over from there", async () => {
    const palette = await book(files);
    const merged = go(go([], list), { type: "merged" });
    expect([...mergesIn(merged, palette, new Set())]).toEqual([["#e7e7e7", "#e6e6e6"]]);
    expect(mergesIn(merged, palette, new Set(["drift #e7e7e7"])).size).toBe(0);
    expect(mergesIn(back(merged), palette, new Set()).size).toBe(0);
    expect(pick(merged, "#b00020").map(({ view }) => view.type)).toEqual(["home", "colour"]);
  });

  it("writes a plan with only the ticked colours", async () => {
    const palette = await book(files);
    const plan = colourBrief("drift", "shop", palette, new Set());
    expect(plan).toContain("## #e7e7e7 becomes var(--color-line) (#e6e6e6), which turns #333333");
    expect(plan).toContain("- `card.css:1`: `.c { border-color: #e7e7e7 }`");
    expect(colourBrief("drift", "shop", palette, new Set(["drift #e7e7e7"]))).toBeNull();
    expect(colourBrief("token", "shop", palette, new Set())).toBeNull();
  });

  it("describes a drifting colour and what dark mode does to it", async () => {
    const palette = await book(files);
    const drifting = palette.byHex.get("#e7e7e7");
    expect(drifting && colourText(drifting)).toBe(
      "Typed out in 1 place. Even side by side you can’t see where one ends. In dark mode the token turns #333333, and these places would follow.",
    );
  });

  it("fills the wall with one tile for each colour", async () => {
    const { colours } = await book(files);
    const box = { x: 0, y: 0, w: 900, h: 500 };
    const tiles = [...layOutColours(colours, box).values()];
    const area = tiles.reduce((sum, { w, h }) => sum + w * h, 0);
    expect(tiles).toHaveLength(colours.length);
    expect(area).toBeCloseTo(box.w * box.h, 0);
    expect(layOutColours([], box).size).toBe(0);
  });
});
