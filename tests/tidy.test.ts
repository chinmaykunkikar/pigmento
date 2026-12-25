import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ConfigSchema } from "@/lib/config/schema";
import { listMerges, saveChoice, saveProgress } from "@/lib/db/queries/decisions";
import { listStock } from "@/lib/db/queries/stock";
import type { Source } from "@/lib/db/schema";
import { runIndexer } from "@/lib/indexer/run";
import { mergeBrief, unusedBrief } from "@/lib/tidy/brief";
import { isLikely } from "@/lib/tidy/round";
import { listSets } from "@/lib/tidy/sets";
import { type Choice, type CopySet, statusOf } from "@/lib/tidy/status";
import { bestText } from "@/lib/tidy/wording";
import { createTestDb, seedSource, type TestDb } from "./helpers/test-db";

const config = ConfigSchema.parse({});
const BELL =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><path d="M1 1h7v7H1z"/></svg>';
const STAR = BELL.replace("M1 1h7v7H1z", "M0 9 4 0l5 9z");

let test: TestDb;
let root: string;
let source: Source;

beforeEach(() => {
  test = createTestDb();
  root = mkdtempSync(join(tmpdir(), "pika-tidy-"));
  source = seedSource(test.db, root);
});

afterEach(() => {
  test.cleanup();
  rmSync(root, { recursive: true, force: true });
});

function write(files: Record<string, string>): void {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
}

const remove = (path: string) => rmSync(join(root, path));
const read = () =>
  runIndexer({ db: test.db, source, config, full: false, progressWrite: () => {} });
const choose = (set: CopySet, choice: Choice) => saveChoice(test.db, source.id, set.hash, choice);

function onlySet(): CopySet {
  const [set, ...others] = listSets(test.db, source);
  if (!set || others.length > 0) throw new Error("expected one set");
  return set;
}

async function lineChanges(files: Record<string, string>, keep: string): Promise<string[]> {
  write(files);
  await read();
  const set = onlySet();
  const changes = set.changes[set.copies.findIndex(({ path }) => path === keep)] ?? [];
  return changes.map(({ file, line, old, next }) => `${file}:${line} ${old} > ${next}`);
}

describe("writing the new path the way the old one was written", () => {
  const icons = { "src/a/bell.svg": BELL, "src/b/bell.svg": BELL };

  it.each([
    ["an import", "src/b/card.ts", 'import bell from "./bell.svg";', "./bell.svg > ../a/bell.svg"],
    [
      "a file: path",
      "src/b/card.ts",
      'icon: "file:bell.svg",',
      "file:bell.svg > file:../a/bell.svg",
    ],
    ["an alias", "src/page.ts", 'import bell from "@/b/bell.svg";', "@/b/bell.svg > @/a/bell.svg"],
    ["a stylesheet", "src/b/card.css", ".x{background:url(bell.svg)}", "bell.svg > ../a/bell.svg"],
    ["a page", "src/b/readme.md", "![My bell](./bell.svg)", "./bell.svg > ../a/bell.svg"],
  ])("%s", async (_label, file, line, change) => {
    const found = await lineChanges({ ...icons, [file]: line }, "src/a/bell.svg");
    expect(found).toEqual([`${file}:1 ${change}`]);
  });

  it("follows a path from the site's root", async () => {
    const files = {
      "public/a/bell.svg": BELL,
      "public/b/bell.svg": BELL,
      "page.html": '<img src="/b/bell.svg">',
    };
    expect(await lineChanges(files, "public/a/bell.svg")).toEqual([
      "page.html:1 /b/bell.svg > /a/bell.svg",
    ]);
  });

  it.each([
    ["./", "src/ui/icons/bell.svg", "./icons/bell.svg"],
    ["./ in the same folder", "src/ui/bell.svg", "./bell.svg"],
  ])("keeps an import relative, with %s", async (_label, keep, next) => {
    const files = {
      [keep]: BELL,
      "src/assets/bell.svg": BELL,
      "src/ui/card.ts": 'import bell from "../assets/bell.svg";',
    };
    expect(await lineChanges(files, keep)).toEqual([
      `src/ui/card.ts:1 ../assets/bell.svg > ${next}`,
    ]);
  });

  it("keeps a path from the site's root in a page at the root", async () => {
    const files = {
      "public/icons/bell.svg": BELL,
      "public/img/bell.svg": BELL,
      "public/index.html": '<img src="/icons/bell.svg">',
    };
    expect(await lineChanges(files, "public/img/bell.svg")).toEqual([
      "public/index.html:1 /icons/bell.svg > /img/bell.svg",
    ]);
  });

  it("uses the kept file's name when the names differ", async () => {
    const files = {
      "icons/bell.svg": BELL,
      "icons/alarm.svg": BELL,
      "app.ts": 'import alarm from "./icons/alarm.svg?raw";',
    };
    expect(await lineChanges(files, "icons/bell.svg")).toEqual([
      "app.ts:1 ./icons/alarm.svg > ./icons/bell.svg",
    ]);
  });

  it("leaves a path to the agent when the kept file is outside the folder it starts from", async () => {
    const files = {
      "public/bell.svg": BELL,
      "src/bell.svg": BELL,
      "page.html": '<img src="/bell.svg">',
    };
    expect(await lineChanges(files, "src/bell.svg")).toEqual(["page.html:1 /bell.svg > null"]);
  });

  it("still lists a line that changed after the last reading", async () => {
    await lineChanges(
      { ...icons, "src/b/card.ts": 'import bell from "./bell.svg";' },
      "src/a/bell.svg",
    );
    write({ "src/b/card.ts": '\nimport bell from "./bell.svg";' });
    const set = onlySet();
    expect(set.changes[0]).toEqual([
      { file: "src/b/card.ts", line: 1, old: 'import bell from "./bell.svg";', next: null },
    ]);
  });
});

