import { backsUpAKnownName, grouped, type Project } from "./project";
import type { Written } from "./reading";
import { type CanSwap, createSwaps } from "./swap";
import { findTokens, sidesNamed, type TokenName, type Tokens } from "./tokens";
import { type Neighbour, nearestAmong, SAME } from "./value";

export type ColourKind = "token" | "drift" | "loose" | "once";
export type Near = { hex: string; name: string; apart: number };

export type SortedColour = {
  hex: string;
  kind: ColourKind;
  names: TokenName[];
  typed: Written[];
  near: Near | null;
};

type Unsorted = Pick<SortedColour, "hex" | "names" | "typed">;

const LEVEL = 0.25;
const isSolid = ({ alpha }: TokenName) => alpha === 1;

function scoreFor(typed: Written[]): (name: TokenName) => number {
  const roles = new Set(typed.map(({ role }) => role));
  return ({ light, uses }) => {
    const sameJob = uses.filter(({ role }) => roles.has(role)).length;
    return (light ? 1e6 : 0) + sameJob * 10 + uses.length;
  };
}

function bestOf(
  neighbours: Neighbour<Unsorted>[],
  typed: Written[],
  allows: (name: TokenName) => boolean,
): Near | null {
  const scoreOf = scoreFor(typed);
  const [best] = neighbours
    .flatMap(({ colour, distance }) =>
      colour.names
        .filter((name) => isSolid(name) && allows(name))
        .map((name) => ({
          hex: colour.hex,
          name: name.name,
          apart: distance,
          score: scoreOf(name),
        })),
    )
    .sort((a, b) => b.score - a.score);
  return best ? { hex: best.hex, name: best.name, apart: best.apart } : null;
}

type Nearest = ReturnType<typeof nearestAmong<Unsorted>>;

function sortOne(colour: Unsorted, nearest: Nearest, canSwap: CanSwap): SortedColour {
  const { hex, names, typed } = colour;
  if (names.length > 0) return { ...colour, kind: "token", near: null };
  const isUsable = (name: TokenName) => typed.some((place) => canSwap(name, place));
  const around = nearest(hex);
  const twins = around.filter(
    ({ colour: other, distance }) =>
      distance < SAME && other.names.some((name) => isSolid(name) && isUsable(name)),
  );
  const [closest] = twins;
  if (closest) {
    const level = twins.filter(({ distance }) => distance <= closest.distance + LEVEL);
    return { ...colour, kind: "drift", near: bestOf(level, typed, isUsable) };
  }
  const near = bestOf(around.slice(0, 1), typed, () => true);
  return { ...colour, kind: typed.length === 1 ? "once" : "loose", near };
}

const NOTHING: Set<string> = new Set();

function valuesByName({ names, sidesOf, othersOf }: Tokens): (name: string) => Set<string> {
  const known = new Map(
    [...names].map((name) => {
      const { light, dark } = sidesOf.get(name) ?? {};
      const values = [light, dark, ...(othersOf.get(name) ?? [])];
      return [name, new Set(values.flatMap((value) => value?.hex ?? []))];
    }),
  );
  return (name) => known.get(name) ?? NOTHING;
}

export type Sorted = { colours: SortedColour[]; tokens: Tokens; canSwap: CanSwap };

export function sortColours(project: Project): Sorted {
  const tokens = findTokens(project);
  const canSwap = createSwaps(project, tokens);
  const namesAt = grouped(sidesNamed(project, tokens), ({ hex }) => hex);
  const setBy = valuesByName(tokens);
  const typed = project.written.filter(
    ({ hex, alpha, aside, behind, inside }) =>
      alpha > 0 &&
      !aside &&
      !backsUpAKnownName(project, behind) &&
      !(inside && setBy(inside).has(hex)),
  );
  const typedAt = grouped(typed, ({ hex }) => hex);
  const namesFor = (hex: string): TokenName[] => {
    const names = (namesAt.get(hex) ?? []).map(({ name }) => name);
    const inAMode = names.filter(({ light, dark }) => light || dark);
    return inAMode.length > 0 || typedAt.has(hex) ? inAMode : names;
  };
  const all = [...new Set([...namesAt.keys(), ...typedAt.keys()])]
    .map((hex) => ({
      hex,
      names: namesFor(hex),
      typed: typedAt.get(hex) ?? [],
    }))
    .filter((c) => c.typed.length > 0 || c.names.some(({ alpha }) => alpha > 0));
  const named = all.filter(({ names }) => names.some(isSolid));
  const nearest = nearestAmong(named);
  return { colours: all.map((colour) => sortOne(colour, nearest, canSwap)), tokens, canSwap };
}

export function nameFor(
  place: Written,
  names: TokenName[],
  canSwap: CanSwap,
): TokenName | undefined {
  const worth = ({ name, uses }: TokenName) => {
    const sameJob = uses.filter(({ role }) => role === place.role).length;
    return sameJob * 1000 + uses.length + (name.startsWith("--") ? 0.5 : 0);
  };
  return names
    .filter((name) => name.alpha === place.alpha && canSwap(name, place))
    .sort((a, b) => worth(b) - worth(a))[0];
}
