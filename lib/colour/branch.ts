import type { Changes } from "@/lib/git/changes";
import { plural } from "@/lib/search/wording";
import { at } from "@/lib/tidy/brief";
import type { CodePlace, MissingName, Palette, PaletteColour, TypedPlace } from "./palette";
import { grouped } from "./project";
import { isRead } from "./read";
import { WORD } from "./reader";
import type { Near } from "./sort";
import { blank } from "./text";
import { readValue, SAME, VALUE } from "./value";

type NamedValue = {
  raw: string;
  name: string;
  isExact: boolean;
  turns?: string;
  places: CodePlace[];
};
type NewColour = { raw: string; near: Near | null; places: CodePlace[] };

export type BranchReport = {
  base: string;
  named: NamedValue[];
  missing: MissingName[];
  fresh: NewColour[];
};

const MOST_SHOWN = 100;
const SHOWN_BEFORE = 40;

type Gone = { inFile: (file: string, key: string) => number; anywhere: (key: string) => number };

function keysIn(line: string): string[] {
  const spaced = line.replaceAll("_", " ");
  const values = [...spaced.matchAll(VALUE)].map(([value]) => value);
  const words = spaced.replace(VALUE, blank).match(WORD) ?? [];
  const names = line.match(/--[a-zA-Z_][\w-]*/g) ?? [];
  return [...names, ...[...values, ...words].flatMap((value) => readValue(value)?.hex ?? [])];
}

function countGone(removed: Changes["removed"]): Gone {
  const count = (keys: string[]) =>
    new Map([...grouped(keys, (key) => key)].map(([key, all]) => [key, all.length]));
  const keysOf = [...removed]
    .filter(([file]) => isRead(file))
    .map(([file, lines]) => [file, lines.flatMap(keysIn)] as const);
  const byFile = new Map(keysOf.map(([file, keys]) => [file, count(keys)]));
  const all = count(keysOf.flatMap(([, keys]) => keys));
  return {
    inFile: (file, key) => byFile.get(file.normalize())?.get(key) ?? 0,
    anywhere: (key) => all.get(key) ?? 0,
  };
}

const onePerLine = <T extends CodePlace>(places: T[]): T[] =>
  [...grouped(places, at).values()].flatMap((same) => same.slice(0, 1));

export function reportOn({ colours, missing }: Palette, changes: Changes): BranchReport {
  const gone = countGone(changes.removed);
  const removedNames = new Set(
    [...changes.removed.values()]
      .flat()
      .flatMap((line) => line.match(/(?:--|[$@])[\w-]+(?=["']?\s*:)/g) ?? []),
  );

  const addedAmong = <T extends CodePlace>(places: T[], key: string): T[] => {
    const added = places.filter(({ file, line }) => changes.isAdded(file, line));
    const rest = [...grouped(added, ({ file }) => file)].flatMap(([file, some]) =>
      some.slice(gone.inFile(file, key)),
    );
    const movedElsewhere = gone.anywhere(key) - (added.length - rest.length);
    return rest.slice(Math.max(0, movedElsewhere));
  };

  const named = ({ hex, kind, typed }: PaletteColour): NamedValue[] => {
    const withName = addedAmong(typed, hex).filter(({ fix }) => fix);
    const sameSwap = ({ raw, fix }: TypedPlace) => `${raw.toLowerCase()} ${fix}`;
    return [...grouped(withName, sameSwap).values()].flatMap((places) => {
      const [first] = places;
      if (!first?.fix) return [];
      const { raw, fix, turns } = first;
      return [{ raw, name: fix, isExact: kind === "token", turns, places: onePerLine(places) }];
    });
  };

  const fresh = ({ hex, names, typed, near }: PaletteColour): NewColour[] => {
    const isNew = names.length === 0 && addedAmong(typed, hex).length === typed.length;
    const [first, ...more] = typed.filter(({ fix }) => !fix);
    return isNew && first ? [{ raw: first.raw, near, places: onePerLine([first, ...more]) }] : [];
  };

  return {
    base: changes.base,
    named: colours.flatMap(named),
    missing: missing
      .map((lost) => {
        const places = removedNames.has(lost.name)
          ? lost.places
          : addedAmong(lost.places, lost.name);
        return { ...lost, places: onePerLine(places) };
      })
      .filter(({ places }) => places.length > 0),
    fresh: colours.flatMap(fresh),
  };
}

const placesIn = (all: { places: CodePlace[] }[]) =>
  all.reduce((sum, { places }) => sum + places.length, 0);

export const hasMistakes = ({ named, missing }: BranchReport) => named.length + missing.length > 0;

function nearText({ raw, near }: NewColour): string {
  if (!near || readValue(raw)?.alpha !== 1) return "";
  const name = `${near.name} (${near.hex})`;
  return near.apart < SAME
    ? `, looks the same as ${name}, which may not fit there`
    : `, closest to ${name}`;
}

function shownAround(code: string, part: string): string {
  const at = code.toLowerCase().indexOf(part.toLowerCase());
  if (at < 0) return "";
  const from = code.length > MOST_SHOWN ? Math.max(0, at - SHOWN_BEFORE) : 0;
  return `  ${code.slice(from, from + MOST_SHOWN)}`;
}

function sectionOf<T extends { places: CodePlace[] }>(
  title: string,
  all: T[],
  describe: (one: T) => string,
  partOf: (one: T) => string,
): string[] {
  if (all.length === 0) return [];
  const lines = all.flatMap((one) => [
    `  ${describe(one)}`,
    ...one.places.map((place) => `    ${at(place)}${shownAround(place.code, partOf(one))}`),
  ]);
  return ["", title, ...lines];
}

export function reportText({ base, named, missing, fresh }: BranchReport): string {
  if (named.length + missing.length + fresh.length === 0) {
    return `Nothing to fix in the colours changed since ${base}.`;
  }
  return [
    `Colours changed since ${base}`,
    ...sectionOf(
      `${plural(placesIn(named), "place types", "places type")} out a colour that has a name`,
      named,
      ({ raw, name, isExact, turns }) =>
        `${raw} ${isExact ? "is" : "looks the same as"} ${name}${turns ? `, which turns ${turns} in dark mode` : ""}`,
      ({ raw }) => raw,
    ),
    ...sectionOf(
      `${plural(placesIn(missing), "place asks", "places ask")} for a name nothing defines`,
      missing,
      ({ name, closest }) => `${name}${closest ? `, maybe ${closest}` : ""}`,
      ({ name }) => name,
    ),
    ...sectionOf(
      `${plural(fresh.length, "colour is", "colours are")} new to this project. Fine if you meant to add ${fresh.length === 1 ? "it" : "them"}`,
      fresh,
      (colour) => `${colour.raw}${nearText(colour)}`,
      ({ raw }) => raw,
    ),
  ].join("\n");
}
