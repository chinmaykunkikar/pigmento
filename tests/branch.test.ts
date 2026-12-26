import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { hasMistakes, reportOn, reportText } from "@/lib/colour/branch";
import { READS } from "@/lib/colour/read";
import { changesSince, readPatch } from "@/lib/git/changes";
import { FailureLog } from "@/lib/indexer/attempt";
import { readColours } from "@/lib/indexer/colours";

let root: string;

const git = (...args: string[]) =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t.test", ...args], { cwd: root });

function write(files: Record<string, string>): void {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
}

function commit(files: Record<string, string>): void {
  write(files);
  git("add", "-A");
  git("commit", "-qm", "x");
}

async function check(branch?: string) {
  const failures = new FailureLog();
  const palette = await readColours({ root, ignore: [], failures });
  if (!palette) throw new Error(failures.summary());
  return reportOn(palette, await changesSince(root, READS, branch));
}

const where = (places: { file: string; line: number }[]) =>
  places.map(({ file, line }) => `${file}:${line}`);

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "pika-branch-")));
  git("init", "-q", "-b", "main");
  git("config", "commit.gpgsign", "false");
  git("config", "diff.mnemonicPrefix", "true");
  git("config", "color.ui", "always");
  commit({
    "tokens.css": ":root { --color-line: #e6e6e6; --color-ink: #1e2023 }\n",
    "a.css": ".a { border-color: var(--color-line); color: var(--color-ink) }\n",
    "b.css": ".b { border-color: var(--color-line); color: var(--color-ink) }\n",
    "old.css": ".o {\n  border-color: #e7e7e7;\n  color: #b00020;\n}\n",
  });
  git("switch", "-qc", "feature");
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("the colours a branch adds", () => {
  it("lists values with a name, names nothing defines and new colours, committed or not", async () => {
    commit({
      "c.css": ".c { border-color: #e7e7e7 }\n.d { color: #1e2023 }\n.e { color: #00c2a8 }\n",
    });
    write({ "new file.css": ".f { color: var(--color-ink-soft) }\n" });
    const report = await check();
    expect(report.base).toBe("main");
    expect(report.named.map((n) => [n.raw, n.name, n.isExact, where(n.places)])).toEqual([
      ["#1e2023", "--color-ink", true, ["c.css:2"]],
      ["#e7e7e7", "--color-line", false, ["c.css:1"]],
    ]);
    expect(report.missing.map((m) => [m.name, where(m.places)])).toEqual([
      ["--color-ink-soft", ["new file.css:1"]],
    ]);
    expect(report.fresh.map((f) => [f.raw, where(f.places)])).toEqual([["#00c2a8", ["c.css:3"]]]);
    expect(hasMistakes(report)).toBe(true);
    expect(reportText(report)).toContain(
      "2 places type out a colour that has a name\n  #1e2023 is --color-ink\n    c.css:2  .d { color: #1e2023 }\n  #e7e7e7 looks the same as --color-line",
    );
  });

  it("leaves alone what was there before, even on an edited line or in a moved file", async () => {
    commit({ "old.css": ".o {\n  border-color: #E7E7E7 !important;\n  color: #b00020;\n}\n" });
    git("mv", "old.css", "kept.css");
    commit({
      "kept.css": ".o {\n  color: #b00020;\n}\n",
      "parts/o.css": ".p { border-color: #e7e7e7 }\n",
    });
    const report = await check("main");
    expect(report).toMatchObject({ named: [], missing: [], fresh: [] });
    expect(reportText(report)).toBe("Nothing to fix in the colours changed since main.");
  });

  it("counts only the extra ones when an old value is also typed again", async () => {
    write({
      "a.css":
        ".a { border-color: var(--color-line); color: var(--color-ink) }\n.n { border-color: #e7e7e7 }\n",
      "old.css": ".o {\n  border-color: #e7e7e7; margin: 0;\n  color: #b00020;\n}\n",
    });
    const { named } = await check();
    expect(named.map(({ places }) => where(places))).toEqual([["a.css:2"]]);
  });

  it("calls no colour new when the project already types it, or when it gets a name", async () => {
    commit({
      "c.css": ".c { color: #b00020 }\n",
      "tokens.css": ":root { --color-line: #e6e6e6; --color-ink: #1e2023; --color-sea: #00c2a8 }\n",
    });
    expect((await check()).fresh).toEqual([]);
  });

  it("reads Tailwind values, lookalike words and drawings for what they are", async () => {
    const card = (padding: string) =>
      `export const C = () => <p className="${padding} shadow-[0_1px_3px_rgba(12,34,56,0.2)] text-[rgb(30_32_35)]" />;\n`;
    git("switch", "-q", "main");
    commit({
      "card.tsx": card("p-2"),
      "art.svg": '<svg><path fill="#1e2023" /></svg>\n',
      "a.css":
        ".a { border-color: var(--color-line); color: var(--color-ink) }\n.w { white-space: nowrap }\n",
      "paper.css": ":root { --color-paper: #ffffff }\n.p { background: var(--color-paper) }\n",
      "q.css": ".q { background: var(--color-paper) }\n",
    });
    git("switch", "-qc", "again");
    commit({ "card.tsx": card("p-4") });
    expect(await check("main")).toMatchObject({ named: [], fresh: [] });
    git("rm", "-q", "art.svg");
    commit({
      "a.css":
        ".a { border-color: var(--color-line); color: var(--color-ink) }\n.w { background: #fff }\n.i { color: #1e2023 }\n",
    });
    const { named } = await check("main");
    expect(named.map(({ name }) => name).sort()).toEqual(["--color-ink", "--color-paper"]);
  });

  it("lists every use of a name the branch deletes", async () => {
    commit({ "tokens.css": ":root { --color-line: #e6e6e6 }\n" });
    expect((await check()).missing.map((m) => [m.name, where(m.places)])).toEqual([
      ["--color-ink", ["a.css:1", "b.css:1"]],
    ]);
  });

  it("isn't thrown off by git settings, attributes or quoted names", async () => {
    git("config", "diff.interHunkContext", "9");
    write({ ".gitattributes": "*.css -diff\n" });
    commit({
      "old.css":
        ".o { margin: 0 }\n.o {\n  border-color: #e7e7e7;\n  color: #b00020;\n}\n.n { color: #1e2023 }\n",
      'we"ird.css': ".w { color: #1e2023 }\n",
    });
    const { named } = await check();
    expect(named.map(({ places }) => where(places))).toEqual([["old.css:6", 'we"ird.css:1']]);
  });

  it("doesn't blame the branch for what a merge in progress brings in", async () => {
    commit({ "mine.css": ".m { margin: 0 }\n" });
    git("switch", "-q", "main");
    commit({ "theirs.css": ".t { color: #1e2023 }\n" });
    git("switch", "-q", "feature");
    git("merge", "-q", "--no-commit", "--no-ff", "main");
    expect((await check("main")).named).toEqual([]);
  });

  it("explains what it can't compare", async () => {
    await expect(changesSince(root, READS, "nope")).rejects.toThrow("git doesn't know nope");
    git("switch", "-q", "--orphan", "alone");
    commit({ "z.css": ".z { color: red }\n" });
    await expect(changesSince(root, READS, "main")).rejects.toThrow("no commit in common");
    git("branch", "-D", "main", "feature");
    await expect(changesSince(root, READS)).rejects.toThrow(
      "couldn't find a branch to compare with",
    );
    rmSync(join(root, ".git"), { recursive: true });
    await expect(changesSince(root, READS)).rejects.toThrow("not a git repository");
  });
});

describe("reading a patch", () => {
  it("isn't fooled by lines that look like headers, or a missing last newline", () => {
    const { added, removed } = readPatch(
      [
        "diff --git a/x.css b/x.css",
        "--- a/x.css",
        "+++ b/x.css",
        "@@ -3,2 +3,3 @@ .a {",
        "--- a/fake.css",
        "-old",
        "\\ No newline at end of file",
        "+++ b/fake.css",
        "+@@ -1 +1 @@",
        "+new",
        "--- a/gone.css",
        "+++ /dev/null",
        "@@ -1 +0,0 @@",
        "-.g {}",
        "",
      ].join("\n"),
    );
    expect([...(added.get("x.css") ?? [])]).toEqual([3, 4, 5]);
    expect(removed.get("x.css")).toEqual(["-- a/fake.css", "old"]);
    expect(removed.get("gone.css")).toEqual([".g {}"]);
    expect([...added.keys()]).toEqual(["x.css", "gone.css"]);
  });
});
