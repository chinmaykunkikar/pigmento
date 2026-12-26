import { posix } from "node:path";
import { extensionOf } from "./ext";
import { NOT_CODE } from "./ways";
import { splitName, withoutExtension } from "./words";

const NEIGHBOURS = 10;
const FEWEST = 3;
const MOST = 0.6;
const LEFTOVERS = /(?:\s*\(\d+\)|\s+(?:-\s+)?copy(?:\s+\d+)?|_\d+dp(?:_.*)?)$/i;
const NO_NAME = /^(?:clean|screen)[\s_-]?shot|=|^[\da-f-]{16,}$/i;
const SAYS_NOTHING = new Set(
  "asset download ellipse file frame group icon image img layer path pasted picture rectangle svg union unnamed untitled vector".split(
    " ",
  ),
);

type Style = "kebab" | "snake" | "camel" | "pascal";

const STYLES: [Style, RegExp][] = [
  ["kebab", /^[\p{Ll}\p{Lo}\p{M}\p{N}.-]+$/u],
  ["snake", /^[\p{Ll}\p{Lo}\p{M}\p{N}._]+$/u],
  ["camel", /^\p{Ll}[\p{L}\p{M}\p{N}]*(?:\.[\p{L}\p{N}.]+)?$/u],
  ["pascal", /^\p{Lu}[\p{L}\p{M}\p{N}]*(?:\.[\p{L}\p{N}.]+)?$/u],
];

export type Place = {
  path: string;
  named: boolean;
  agree: number;
  of: number;
  type: string;
  coloured: boolean;
};
export type Given = { name: string; idea: string | null; coloured: boolean };

export function suggestPlace(
  { name, idea, coloured }: Given,
  nearest: string[],
  all: string[],
): Place | null {
  const alike = nearest
    .filter((path) => extensionOf(path) === extensionOf(name) && !NOT_CODE.test(path))
    .slice(0, NEIGHBOURS);
  const [first] = countBy(alike.map((path) => posix.dirname(path)));
  if (!first) return null;
  const [folder, agree] = first;
  if (agree < FEWEST || agree < alike.length * MOST) return null;
  const there = all.filter((path) => posix.dirname(path) === folder).map(stemOf);
  const dot = name.lastIndexOf(".");
  const stem = nameLike(name.slice(0, dot), there) ?? (idea && nameLike(idea, there));
  const named = Boolean(stem) && !there.some((it) => it.toLowerCase() === stem?.toLowerCase());
  const file = named ? `${stem}${name.slice(dot).toLowerCase()}` : "/";
  const type = extensionOf(name).toUpperCase();
  return { path: posix.join(folder, file), named, agree, of: alike.length, type, coloured };
}

export function nameLike(given: string, neighbours: string[]): string | null {
  const [, stem = "", density = ""] = withoutLeftovers(given.trim()).match(/^(.*?)(@\dx)?$/) ?? [];
  const words = splitName(stem);
  const tells = words.some((word) => /\p{L}{2}/u.test(word) && !SAYS_NOTHING.has(word));
  if (!tells || NO_NAME.test(stem)) return null;
  const parts = neighbours.map(splitName);
  const lead = usual(parts.map((part) => (part.length > 1 ? part[0] : undefined)));
  const all = lead && !words.includes(lead) ? [lead, ...words] : words;
  const lower = breaksCase(stem, neighbours) ? "kebab" : undefined;
  const style = usual(neighbours.map(onlyStyle).filter((found) => found !== undefined)) ?? lower;
  const fits = STYLES.some(([name, shape]) => (style ?? name) === name && shape.test(stem));
  const isKept = fits && all === words;
  return `${isKept ? stem : join(all, style ?? onlyStyle(stem))}${density}`;
}

function onlyStyle(stem: string): Style | undefined {
  const styles = STYLES.filter(([, shape]) => shape.test(stem)).map(([style]) => style);
  return styles.length === 1 ? styles[0] : undefined;
}

function breaksCase(stem: string, neighbours: string[]): boolean {
  const isLower = (text: string) => text === text.toLowerCase();
  return !isLower(stem) && usual(neighbours.map((name) => `${isLower(name)}`)) === "true";
}

function usual<T extends string>(values: (T | undefined)[]): T | undefined {
  const [first] = countBy(values.filter((value) => value !== undefined));
  if (!first || /^\d+$/.test(first[0])) return undefined;
  return first[1] >= FEWEST && first[1] > values.length * MOST ? first[0] : undefined;
}

function join(words: string[], style: Style = "kebab"): string {
  const upper = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
  if (style === "kebab") return words.join("-");
  if (style === "snake") return words.join("_");
  return words.map((word, i) => (i === 0 && style === "camel" ? word : upper(word))).join("");
}

function withoutLeftovers(stem: string): string {
  const shorter = stem.replace(LEFTOVERS, "");
  return shorter === stem || !shorter ? stem : withoutLeftovers(shorter);
}

function stemOf(path: string): string {
  return withoutExtension(posix.basename(path));
}

function countBy<T extends string>(values: T[]): [T, number][] {
  const counts = new Map<T, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
}
