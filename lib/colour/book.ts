import type { MissingName, Palette, PaletteColour, PaletteName, TypedPlace } from "./palette";
import type { ColourKind } from "./sort";

export type ListKey = ColourKind | "skips" | "missing" | "repeats" | "idle";
export type Fix = TypedPlace & { fix: string };

export type Book = Palette & {
  byHex: Map<string, PaletteColour>;
  byKind: Record<ColourKind, PaletteColour[]>;
  skipping: PaletteColour[];
  fixes: Fix[];
  missingPlaces: number;
  repeatCount: number;
};

const hasFix = (place: TypedPlace): place is Fix => place.fix !== undefined;
export const fixesIn = ({ typed }: PaletteColour): Fix[] => typed.filter(hasFix);
export const leavesWhole = ({ typed }: PaletteColour): boolean => typed.every(hasFix);

export function openBook(palette: Palette): Book {
  const byUse = [...palette.colours].sort((a, b) => b.uses - a.uses);
  const of = (kind: ColourKind) => byUse.filter((c) => c.kind === kind);
  const byKind = { token: of("token"), drift: of("drift"), loose: of("loose"), once: of("once") };
  const skipping = byKind.token
    .filter((colour) => fixesIn(colour).length > 0)
    .sort((a, b) => fixesIn(b).length - fixesIn(a).length);
  return {
    ...palette,
    byHex: new Map(palette.colours.map((colour) => [colour.hex, colour])),
    byKind,
    skipping,
    fixes: skipping.flatMap(fixesIn),
    missingPlaces: palette.missing.reduce((sum, { places }) => sum + places.length, 0),
    repeatCount: palette.repeats.reduce((sum, { others }) => sum + others.length, 0),
  };
}

export const isSolidInLight = (name: { alpha: number; light: boolean }) =>
  name.alpha === 1 && name.light;

export function worksInLight({ kind, names }: PaletteColour): boolean {
  return kind === "token" && names.some(isSolidInLight);
}

export type OnlyWhen = { why: "see-through" | "dark-only" | "elsewhere"; name: PaletteName };

export function onlyWhen({ kind, names }: PaletteColour): OnlyWhen | null {
  if (kind !== "token" || names.some(isSolidInLight)) return null;
  const light = names.find((name) => name.light);
  if (light) return { why: "see-through", name: light };
  const dark = names.find((name) => name.dark);
  if (dark) return { why: "dark-only", name: dark };
  return names[0] ? { why: "elsewhere", name: names[0] } : null;
}

export function placesUsing({ kind, usesByName, typed }: PaletteColour): number {
  return (kind === "token" ? usesByName : 0) + typed.length;
}

export const written = (name: string) => (name.startsWith("--") ? `var(${name})` : name);
export const fileName = (path: string) => path.slice(path.lastIndexOf("/") + 1);

export type Merge = { colours: PaletteColour[]; leaving: PaletteColour[]; places: number };

export function mergeOf({ byKind }: Book, skipped: Set<string>): Merge {
  const colours = byKind.drift.filter(({ hex }) => !skipped.has(skipKey("drift", hex)));
  return {
    colours,
    leaving: colours.filter(leavesWhole),
    places: colours.flatMap(fixesIn).length,
  };
}

export const skipKey = (list: ListKey, key: string) => `${list} ${key}`;

export function findMissing({ missing }: Book, name: string): MissingName | undefined {
  return missing.find((m) => m.name === name);
}
