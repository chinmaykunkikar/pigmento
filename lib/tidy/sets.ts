import { existsSync, readFileSync } from "node:fs";
import { posix } from "node:path";
import type { Db } from "@/lib/db/client";
import { listDecisions } from "@/lib/db/queries/decisions";
import { listCopyUsages, listStock, type StockImage } from "@/lib/db/queries/stock";
import type { Decision, Source } from "@/lib/db/schema";
import { forwardSlashes, isDeleted } from "@/lib/indexer/paths";
import type { ImageFile } from "@/lib/indexer/pin";
import { createRewriter, type Mention } from "./rewrite";
import type { Change, Copy, CopySet } from "./status";

type Usage = ReturnType<typeof listCopyUsages>[number];
type Rewriter = ReturnType<typeof createRewriter>;
type Place = Pick<Change, "file" | "line">;
type Found = Place & ({ mention: Mention } | { snippet: string });

export function listSets(db: Db, source: Source): CopySet[] {
  const images = listStock(db, source.id);
  const usages = groupBy(listCopyUsages(db, source.id), ({ assetId }) => assetId);
  const decisions = new Map(listDecisions(db, source.id).map((d) => [d.hash, d]));
  const root = forwardSlashes(source.root);
  const packages = packageFolders(root, images, [...usages.values()].flat());
  const files = images.map(({ id, path }): ImageFile => {
    return { id, name: posix.basename(path), absPath: `${root}/${path}` };
  });
  const context = {
    root,
    packages,
    decisions,
    usages,
    hashAt: new Map(images.map(({ path, hash }) => [path, hash])),
    files: new Map(files.map((file) => [file.id, file])),
    usesAt: new Map(images.map(({ path, uses }) => [path, uses])),
    linesOf: lineReader(),
    rewriter: createRewriter(files, [...packages]),
  };
  const groups = groupBy(images, ({ hash }) => hash);
  const repeated = [...groups].filter(([, copies]) => copies.length > 1);
  const merged = [...decisions.values()].filter(
    ({ hash, keep }) => keep !== null && (groups.get(hash)?.length ?? 0) < 2,
  );
  return [
    ...repeated.map(([hash, copies]) => toSet(hash, copies, context)).sort(easiestFirst),
    ...merged
      .map(({ hash }) => toSet(hash, groups.get(hash) ?? [], context))
      .filter(({ gone, keepIsGone }) => gone.length > 0 || keepIsGone),
  ];
}

type Context = {
  root: string;
  packages: Set<string>;
  decisions: Map<string, Decision>;
  usages: Map<number, Usage[]>;
  hashAt: Map<string, string>;
  files: Map<number, ImageFile>;
  usesAt: Map<string, number>;
  linesOf: (codeFile: string) => string[];
  rewriter: Rewriter;
};

function toSet(hash: string, found: StockImage[], context: Context): CopySet {
  const { root, packages, decisions, usages, hashAt } = context;
  const decided = decisions.get(hash);
  const keep = decided?.keep ?? null;
  const isRedrawn = keep !== null && hashAt.has(keep) && hashAt.get(keep) !== hash;
  const images = isRedrawn && found.length < 2 ? [] : found;
  const paths = images.map(({ path }) => path);
  const inPackages = new Set(paths.map((path) => packageOf(`${root}/${path}`, packages))).size;
  const copies = images.map(({ id, path, uses }): Copy => {
    const open = (usages.get(id) ?? []).filter(({ sure }) => !sure);
    return {
      id,
      path,
      uses,
      open: open.map(({ codeFile, line, snippet }) => {
        return { file: posix.relative(root, codeFile), line, text: snippet };
      }),
    };
  });
  return {
    hash,
    kind: images[0]?.kind ?? "icon",
    pale: images[0]?.pale ?? false,
    packages: inPackages,
    maybeOnPurpose: inPackages > 1 || new Set(paths.map((path) => posix.dirname(path))).size === 1,
    copies,
    changes: copies.length > 1 ? changesIn(copies, context) : [],
    suggested: suggest(copies, context.usesAt),
    decision: settled(decided, paths, isRedrawn),
    keepIsGone: keep !== null && isDeleted(root, keep, hashAt),
    gone: keep
      ? (decided?.copies ?? []).filter((path) => path !== keep && isDeleted(root, path, hashAt))
      : [],
    leftover: decided?.leftover ?? [],
  };
}

function settled(
  decided: Decision | undefined,
  paths: string[],
  isRedrawn: boolean,
): CopySet["decision"] {
  if (!decided) return null;
  const { keep, done, copies } = decided;
  const hasNew = paths.some((path) => !copies.includes(path));
  return paths.length > 1 && (isRedrawn || hasNew) ? null : { keep, done };
}

