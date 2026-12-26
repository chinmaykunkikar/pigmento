import { backsUpAKnownName, type Project } from "./project";
import type { NameUse } from "./reading";
import type { Tokens } from "./tokens";

export const FROM_A_LIBRARY = /^--(sl|tw|ag|reka|radix|ifm|el|vp|bs|v)-/;
const TAILWIND_PALETTE =
  /^--color-(white|black|(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|taupe|mauve|mist|olive)-\d+)$/;
const NOT_A_COLOUR =
  /size|width|height|radius|font|spacing|inset|duration|offset|opacity|index|style/i;
const SETS_A_SIZE = /size|width|height|radius|font/;
const PAINTED = new Set(["text", "background", "border", "icon"]);

const firstWord = (name: string) => name.split("-").filter(Boolean)[0];

export type Missing = { name: string; uses: NameUse[] };

export function missingNames(project: Project): Missing[] {
  const { byName, mentions, usesOf, set } = project;
  const families = new Set(
    [...byName.keys()].filter((name) => name.startsWith("--")).map(firstWord),
  );
  const couldBeOurs = (name: string) =>
    name.startsWith("--") &&
    !name.endsWith("-") &&
    !byName.has(name) &&
    !mentions.has(name) &&
    !set.some((start) => name.startsWith(start)) &&
    !TAILWIND_PALETTE.test(name) &&
    !FROM_A_LIBRARY.test(name) &&
    !NOT_A_COLOUR.test(name) &&
    families.has(firstWord(name));
  return [...usesOf]
    .filter(([name]) => couldBeOurs(name))
    .map(([name, uses]) => ({
      name,
      uses: uses.filter(
        ({ file, backup, behind, role, inside }) =>
          !backup &&
          !backsUpAKnownName(project, behind) &&
          !project.gaps.has(project.packageOf(file)) &&
          PAINTED.has(role) &&
          !SETS_A_SIZE.test(inside ?? ""),
      ),
    }))
    .filter(({ uses }) => uses.length > 0);
}

export function idleNames({ byName, mentions, usesOf, built }: Project, tokens: Tokens): string[] {
  return [...tokens.names].filter(
    (name) =>
      name.startsWith("--") &&
      !usesOf.has(name) &&
      (mentions.get(name) ?? 0) <= (byName.get(name)?.length ?? 0) &&
      !built.some((start) => name.startsWith(start)),
  );
}

const partsOf = (name: string) =>
  name
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
const withoutNumber = (part: string | undefined) => part?.replace(/\d+$/, "");
const PLAIN_ENDING = /^(base|default|normal)$/;
const A_STATE = /hover|active|focus|disabled|dark|light/;

export function closestName(name: string, project: Project, tokens: Tokens): string | null {
  const mine = partsOf(name);
  const last = mine.at(-1) ?? "";
  const start = mine.slice(0, -1).join();
  const options = [...tokens.names]
    .filter((other) => other.startsWith("--") && project.byName.get(other)?.some((d) => d.shared))
    .map((other) => ({ other, parts: partsOf(other) }));
  const alikeBy = [
    options.filter(({ parts }) => parts.join("") === mine.join("")),
    options.filter(({ parts }) => PLAIN_ENDING.test(last) && parts.join() === start),
    options.filter(
      ({ parts }) =>
        /\d$/.test(last) &&
        parts.length === mine.length &&
        parts.slice(0, -1).join() === start &&
        withoutNumber(parts.at(-1)) === withoutNumber(last),
    ),
    options.filter(
      ({ parts }) =>
        parts.length === mine.length + 1 &&
        mine.every((part) => parts.includes(part)) &&
        !A_STATE.test(parts.join()),
    ),
  ];
  const usesOf = (other: string) => project.usesOf.get(other)?.length ?? 0;
  const [best] = (alikeBy.find((list) => list.length > 0) ?? []).sort(
    (a, b) => usesOf(b.other) - usesOf(a.other),
  );
  return best?.other ?? null;
}
