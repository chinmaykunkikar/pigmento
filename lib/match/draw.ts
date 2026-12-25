import sharp from "sharp";
import { type Kind, kindOf } from "./kind";
import { type Scene, sceneOf } from "./scene";
import { readShapes, type Shape } from "./shape";

const SIDE = 96;
const PICTURE_SIDE = 192;
const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 };
const INK = "#18181b";
const PALE = 0.86;
const DARK = 24;
const WHITE = 255;

export type Drawing = {
  width: number;
  height: number;
  thumb: Buffer;
  shapes: Shape[];
  solid: boolean;
  pale: boolean;
  kind: Kind;
  scene: Scene | null;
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

export async function draw(buf: Buffer, ext: string, pasted = false): Promise<Drawing> {
  const svg = ext === "svg";
  const input = svg ? Buffer.from(inkedSvg(buf.toString("utf8"))) : buf;
  const { autoOrient } = await sharp(input, { failOn: "none" }).metadata();
  const { width = SIDE, height = SIDE } = autoOrient;
  const longest = Math.max(width, height);
  const density = Math.min(2400, Math.max(72, Math.ceil((72 * PICTURE_SIDE) / longest)));
  const render = (side: number) =>
    sharp(input, { failOn: "none", autoOrient: true, pages: 1, ...(svg ? { density } : {}) })
      .resize(side, side, { fit: "contain", background: CLEAR, fastShrinkOnLoad: false })
      .ensureAlpha()
      .toColourspace("srgb");
  const raw = await render(SIDE).raw().toBuffer();

  const px = new Uint8ClampedArray(raw.buffer, raw.byteOffset, raw.length);
  let covered = 0;
  for (let i = 3; i < px.length; i += 4) covered += (px[i] ?? 0) / 255;
  const area = (SIDE * width * SIDE * height) / (longest * longest);
  const solid = covered > area * 0.95;
  const raster = { px, width: SIDE, height: SIDE };
  const shapes = readShapes(raster);
  const pale = !solid && (shapes[0]?.light ?? 0) > PALE;
  const text = svg ? buf.toString("utf8") : null;
  const kind = kindOf({ raster, width, height, solid, svg: text, pasted });
  const scene = sceneOf(raster, width, height, pale ? DARK : WHITE);
  const thumb = await (kind === "picture" ? render(PICTURE_SIDE) : render(SIDE))
    .webp({ quality: 82, alphaQuality: 90, effort: 2 })
    .toBuffer();
  return { width, height, thumb, shapes, solid, pale, kind, scene };
}
