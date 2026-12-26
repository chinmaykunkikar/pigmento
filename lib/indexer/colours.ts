import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve, sep } from "node:path";
import { promisify } from "node:util";
import fg from "fast-glob";
import pLimit from "p-limit";
import { themeNamesIn } from "../colour/classes";
import { buildPalette, type Palette } from "../colour/palette";
import { gather } from "../colour/project";
import { isStyle, LEFT_OUT, READS, readText, textOfPackage } from "../colour/read";
import type { Reading } from "../colour/reading";
import { blankComments } from "../colour/text";
import type { FailureLog } from "./attempt";

const MOST_CHARACTERS = 1_000_000;
const MOST_CODE_SHOWN = 160;
const MANIFEST = "package.json";
const run = promisify(execFile);

async function listByGit(root: string, which: string[]): Promise<string[] | null> {
  const list = ["-c", "core.fsmonitor=false", "ls-files", "-z", ...which];
  const found = await run("git", list, { cwd: root, maxBuffer: 1 << 28 }).catch(() => null);
  return found?.stdout.split("\0").filter(Boolean) ?? null;
}

async function keptByGit(root: string): Promise<Set<string> | null> {
  const [tracked, added] = await Promise.all([
    listByGit(root, ["--cached", "--recurse-submodules"]),
    listByGit(root, ["--others", "--exclude-standard"]),
  ]);
  const files = [...(tracked ?? (await listByGit(root, ["--cached"])) ?? []), ...(added ?? [])];
  return files.length > 0 ? new Set(files.map((file) => file.normalize())) : null;
}

async function findCode(root: string, ignore: string[]): Promise<string[]> {
  const [found, kept] = await Promise.all([
    fg([`**/*.{${READS.join(",")}}`, `**/${MANIFEST}`], {
      cwd: root,
      ignore,
      onlyFiles: true,
      dot: false,
      suppressErrors: true,
    }),
    keptByGit(root),
  ]);
  return found.filter((file) => !kept || kept.has(file.normalize())).sort();
}

function codeReader(root: string): (file: string, line: number) => string {
  const known = new Map<string, string[]>();
  return (file, line) => {
    const lines = known.get(file) ?? readFileSync(join(root, file), "utf8").split("\n");
    known.set(file, lines);
    return (lines[line - 1] ?? "").trim().slice(0, MOST_CODE_SHOWN);
  };
}

const IN_PACKAGES = `${sep}node_modules${sep}`;
const PACKAGE_STYLE = /["']~?((?:@[\w-][\w.-]*\/)?[\w-][\w.-]*\/[\w./-]+\.(?:css|scss|less))["']/g;

function packageStyles(root: string, file: string, text: string): string[] {
  const specs = [...text.matchAll(PACKAGE_STYLE)].flatMap(([, spec]) => spec ?? []);
  if (specs.length === 0) return [];
  const require = createRequire(join(root, file));
  return specs.flatMap((spec) => {
    try {
      const path = require.resolve(spec);
      return path.includes(IN_PACKAGES) ? [path] : [];
    } catch {
      return [];
    }
  });
}

type Options = { root: string; ignore: string[]; failures: FailureLog };

export async function readColours({ root, ignore, failures }: Options): Promise<Palette | null> {
  const found = await findCode(root, ignore);
  const files = found.filter((file) => !file.endsWith(MANIFEST) && !LEFT_OUT.test(file));
  const folders = found
    .filter((file) => file.endsWith(MANIFEST))
    .map((file) => file.slice(0, -MANIFEST.length));
  const limit = pLimit(16);
  const fromPackages = new Set<string>();
  const load = (path: string) =>
    limit(() =>
      failures.attempt("colours", path, async () => {
        const text = await readFile(resolve(root, path), "utf8");
        return text.length > MOST_CHARACTERS ? null : text;
      }),
    );
  const read = (file: string, text: string | null, themeNames: Set<string>) =>
    failures.attempt("colours", file, () => {
      if (text === null) return null;
      for (const path of packageStyles(root, file, text)) fromPackages.add(path);
      return readText(text, file, themeNames);
    });

  const styles = await Promise.all(
    files.filter(isStyle).map(async (file) => ({ file, text: await load(file) })),
  );
  const themeNames = new Set(
    styles.flatMap(({ text }) =>
      themeNamesIn(blankComments(text ?? "", { lines: false, markup: false })),
    ),
  );
  const readings = await Promise.all([
    ...styles.map(({ file, text }) => read(file, text, themeNames)),
    ...files
      .filter((file) => !isStyle(file))
      .map(async (file) => read(file, await load(file), themeNames)),
  ]);
  const packages = await Promise.all(
    [...fromPackages].map(async (path) => textOfPackage((await load(path)) ?? "")),
  );
  const all: Reading[] = [...readings.filter((reading) => reading !== null), ...packages];
  return failures.attempt("colours", root, () =>
    buildPalette(gather(all, folders), codeReader(root)),
  );
}
