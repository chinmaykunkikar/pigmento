import { COUNTED, plural } from "@/lib/search/wording";
import { nameOf } from "./brief";
import { isLikely } from "./round";
import type { Copy, CopySet } from "./status";

const WORDS = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
];

export const word = (n: number) => WORDS[n] ?? n.toLocaleString("en");
export const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
export const either = (n: number, one: string, many: string) => (n === 1 ? one : many);
const counted = (n: number) => (n >= COUNTED ? `${COUNTED}+` : word(n));

export function goText(files: number, lines: number, open = 0): [string, string] {
  const go = `${upper(word(files))} ${either(files, "file goes", "files go")},`;
  if (lines > 0) return [go, `${word(lines)} ${either(lines, "line changes", "lines change")}`];
  if (open > 0) return [go, `${counted(open)} ${either(open, "line", "lines")} to check`];
  return [go, "nothing else changes"];
}

export function openText(open: number, more: boolean): string {
  const names = either(open, "line names", "lines name");
  const them = either(open, "it", "them");
  return `${upper(counted(open))} ${more ? "more " : ""}${names} the file, but Pigmento can’t tell which copy. Your agent will check ${them}.`;
}

export function bestText(sets: CopySet[]): string {
  const all = sets.filter((set) => set.copies.length > 1 && !set.maybeOnPurpose).length;
  const likely = sets.filter(isLikely).length;
  return `Pick the best in ${likely === all ? "all" : "the other"} ${likely}`;
}

const folderOf = (path: string) => path.split("/").slice(0, -1);

export function aboutText({ copies, packages }: CopySet): string {
  const names = new Set(copies.map(({ path }) => nameOf(path))).size;
  const folders = new Set(copies.map(({ path }) => folderOf(path).join("/"))).size;
  const times = copies.length === 2 ? "twice" : `${word(copies.length)} times`;
  if (packages > 1) return `The same image is saved ${times}, across ${word(packages)} packages.`;
  if (folders === 1) return `The same image has ${word(names)} names in one folder.`;
  if (names > 1) return `The same image is saved ${times}, under ${word(names)} names.`;
  const [first] = copies;
  return `${nameOf(first?.path ?? "")} is saved in ${word(copies.length)} folders. The files are identical.`;
}

export function copyUses({ uses, open }: Copy): string {
  if (uses > 0) return `used in ${plural(uses, "place")}`;
  if (open.length === 0) return "no reference found";
  return `might be used in ${open.length >= COUNTED ? `${COUNTED}+ places` : plural(open.length, "place")}`;
}

export type CardText = { title: string; folder: string };

export function cardTexts({ copies }: CopySet): CardText[] {
  const paths = copies.map(({ path }) => path);
  const sameName = new Set(paths.map(nameOf)).size === 1;
  const folders = paths.map(folderOf);
  let shared = 0;
  while (folders.every((f) => f[shared] !== undefined && f[shared] === folders[0]?.[shared])) {
    shared++;
  }
  return paths.map((path, i) => {
    const title = sameName ? placeOf(path, paths) : nameOf(path);
    const folder = folders[i]?.slice(shared).join("/") ?? "";
    return { title, folder: folder === title ? "" : folder };
  });
}

export function placeOf(path: string, all: string[]): string {
  const own = folderOf(path).reverse();
  const others = all.filter((other) => other !== path).map(folderOf);
  const only = own.find((folder) => others.every((other) => !other.includes(folder)));
  return only ?? own[0] ?? "the top folder";
}

export function leftText({ copies, decision, leftover, keepIsGone }: CopySet): string {
  const files = copies.filter(({ path }) => path !== decision?.keep).length;
  const lines = leftover.filter(({ sure }) => sure).length;
  const parts = [
    keepIsGone ? "the kept file is missing" : "",
    files > 0 ? `${plural(files, "file is", "files are")} still there` : "",
    lines > 0 ? `${plural(lines, "line still leads", "lines still lead")} to a deleted file` : "",
  ];
  return upper(parts.filter(Boolean).join(", "));
}
