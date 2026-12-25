import sharp from "sharp";
import { readShapes, type Shape } from "./shape";

const SIDE = 96;
const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 };
const INK = "#18181b";
const PALE = 0.86;

export type Drawing = {
  width: number;
  height: number;
  thumb: Buffer;
  shapes: Shape[];
  solid: boolean;
  pale: boolean;
};

function inkedSvg(svg: string): string {
  const named = /<svg[^>]*\sxmlns=/.test(svg)
    ? svg
    : svg.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
  return named
    .replace(/(xmlns(?::\w+)?)="(?!https?:)[^"]*"/g, '$1="http://ns.invalid/x"')
    .replace(/var\(--[\w-]+,([^()]+|[^()]*\([^()]*\))\)/g, "$1")
    .replace(/var\(--[\w-]+\)/g, INK)
    .replaceAll("currentColor", INK);
}

export async function draw(buf: Buffer, ext: string): Promise<Drawing> {
  const svg = ext === "svg";
  const input = svg ? Buffer.from(inkedSvg(buf.toString("utf8"))) : buf;
  const { width = SIDE, height = SIDE } = await sharp(input, { failOn: "none" }).metadata();
  const longest = Math.max(width, height);
  const density = Math.min(2400, Math.max(72, Math.ceil((72 * SIDE * 2) / longest)));
  const raw = await sharp(input, { failOn: "none", pages: 1, ...(svg ? { density } : {}) })
    .resize(SIDE, SIDE, { fit: "contain", background: CLEAR })
    .ensureAlpha()
    .toColourspace("srgb")
    .raw()
    .toBuffer();

  const px = new Uint8ClampedArray(raw.buffer, raw.byteOffset, raw.length);
  let covered = 0;
  for (let i = 3; i < px.length; i += 4) covered += (px[i] ?? 0) / 255;
  const area = (SIDE * width * SIDE * height) / (longest * longest);
  const solid = covered > area * 0.95;
  const shapes = readShapes({ px, width: SIDE, height: SIDE });
  const thumb = await sharp(raw, { raw: { width: SIDE, height: SIDE, channels: 4 } })
    .webp({ quality: 85, alphaQuality: 90, effort: 2 })
    .toBuffer();
  const pale = !solid && (shapes[0]?.light ?? 0) > PALE;
  return { width, height, thumb, shapes, solid, pale };
}
