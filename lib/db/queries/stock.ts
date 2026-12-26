import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { Kind } from "@/lib/match/kind";
import { learnWays, type Spell } from "@/lib/match/ways";
import type { Db } from "../client";
import { assets, pictures, usages } from "../schema";
import { listDecisions } from "./decisions";

export type StockImage = {
  id: number;
  path: string;
  written: string | null;
  hash: string;
  size: number;
  width: number | null;
  height: number | null;
  uses: number;
  maybe: number;
  pale: boolean;
  kind: Kind;
  across: number;
  down: number;
  apart: boolean;
};

export type UsageRow = { path: string; line: number; sure: boolean };

const PLACE = sql`${usages.relPath} || ':' || ${usages.line}`;

const placesWhere = (sure: boolean) =>
  sql<number>`COUNT(DISTINCT CASE WHEN ${eq(usages.sure, sure)} THEN ${PLACE} END)`;

export function listStock(db: Db, sourceId: number): StockImage[] {
  const used = db
    .select({
      assetId: usages.assetId,
      uses: placesWhere(true).as("uses"),
      maybe: placesWhere(false).as("maybe"),
    })
    .from(usages)
    .where(and(eq(usages.sourceId, sourceId), eq(usages.commented, false)))
    .groupBy(usages.assetId)
    .as("used");
  const apart = new Map(
    listDecisions(db, sourceId)
      .filter(({ keep }) => keep === null)
      .map(({ hash, copies }) => [hash, copies]),
  );
  const spell = projectWay(db, sourceId);
  return db
    .select({
      id: assets.id,
      path: assets.relPath,
      hash: assets.contentHash,
      size: assets.size,
      width: assets.width,
      height: assets.height,
      uses: sql<number>`COALESCE(${used.uses}, 0)`,
      maybe: sql<number>`COALESCE(${used.maybe}, 0)`,
      pale: sql<boolean>`COALESCE(${pictures.pale}, 0)`.mapWith(Boolean),
      kind: sql<Kind>`COALESCE(${pictures.kind}, 'icon')`,
      across: sql<number>`COALESCE(${pictures.across}, 9)`,
      down: sql<number>`COALESCE(${pictures.down}, 9)`,
    })
    .from(assets)
    .leftJoin(pictures, eq(pictures.assetId, assets.id))
    .leftJoin(used, eq(used.assetId, assets.id))
    .where(eq(assets.sourceId, sourceId))
    .orderBy(asc(assets.relPath))
    .all()
    .map((image) => ({
      ...image,
      written: spell(image.path),
      apart: apart.get(image.hash)?.includes(image.path) ?? false,
    }));
}

export function projectWay(db: Db, sourceId: number): Spell {
  const lines = db
    .select({ image: assets.relPath, code: usages.relPath, written: usages.written })
    .from(usages)
    .innerJoin(assets, eq(assets.id, usages.assetId))
    .where(and(eq(usages.sourceId, sourceId), eq(usages.sure, true), eq(usages.commented, false)))
    .orderBy(asc(usages.relPath), asc(usages.line))
    .all();
  return learnWays(
    lines.flatMap(({ written, ...line }) => (written ? [{ ...line, written }] : [])),
  );
}

export function listThumbs(db: Db, sourceId: number): { id: number; thumb: Buffer }[] {
  return db
    .select({ id: pictures.assetId, thumb: pictures.thumb })
    .from(pictures)
    .innerJoin(assets, eq(assets.id, pictures.assetId))
    .where(eq(assets.sourceId, sourceId))
    .all();
}

export function listPackedShapes(db: Db, sourceId: number) {
  return db
    .select({
      id: assets.id,
      hash: assets.contentHash,
      path: assets.relPath,
      name: assets.name,
      kind: pictures.kind,
      shapes: pictures.shapes,
      scene: pictures.scene,
    })
    .from(assets)
    .innerJoin(pictures, eq(pictures.assetId, assets.id))
    .where(eq(assets.sourceId, sourceId))
    .orderBy(asc(assets.relPath))
    .all();
}

export function findAsset(db: Db, id: number) {
  return db.select().from(assets).where(eq(assets.id, id)).get();
}

export function listUsages(db: Db, assetId: number): UsageRow[] {
  const path = usages.relPath;
  const aside = sql`${path} LIKE '%test%' OR ${path} LIKE '%.json' OR ${path} LIKE '%snapshot%'`;
  return db
    .selectDistinct({ path, line: usages.line, sure: usages.sure })
    .from(usages)
    .where(and(eq(usages.assetId, assetId), eq(usages.commented, false)))
    .orderBy(desc(usages.sure), aside, asc(path), asc(usages.line))
    .all();
}

export function listCopyUsages(db: Db, sourceId: number) {
  const repeated = db
    .select({ hash: assets.contentHash })
    .from(assets)
    .where(eq(assets.sourceId, sourceId))
    .groupBy(assets.contentHash)
    .having(sql`COUNT(*) > 1`);
  return db
    .selectDistinct({
      assetId: usages.assetId,
      codeFile: usages.absPath,
      file: usages.relPath,
      line: usages.line,
      snippet: usages.snippet,
      sure: usages.sure,
    })
    .from(usages)
    .innerJoin(assets, eq(assets.id, usages.assetId))
    .where(
      and(
        eq(usages.sourceId, sourceId),
        eq(usages.commented, false),
        inArray(assets.contentHash, repeated),
      ),
    )
    .orderBy(asc(usages.relPath), asc(usages.line))
    .all();
}
