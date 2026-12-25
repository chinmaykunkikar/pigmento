import sharp from "sharp";
import data from "./known.json";
import { type Shape, shapeOf } from "./shape";
import { meaningfulWords } from "./words";

const BATCH = 40;

export type KnownIcon = { name: string; words: string[]; tags: string[] };

const icons = data.icons as [string, string[]][];

let named: KnownIcon[] | undefined;
let drawn: Promise<{ icon: KnownIcon; shapes: Shape[] }[]> | undefined;

export function knownIcons(): KnownIcon[] {
  named ??= icons.map(([name, tags]) => ({
    name: name.replaceAll("-", " "),
    words: meaningfulWords(name),
    tags: [...new Set(tags.flatMap((tag) => (tag.includes(" ") ? [] : meaningfulWords(tag))))],
  }));
  return named;
}

export function knownDrawings() {
  drawn ??= readSheet();
  return drawn;
}

async function readSheet() {
  const { side, across, drawings, sheet } = data;
  const { data: px, info } = await sharp(Buffer.from(sheet, "base64"))
    .extractChannel(0)
    .raw()
    .toBuffer({ resolveWithObject: true });
  const out: { icon: KnownIcon; shapes: Shape[] }[] = [];
  for (const [n, icon] of drawings.entries()) {
    if (n % BATCH === 0) await new Promise(setImmediate);
    const left = (n % across) * side;
    const top = Math.floor(n / across) * side;
    const cell = new Uint8ClampedArray(side * side * 4).fill(24);
    for (let i = 0; i < side * side; i++) {
      const from = (top + Math.floor(i / side)) * info.width + left + (i % side);
      cell[i * 4 + 3] = px[from] ?? 0;
    }
    const shape = shapeOf({ px: cell, width: side, height: side });
    const known = knownIcons()[icon];
    if (shape && known) out.push({ icon: known, shapes: [shape] });
  }
  return out;
}
