import { grouped, type Project } from "./project";
import { isStyle } from "./read";
import type { Definition, NameUse } from "./reading";
import { isBareRgb } from "./resolve";
import { apart, SAME, type Value } from "./value";

const MANY_COLOURS = 8;
const SOUNDS_LIKE_A_COLOUR = /colou?r/i;

export type Sides = { light: Value | null; dark: Value | null };

export type Tokens = {
  names: Set<string>;
  sidesOf: Map<string, Sides>;
  othersOf: Map<string, Value[]>;
  aliased: Set<string>;
};

export type TokenName = {
  name: string;
  alpha: number;
  light: boolean;
  dark: boolean;
  uses: NameUse[];
  aliased: boolean;
  at: Definition;
  inCode: boolean;
};

const holdsChannels = ({ channels }: Project, name: string) =>
  channels.has(name) || SOUNDS_LIKE_A_COLOUR.test(name);

function sidesOf(project: Project): Map<string, Sides> {
  const found = new Map<string, Sides>();
  for (const [name, all] of project.byName) {
    const [first] = all;
    if (!first) continue;
    if (all.some(({ value }) => isBareRgb(value)) && !holdsChannels(project, name)) continue;
    const inCode = all.every((d) => d.code);
    const reference = name.startsWith("--") ? `var(${name})` : name;
    const light = project.resolve(inCode ? first.value : reference, false);
    const dark = inCode ? light : project.resolve(reference, true);
    if (light || dark) found.set(name, { light, dark });
  }
  return found;
}

function othersOf(project: Project, sides: Map<string, Sides>): Map<string, Value[]> {
  return new Map(
    [...sides].map(([name, { light, dark }]) => {
      const others = new Map<string, Value>();
      for (const { value, dark: isDark } of project.byName.get(name) ?? []) {
        const read = project.resolve(value, isDark);
        if (read && read.hex !== light?.hex && read.hex !== dark?.hex) others.set(read.hex, read);
      }
      return [name, [...others.values()]];
    }),
  );
}

export function findTokens(project: Project): Tokens {
  const sides = sidesOf(project);
  const defined = [...sides.keys()].flatMap((name) => project.byName.get(name) ?? []);
  const namesIn = new Map(
    [...grouped(defined, ({ file }) => file)].map(([file, all]) => [
      file,
      new Set(all.map(({ name }) => name)).size,
    ]),
  );
  const isToken = (name: string): boolean => {
    const all = project.byName.get(name) ?? [];
    if (all.some((d) => d.code)) return true;
    const homes = new Set(all.map(({ file }) => file));
    const users = new Set((project.usesOf.get(name) ?? []).map(({ file }) => file));
    const elsewhere = [...users].filter((file) => !homes.has(file)).length;
    if (name.startsWith("--") && all.some((d) => d.shared)) {
      return elsewhere > 0 || all.some(({ file }) => isStyle(file));
    }
    if (!name.startsWith("--") && elsewhere > 1) return true;
    return elsewhere > 0 && all.some(({ file }) => (namesIn.get(file) ?? 0) >= MANY_COLOURS);
  };
  const names = new Set([...sides.keys()].filter(isToken));
  const aliased = new Set(
    project.nameUses
      .filter(({ name, inside }) => inside && inside !== name && names.has(inside))
      .map(({ name }) => name),
  );
  return { names, sidesOf: sides, othersOf: othersOf(project, sides), aliased };
}

function isSame({ light, dark }: Sides): boolean {
  return light !== null && light.hex === dark?.hex && light.alpha === dark.alpha;
}

export function sidesNamed(project: Project, tokens: Tokens): { hex: string; name: TokenName }[] {
  return [...tokens.names].flatMap((name) => {
    const sides = tokens.sidesOf.get(name);
    const all = project.byName.get(name) ?? [];
    const at = all.find((d) => d.base) ?? all.find((d) => d.shared) ?? all[0];
    if (!sides || !at) return [];
    const uses = (project.usesOf.get(name) ?? []).filter(
      ({ inside }) => !inside || !tokens.names.has(inside),
    );
    const base = {
      name,
      uses,
      at,
      aliased: tokens.aliased.has(name),
      inCode: all.some((d) => d.code),
    };
    const isCode = all.every((d) => d.code);
    const { light, dark } = sides;
    const both = isSame(sides);
    return [
      ...(light
        ? [{ hex: light.hex, name: { ...base, alpha: light.alpha, light: true, dark: both } }]
        : []),
      ...(dark && !both
        ? [{ hex: dark.hex, name: { ...base, alpha: dark.alpha, light: false, dark: true } }]
        : []),
      ...(tokens.othersOf.get(name) ?? [])
        .filter(({ hex }) => ![light, dark].some((side) => side && apart(side.hex, hex) < SAME))
        .map(({ hex, alpha }) => ({
          hex,
          name: { ...base, alpha, light: isCode, dark: isCode },
        })),
    ];
  });
}
