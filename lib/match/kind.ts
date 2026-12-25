import { inkBox, type Raster, withoutBackground } from "./raster";

export type Kind = "icon" | "picture";

const ICON_SIDE = 64;
const LABEL_SIDE = 48;
const LABEL_LENGTH = 200;
const SQUARISH = 1.6;
const LONG_LOGO = 2.5;
const NOTICEABLE = 0.01;
const CLEAR_IN_A_SCREENSHOT = 0.05;
const SHORT_SVG = 10_000;
const SMALL_BITMAP = 128;
const LARGE_BITMAP = 512;

export type Subject = {
  raster: Raster;
  width: number;
  height: number;
  solid: boolean;
  svg: string | null;
  pasted: boolean;
};

export function mainColours({ px }: Raster, share = NOTICEABLE): number {
  const counts = new Map<number, number>();
  let ink = 0;
  for (let i = 0; i < px.length; i += 4) {
    if ((px[i + 3] ?? 0) < 128) continue;
    ink++;
    const colour =
      (((px[i] ?? 0) >> 4) << 8) | (((px[i + 1] ?? 0) >> 4) << 4) | ((px[i + 2] ?? 0) >> 4);
    counts.set(colour, (counts.get(colour) ?? 0) + 1);
  }
  return [...counts.values()].filter((n) => n > ink * share).length;
}

function simpleVector(svg: string, colours: number): boolean {
  return !/<image\b/.test(svg) && colours > 0 && (svg.length <= SHORT_SVG || colours <= 3);
}

function isLong({ width, height }: { width: number; height: number }, most: number): boolean {
  return Math.max(width / height, height / width) > most;
}

export function kindOf({ raster, width, height, solid, svg, pasted }: Subject): Kind {
  const longest = Math.max(width, height);
  const shortest = Math.min(width, height);
  if (longest <= ICON_SIDE || (shortest <= LABEL_SIDE && longest <= LABEL_LENGTH)) return "icon";
  if (svg) {
    const long = isLong({ width, height }, solid ? SQUARISH : LONG_LOGO);
    return !long && simpleVector(svg, mainColours(raster)) ? "icon" : "picture";
  }

  const drawing = solid ? withoutBackground(raster) : raster;
  const drawn = drawing && inkBox(drawing);
  if (!drawn || isLong(pasted ? drawn : { width, height }, SQUARISH)) return "picture";
  if (longest > LARGE_BITMAP && !pasted) return "picture";
  const colours = mainColours(drawing, pasted ? CLEAR_IN_A_SCREENSHOT : NOTICEABLE);
  return longest <= SMALL_BITMAP || (colours > 0 && colours <= 6) ? "icon" : "picture";
}
