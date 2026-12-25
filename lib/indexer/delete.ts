import { eq, inArray } from "drizzle-orm";
import type { Db } from "../db/client";
import { assets } from "../db/schema";

const BATCH = 500;

export function deleteMissing(db: Db, sourceId: number, keepAbsPaths: string[]): number {
  const keep = new Set(keepAbsPaths);
  const gone = db
    .select({ id: assets.id, absPath: assets.absPath })
    .from(assets)
    .where(eq(assets.sourceId, sourceId))
    .all()
    .filter(({ absPath }) => !keep.has(absPath))
    .map(({ id }) => id);
  db.transaction((tx) => {
    for (let i = 0; i < gone.length; i += BATCH) {
      tx.delete(assets)
        .where(inArray(assets.id, gone.slice(i, i + BATCH)))
        .run();
    }
  });
  return gone.length;
}
