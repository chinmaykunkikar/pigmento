import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, parse } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadConfig, loadOwnConfig } from "@/lib/config/load";
import { listSources } from "@/lib/db/queries/sources";
import * as schema from "@/lib/db/schema";
import { acquireRun, completeRun } from "@/lib/indexer/run-registry";
import { findSimilarAsset } from "@/lib/mcp/tools";
import { forgetProject, openProject } from "@/lib/projects";
import { proxy } from "@/proxy";
import { createTestDb, seedAsset, type TestDb } from "./helpers/test-db";

let t: TestDb;
let dir: string;

beforeEach(() => {
  t = createTestDb();
  dir = mkdtempSync(join(tmpdir(), "pigmento-projects-"));
});

afterEach(() => {
  t.cleanup();
  rmSync(dir, { recursive: true, force: true });
});

describe("opening a project", () => {
  it("adds it once, however its path is written", () => {
    mkdirSync(join(dir, "Shop"));
    const first = openProject(t.db, join(dir, "Shop"));
    expect(first.label).toBe("Shop");
    expect(openProject(t.db, `${dir}/./Shop/`).id).toBe(first.id);
    if (process.platform === "darwin") {
      expect(openProject(t.db, join(dir, "shop")).id).toBe(first.id);
    }
    expect(listSources(t.db)).toHaveLength(1);
  });

  it("refuses the home folder, the whole disk and a missing folder", () => {
    for (const path of [homedir(), "~", parse(dir).root]) {
      expect(() => openProject(t.db, path)).toThrow("more than one project");
    }
    expect(() => openProject(t.db, join(dir, "nope"))).toThrow("There is no folder");
    expect(listSources(t.db)).toEqual([]);
  });
});

describe("removing a project", () => {
  it("forgets its images and leaves other projects alone", () => {
    mkdirSync(join(dir, "a"));
    mkdirSync(join(dir, "b"));
    const a = openProject(t.db, join(dir, "a"));
    const b = openProject(t.db, join(dir, "b"));
    seedAsset(t.db, a.id, { name: "a.svg", absPath: "/a.svg" });
    seedAsset(t.db, b.id, { name: "b.svg", absPath: "/b.svg" });
    forgetProject(t.db, a.id);
    expect(listSources(t.db).map((s) => s.id)).toEqual([b.id]);
    expect(t.db.select().from(schema.assets).all()).toMatchObject([{ name: "b.svg" }]);
  });

  it("waits until the project is not being read", () => {
    const { id } = openProject(t.db, dir);
    const run = acquireRun(t.db, id);
    expect(() => forgetProject(t.db, id)).toThrow("is being read");
    completeRun(t.db, run, "done");
    expect(forgetProject(t.db, id).id).toBe(id);
  });
});

describe("project settings", () => {
  it("works without a settings file, and reads the project's own when there is one", async () => {
    expect((await loadConfig(dir)).extensions).toContain("svg");
    writeFileSync(
      join(dir, "pigmento.config.ts"),
      'import type { Config } from "./anywhere";\nexport default { extensions: ["png"] } satisfies Partial<Config>;\n',
    );
    expect((await loadConfig(dir)).extensions).toEqual(["png"]);
  });

  it.skipIf(!process.getuid)("doesn't let the page run a file from another account", async () => {
    writeFileSync(join(dir, "pigmento.config.ts"), 'export default { extensions: ["png"] };\n');
    expect((await loadOwnConfig(dir)).extensions).toEqual(["png"]);
    const me = vi.spyOn(process, "getuid").mockReturnValue(424_242);
    await expect(loadOwnConfig(dir)).rejects.toThrow("belongs to another account");
    me.mockRestore();
  });
});

describe("who can use the page's API", () => {
  const ask = (headers: Record<string, string>) =>
    proxy(new Request("http://localhost:9900/api/sources", { headers }))?.status ?? 200;

  it("answers its own page and local commands only", () => {
    expect(ask({ host: "localhost:9900", "sec-fetch-site": "same-origin" })).toBe(200);
    expect(ask({ host: "127.0.0.1:9900" })).toBe(200);
    expect(ask({ host: "localhost:9900", "sec-fetch-site": "cross-site" })).toBe(403);
    expect(ask({ host: "evil.example:9900" })).toBe(403);
  });
});

describe.skipIf(process.platform === "win32")("files agents save in /tmp", () => {
  it("are accepted even when the system temp folder is somewhere else", async () => {
    const spot = mkdtempSync("/tmp/pigmento-agent-");
    try {
      const source = openProject(t.db, dir);
      const result = await findSimilarAsset(t.db, source, { path: join(spot, "new.svg") });
      expect(result).toMatchObject({ ok: false, message: "path is not a readable file" });
    } finally {
      rmSync(spot, { recursive: true, force: true });
    }
  });
});
