import { copyFileSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ConfigSchema } from "@/lib/config/schema";
import { runIndexer } from "@/lib/indexer/run";
import { buildServer } from "@/lib/mcp/server";
import { findSimilarAsset } from "@/lib/mcp/tools";
import { createTestDb, seedSource, type TestDb } from "./helpers/test-db";

describe("find_similar_asset — A3 path boundary", () => {
  let t: TestDb;
  let dir: string;
  beforeEach(() => {
    t = createTestDb();
    dir = mkdtempSync(join(tmpdir(), "pika-mcp-"));
  });
  afterEach(() => {
    t.cleanup();
    rmSync(dir, { recursive: true, force: true });
  });

  it("rejects a path outside the source root", async () => {
    const s = seedSource(t.db, dir);
    const r = await findSimilarAsset(t.db, s, { path: "/etc/hosts" });
    expect(r).toMatchObject({ ok: false, code: "invalid_input" });
  });

  it("rejects an unsupported file type in bounds", async () => {
    const s = seedSource(t.db, dir);
    writeFileSync(join(dir, "notes.txt"), "hi");
    const r = await findSimilarAsset(t.db, s, {
      path: join(dir, "notes.txt"),
    });
    expect(r).toMatchObject({ ok: false, code: "unsupported" });
  });

  it("rejects a symlink that escapes the root", async () => {
    const s = seedSource(t.db, dir);
    const link = join(dir, "escape.svg");
    symlinkSync("/etc/hosts", link);
    const r = await findSimilarAsset(t.db, s, { path: link });
    expect(r).toMatchObject({ ok: false, code: "invalid_input" });
  });

  it("reports an in-bounds missing file as not readable", async () => {
    const s = seedSource(t.db, dir);
    const r = await findSimilarAsset(t.db, s, {
      path: join(dir, "ghost.svg"),
    });
    expect(r).toMatchObject({ ok: false, code: "invalid_input" });
  });
});

describe("find_similar_asset — matches", () => {
  const FIXTURES = resolve(import.meta.dirname, "fixtures/svg");

  it("puts the exact copy first and finds the look-alike", async () => {
    const t = createTestDb();
    const dir = mkdtempSync(join(tmpdir(), "pika-mcp-match-"));
    try {
      for (const f of ["house.svg", "house-variant.svg", "bolt.svg"]) {
        copyFileSync(join(FIXTURES, f), join(dir, f));
      }
      const source = seedSource(t.db, dir);
      await runIndexer({
        db: t.db,
        source,
        config: ConfigSchema.parse({ codeRoots: [] }),
        full: true,
        progressWrite: () => {},
      });

      const r = await findSimilarAsset(t.db, source, { path: join(dir, "house.svg") });
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      expect(r.verdict).toBe("same");
      expect(r.matches.slice(0, 2).map((m) => [m.name, m.via])).toEqual([
        ["house.svg", "exact"],
        ["house-variant.svg", "shape"],
      ]);
    } finally {
      t.cleanup();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("MCP server", () => {
  it("offers only find_similar_asset", async () => {
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "test", version: "0" });
    await Promise.all([buildServer().connect(serverSide), client.connect(clientSide)]);
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name)).toEqual(["find_similar_asset"]);
    await client.close();
  });
});