function changesIn(copies: Copy[], context: Context): Change[][] {
  const { files, usages, rewriter } = context;
  const found = new Map(
    copies.flatMap(({ id }) => {
      const file = files.get(id);
      const sure = (usages.get(id) ?? []).filter((usage) => usage.sure);
      return file ? [[id, sure.flatMap((usage) => find(file, usage, context))]] : [];
    }),
  );
  return copies.map(({ id: kept }) => {
    const keep = files.get(kept);
    if (!keep) return [];
    const drops = copies.filter(({ id }) => id !== kept);
    const rewrite = rewriter.rewriterFor(keep, new Set(drops.map(({ id }) => id)));
    return drops.flatMap(({ id }) => {
      const drop = files.get(id);
      if (!drop) return [];
      return (found.get(id) ?? []).map(({ file, line, ...what }): Change => {
        if ("snippet" in what) return { file, line, old: what.snippet, next: null };
        return { file, line, ...rewrite(what.mention, drop) };
      });
    });
  });
}

function find(
  image: ImageFile,
  { codeFile, line, snippet }: Usage,
  { root, linesOf, rewriter }: Context,
): Found[] {
  const file = posix.relative(root, codeFile);
  const lines = linesOf(codeFile);
  const spot = { codeFile, previous: lines[line - 2] ?? "", line: lines[line - 1] ?? "" };
  const mentions = rewriter.mentionsOf(image, spot);
  if (mentions.length === 0) return [{ file, line, snippet }];
  return mentions.map((mention) => ({ file, line, mention }));
}

function lineReader(): Context["linesOf"] {
  const read = new Map<string, string[]>();
  return (codeFile) => {
    const lines = read.get(codeFile) ?? readLines(codeFile);
    read.set(codeFile, lines);
    return lines;
  };
}

function readLines(codeFile: string): string[] {
  try {
    return readFileSync(codeFile, "utf8").split(/\r?\n/);
  } catch {
    return [];
  }
}

function packageFolders(root: string, images: StockImage[], usages: Usage[]): Set<string> {
  const folders = new Set([root]);
  const add = (from: string, path: string) => {
    let folder = posix.dirname(path);
    while (folder !== "." && !folders.has(`${from}/${folder}`)) {
      folders.add(`${from}/${folder}`);
      folder = posix.dirname(folder);
    }
  };
  for (const { path } of images) add(root, path);
  for (const { codeFile, file } of usages) {
    const from = codeFile.slice(0, -file.length - 1);
    folders.add(from);
    add(from, file);
  }
  return new Set(
    [...folders].filter((folder) => folder === root || existsSync(`${folder}/package.json`)),
  );
}

function packageOf(path: string, packages: Set<string>): string {
  let folder = posix.dirname(path);
  while (!packages.has(folder) && folder !== posix.dirname(folder)) folder = posix.dirname(folder);
  return folder;
}

function suggest(copies: Copy[], usesAt: Map<string, number>): number {
  const withPair = ({ path, uses }: Copy) => {
    const pair = /\.dark\.\w+$/.test(path)
      ? path.replace(/\.dark(\.\w+)$/, "$1")
      : path.replace(/(\.\w+)$/, ".dark$1");
    return uses + (usesAt.get(pair) ?? 0);
  };
  const [best] = [...copies].sort(
    (a, b) =>
      withPair(b) - withPair(a) ||
      b.uses - a.uses ||
      a.path.length - b.path.length ||
      a.path.localeCompare(b.path),
  );
  return best ? copies.indexOf(best) : 0;
}

function difficulty({ packages, copies }: CopySet): number {
  if (packages > 1) return 2;
  return Number(new Set(copies.map(({ path }) => posix.basename(path))).size > 1);
}

function easiestFirst(a: CopySet, b: CopySet): number {
  const isUnused = ({ copies }: CopySet) => copies.every(({ uses }) => uses === 0);
  return (
    difficulty(a) - difficulty(b) ||
    Number(a.maybeOnPurpose) - Number(b.maybeOnPurpose) ||
    Number(isUnused(a)) - Number(isUnused(b)) ||
    b.copies.length - a.copies.length ||
    Number(a.pale) - Number(b.pale) ||
    (a.copies[0]?.path ?? "").localeCompare(b.copies[0]?.path ?? "")
  );
}

function groupBy<K, V>(values: V[], key: (value: V) => K): Map<K, V[]> {
  const groups = new Map<K, V[]>();
  for (const value of values) {
    const group = groups.get(key(value));
    if (group) group.push(value);
    else groups.set(key(value), [value]);
  }
  return groups;
}
