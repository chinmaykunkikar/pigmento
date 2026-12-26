import { posix } from "node:path";

export type Evidence = { image: string; code: string; written: string };
export type Spell = (path: string) => string | null;

type Way = { mark: string; base: string; shared: number };
type Seen = Evidence & { way: Way | null };
type Vote = { way: Way | null; files: Set<string> };

const ONLY_MARKS = /^[@~#$]*$/;
const MARKS = /^[@~#$]+/;
export const NOT_CODE =
  /\.(?:json|ya?ml)$|(?:^|[/._-])(?:tests?|specs?|e2e|fixtures|snapshots?|__\w+__)[/._-]/i;
const FROM_ONE_FOLDER = /^(?:(?:[a-z][\w+.-]*:)?\.{1,2}\/|file:)/i;
const UNSAFE_IN_ADDRESS = /[%#?\s]/g;
const SITE_FOLDER = /(?:^|\/)(?:public|static)\/$/;

export function learnWays(evidence: Evidence[]): Spell {
  const seen = evidence.flatMap((line): Seen[] => {
    const way = NOT_CODE.test(line.code) ? undefined : wayOf(line);
    return way === undefined ? [] : [{ ...line, way }];
  });
  const users = new Map<string, Set<string>>();
  for (const { way, image } of seen) {
    users.set(keyOf(way), (users.get(keyOf(way)) ?? new Set()).add(image));
  }
  const isProven = (way: Way) => fitsFolder(way) || (users.get(keyOf(way))?.size ?? 0) > 1;

  const own = new Map<string, string[]>();
  const votes = new Map<string, Map<string, Vote>>();
  for (const { image, code, written, way } of seen) {
    if (way && !isProven(way)) continue;
    if (way) listIn(own, image).push(written);
    for (const folder of foldersAbove(image)) {
      const here = votes.get(folder) ?? new Map<string, Vote>();
      const vote = here.get(keyOf(way)) ?? { way, files: new Set() };
      vote.files.add(code);
      votes.set(folder, here.set(keyOf(way), vote));
    }
  }
  const usual = new Map([...votes].map(([folder, here]) => [folder, winner([...here.values()])]));

  return (path) => {
    const known = mostCommon(own.get(path) ?? []);
    if (known) return known;
    for (const folder of foldersAbove(path)) {
      const way = usual.get(folder);
      if (way === null) return null;
      if (!way || !path.startsWith(way.base)) continue;
      const rest = path.slice(way.base.length);
      const isAddress = way.mark.startsWith("/");
      const spelled =
        way.mark + (isAddress ? rest.replace(UNSAFE_IN_ADDRESS, encodeURIComponent) : rest);
      return spelled.includes("/") ? spelled : null;
    }
    return null;
  };
}

function wayOf({ image, code, written }: Evidence): Way | null | undefined {
  const folder = written.slice(0, written.lastIndexOf("/") + 1);
  const home = image.slice(0, image.lastIndexOf("/") + 1);
  const fromCode = posix.join(posix.dirname(code), folder, posix.basename(image));
  if (FROM_ONE_FOLDER.test(written) || (!folder.startsWith("/") && fromCode === image)) return null;
  if (!folder || /[%\\]/.test(folder)) return undefined;
  const wrote = foldersIn(folder);
  const real = foldersIn(home);
  const most = wrote.length - marked(wrote, real);
  let shared = 0;
  while (shared < most && wrote.at(-1 - shared) === real.at(-1 - shared)) shared++;
  return {
    mark: wrote.slice(0, wrote.length - shared).join(""),
    base: real.slice(0, real.length - shared).join(""),
    shared,
  };
}

function fitsFolder({ mark, base, shared }: Way): boolean {
  const alias = mark.replace(/^[@~#$/]+/, "");
  if (shared > 0 || SITE_FOLDER.test(base)) return true;
  return alias ? `/${base}`.endsWith(`/${alias}`) : mark !== "/";
}

function marked(wrote: string[], real: string[]): number {
  const [first = ""] = wrote;
  const name = first.slice(0, -1);
  if (ONLY_MARKS.test(name)) return 1;
  if (!MARKS.test(name)) return 0;
  const isFolder = real.at(-wrote.length) === first.replace(MARKS, "");
  return name.startsWith("@") && !isFolder ? 2 : 1;
}

function foldersIn(path: string): string[] {
  return path.split(/(?<=\/)/);
}

function foldersAbove(path: string): string[] {
  const parent = posix.dirname(path);
  return parent === path ? [] : [parent, ...foldersAbove(parent)];
}

function keyOf(way: Way | null): string {
  return way ? `${way.mark}\n${way.base}` : "";
}

function listIn(lists: Map<string, string[]>, key: string): string[] {
  const list = lists.get(key) ?? [];
  lists.set(key, list);
  return list;
}

function winner(votes: Vote[]): Way | null | undefined {
  const preferred = ({ way, files }: Vote) => files.size + (way ? 0.5 : 0);
  return votes.sort((a, b) => preferred(b) - preferred(a))[0]?.way;
}

function mostCommon(values: string[]): string | undefined {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
}
