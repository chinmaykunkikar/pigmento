import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Asset } from "@/lib/db/schema";
import { scanUsages, type UsageHit } from "@/lib/indexer/usage";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "pika-usage-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

type Found = { name: string; line: number; commented: boolean };

function write(files: Record<string, string>): void {
  for (const [relPath, content] of Object.entries(files)) {
    const abs = join(dir, relPath);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, content);
  }
}

function hitsFor(images: string[]): Promise<UsageHit[]> {
  const assets = images.map((path, i) => {
    return { id: i + 1, name: basename(path), absPath: join(dir, path) } as Asset;
  });
  return scanUsages({ sourceId: 1, codeRoots: [dir], ignore: [], assets });
}

async function scan(names: string[], files: Record<string, string>): Promise<Found[]> {
  write(files);
  const hits = await hitsFor(names.map((name) => `images/${name}`));
  return hits.map((h) => ({
    name: names[h.assetId - 1] ?? "",
    line: h.line,
    commented: h.commented,
  }));
}

async function namesIn(names: string[], line: string, file = "a.html"): Promise<string[]> {
  return (await scan(names, { [file]: line })).map((h) => h.name);
}

const UNUSUAL_NAMES: [name: string, fragment: string][] = [
  ["@_image.svg", "_image.svg"],
  ["logo@2x.png", "2x.png"],
  ["hero image.png", "image.png"],
  ["icon+plus.svg", "plus.svg"],
  ["a&b.svg", "b.svg"],
  ["logo (1).svg", "(1).svg"],
  ["café.png", "é.png"],
  ["[id].png", "].png"],
];

describe("unusual file names", () => {
  it.each(UNUSUAL_NAMES)("credits %s and not %s", async (name, fragment) => {
    expect(await namesIn([fragment, name], `<img src="/img/${name}">`)).toEqual([name]);
  });

  it("matches the percent-encoded spelling", async () => {
    const names = ["image.png", "hero image.png", "café.png", "logo@2x.png", "[id].png"];
    const line =
      "![a](/hero%20image.png) ![b](/caf%C3%A9.png) ![c](/logo%402x.png) ![d](/%5Bid%5D.png)";
    expect(await namesIn(names, line, "a.md")).toEqual([
      "hero image.png",
      "café.png",
      "logo@2x.png",
      "[id].png",
    ]);
  });

  it("matches accents stored decomposed on disk and composed in code", async () => {
    const onDisk = "café.png".normalize("NFD");
    expect(await namesIn([onDisk], `<img src="/${"café.png".normalize("NFC")}">`)).toEqual([
      onDisk,
    ]);
  });

  it("prefers a file whose real name looks encoded", async () => {
    const names = ["hero image.png", "hero%20image.png"];
    expect(await namesIn(names, '<img src="/hero%20image.png">')).toEqual(["hero%20image.png"]);
  });

  it("credits both files when a line uses both", async () => {
    const line = '<img srcset="/hero image.png 1x, /image.png 2x">';
    expect(await namesIn(["image.png", "hero image.png"], line)).toEqual([
      "hero image.png",
      "image.png",
    ]);
  });
});

describe("ordinary file names", () => {
  it.each([
    ["double quotes", "a.html", '<img src="/img/logo.svg">'],
    ["single quotes", "a.ts", "const a = '/img/logo.svg';"],
    ["template literal", "a.ts", `const a = \`\${base}logo.svg\`;`],
    ["bare string", "a.json", '{"icon":"logo.svg"}'],
    ["unquoted attribute", "a.html", "<img src=logo.svg>"],
    ["unquoted url()", "a.css", ".a { background: url(logo.svg); }"],
    ["import", "a.ts", 'import logo from "~/assets/logo.svg?component";'],
    ["markdown", "a.md", "![Logo](./logo.svg)"],
    ["end of a sentence", "a.md", "Edit logo.svg."],
    ["hash fragment", "a.html", '<use href="/logo.svg#mark"/>'],
  ])("matches in %s", async (_label, file, line) => {
    expect(await namesIn(["logo.svg"], line, file)).toEqual(["logo.svg"]);
  });

  it("matches every candidate in a srcset", async () => {
    const line = '<img srcset="/s.png 480w, /m.png 800w,/l.png 1200w" src="/s.png">';
    expect(await namesIn(["s.png", "m.png", "l.png"], line)).toEqual([
      "s.png",
      "m.png",
      "l.png",
      "s.png",
    ]);
  });

  it("does not match inside a longer plain name", async () => {
    const names = ["logo.svg", "logo.png"];
    expect(await namesIn(names, "my-logo.svg big_logo.svg xlogo.svg logo.svgz")).toEqual([]);
    expect(await namesIn(names, '<img src="/logo.png.webp">')).toEqual([]);
  });
});

