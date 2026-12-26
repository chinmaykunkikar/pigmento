import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { findProjects, foldersAt, requireProject } from "@/lib/find-projects";
import { pathIn, rowsAt, rowsInside, rowsNamed } from "@/lib/picker/rows";

let home: string;

function project(path: string, usedDaysAgo: number): string {
  const log = join(home, path, ".git", "logs", "HEAD");
  mkdirSync(join(home, path, ".git", "logs"), { recursive: true });
  writeFileSync(log, "");
  const at = new Date(Date.now() - usedDaysAgo * 86_400_000);
  utimesSync(log, at, at);
  return join(home, path);
}

function manifest(path: string): void {
  mkdirSync(join(home, path), { recursive: true });
  writeFileSync(join(home, path, "package.json"), "{}");
}

beforeEach(() => {
  home = realpathSync(mkdtempSync(join(tmpdir(), "pigmento-home-")));
});

afterEach(() => {
  rmSync(home, { recursive: true, force: true });
});

describe("finding projects", () => {
  const namesFrom = async (known: string[] = []) =>
    (await findProjects(known, home)).map(({ shown }) => shown.replaceAll("\\", "/"));

  it("lists git folders and package folders, the last used first", async () => {
    project("code/shop", 3);
    project("code/blog", 1);
    project("code/shop/packages/ui", 0);
    manifest("tools/script");
    manifest("code");
    expect(await namesFrom()).toEqual(["~/tools/script", "~/code/blog", "~/code/shop"]);
  });

  it("puts the ones beside a project you have first, and leaves that one out", async () => {
    project("work/new", 0);
    project("team/old", 90);
    const known = project("team/web", 5);
    expect(await namesFrom([known])).toEqual(["~/team/old", "~/work/new"]);
  });

  it("leaves private and system folders alone, and copes with a home folder in git", async () => {
    project(".", 0);
    project("Documents/taxes", 0);
    project(".config/thing", 0);
    project("node_modules/kit", 0);
    project("a/b/c/deep", 0);
    project("fine", 0);
    symlinkSync(home, join(home, "loop"));
    expect(await namesFrom()).toEqual(["~/fine"]);
    expect(await namesFrom([join(home, "Documents/other")])).toEqual([
      "~/Documents/taxes",
      "~/fine",
    ]);
  });
});

describe("telling a project from any other folder", () => {
  const verdict = (path: string) =>
    requireProject(join(home, path), home).then(
      () => "project",
      (e) => `${e.name} ${e.holds}`,
    );

  it("takes git folders, folders inside one, and folders with a project file", async () => {
    project("shop", 0);
    mkdirSync(join(home, "shop/src/icons"), { recursive: true });
    mkdirSync(join(home, "rust"));
    writeFileSync(join(home, "rust/Cargo.toml"), "");
    mkdirSync(join(home, "ios/App.xcodeproj"), { recursive: true });
    manifest("mono");
    manifest("mono/packages/a");
    manifest("mono/packages/b");
    for (const path of ["shop", "shop/src/icons", "rust", "ios", "mono"]) {
      expect(await verdict(path)).toBe("project");
    }
  });

  it("doubts a folder that holds projects, even with a stray package.json", async () => {
    project("workspace/shop", 0);
    project("workspace/clients/blog", 0);
    mkdirSync(join(home, "workspace/photos"));
    expect(await verdict("workspace")).toBe("NotAProject 2");
    project("workspace-old", 0);
    const inside = rowsInside(join(home, "workspace"), await findProjects([], home));
    expect(inside.map(({ name }) => name).sort()).toEqual(["blog", "shop"]);
    manifest("workspace");
    expect(await verdict("workspace")).toBe("NotAProject 2");
  });

  it("doubts any other folder, also when the home folder is in git", async () => {
    project(".", 0);
    mkdirSync(join(home, "pictures of cats"));
    expect(await verdict("pictures of cats")).toBe("NotAProject 0");
    await expect(requireProject(join(home, "pictures of cats"), home)).rejects.toThrow(
      "pictures of cats doesn’t look like a project.",
    );
  });
});

