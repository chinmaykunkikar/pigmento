import type { Dirent } from "node:fs";
import { readdir, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, join, resolve, sep } from "node:path";
import pLimit from "p-limit";
import { NotAProject, projectRoot } from "./projects";
import { plural } from "./search/wording";

export type Folder = {
  path: string;
  shown: string;
  name: string;
  parent: string;
  isProject: boolean;
  isWorktree: boolean;
  usedAt: string | null;
};

const LEVELS_FROM_HOME = 3;
const LEVELS_BESIDE_A_PROJECT = 2;
const MOST_FOLDERS_READ = 20_000;
const READS_AT_ONCE = 8;
const LONGEST_SEARCH_MS = 2000;
const HOLDS_OTHER_DISKS = /^\/(Volumes|mnt|net|(run\/)?media(\/[^/]+)?)?$/;
const MOST_SHOWN = 200;
const MARKS = new Set([
  "Cargo.toml",
  "Gemfile",
  "Package.swift",
  "build.gradle",
  "build.gradle.kts",
  "composer.json",
  "deno.json",
  "go.mod",
  "mix.exs",
  "package.json",
  "pigmento.config.ts",
  "pom.xml",
  "pubspec.yaml",
  "pyproject.toml",
]);
const MARK_ENDINGS = /\.(xcodeproj|sln|csproj)$/;
const NEVER_PROJECTS = new Set(["node_modules", "vendor"]);
const NOT_LOOKED_AT_IN_HOME = new Set([
  "AppData",
  "Applications",
  "Desktop",
  "Documents",
  "Downloads",
  "Library",
  "Movies",
  "Music",
  "Pictures",
  "Public",
]);

const read = (path: string) => readdir(path, { withFileTypes: true }).catch((): Dirent[] => []);

const look = (path: string) => stat(path).catch(() => null);

async function inTime<T>(work: Promise<T>, until: number, otherwise: T): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<T>((done) => {
    timer = setTimeout(() => done(otherwise), Math.max(0, until - Date.now()));
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

function shownIn(home: string, path: string): string {
  if (path === home) return "~";
  return path.startsWith(home + sep) ? `~${path.slice(home.length)}` : path;
}

const isPrivate = (home: string, path: string) =>
  dirname(path) === home && NOT_LOOKED_AT_IN_HOME.has(basename(path));

async function describe(home: string, path: string): Promise<Folder> {
  const [log, git, manifest] = isPrivate(home, path)
    ? []
    : await Promise.all([
        look(join(path, ".git", "logs", "HEAD")),
        look(join(path, ".git")),
        look(join(path, "package.json")),
      ]);
  return {
    path,
    shown: shownIn(home, path),
    name: basename(path),
    parent: shownIn(home, dirname(path)),
    isProject: Boolean(git ?? manifest),
    isWorktree: git?.isFile() ?? false,
    usedAt: (log ?? git ?? manifest)?.mtime.toISOString() ?? null,
  };
}

type Start = { path: string; levels: number };

async function searchFrom(starts: Start[], home: string): Promise<string[]> {
  const isStart = new Set(starts.map(({ path }) => path));
  const limit = pLimit(READS_AT_ONCE);
  const until = Date.now() + LONGEST_SEARCH_MS;
  let left = MOST_FOLDERS_READ;

  const search = async (path: string, levels: number): Promise<string[]> => {
    if (left-- <= 0 || Date.now() > until) return [];
    const entries = await limit(() => inTime(read(path), until, []));
    const has = (name: string) => entries.some((entry) => entry.name === name);
    if (!isStart.has(path) && has(".git")) return [path];
    const folders = entries.filter(
      (entry) =>
        entry.isDirectory() &&
        !entry.name.startsWith(".") &&
        !NEVER_PROJECTS.has(entry.name) &&
        !isPrivate(home, join(path, entry.name)),
    );
    const inside =
      levels > 0 ? folders.map(({ name }) => search(join(path, name), levels - 1)) : [];
    const found = (await Promise.all(inside)).flat();
    return found.length === 0 && !isStart.has(path) && has("package.json") ? [path] : found;
  };

  const found = await Promise.all(starts.map(({ path, levels }) => search(path, levels)));
  return [...new Set(found.flat())];
}

export async function findProjects(known: string[], home = homedir()): Promise<Folder[]> {
  const beside = new Set(
    known.map((path) => dirname(path)).filter((path) => !HOLDS_OTHER_DISKS.test(path)),
  );
  const found = await searchFrom(
    [
      { path: home, levels: LEVELS_FROM_HOME },
      ...[...beside].map((path) => ({ path, levels: LEVELS_BESIDE_A_PROJECT })),
    ],
    home,
  );
  const fresh = found.filter((path) => !known.includes(path));
  const folders = await Promise.all(fresh.map((path) => describe(home, path)));
  const isBeside = ({ path }: Folder) => Number(beside.has(dirname(path)));
  return folders.sort(
    (a, b) => isBeside(b) - isBeside(a) || (b.usedAt ?? "").localeCompare(a.usedAt ?? ""),
  );
}

async function isInRepository(path: string, home: string): Promise<boolean> {
  for (let at = path; at !== home && dirname(at) !== at; at = dirname(at)) {
    if (await look(join(at, ".git"))) return true;
  }
  return false;
}

export async function requireProject(path: string, home = homedir()): Promise<void> {
  if (await isInRepository(path, home)) return;
  const names = (await read(path)).map(({ name }) => name);
  const isMarked = names.some((name) => MARKS.has(name) || MARK_ENDINGS.test(name));
  const inside = await searchFrom([{ path, levels: LEVELS_BESIDE_A_PROJECT }], home);
  const repositories = await Promise.all(inside.map((at) => look(join(at, ".git"))));
  const holds = isMarked ? repositories.filter(Boolean).length : inside.length;
  if (isMarked && holds < 2) return;
  const name = basename(path);
  const why =
    holds > 0
      ? `${name} isn’t a project, but ${plural(holds, "project is", "projects are")} inside it.`
      : `${name} doesn’t look like a project. There is no .git, package.json or similar file in it.`;
  throw new NotAProject(why, holds);
}

function allowed(path: string): string | null {
  try {
    return projectRoot(path);
  } catch {
    return null;
  }
}

export type Typed = { exact: Folder | null; inside: Folder[] };

export async function foldersAt(typed: string, home = homedir()): Promise<Typed> {
  const full = typed.replace(/^~(?=[/\\]|$)/, home);
  const isOpen = /[/\\]$/.test(full) || typed === "~";
  const path = resolve(full);
  const parent = isOpen ? path : dirname(path);
  const start = isOpen ? "" : basename(path).toLowerCase();
  const names = (await read(parent))
    .filter((entry) => entry.isDirectory() && entry.name.toLowerCase().startsWith(start))
    .map(({ name }) => name)
    .filter((name) => start.startsWith(".") || !name.startsWith("."))
    .sort((a, b) => a.localeCompare(b))
    .slice(0, MOST_SHOWN);
  const exact = allowed(path);
  const [self, ...inside] = await Promise.all([
    exact ? describe(home, exact) : null,
    ...names.map((name) => describe(home, join(parent, name))),
  ]);
  return {
    exact: self ?? null,
    inside: inside
      .filter((folder) => folder !== null && folder.path !== exact)
      .sort((a, b) => Number(b?.isProject) - Number(a?.isProject)) as Folder[],
  };
}
