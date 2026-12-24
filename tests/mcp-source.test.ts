import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ConfigSchema } from "@/lib/config/schema";
import { countAssets } from "@/lib/db/queries/assets";
import { listSources } from "@/lib/db/queries/sources";
import { doIndex } from "@/lib/mcp/source";
import { createTestDb, type TestDb } from "./helpers/test-db";

describe("mcp cold start — doIndex", () => {
  let t: TestDb;
  let dir: string;
  beforeEach(() => {
    t = createTestDb();
    dir = mkdtempSync(join(tmpdir(), "pika-cold-"));
  });
  afterEach(() => {
    t.cleanup();
    rmSync(dir, { recursive: true, force: true });
  });

  it("seeds a source and indexes a fresh repo's images", async () => {
    writeFileSync(
      join(dir, "dot.svg"),
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/></svg>',
    );
    await doIndex(t.db, dir, null, ConfigSchema.parse({ codeRoots: [] }));

    const srcs = listSources(t.db);
    expect(srcs).toHaveLength(1);
    const src = srcs[0];
    expect(src).toBeDefined();
    if (!src) return;
    expect(src.lastIndexedAt).not.toBeNull();
    expect(countAssets(t.db, src.id)).toBe(1);
  });
});
