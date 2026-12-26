import { posix } from "node:path";
import { closestName, idleNames, missingNames } from "./missing";
import { grouped, type Project } from "./project";
import type { Aside, NameUse, Role, Written } from "./reading";
import { findRepeats, type Repeat } from "./repeats";
import { type ColourKind, type Near, nameFor, type Sorted, sortColours } from "./sort";
import { mayBeFor } from "./swap";
import type { TokenName } from "./tokens";
import { type Look, lookOf } from "./value";

export type CodePlace = { file: string; line: number; code: string };

export type TypedPlace = CodePlace & {
  raw: string;
  fix?: string;
  turns?: string;
  stuck?: boolean;
};

export type PaletteName = {
  name: string;
  alpha: number;
  light: boolean;
  dark: boolean;
  uses: number;
  other?: string;
  file: string;
  line: number;
};

export type PaletteColour = Look & {
  hex: string;
  kind: ColourKind;
  uses: number;
  usesByName: number;
  best: string | null;
  names: PaletteName[];
  nameCount: number;
  darkNameCount: number;
  byRole: { role: Role; name: string; uses: number; like: CodePlace }[];
  typed: TypedPlace[];
  near: Near | null;
};

export type MissingName = {
  name: string;
  closest: string | null;
  hex: string | null;
  places: CodePlace[];
};

export type IdleName = { name: string; hex: string; file: string; line: number };
export type SetAside = { hex: string; why: Aside; file: string; line: number };

export type Palette = {
  colours: PaletteColour[];
  missing: MissingName[];
  idle: IdleName[];
  repeats: Repeat[];
  aside: SetAside[];
  asideCount: number;
  unread: string[];
};

type CodeAt = (file: string, line: number) => string;

const MOST_NAMES = 14;
const MOST_EXAMPLES_READ = 20;
const WORKS_IN_EVERY_FILE = 2;
const CHOICES: Role[] = ["text", "background", "border", "icon"];

const total = (names: TokenName[]) => names.reduce((sum, { uses }) => sum + uses.length, 0);
const usesAs = ({ uses }: TokenName, role: Role) => uses.filter((use) => use.role === role);

function inOrder(names: TokenName[]): TokenName[] {
  return names
    .filter(({ alpha }) => alpha > 0)
    .sort(
      (a, b) =>
        Number(b.alpha === 1) - Number(a.alpha === 1) ||
        Number(b.light) - Number(a.light) ||
        b.uses.length - a.uses.length,
    );
}

function bestOf(names: TokenName[], solid: TokenName[]): string | null {
  const isCssName = ({ name }: TokenName) => Number(name.startsWith("--"));
  const [best] = [...solid].sort(
    (a, b) => b.uses.length - a.uses.length || isCssName(b) - isCssName(a),
  );
  return (best ?? names[0])?.name ?? null;
}

const worthAs = (name: TokenName, role: Role) =>
  usesAs(name, role).length * (name.name.startsWith("--") ? WORKS_IN_EVERY_FILE : 1);

function exampleOf(uses: NameUse[], codeAt: CodeAt): CodePlace | undefined {
  const byExtension = [...grouped(uses, ({ file }) => posix.extname(file)).values()];
  const [usual = []] = byExtension.sort((a, b) => b.length - a.length);
  const [shortest] = usual
    .slice(0, MOST_EXAMPLES_READ)
    .map(({ file, line }) => ({ file, line, code: codeAt(file, line) }))
    .sort((a, b) => a.code.length - b.code.length);
  return shortest;
}

function byRoleOf(solid: TokenName[], codeAt: CodeAt): PaletteColour["byRole"] {
  return CHOICES.flatMap((role) => {
    const [top] = solid
      .filter(({ name }) => mayBeFor(name, role))
      .sort((a, b) => worthAs(b, role) - worthAs(a, role));
    const uses = top ? usesAs(top, role) : [];
    const like = exampleOf(uses, codeAt);
    return top && like ? [{ role, name: top.name, uses: uses.length, like }] : [];
  });
}

