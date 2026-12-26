import { relations, sql } from "drizzle-orm";
import {
  blob,
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import type { Palette } from "../colour/palette";

export const sources = sqliteTable(
  "sources",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    root: text("root").notNull(),
    label: text("label").notNull(),
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
    lastIndexedAt: text("last_indexed_at"),
  },
  (t) => [uniqueIndex("sources_root_uq").on(t.root)],
);

export const assets = sqliteTable(
  "assets",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    sourceId: integer("source_id")
      .notNull()
      .references(() => sources.id, { onDelete: "cascade" }),
    absPath: text("abs_path").notNull(),
    relPath: text("rel_path").notNull(),
    dir: text("dir").notNull(),
    name: text("name").notNull(),
    stem: text("stem").notNull(),
    ext: text("ext").notNull(),
    size: integer("size").notNull(),
    mtime: integer("mtime").notNull(),
    contentHash: text("content_hash").notNull(),
    sha1: text("sha1").notNull(),
    width: integer("width"),
    height: integer("height"),
    category: text("category").notNull(),
  },
  (t) => [
    uniqueIndex("assets_abs_uq").on(t.absPath),
    index("assets_source_idx").on(t.sourceId),
    index("assets_dir_idx").on(t.sourceId, t.dir),
    index("assets_stem_idx").on(t.stem),
    index("assets_hash_idx").on(t.contentHash),
    index("assets_ext_idx").on(t.ext),
  ],
);

export const pictures = sqliteTable("pictures", {
  assetId: integer("asset_id")
    .primaryKey()
    .references(() => assets.id, { onDelete: "cascade" }),
  thumb: blob("thumb", { mode: "buffer" }).notNull(),
  shapes: blob("shapes", { mode: "buffer" }).notNull(),
  pale: integer("pale", { mode: "boolean" }).notNull(),
  kind: text("kind", { enum: ["icon", "picture"] }),
  scene: blob("scene", { mode: "buffer" }),
  across: real("across").notNull().default(0),
  down: real("down").notNull().default(0),
});

export const usages = sqliteTable(
  "usages",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    assetId: integer("asset_id")
      .notNull()
      .references(() => assets.id, { onDelete: "cascade" }),
    sourceId: integer("source_id")
      .notNull()
      .references(() => sources.id, { onDelete: "cascade" }),
    // relPath is display-only; absPath is authoritative for any file edit so
    // a path can never resolve against the wrong root
    relPath: text("rel_path").notNull(),
    absPath: text("abs_path").notNull().default(""),
    line: integer("line").notNull(),
    snippet: text("snippet").notNull(),
    commented: integer("commented", { mode: "boolean" }).notNull().default(false),
    sure: integer("sure", { mode: "boolean" }).notNull().default(false),
    written: text("written"),
  },
  (t) => [index("usages_asset_idx").on(t.assetId), index("usages_source_idx").on(t.sourceId)],
);

export type CodeLine = { file: string; line: number; text: string };

export const decisions = sqliteTable(
  "decisions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    sourceId: integer("source_id")
      .notNull()
      .references(() => sources.id, { onDelete: "cascade" }),
    hash: text("hash").notNull(),
    keep: text("keep"),
    copies: text("copies", { mode: "json" }).$type<string[]>().notNull(),
    leftover: text("leftover", { mode: "json" })
      .$type<(CodeLine & { sure: boolean })[]>()
      .notNull()
      .default([]),
    done: integer("done", { mode: "boolean" }).notNull().default(false),
    decidedAt: text("decided_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  },
  (t) => [uniqueIndex("decisions_source_hash_uq").on(t.sourceId, t.hash)],
);

export const palettes = sqliteTable("palettes", {
  sourceId: integer("source_id")
    .primaryKey()
    .references(() => sources.id, { onDelete: "cascade" }),
  palette: text("palette", { mode: "json" }).$type<Palette>().notNull(),
});

export const indexRuns = sqliteTable(
  "index_runs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    sourceId: integer("source_id")
      .notNull()
      .references(() => sources.id, { onDelete: "cascade" }),
    pid: integer("pid").notNull(),
    pidStartedAtMs: integer("pid_started_at_ms").notNull(),
    status: text("status", { enum: ["running", "done", "error", "crashed"] }).notNull(),
    error: text("error"),
    startedAt: text("started_at").notNull().default(sql`CURRENT_TIMESTAMP`),
    endedAt: text("ended_at"),
  },
  (t) => [
    index("index_runs_source_idx").on(t.sourceId),
    uniqueIndex("index_runs_active_uq").on(t.sourceId).where(sql`status = 'running'`),
  ],
);

export const sourcesRelations = relations(sources, ({ many }) => ({
  assets: many(assets),
}));

export const assetsRelations = relations(assets, ({ one, many }) => ({
  source: one(sources, {
    fields: [assets.sourceId],
    references: [sources.id],
  }),
  usages: many(usages),
}));

export const usagesRelations = relations(usages, ({ one }) => ({
  asset: one(assets, { fields: [usages.assetId], references: [assets.id] }),
  source: one(sources, { fields: [usages.sourceId], references: [sources.id] }),
}));

export type Source = typeof sources.$inferSelect;
export type NewSource = typeof sources.$inferInsert;
export type Asset = typeof assets.$inferSelect;
export type NewAsset = typeof assets.$inferInsert;
export type NewPicture = typeof pictures.$inferInsert;
export type Usage = typeof usages.$inferSelect;
export type NewUsage = typeof usages.$inferInsert;
export type Decision = typeof decisions.$inferSelect;
export type IndexRun = typeof indexRuns.$inferSelect;
export type NewIndexRun = typeof indexRuns.$inferInsert;