describe("sorting the sets", () => {
  it("asks first about the same name in two folders, and keeps the one the code uses", async () => {
    write({
      "x/star.svg": STAR,
      "x/star-small.svg": STAR,
      "a/bell.svg": BELL,
      "b/bell.svg": BELL,
      "b/card.ts": 'import bell from "./bell.svg";',
    });
    await read();
    const [bell, star] = listSets(test.db, source);
    expect(bell).toMatchObject({ maybeOnPurpose: false, suggested: 1, packages: 1 });
    expect(star).toMatchObject({ maybeOnPurpose: true });
  });

  it("notices when the copies are in different packages", async () => {
    write({
      "package.json": "{}",
      "packages/one/package.json": "{}",
      "packages/two/package.json": "{}",
      "packages/one/icons/bell.svg": BELL,
      "packages/two/icons/bell.svg": BELL,
    });
    await read();
    expect(onlySet()).toMatchObject({ packages: 2, maybeOnPurpose: true });
  });
});

describe("a merge, from the choice to the finished set", () => {
  beforeEach(async () => {
    write({
      "a/bell.svg": BELL,
      "b/bell.svg": BELL,
      "c/bell.svg": BELL,
      "b/card.ts": 'import bell from "./bell.svg";',
    });
    await read();
    expect(choose(onlySet(), { keep: "a/bell.svg" })).toBe(true);
  });

  it("waits until the code was read again", () => {
    expect(statusOf(onlySet())).toBe("waiting");
    const brief = mergeBrief("shop", [onlySet()]);
    expect(brief).toContain("2 files go in total");
    expect(brief).toContain("Delete:\n- `b/bell.svg`\n- `c/bell.svg`\n");
    expect(brief).toContain("- `b/card.ts:1`: `./bell.svg` becomes `../a/bell.svg`");
  });

  it("is done when the copies are gone and nothing leads to them", async () => {
    remove("b/bell.svg");
    remove("c/bell.svg");
    write({ "b/card.ts": 'import bell from "../a/bell.svg";' });
    await read();
    expect(statusOf(onlySet())).toBe("done");
    expect(onlySet().gone).toEqual(["b/bell.svg", "c/bell.svg"]);
  });

  it("points out the line that still leads to a deleted copy, until it is accepted", async () => {
    remove("b/bell.svg");
    remove("c/bell.svg");
    await read();
    expect(statusOf(onlySet())).toBe("left");
    expect(mergeBrief("shop", [onlySet()])).toContain(
      'lead to a file that is gone. Point them at the one that stays, or tell me why they are right as they are:\n- `b/card.ts:1`: `import bell from "./bell.svg";`',
    );
    choose(onlySet(), "done");
    expect(statusOf(onlySet())).toBe("done");
  });

  it("asks only for what is left of a half-finished merge", async () => {
    remove("b/bell.svg");
    write({ "b/card.ts": 'import bell from "../a/bell.svg";' });
    await read();
    expect(statusOf(onlySet())).toBe("left");
    const brief = mergeBrief("shop", [onlySet()]);
    expect(brief).toContain("# Finish merging duplicate images in shop");
    expect(brief).toContain("Delete:\n- `c/bell.svg`\n");
    expect(brief).not.toContain("b/bell.svg");
  });

  it("goes back to waiting when the agent's work is reverted", async () => {
    remove("b/bell.svg");
    await read();
    write({ "b/bell.svg": BELL });
    await read();
    expect(statusOf(onlySet())).toBe("waiting");
    expect(onlySet().leftover).toEqual([]);
  });

  it("says so when the file that should stay is gone", async () => {
    remove("a/bell.svg");
    await read();
    expect(statusOf(onlySet())).toBe("left");
    expect(mergeBrief("shop", [onlySet()])).toContain("is missing. Restore it first");
  });

  it("doesn't take a redrawn copy for a deleted one", async () => {
    write({ "b/bell.svg": STAR, "c/bell.svg": STAR.replace("4 0", "5 0") });
    await read();
    expect(listSets(test.db, source)).toEqual([]);
    write({ "b/bell.svg": BELL, "c/bell.svg": BELL });
    await read();
    expect(statusOf(onlySet())).toBe("waiting");
  });

  it("doesn't take a copy it no longer reads for a deleted one", async () => {
    await runIndexer({
      db: test.db,
      source,
      config: { ...config, ignore: [...config.ignore, "b/**", "c/**"] },
      full: false,
      progressWrite: () => {},
    });
    expect(listSets(test.db, source)).toEqual([]);
  });

  it("asks again about the other copies when the kept file is redrawn", async () => {
    write({ "a/bell.svg": STAR });
    await read();
    expect(onlySet().copies.map(({ path }) => path)).toEqual(["b/bell.svg", "c/bell.svg"]);
    expect(statusOf(onlySet())).toBe("open");
  });

  it("never asks to delete the last old drawing after the kept file is redrawn", async () => {
    write({ "a/bell.svg": STAR });
    remove("b/bell.svg");
    await read();
    expect(statusOf(onlySet())).toBe("left");
    expect(mergeBrief("shop", [onlySet()])).not.toContain("Delete:");
    expect(mergeBrief("shop", [onlySet()])).not.toContain("Restore");
  });

  it("remembers the choice when a finished merge is undone by switching branches", async () => {
    remove("b/bell.svg");
    remove("c/bell.svg");
    write({ "b/card.ts": 'import bell from "../a/bell.svg";' });
    await read();
    expect(statusOf(onlySet())).toBe("done");
    write({
      "b/bell.svg": BELL,
      "c/bell.svg": BELL,
      "b/card.ts": 'import bell from "./bell.svg";',
    });
    await read();
    expect(statusOf(onlySet())).toBe("waiting");
    expect(onlySet().decision?.keep).toBe("a/bell.svg");
    remove("b/bell.svg");
    remove("c/bell.svg");
    await read();
    expect(statusOf(onlySet())).toBe("left");
  });

  it("keeps a choice made while the code is being read", async () => {
    remove("b/bell.svg");
    remove("c/bell.svg");
    await read();
    const progress = listMerges(test.db, source.id).map((was) => ({
      was,
      leftover: [],
      done: false,
    }));
    choose(onlySet(), "done");
    saveProgress(test.db, progress);
    expect(statusOf(onlySet())).toBe("done");
  });

  it("forgets a set you leave when all of its files are gone", async () => {
    remove("a/bell.svg");
    remove("b/bell.svg");
    remove("c/bell.svg");
    await read();
    const set = onlySet();
    expect(statusOf(set)).toBe("left");
    expect(choose(set, "separate")).toBe(true);
    expect(listSets(test.db, source)).toEqual([]);
    expect(choose(set, "separate")).toBe(false);
  });

  it("stays done when the kept file is redrawn later, and asks again when a copy comes back", async () => {
    remove("b/bell.svg");
    remove("c/bell.svg");
    remove("b/card.ts");
    await read();
    write({ "a/bell.svg": STAR });
    await read();
    expect(statusOf(onlySet())).toBe("done");
    write({ "a/bell.svg": BELL, "d/bell.svg": BELL });
    await read();
    expect(statusOf(onlySet())).toBe("open");
    choose(onlySet(), { keep: "a/bell.svg" });
    expect(onlySet().gone).toEqual(["b/bell.svg", "c/bell.svg"]);
  });
});

