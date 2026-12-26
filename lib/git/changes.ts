import { execFile } from "node:child_process";
import { promisify } from "node:util";

export type Patch = { added: Map<string, Set<number>>; removed: Map<string, string[]> };

export type Changes = {
  base: string;
  isAdded: (file: string, line: number) => boolean;
  removed: Map<string, string[]>;
};

const USUAL_BASES = ["origin/HEAD", "origin/main", "origin/master", "main", "master"];
const PLAIN_PATCH = [
  "--no-ext-diff",
  "--no-textconv",
  "--no-color",
  "--src-prefix=a/",
  "--dst-prefix=b/",
  "--unified=0",
  "--find-renames",
  "--relative",
];
const HUNK = /^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;
const run = promisify(execFile);

async function git(root: string, args: string[]): Promise<string | null> {
  const plain = ["-c", "core.quotepath=off", "-c", "core.fsmonitor=false", ...args];
  const found = await run("git", plain, { cwd: root, maxBuffer: 1 << 28 }).catch(() => null);
  return found?.stdout ?? null;
}

const commitOf = (root: string, name: string) =>
  git(root, ["rev-parse", "--verify", "--quiet", "--end-of-options", `${name}^{commit}`]);

async function usualBase(root: string): Promise<string> {
  for (const name of USUAL_BASES) {
    if (!(await commitOf(root, name))) continue;
    const full = await git(root, ["rev-parse", "--abbrev-ref", name]);
    return full?.trim() || name;
  }
  throw new Error("couldn't find a branch to compare with. name one: `pigmento check <branch>`");
}

const fileOn = (line: string): string | null =>
  line.slice(4) === "/dev/null" ? null : line.slice(6).replace(/\t$/, "").normalize();

export function readPatch(patch: string): Patch {
  const added = new Map<string, Set<number>>();
  const removed = new Map<string, string[]>();
  let from: string | null = null;
  let file = "";
  let gone = 0;
  let more = 0;
  let at = 0;
  for (const line of patch.split("\n")) {
    if (gone > 0 && line.startsWith("-")) {
      removed.get(file)?.push(line.slice(1));
      gone--;
    } else if (more > 0 && line.startsWith("+")) {
      added.get(file)?.add(at++);
      more--;
    } else if (line.startsWith("--- ")) from = fileOn(line);
    else if (line.startsWith("+++ ")) {
      file = fileOn(line) ?? from ?? "";
      added.set(file, new Set());
      removed.set(file, []);
    } else {
      const hunk = HUNK.exec(line);
      if (!hunk) continue;
      gone = Number(hunk[1] ?? 1);
      at = Number(hunk[2]);
      more = Number(hunk[3] ?? 1);
    }
  }
  return { added, removed };
}

export async function changesSince(root: string, named?: string): Promise<Changes> {
  if (named && !(await commitOf(root, named))) throw new Error(`git doesn't know ${named}`);
  const base = named ?? (await usualBase(root));
  const start = (await git(root, ["merge-base", "--end-of-options", base, "HEAD"]))?.trim();
  if (!start) {
    throw new Error(
      `this branch and ${base} have no commit in common here. in CI, fetch the full history first`,
    );
  }
  const [patch, others] = await Promise.all([
    git(root, ["diff", ...PLAIN_PATCH, start, "--"]),
    git(root, ["ls-files", "--others", "--exclude-standard", "-z"]),
  ]);
  if (patch === null) throw new Error(`git couldn't compare this folder with ${base}`);
  const { added, removed } = readPatch(patch);
  const whole = new Set((others ?? "").split("\0").map((file) => file.normalize()));
  return {
    base,
    isAdded: (file, line) => {
      const name = file.normalize();
      return whole.has(name) || added.get(name)?.has(line) === true;
    },
    removed,
  };
}