export function buildPalette(project: Project, codeAt: CodeAt, unread: string[]): Palette {
  const sorted = sortColours(project);
  const { colours, tokens } = sorted;
  const darkOf = ({ name, light, dark }: TokenName) =>
    light && !dark ? tokens.sidesOf.get(name)?.dark?.hex : undefined;
  const namesAt = new Map(colours.map(({ hex, names }) => [hex, names]));

  const readPlace = (place: Written, name: TokenName | undefined): TypedPlace => {
    const { file, line, raw, dark } = place;
    const turns = name && darkOf(name);
    const stuck = name !== undefined && !dark && name.light && !name.dark;
    return {
      file,
      line,
      raw,
      code: codeAt(file, line),
      ...(name ? { fix: name.name } : {}),
      ...(turns ? { turns } : {}),
      ...(stuck ? { stuck } : {}),
    };
  };

  const describe = ({ hex, kind, names: all, typed, near }: Sorted["colours"][number]) => {
    const names = inOrder(all);
    const solid = names.filter(({ alpha, light }) => alpha === 1 && light);
    const byRole = byRoleOf(solid, codeAt);
    const isListed = ({ name, alpha, light }: TokenName, i: number) =>
      i < MOST_NAMES ||
      byRole.some((row) => row.name === name) ||
      names.findIndex((n) => n.alpha === alpha && n.light === light) === i;
    const twin =
      kind === "drift"
        ? namesAt.get(near?.hex ?? "")?.find((n) => n.name === near?.name && n.alpha === 1)
        : undefined;
    const fixFor = (place: Written) => {
      if (twin) return sorted.canSwap(twin, place) ? twin : undefined;
      return nameFor(place, all, sorted.canSwap);
    };
    return {
      hex,
      kind,
      ...lookOf(hex),
      uses: typed.length + total(names),
      usesByName: total(names.filter(({ light }) => light)),
      best: bestOf(names, solid),
      names: names.filter(isListed).map((n) => ({
        name: n.name,
        alpha: n.alpha,
        light: n.light,
        dark: n.dark,
        uses: n.uses.length,
        other: darkOf(n),
        file: n.at.file,
        line: n.at.line,
      })),
      nameCount: names.length,
      darkNameCount: names.filter(({ light }) => !light).length,
      byRole,
      typed: typed.map((place) => readPlace(place, fixFor(place))),
      near: near && { ...near, apart: Number(near.apart.toFixed(2)) },
    };
  };

  return {
    colours: colours.map(describe),
    missing: missingIn(project, sorted, codeAt),
    idle: idleIn(project, sorted),
    repeats: findRepeats(project, tokens, codeAt),
    ...asideIn(project),
    unread,
  };
}

function missingIn(project: Project, { tokens }: Sorted, codeAt: CodeAt): MissingName[] {
  return missingNames(project)
    .map(({ name, uses }) => {
      const closest = closestName(name, project, tokens);
      return {
        name,
        closest,
        hex: (closest && tokens.sidesOf.get(closest)?.light?.hex) || null,
        places: uses.map(({ file, line }) => ({ file, line, code: codeAt(file, line) })),
      };
    })
    .sort((a, b) => b.places.length - a.places.length);
}

function idleIn(project: Project, { tokens }: Sorted): IdleName[] {
  return idleNames(project, tokens)
    .flatMap((name) => {
      const sides = tokens.sidesOf.get(name);
      const hex = (sides?.light ?? sides?.dark ?? tokens.othersOf.get(name)?.[0])?.hex;
      const [at] = project.byName.get(name) ?? [];
      return hex && at ? [{ name, hex, file: at.file, line: at.line }] : [];
    })
    .sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
}

function asideIn({ written }: Project): Pick<Palette, "aside" | "asideCount"> {
  const all = written.flatMap(({ hex, alpha, aside, file, line }) =>
    aside && alpha > 0 ? [{ hex, why: aside, file, line }] : [],
  );
  const aside = [...grouped(all, ({ hex }) => hex).values()].flatMap((same) => same.slice(0, 1));
  return { aside, asideCount: all.length };
}
