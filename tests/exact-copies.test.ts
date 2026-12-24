import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ConfigSchema } from "@/lib/config/schema";
import { type AssetDetail, findAssetDetail } from "@/lib/db/queries/asset-detail";
import * as schema from "@/lib/db/schema";
import { runIndexer } from "@/lib/indexer/run";
import { mergeExactAction } from "@/lib/plan/build";
import { generatePrompt } from "@/lib/plan/prompt";
import { planAction, planFormatVersion } from "@/lib/plan/schema";
import { createTestDb, seedSource, type TestDb } from "./helpers/test-db";

const HOUSE = resolve(import.meta.dirname, "fixtures/svg/house.svg");
const BOLT = resolve(import.meta.dirname, "fixtures/svg/bolt.svg");

let t: TestDb;
let dir: string;
let source: schema.Source;

function index(full: boolean) {
  const config = ConfigSchema.parse({ codeRoots: [] });
  return runIndexer({ db: t.db, source, config, full, progressWrite: () => {} });
}

beforeAll(async () => {
  t = createTestDb();
  dir = mkdtempSync(join(tmpdir(), "pika-copies-"));
  mkdirSync(join(dir, "b"));
  copyFileSync(HOUSE, join(dir, "home.svg"));
  copyFileSync(HOUSE, join(dir, "b/house-old.svg"));
  copyFileSync(BOLT, join(dir, "bolt.svg"));
  writeFileSync(join(dir, "app.ts"), 'import home from "./home.svg";\n');
  source = seedSource(t.db, dir);
  await index(true);
});

afterAll(() => {
  t.cleanup();
  rmSync(dir, { recursive: true, force: true });
});

function detailOf(name: string): AssetDetail {
  const asset = t.db
    .select()
    .from(schema.assets)
    .all()
    .find((a) => a.name === name);
  const detail = findAssetDetail(t.db, asset?.id ?? 0);
  if (!detail) throw new Error(`no detail for ${name}`);
  return detail;
}

describe("exact copies on an image", () => {
  it("lists every copy with its references, from either copy", () => {
    const expected = [
      { relPath: "b/house-old.svg", role: "canonical", usageCount: 0 },
      { relPath: "home.svg", role: "member", usageCount: 1 },
    ];
    expect(detailOf("home.svg").exactCopies?.members).toMatchObject(expected);
    expect(detailOf("house-old.svg").exactCopies?.members).toMatchObject(expected);
  });

  it("is empty for an image without copies", () => {
    expect(detailOf("bolt.svg").exactCopies).toBeNull();
  });

  it("turns into a valid plan action and a prompt that names both files", () => {
    const copies = detailOf("home.svg").exactCopies;
    if (!copies) throw new Error("expected copies");
    const action = mergeExactAction(copies);
    expect(planAction.safeParse(action).success).toBe(true);
    const prompt = generatePrompt({
      version: planFormatVersion,
      id: "plan-1",
      name: "Cleanup",
      sourceId: 1,
      sourceLabel: "repo",
      createdAt: 1,
      updatedAt: 1,
      actions: [action],
    });
    expect(prompt).toContain("Keep: `b/house-old.svg`");
    expect(prompt).toContain("Drop: `home.svg` (1 reference to rewrite)");
  });

  it("keeps the same plan action id after a re-index", async () => {
    const before = detailOf("home.svg").exactCopies;
    await index(false);
    const after = detailOf("home.svg").exactCopies;
    if (!before || !after) throw new Error("expected copies");
    expect(mergeExactAction(after).id).toBe(mergeExactAction(before).id);
  });

  it("stops calling a file a copy once its content changed, before groups are rebuilt", () => {
    t.db
      .update(schema.assets)
      .set({ contentHash: "edited" })
      .where(eq(schema.assets.name, "home.svg"))
      .run();
    expect(detailOf("home.svg").exactCopies).toBeNull();
    expect(detailOf("house-old.svg").exactCopies).toBeNull();
  });
});
