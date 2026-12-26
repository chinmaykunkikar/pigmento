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
  "--text",
  "--unified=0",
  "--inter-hunk-context=0",
  "--find-renames",
  "--relative",
];
const HUNK = /^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;
const run = promisify(execFile);

const runGit = (root: string, args: string[]) =>
  run("git", ["-c", "core.quotepath=off", "-c", "core.fsmonitor=false", ...args], {
    cwd: root,
    maxBuffer: 1 << 28,
  });

const git = (root: string, args: string[]): Promise<string | null> =>
  runGit(root, args).then(
    ({ stdout }) => stdout,
    () => null,
  );

async function checkRepository(root: string): Promise<void> {
  const reason = await runGit(root, ["rev-parse", "--git-dir"]).then(
    () => null,
    (e: { stderr?: string }) => e.stderr?.split("\n")[0] || "git isn't installed",
  );
  if (reason) throw new Error(`can't compare branches here. ${reason}`);
}

async function lacksHistory(root: string): Promise<string> {
  const isShallow = (await git(root, ["rev-parse", "--is-shallow-repository"]))?.trim() === "true";
  return isShallow
    ? ". this copy has only part of the history: run `git fetch --unshallow`, or set fetch-depth: 0 in GitHub Actions"
    : "";
}

const commitOf = (root: string, name: string) =>
  git(root, ["rev-parse", "--verify", "--quiet", "--end-of-options", `${name}^{commit}`]);

async function usualBase(root: string): Promise<string> {
  for (const name of USUAL_BASES) {
    if (!(await commitOf(root, name))) continue;
    const full = await git(root, ["rev-parse", "--abbrev-ref", name]);
    return full?.trim() || name;
  }
  const why = await lacksHistory(root);
  throw new Error(
    `couldn't find a branch to compare with${why || ". name one: `pigmento check <branch>`"}`,
  );
}

function unquoted(name: string): string {
  try {
    return name.startsWith('"') ? JSON.parse(name) : name;
  } catch {
    return name;
  }
}

function fileOn(line: string): string | null {
  const name = unquoted(line.slice(4).replace(/\t$/, ""));
  return name === "/dev/null" ? null : name.slice(2).normalize();
}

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

export async function changesSince(
  root: string,
  extensions: string[],
  named?: string,
): Promise<Changes> {
  await checkRepository(root);
  if (named && !(await commitOf(root, named))) {
    throw new Error(`git doesn't know ${named}${await lacksHistory(root)}`);
  }
  const base = named ?? (await usualBase(root));
  const incoming = (await commitOf(root, "MERGE_HEAD"))?.trim();
  const heads = [base, "HEAD", ...(incoming ? [incoming] : [])];
  const start = (await git(root, ["merge-base", "--end-of-options", ...heads]))?.trim();
  if (!start) {
    const why = await lacksHistory(root);
    throw new Error(`this branch and ${base} have no commit in common${why}`);
  }
  const files = extensions.map((extension) => `*.${extension}`);
  const [patch, others] = await Promise.all([
    git(root, ["diff", ...PLAIN_PATCH, start, "--", ...files]),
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
