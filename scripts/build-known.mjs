import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import sharp from "sharp";

const SIDE = 32;
const ACROSS = 72;
const work = mkdtempSync(join(tmpdir(), "pigmento-known-"));

function unpack(name) {
  const file = execFileSync("npm", ["pack", name, "--silent"], { cwd: work }).toString().trim();
  const dir = mkdtempSync(join(work, "pack-"));
  execFileSync("tar", ["-xzf", join(work, file), "-C", dir]);
  return join(dir, "package");
}

const lucide = unpack("lucide-static@1.96.0");
const phosphor = unpack("@phosphor-icons/core@2.1.1");
const lucideTags = JSON.parse(readFileSync(join(lucide, "tags.json"), "utf8"));
const { icons: phosphorIcons } = await import(join(phosphor, "dist/index.mjs"));

const entries = [
  ...Object.entries(lucideTags).map(([name, tags]) => ({
    name,
    tags,
    files: [join(lucide, `icons/${name}.svg`)],
  })),
  ...phosphorIcons.map(({ name, tags }) => ({
    name,
    tags: tags.filter((t) => !t.startsWith("*")),
    files: [
      join(phosphor, `assets/regular/${name}.svg`),
      join(phosphor, `assets/fill/${name}-fill.svg`),
    ],
  })),
];

const drawings = entries.flatMap(({ files }, icon) => files.map((file) => ({ file, icon })));
const rows = Math.ceil(drawings.length / ACROSS);
const sheet = Buffer.alloc(ACROSS * SIDE * rows * SIDE);

await Promise.all(
  drawings.map(async ({ file }, n) => {
    const svg = Buffer.from(readFileSync(file, "utf8").replaceAll("currentColor", "#000"));
    const alpha = await sharp(svg, { density: 200 })
      .resize(SIDE, SIDE, { fit: "contain", background: "#0000" })
      .extractChannel("alpha")
      .raw()
      .toBuffer();
    const left = (n % ACROSS) * SIDE;
    const top = Math.floor(n / ACROSS) * SIDE;
    for (let y = 0; y < SIDE; y++) {
      alpha.copy(sheet, (top + y) * ACROSS * SIDE + left, y * SIDE, (y + 1) * SIDE);
    }
  }),
);

const webp = await sharp(sheet, {
  raw: { width: ACROSS * SIDE, height: rows * SIDE, channels: 1 },
})
  .webp({ quality: 55, effort: 6 })
  .toBuffer();

const out = resolve(import.meta.dirname, "../lib/match/known.json");
writeFileSync(
  out,
  `${JSON.stringify({
    credit: "Icons and tags from Lucide (ISC, lucide.dev) and Phosphor (MIT, phosphoricons.com).",
    side: SIDE,
    across: ACROSS,
    icons: entries.map(({ name, tags }) => [name, tags]),
    drawings: drawings.map(({ icon }) => icon),
    sheet: webp.toString("base64"),
  })}\n`,
);
process.stdout.write(`${entries.length} icons, ${drawings.length} drawings -> ${out}\n`);
