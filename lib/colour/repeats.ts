import { FROM_A_LIBRARY } from "./missing";
import type { CodePlace } from "./palette";
import type { Project } from "./project";
import type { Definition } from "./reading";
import { NAMES_A_JOB } from "./swap";
import type { Sides, Tokens } from "./tokens";
import { apart, nearestAmong, type Value } from "./value";

const LOOKS_THE_SAME = 0.8;
const COLOUR_WORD =
  "gr[ea]y|neutral|slate|zinc|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
const NUMBERED = /[-_][a-z]{0,2}\d{1,4}$/i;
const BY_ITS_HEX = new RegExp(`(?<=${COLOUR_WORD})[-_][0-9a-f]{2}$`, "i");
const PLAIN = /(^|[-_$@])(white|black)$/i;
const SAYS_WHY =
  /primary|secondary|tertiary|accent|brand|success|warning|danger|error|info|critical|chart|viz/i;
const POINTS_AT_ANOTHER = /var\(|[$@][a-z]/i;

export type RepeatedName = { name: string; hex: string; uses: number; places: CodePlace[] };
export type Repeat = Omit<RepeatedName, "places"> & {
  file: string;
  line: number;
  others: RepeatedName[];
};

type Shade = {
  hex: string;
  name: string;
  light: Value;
  dark: Value;
  uses: number;
  scale: string;
  darkBy: string;
  at: Definition;
  all: Definition[];
};

const isShade = (name: string) =>
  !NAMES_A_JOB.test(name) &&
  !SAYS_WHY.test(name) &&
  !FROM_A_LIBRARY.test(name) &&
  [NUMBERED, BY_ITS_HEX, PLAIN].some((ending) => ending.test(name));

const isAlike = (a: Value, b: Value) => a.alpha === b.alpha && apart(a.hex, b.hex) < LOOKS_THE_SAME;

function shadeOf(name: string, { light, dark }: Sides, project: Project): Shade[] {
  const all = project.byName.get(name) ?? [];
  const at = all.find((d) => d.base) ?? all[0];
  const isTyped = all.every(({ code, value }) => !code && !POINTS_AT_ANOTHER.test(value));
  const isSetInCode = (project.mentions.get(name) ?? 0) > all.length;
  if (!light?.alpha || !at || !isTyped || isSetInCode) return [];
  const uses = project.usesOf.get(name)?.length ?? 0;
  const scale = name.replace(NUMBERED, "").replace(BY_ITS_HEX, "");
  const shade = { hex: light.hex, name, light, dark: dark ?? light, uses, scale, at, all };
  const isSteady = isAlike(shade.light, shade.dark);
  const places = all.filter((d) => d.dark).map(({ under }) => under ?? "");
  return [{ ...shade, darkBy: isSteady ? "" : [...new Set(places)].sort().join() }];
}

export function findRepeats(
  project: Project,
  { names, sidesOf, othersOf }: Tokens,
  codeAt: (file: string, line: number) => string,
): Repeat[] {
  const shades = [...names]
    .filter((name) => isShade(name) && !othersOf.get(name)?.length)
    .flatMap((name) => shadeOf(name, sidesOf.get(name) ?? { light: null, dark: null }, project))
    .sort((a, b) => b.uses - a.uses);
  const nearest = nearestAmong(shades);
  const taken = new Set<Shade>();
  const couldPointAt = (keep: Shade, other: Shade) =>
    other !== keep &&
    !taken.has(other) &&
    other.scale !== keep.scale &&
    other.name[0] === keep.name[0] &&
    project.packageOf(other.at.file) === project.packageOf(keep.at.file) &&
    keep.darkBy === other.darkBy &&
    isAlike(keep.light, other.light) &&
    isAlike(keep.dark, other.dark);

  return shades.flatMap((keep) => {
    if (keep.uses === 0 || taken.has(keep)) return [];
    const others = nearest(keep.hex)
      .map(({ colour }) => colour)
      .filter((other) => couldPointAt(keep, other));
    if (others.length === 0) return [];
    for (const shade of [keep, ...others]) taken.add(shade);
    const { name, hex, uses, at } = keep;
    return [
      {
        name,
        hex,
        uses,
        file: at.file,
        line: at.line,
        others: others.map((other) => ({
          name: other.name,
          hex: other.hex,
          uses: other.uses,
          places: other.all.map(({ file, line }) => ({ file, line, code: codeAt(file, line) })),
        })),
      },
    ];
  });
}
