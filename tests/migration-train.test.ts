import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/lib/db/schema";
import { ensureFts, ensureViews, rebuildFts } from "@/lib/indexer/fts";
import { backfillPhashPopcount } from "@/lib/indexer/hygiene";
import { createTestDb, seedAsset, seedSource, type TestDb } from "./helpers/test-db";

let t: TestDb;
let sourceId: number;

beforeEach(() => {
  t = createTestDb();
  sourceId = seedSource(t.db).id;
});

afterEach(() => {
  t.cleanup();
});

describe("signal-hygiene columns", () => {
  it("backfills popcount for rows indexed before the column existed", () => {
    seedAsset(t.db, sourceId, { name: "a.svg", phash: "0f0f0f0f0f0f0f0f" });
    seedAsset(t.db, sourceId, { name: "b.svg", phash: "0000000000000003" });
    seedAsset(t.db, sourceId, { name: "c.svg" });

    const updated = backfillPhashPopcount(t.db, sourceId);
    expect(updated).toBe(2);

    const rows = t.db.select().from(schema.assets).all();
    const byName = new Map(rows.map((r) => [r.name, r]));
    expect(byName.get("a.svg")?.phashPopcount).toBe(32);
    expect(byName.get("b.svg")?.phashPopcount).toBe(2);
    expect(byName.get("c.svg")?.phashPopcount).toBeNull();

    expect(backfillPhashPopcount(t.db, sourceId)).toBe(0);
  });
});

describe("index_runs sentinel", () => {
  it("allows only one running row per source", () => {
    t.db
      .insert(schema.indexRuns)
      .values({ sourceId, pid: 100, pidStartedAtMs: 1, status: "running" })
      .run();
    expect(() =>
      t.db
        .insert(schema.indexRuns)
        .values({ sourceId, pid: 200, pidStartedAtMs: 2, status: "running" })
        .run(),
    ).toThrow(/UNIQUE/);
  });

  it("allows a new run once the previous one finished", () => {
    t.db
      .insert(schema.indexRuns)
      .values({ sourceId, pid: 100, pidStartedAtMs: 1, status: "done" })
      .run();
    t.db
      .insert(schema.indexRuns)
      .values({ sourceId, pid: 200, pidStartedAtMs: 2, status: "running" })
      .run();
    const rows = t.db.select().from(schema.indexRuns).all();
    expect(rows).toHaveLength(2);
  });

  it("allows concurrent runs on different sources", () => {
    const other = seedSource(t.db, "/tmp/pika-other-source").id;
    t.db
      .insert(schema.indexRuns)
      .values({ sourceId, pid: 100, pidStartedAtMs: 1, status: "running" })
      .run();
    t.db
      .insert(schema.indexRuns)
      .values({ sourceId: other, pid: 200, pidStartedAtMs: 2, status: "running" })
      .run();
    const rows = t.db.select().from(schema.indexRuns).all();
    expect(rows).toHaveLength(2);
  });
});

describe("0009: image search only", () => {
  const MIGRATIONS = resolve(import.meta.dirname, "../lib/db/migrations");

  it("drops the removed features and keeps every image, reference and search row", () => {
    const dir = mkdtempSync(join(tmpdir(), "pika-migrate-"));
    const sqlite = new Database(join(dir, "old.db"));
    try {
      const before = join(dir, "migrations");
      cpSync(MIGRATIONS, before, { recursive: true });
      const journalPath = join(before, "meta/_journal.json");
      const journal = JSON.parse(readFileSync(journalPath, "utf8"));
      journal.entries = journal.entries.filter((e: { idx: number }) => e.idx < 9);
      writeFileSync(journalPath, JSON.stringify(journal));

      sqlite.pragma("foreign_keys = ON");
      const db = drizzle(sqlite, { schema });
      migrate(db, { migrationsFolder: before });
      ensureFts(db);
      ensureViews(db);
      sqlite.exec(`
        INSERT INTO sources (id, root, label) VALUES (1, '/repo', 'repo');
        INSERT INTO assets (id, source_id, abs_path, rel_path, dir, name, stem, ext, size, mtime, content_hash, sha1, category, clip_embedding, embed_status)
          VALUES (7, 1, '/repo/cart.svg', 'cart.svg', '', 'cart.svg', 'cart', 'svg', 9, 1, 'h', 's', 'icon', x'00000000', 'ok');
        INSERT INTO usages (asset_id, source_id, rel_path, line, snippet) VALUES (7, 1, 'app.ts', 3, 'cart.svg');
        INSERT INTO style_usages (source_id, kind, raw_token, rel_path, context_kind) VALUES (1, 'color', '#fff', 'a.css', 'css-decl');
        INSERT INTO style_clusters (id, source_id, kind, key, canonical, size) VALUES (1, 1, 'color', 'k', '#fff', 1);
        INSERT INTO style_cluster_members (cluster_id, color, role, usage_count) VALUES (1, '#fff', 'canonical', 1);
        INSERT INTO dispatch_jobs (id, source_id, plan_id, harness, mode, token, status) VALUES ('j', 1, 'p', 'claude-code', 'patch', 't', 'done');
      `);
      rebuildFts(db);

      migrate(db, { migrationsFolder: MIGRATIONS });

      const tables = sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").pluck();
      expect(tables.all().filter((n) => /style_|dispatch_jobs/.test(String(n)))).toEqual([]);
      expect(db.select().from(schema.assets).all()).toMatchObject([{ id: 7, name: "cart.svg" }]);
      expect(db.select().from(schema.usages).all()).toMatchObject([{ assetId: 7, line: 3 }]);
      expect(sqlite.prepare("SELECT usage_count FROM v_asset_usage").pluck().get()).toBe(1);
      expect(
        sqlite.prepare("SELECT rowid FROM assets_fts WHERE assets_fts MATCH 'cart'").pluck().get(),
      ).toBe(7);
    } finally {
      sqlite.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