it("says which folder a line is in when the code is outside the project", async () => {
  write({
    "app/a/bell.svg": BELL,
    "app/b/bell.svg": BELL,
    "app/page.ts": "",
    "web/page.ts": 'import bell from "../app/b/bell.svg";',
  });
  source = seedSource(test.db, join(root, "app"));
  await runIndexer({
    db: test.db,
    source,
    config: { ...config, codeRoots: [join(root, "app"), join(root, "web")] },
    full: false,
    progressWrite: () => {},
  });
  expect(onlySet().changes.flat()).toEqual([
    { file: "../web/page.ts", line: 1, old: "../app/b/bell.svg", next: "../app/a/bell.svg" },
  ]);
});

it("offers to pick the best only in sets that are likely duplicates", async () => {
  write({
    "a/bell.svg": BELL,
    "b/bell.svg": BELL,
    "a/star.svg": STAR,
    "b/star.svg": STAR,
    "a/dot.svg": BELL.replace("0 0 9 9", "0 0 8 8"),
    "a/dot-active.svg": BELL.replace("0 0 9 9", "0 0 8 8"),
  });
  await read();
  const sets = () => listSets(test.db, source);
  expect(sets()).toHaveLength(3);
  expect(bestText(sets())).toBe("Pick the best in all 2");
  const [first] = sets().filter(isLikely);
  if (first) choose(first, "separate");
  expect(bestText(sets())).toBe("Pick the best in the other 1");
});