describe("typing a path", () => {
  const at = async (typed: string) => {
    const { exact, inside } = await foldersAt(typed, home);
    return [exact?.name ?? null, inside.map(({ name }) => name)];
  };

  it("completes it, and says when it is a folder already", async () => {
    project("code/shop", 0);
    mkdirSync(join(home, "code/shoes"), { recursive: true });
    mkdirSync(join(home, "code/.hidden"), { recursive: true });
    expect(await at("~/code/SHO")).toEqual([null, ["shop", "shoes"]]);
    expect(await at("~/code/shop")).toEqual(["shop", []]);
    expect(await at(`${home}/code/`)).toEqual(["code", ["shop", "shoes"]]);
    expect(await at("~/code/.h")).toEqual([null, [".hidden"]]);
    expect(await at("~/nowhere/at/all")).toEqual([null, []]);
  });

  it("tells a path from a name", () => {
    expect(["~", "~/a", "/a", "C:\\a", " /a"].map(pathIn)).toEqual([
      "~",
      "~/a",
      "/a",
      "C:\\a",
      "/a",
    ]);
    expect(pathIn('"/a b/c"')).toBe("/a b/c");
    expect(["shop", "a/b", "c: x", ""].map(pathIn)).toEqual([null, null, null, null]);
  });
});

describe("the list", () => {
  it("adds a project, opens one you have and steps into a plain folder", async () => {
    const shop = project("code/shop", 0);
    const web = project("code/web", 0);
    mkdirSync(join(home, "code/plain"));
    const sources = [{ id: 7, root: web, label: "Website" }];
    const rows = rowsAt(`${home}/code/`, await foldersAt(`${home}/code/`, home), sources);
    expect(rows.map(({ name, pick }) => [name, pick.do])).toEqual([
      ["shop", "add"],
      ["web", "open"],
      ["plain/", "enter"],
      ["code", "add"],
    ]);
    expect(rowsAt(shop, await foldersAt(shop, home), sources)).toMatchObject([
      { name: "shop", note: "Add this folder" },
    ]);
    const nearby = { home, found: await findProjects([web], home) };
    expect(rowsNamed("", nearby, sources).map(({ key }) => key)).toEqual([shop]);
    expect(rowsNamed("code sho", nearby, sources).map(({ key }) => key)).toEqual([shop]);
    expect(rowsNamed("site", nearby, sources)).toMatchObject([
      { name: "Website", where: "~/code/web", pick: { do: "open", id: 7 } },
    ]);
  });

  it("steps into a plain folder before it offers to add it or a neighbour", async () => {
    project("code/icons-react", 0);
    mkdirSync(join(home, "code/icons"));
    const typed = `${home}/code/icons`;
    const rows = rowsAt(typed, await foldersAt(typed, home), []);
    expect(rows.map(({ name, pick }) => [name, pick.do])).toEqual([
      ["icons/", "enter"],
      ["icons-react", "add"],
      ["icons", "add"],
    ]);
    expect(new Set(rows.map(({ key }) => key)).size).toBe(3);
  });

  it("never looks inside private folders to list them", async () => {
    project("Documents", 0);
    const { inside } = await foldersAt("~/", home);
    expect(inside).toMatchObject([{ name: "Documents", isProject: false, usedAt: null }]);
  });

  it("puts an exact name first, and shows git worktrees only when asked for", async () => {
    const shop = project("code/shop", 9);
    project("code/shop-old", 0);
    mkdirSync(join(home, "code/shop-fix"));
    writeFileSync(join(home, "code/shop-fix/.git"), "gitdir: elsewhere");
    const nearby = { home, found: await findProjects([], home) };
    const names = (text: string) => rowsNamed(text, nearby, []).map(({ name }) => name);
    expect(names("")).toEqual(["shop-old", "shop"]);
    expect(names("shop")[0]).toBe("shop");
    expect(names("fix")).toEqual(["shop-fix"]);
    expect(rowsNamed("shop", nearby, [])[0]?.key).toBe(shop);
  });
});