describe("commented references", () => {
  it("marks commented references and leaves live ones alone", async () => {
    const found = await scan(["@_image.svg", "logo.svg"], {
      "a.ts": [
        'const a = "/@_image.svg";',
        '// const b = "/@_image.svg";',
        'const c = "/logo.svg"; // was "/@_image.svg"',
        "/*",
        'const d = "/logo.svg";',
        "*/",
        'const e = "/logo.svg";',
      ].join("\n"),
      "b.vue": '<!-- <img src="~assets/@_image.svg"> -->',
    });
    const inTs = found.filter((f) => f.line > 1 || !f.commented);
    expect(inTs).toEqual([
      { name: "@_image.svg", line: 1, commented: false },
      { name: "@_image.svg", line: 2, commented: true },
      { name: "logo.svg", line: 3, commented: false },
      { name: "@_image.svg", line: 3, commented: true },
      { name: "logo.svg", line: 5, commented: true },
      { name: "logo.svg", line: 7, commented: false },
    ]);
    expect(found.filter((f) => f.line === 1 && f.commented)).toEqual([
      { name: "@_image.svg", line: 1, commented: true },
    ]);
  });
});

describe("images that share a name", () => {
  async function meant(images: string[], codeFile: string, line: string) {
    write({
      "package.json": "{}",
      "apps/shop/package.json": "{}",
      "apps/docs/package.json": "{}",
      [codeFile]: line,
    });
    const hits = (await hitsFor(images)).filter((hit) => hit.relPath === codeFile);
    return hits.map(({ assetId, sure }) => [images[assetId - 1], sure]);
  }

  const HERE = "src/card/bell.svg";
  const MENU = "src/menu/bell.svg";
  const SITE = "public/bell.svg";
  const NUXT = "assets/icons/bell.svg";
  const LIB = "src/lib/icons/bell.svg";
  const SHOP = "apps/shop/public/icons/bell.svg";
  const DOCS = "apps/docs/public/icons/bell.svg";
  const GROUP = "app/(shop)/bell.svg";
  const SPACED = "public/my icons/bell.svg";
  const COMMA = "public/a, b!/bell.svg";
  const OWNER = "public/sam's (new)/bell.svg";

  it.each<[label: string, codeFile: string, line: string, file: string, twin: string]>([
    ["a relative path", "src/card/a.tsx", 'import b from "../menu/bell.svg?raw"', MENU, HERE],
    ["a file: address", "src/card/a.ts", "icon: 'file:bell.svg'", HERE, SITE],
    ["a stylesheet", "src/a.css", "a { background: url(menu/bell.svg) }", MENU, HERE],
    ["a style block", "src/a.vue", "a { background: url('menu/bell.svg') }", MENU, HERE],
    ["a page", "src/a.md", "![Bell](menu/bell.svg)", MENU, HERE],
    ["an alias for src", "pages/a.ts", 'import b from "@/menu/bell.svg"', MENU, HERE],
    ["an alias for assets", "pages/a.vue", '<img src="~assets/icons/bell.svg">', NUXT, HERE],
    ["an alias in Sass", "css/a.scss", "url('~@/assets/icons/bell.svg')", NUXT, HERE],
    ["SvelteKit’s $lib", "src/routes/a.svelte", 'import b from "$lib/icons/bell.svg"', LIB, HERE],
    ["the public folder", "src/card/a.tsx", '<img src="/bell.svg">', SITE, HERE],
    ["the app it is in", "apps/docs/a.tsx", '<img src="/icons/bell.svg">', DOCS, SHOP],
    ["a folder in brackets", "app/a.tsx", 'import b from "./(shop)/bell.svg"', GROUP, SITE],
    ["brackets after an alias", "a.tsx", 'import b from "@/app/(shop)/bell.svg"', GROUP, SITE],
    ["a folder with a space", "a.html", '<img src="/my icons/bell.svg">', SPACED, NUXT],
    ["an encoded folder", "a.html", '<img src="/my%20icons/bell.svg">', SPACED, NUXT],
    ["a Windows path", "src/card/a.js", String.raw`require("..\\menu\\bell.svg")`, MENU, HERE],
    ["a path from src", "data.json", '{"icon":"menu/bell.svg"}', MENU, HERE],
    ["a folder with a comma", "a.html", '<img src="/a, b!/bell.svg">', COMMA, SITE],
    ["a folder with an apostrophe", "a.html", `<img src="/sam's (new)/bell.svg">`, OWNER, SITE],
    ["a module address", "src/card/a.ts", 'new URL("./bell.svg", import.meta.url)', HERE, SITE],
    ["a file beside a Vue one", "src/card/a.vue", '<img src="./bell.svg">', HERE, SITE],
    ["a srcset", "a.html", '<img srcset="/a.svg 1x, /bell.svg 2x">', SITE, HERE],
  ])("follows %s", async (_label, codeFile, line, file, twin) => {
    expect(await meant([twin, file], codeFile, line)).toEqual([[file, true]]);
  });

  it.each<[label: string, codeFile: string, line: string, images: string[]]>([
    ["a bare name", "src/card/a.ts", 'const b = "bell.svg"', [HERE, MENU]],
    ["a path that finds nothing", "a.ts", 'import "./card/bell.svg"', [HERE, MENU]],
    ["part of a path", "a.json", '"dist/v2/menu/bell.svg"', [HERE, MENU]],
    ["a name after a variable", "a.ts", `src={\`\${base}/bell.svg\`}`, [HERE, SITE]],
    ["a name added on", "a.ts", 'const b = base + "/bell.svg"', [HERE, SITE]],
    ["joined pieces", "src/card/a.ts", 'join(root, "public", "bell.svg")', [HERE, SITE]],
    ["a joined path", "a.ts", 'path.join(root, "menu/bell.svg")', [HERE, MENU]],
    ["an npm package", "a.ts", 'import b from "icon-kit/menu/bell.svg"', [HERE, MENU]],
    ["a scoped package", "a.ts", 'import b from "@kit/menu/bell.svg"', [HERE, MENU]],
    ["another app’s path", "apps/shop/a.ts", '"/icons/bell.svg"', [DOCS, SITE]],
    ["two files a site could serve", "a.ts", '"/bell.svg"', [SITE, "static/bell.svg"]],
    ["a second public folder", "web/a.ts", '"/bell.svg"', [SITE, "web/public/bell.svg"]],
    ["a web address", "a.md", "https://shop.example/bell.svg", [SITE, HERE]],
    ["a storage address", "src/card/a.ts", '"s3://bucket/bell.svg"', [SITE, HERE]],
    ["an image service", "a.ts", '"https://cdn.example/f_auto,w_9/bell.svg"', [SITE, HERE]],
    ["./ in JSX", "src/card/a.tsx", '<img src="./bell.svg">', [HERE, SITE]],
    ["./ in Svelte", "src/card/a.svelte", '<img src="./bell.svg">', [HERE, SITE]],
    ["./ in a plain string", "src/card/a.ts", 'readFile("./bell.svg")', [HERE, SITE]],
    ["a join over two lines", "a.ts", 'join(\n  ROOT,\n  "/bell.svg",\n)', [HERE, SITE]],
    ["a sum over two lines", "a.ts", 'const b = base +\n  "/bell.svg"', [HERE, SITE]],
    ["any other join", "a.ts", 'joinURL(base, "/bell.svg")', [HERE, SITE]],
    ["an address on another site", "a.ts", 'new URL("/bell.svg", CDN)', [HERE, SITE]],
    ["a template tag", "a.html", '<img src="<%= base %>/bell.svg">', [HERE, SITE]],
    [
      "a package named like a folder",
      "a.ts",
      'import "@assets/icons/bell.svg"',
      [NUXT, LIB, `x/${NUXT}`],
    ],
    ["words in a page", "src/card/a.md", "Rename bell.svg first", [HERE, SITE]],
    ["a Sass partial", "src/_a.scss", "url(menu/bell.svg)", [HERE, MENU]],
  ])("leaves %s open for every image with the name", async (_label, codeFile, line, images) => {
    expect(await meant(images, codeFile, line)).toEqual(images.map((image) => [image, false]));
  });

  it("is sure of the only image with a name unless the path leads elsewhere", async () => {
    const sureOf = async (codeFile: string, line: string) =>
      (await meant([MENU], codeFile, line))[0];
    expect(await sureOf("a.ts", 'const b = "bell.svg"')).toEqual([MENU, true]);
    expect(await sureOf("a.ts", `const b = \`\${base}/bell.svg\``)).toEqual([MENU, true]);
    expect(await sureOf("a.ts", 'icon: "file:bell.svg"')).toEqual([MENU, true]);
    expect(await sureOf("a.ts", 'import b from "@menu/bell.svg"')).toEqual([MENU, true]);
    expect(await sureOf("a.scss", "url(../../menu/bell.svg)")).toEqual([MENU, true]);
    expect(await sureOf("a.ts", 'import b from "./menu/bell.svg"')).toEqual([MENU, false]);
    expect(await sureOf("a.ts", 'import b from "icon-kit/svg/bell.svg"')).toEqual([MENU, false]);
    expect(await sureOf("a.md", "https://cdn.example/bell.svg")).toEqual([MENU, false]);
  });

  it("reads a very long line quickly", async () => {
    const line = `x="${"a,(".repeat(130_000)}";import "./menu/bell.svg"`;
    const start = performance.now();
    expect(await meant([HERE, MENU], "src/a.ts", line)).toEqual([[MENU, true]]);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it("counts every sure line, and stops at 50 unsure ones that are live", async () => {
    write({
      "src/card/a.ts": Array(120).fill('import "./bell.svg"').join("\n"),
      "src/b.ts": [...Array(80).fill('// "bell.svg"'), 'x = "bell.svg"'].join("\n"),
    });
    const [first, second] = [1, 2].map((id) => (h: UsageHit) => h.assetId === id && !h.commented);
    const hits = await hitsFor([HERE, MENU]);
    expect(hits.filter((h) => first?.(h) && h.sure)).toHaveLength(120);
    expect(hits.filter((h) => second?.(h))).toHaveLength(1);
    write({ "src/c.ts": Array(80).fill('["bell.svg", "bell.svg"]').join("\n") });
    const lines = (await hitsFor([HERE, MENU])).filter((h) => second?.(h)).map((h) => h.line);
    expect(new Set(lines).size).toBe(50);
  });
});
