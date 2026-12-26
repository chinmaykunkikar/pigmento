import {
  converter,
  differenceCiede2000,
  formatHex,
  interpolate,
  parse,
  wcagContrast,
} from "culori";

export type Value = { hex: string; alpha: number };

export const HEX = String.raw`#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])`;
export const FUNCTION = String.raw`\b(?:rgba?|hsla?|hwb|oklab|oklch|lab|lch)\((?:[^()]|\([^()]*\))*\)`;
export const VALUE = new RegExp(`${HEX}|${FUNCTION}`, "g");

export const SAME = 2;

const toRgb = converter("rgb");
const toOklch = converter("oklch");
const toLab = converter("lab65");
const difference = differenceCiede2000();
const LEAST_BY_LIGHTNESS = 1.75;
const toCents = (share: number) => Math.round(share * 100) / 100;

function tryParse(text: string) {
  try {
    return parse(text);
  } catch {
    return undefined;
  }
}

export function readValue(text: string): Value | null {
  const plain = text.trim();
  if (/^[0-9a-f]+$/i.test(plain)) return null;
  const parsed = tryParse(plain);
  if (!parsed) return null;
  const { r, g, b } = toRgb(parsed);
  if (![r, g, b].every(Number.isFinite)) return null;
  return { hex: formatHex(parsed), alpha: toCents(parsed.alpha ?? 1) };
}

export const apart: (a: string, b: string) => number = difference;

export const readsBetterInBlack = (hex: string): boolean =>
  wcagContrast(hex, "#000000") >= wcagContrast(hex, "#ffffff");

export type Neighbour<T> = { colour: T; distance: number };

export function nearestAmong<T extends { hex: string }>(
  colours: T[],
): (hex: string) => Neighbour<T>[] {
  const known = colours.map((colour) => ({ colour, lab: toLab(colour.hex) }));
  return (hex) => {
    const mine = toLab(hex);
    const found: Neighbour<T>[] = [];
    let closest = Number.POSITIVE_INFINITY;
    for (const { colour, lab } of known) {
      if (!mine || !lab) continue;
      const least = Math.abs(mine.l - lab.l) / LEAST_BY_LIGHTNESS;
      if (least > Math.max(SAME, closest)) continue;
      const distance = difference(mine, lab);
      closest = Math.min(closest, distance);
      if (distance < SAME || distance === closest) found.push({ colour, distance });
    }
    return found.sort((a, b) => a.distance - b.distance);
  };
}

export function mix(first: Value, second: string, share: number): Value {
  return { hex: formatHex(interpolate([first.hex, second], "oklab")(1 - share)), alpha: 1 };
}

export function fade({ hex, alpha }: Value, share: number): Value {
  return { hex, alpha: toCents(alpha * share) };
}

const FAMILIES = [
  ["pink", 12],
  ["red", 38],
  ["orange", 75],
  ["yellow", 115],
  ["green", 165],
  ["teal", 215],
  ["blue", 278],
  ["purple", 330],
  ["pink", 361],
] as const;

export type Family = (typeof FAMILIES)[number][0] | "black" | "grey" | "white";

export type Look = { family: Family; lightness: number; hue: number };

function familyOf(l: number, c: number, h: number): Family {
  if (l >= 0.935 && c < 0.007) return "white";
  const neutral = l < 0.935 && (c < 0.022 || (l < 0.24 && c < 0.035));
  if (neutral) return l < 0.35 ? "black" : "grey";
  return FAMILIES.find(([, end]) => h < end)?.[0] ?? "pink";
}

export function lookOf(hex: string): Look {
  const { l = 0, c = 0, h = 0 } = toOklch(hex) ?? {};
  return { family: familyOf(l, c, h), lightness: Number(l.toFixed(3)), hue: Math.round(h) };
}
