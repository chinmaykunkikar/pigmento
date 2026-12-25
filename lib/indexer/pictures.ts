import { eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { assets, pictures } from "../db/schema";
import { packShapes, unpackShapes } from "../match/compare";
import { packScene } from "../match/scene";
import { arrange } from "./arrange";
import type { IndexedImage } from "./run";

export function savePictures(db: Db, sourceId: number, images: IndexedImage[]): void {
  if (images.length === 0) return;
  const rows = db
    .select({ id: assets.id, absPath: assets.absPath })
    .from(assets)
    .where(eq(assets.sourceId, sourceId))
    .all();
  const idOf = new Map(rows.map((r) => [r.absPath, r.id]));
  db.transaction((tx) => {
    for (const { asset, drawing } of images) {
      const assetId = idOf.get(asset.absPath);
      if (assetId === undefined) continue;
      if (!drawing) {
        tx.delete(pictures).where(eq(pictures.assetId, assetId)).run();
        continue;
      }
      const picture = {
        thumb: drawing.thumb,
        shapes: packShapes(drawing.shapes),
        pale: drawing.pale,
        kind: drawing.kind,
        scene: drawing.kind === "picture" && drawing.scene ? packScene(drawing.scene) : null,
      };
      tx.insert(pictures)
        .values({ assetId, ...picture })
        .onConflictDoUpdate({ target: pictures.assetId, set: picture })
        .run();
    }
  });
}

export function arrangePictures(db: Db, sourceId: number): number {
  const rows = db
    .select({ id: pictures.assetId, shapes: pictures.shapes })
    .from(pictures)
    .innerJoin(assets, eq(assets.id, pictures.assetId))
    .where(eq(assets.sourceId, sourceId))
    .orderBy(assets.relPath)
    .all();
  const spots = arrange(rows.map((r) => unpackShapes(r.shapes)[0] ?? null));
  db.transaction((tx) => {
    rows.forEach(({ id }, i) => {
      tx.update(pictures)
        .set(spots[i] ?? {})
        .where(eq(pictures.assetId, id))
        .run();
    });
  });
  return rows.length;
}
