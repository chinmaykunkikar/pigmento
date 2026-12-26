import type { Definition } from "./reading";
import { fade, mix, readValue, type Value } from "./value";

export type Resolve = (value: string, dark: boolean) => Value | null;

const INNER = String.raw`(?:[^()]|\((?:[^()]|\([^()]*\))*\))`;
const LISTED = String.raw`(?:[^(),]|\((?:[^()]|\([^()]*\))*\))`;
const REFERENCE = new RegExp(
  String.raw`var\(\s*(--[\w-]+)\s*(?:,(${INNER}*))?\)|(?<![\w-])([$@][a-zA-Z_][\w-]*)`,
);
const LIGHT_DARK = new RegExp(String.raw`^\s*light-dark\((${LISTED}+),(${INNER}+)\)\s*$`);
const COLOUR_MIX = new RegExp(
  String.raw`^color-mix\(\s*in\s+\w+[^,]*,\s*(${LISTED}+?)(?:\s+([\d.]+)%)?\s*,\s*(${LISTED}+?)(?:\s+([\d.]+)%)?\s*\)$`,
);
const BARE_HSL = /^-?[\d.]+(?:deg)?[\s,]+[\d.]+%[\s,]+[\d.]+%$/;
const BARE_RGB = /^\d{1,3}[\s,]+\d{1,3}[\s,]+\d{1,3}$/;
const MOST_STEPS = 40;

function shareOf(first: string | undefined, second: string | undefined): number {
  if (first) return Number(first) / 100;
  return second ? 1 - Number(second) / 100 : 0.5;
}

export const isBareRgb = (text: string): boolean =>
  BARE_RGB.test(text) && text.split(/[\s,]+/).every((channel) => Number(channel) <= 255);

function readBare(text: string): Value | null {
  if (BARE_HSL.test(text)) return readValue(`hsl(${text})`);
  return isBareRgb(text) ? readValue(`rgb(${text})`) : null;
}

function readMix(text: string): Value | null | undefined {
  const found = COLOUR_MIX.exec(text);
  if (!found) return undefined;
  const [, first = "", one, second = "", two] = found;
  const [a, b] = [readValue(first), readValue(second)];
  const share = shareOf(one, two);
  if (a && second.trim() === "transparent") return fade(a, share);
  return a && b ? mix(a, b.hex, share) : null;
}

function oneSide(value: string, dark: boolean): string {
  const [, light = "", other = ""] = LIGHT_DARK.exec(value) ?? [];
  if (!light) return value;
  return dark ? other : light;
}

export function createResolver(definitions: Map<string, Definition[]>): Resolve {
  const pick = (name: string, dark: boolean): Definition | undefined => {
    const all = definitions.get(name) ?? [];
    const sameMode = all.filter((d) => d.dark === dark);
    const best = (some: Definition[]) => some.find((d) => d.base) ?? some.find((d) => d.shared);
    const near = best(sameMode) ?? sameMode[0];
    return near ?? (dark ? (best(all) ?? all[0]) : all.find((d) => d.base));
  };
  const unfold = (value: string, dark: boolean, seen: string[]): string | null => {
    let text = value;
    for (let step = 0; step < MOST_STEPS; step++) {
      const found = REFERENCE.exec(text);
      if (!found) break;
      const name = found[1] ?? found[3] ?? "";
      if (seen.includes(name)) return null;
      const definition = pick(name, dark);
      const inner = definition
        ? unfold(definition.value, dark, [...seen, name])
        : (found[2] ?? null);
      if (inner === null) return null;
      text = text.slice(0, found.index) + inner.trim() + text.slice(found.index + found[0].length);
    }
    return text;
  };
  return (value, dark) => {
    const open = unfold(value, dark, []);
    if (open === null) return null;
    const text = oneSide(open, dark).trim();
    const mixed = readMix(text);
    if (mixed !== undefined) return mixed;
    return readValue(text) ?? readBare(text);
  };
}