describe("copies that are separate on purpose", () => {
  const apart = () => listStock(test.db, source.id).map((image) => image.apart);

  it("stop counting as duplicates, until another copy is added", async () => {
    write({ "a/bell.svg": BELL, "b/bell.svg": BELL });
    await read();
    choose(onlySet(), "separate");
    expect(statusOf(onlySet())).toBe("separate");
    expect(apart()).toEqual([true, true]);
    write({ "c/bell.svg": BELL });
    await read();
    expect(statusOf(onlySet())).toBe("open");
    expect(apart()).toEqual([true, true, false]);
  });

  it("can be undone", async () => {
    write({ "a/bell.svg": BELL, "b/bell.svg": BELL });
    await read();
    choose(onlySet(), "separate");
    choose(onlySet(), "open");
    expect(statusOf(onlySet())).toBe("open");
  });
});

it("refuses to keep a file that is not one of the copies", async () => {
  write({ "a/bell.svg": BELL, "b/bell.svg": BELL, "star.svg": STAR });
  await read();
  expect(choose(onlySet(), { keep: "star.svg" })).toBe(false);
  expect(statusOf(onlySet())).toBe("open");
});

it("asks the agent to check unreferenced images, not to delete them", () => {
  const brief = unusedBrief("shop", ["a/bell.svg", "b/old`name.svg"]);
  expect(brief).toContain("2 images below");
  expect(brief).toContain("Don't delete anything until I say so");
  expect(brief).toContain("- `a/bell.svg`\n- `` b/old`name.svg ``");
});
