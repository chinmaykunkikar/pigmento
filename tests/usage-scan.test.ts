import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Asset } from "@/lib/db/schema";
import { scanUsages } from "@/lib/indexer/usage";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "pika-usage-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

type Found = { name: string; line: number; commented: boolean };

async function scan(names: string[], files: Record<string, string>): Promise<Found[]> {
  for (const [relPath, content] of Object.entries(files)) {
    const abs = join(dir, relPath);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, content);
  }
  const assets = names.map((name, i) => ({ id: i + 1, name }) as Asset);
  const hits = await scanUsages({
    sourceId: 1,
    codeRoots: [dir],
    ignore: [],
    assets,
    maxHitsPerAsset: 50,
  });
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

  it("credits every file that shares the name", async () => {
    expect(await namesIn(["logo.svg", "logo.svg"], '<img src="/logo.svg">')).toHaveLength(2);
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
